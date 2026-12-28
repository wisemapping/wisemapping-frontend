/* People who edit one map, and what the API does with their changes. */
import INodeModel from '../../../src/components/model/INodeModel';
import type Mindmap from '../../../src/components/model/Mindmap';
import PersistenceManager from '../../../src/components/PersistenceManager';
import XMLSerializerFactory from '../../../src/components/persistence/XMLSerializerFactory';
import {
  normalized,
  playActions,
  type RemoteAction,
} from '../../../src/components/remote/RemoteAction';
import AjaxUtils from '../../../src/components/util/AjaxUtils';
import { buildDesigner, type Harness } from '../commands/designer-harness';

/**
 * Without the positions, which each canvas works out, and with the topics in the order they have:
 * the canvas keeps them as they came.
 */
export const comparable = (source: string) => {
  const mindmap = parse(source);
  mindmap
    .getBranches()
    .forEach((branch) =>
      branch.getChildren().sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0)),
    );
  // The central topic comes first; the order of the floating ones means nothing.
  const [central, ...floating] = mindmap.getBranches();
  floating.sort((a, b) => a.getId() - b.getId());
  floating.forEach((branch) => {
    // Among no others: a canvas may keep the order it had.
    branch.setOrder(undefined);
    mindmap.removeBranch(branch);
    mindmap.addBranch(branch);
  });
  expect(mindmap.getBranches()[0]).toBe(central);
  const xml = serialize(mindmap);
  return {
    relationships: (xml.match(/<relationship[^>]*>/g) ?? []).sort(),
    // A branch may stay open only for whoever works in it.
    topics: xml.replace(/<relationship[^>]*>/g, '').replace(/ (position|shrink)="[^"]*"/g, ''),
  };
};

export const parse = (xml: string): Mindmap =>
  PersistenceManager.loadFromDom('sample', AjaxUtils.parseXML(xml));

export const serialize = (mindmap: Mindmap): string =>
  new XMLSerializer().serializeToString(
    XMLSerializerFactory.createFromMindmap(mindmap).toXML(mindmap),
  );

/** What the API does: the actions in the order they come, and the map they give. */
export class Room {
  mindmap: Mindmap;

  readonly members: Member[] = [];

  /** Every action it took, in order. */
  readonly history: RemoteAction[] = [];

  constructor(xml: string) {
    this.mindmap = normalized(parse(xml));
  }

  async join(slot: number, mode: 'edition-owner' | 'edition-viewer' = 'edition-owner') {
    const container = document.body.appendChild(document.createElement('div'));
    const map = await buildDesigner(serialize(this.mindmap), container, mode);
    const member = new Member(map, slot, this);
    await map.designer.replaceMap(parse(serialize(this.mindmap)));
    this.members.push(member);
    return member;
  }

  /** Takes the next change a member did. Everybody gets it, sooner or later. */
  take(member: Member): void {
    const own = member.sent.shift();
    if (own) {
      const action = JSON.parse(JSON.stringify(own.action)) as RemoteAction;
      this.history.push(action);
      this.mindmap = playActions(this.mindmap, [action]);
      this.members.forEach((other) =>
        other.inbox.push({ number: other === member ? own.number : undefined, action }),
      );
    }
  }

  async settle(): Promise<void> {
    this.members.forEach((member) => {
      while (member.sent.length > 0) {
        this.take(member);
      }
    });
    await Promise.all(this.members.map((member) => member.receive()));
  }

  /** Everybody has the map of the API, on the canvas too. */
  expectSame(): void {
    const expected = comparable(serialize(this.mindmap));
    this.members.forEach((member) => {
      const { designer } = member.map;
      const shared = designer.getEditedMap()!;
      expect(shared.getPending()).toEqual([]);
      expect(serialize(shared.getShown())).toEqual(serialize(this.mindmap));
      expect(comparable(member.map.save())).toEqual(expected);
    });
  }
}

export class Member {
  readonly sent: { number: number; action: RemoteAction }[] = [];

  readonly inbox: { number: number | undefined; action: RemoteAction }[] = [];

  constructor(
    readonly map: Harness,
    private readonly slot: number,
    readonly room: Room,
  ) {
    map.designer.addEvent('actionDone', (own) => this.sent.push(own));
  }

  act(edit: (map: Harness) => void): void {
    INodeModel.setIdSlot(this.slot, 16);
    edit(this.map);
  }

  actions() {
    return this.map.designer.getActionDispatcher();
  }

  receive(count = this.inbox.length): Promise<void> {
    return this.map.designer.acceptActions(this.inbox.splice(0, count));
  }
}
