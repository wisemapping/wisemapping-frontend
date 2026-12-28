/*
 * Several people edit one map: each one shows their changes at once, the API puts all of them in one
 * order, and all of them end with the same map.
 */
import fs from 'fs';
import path from 'path';
import INodeModel from '../../../src/components/model/INodeModel';
import { playActions, type RemoteAction } from '../../../src/components/remote/RemoteAction';
import * as notifier from '../../../src/components/model/ToolbarNotifier';
import { buildDesigner, SAMPLE_MAP } from '../commands/designer-harness';
import { randomEdit, randomFrom } from './random-edits';
import { expectSameMap } from './command-invariants';
import { comparable, type Member, parse, Room, serialize } from './room';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

const EMPTY_ACTION: RemoteAction = {
  type: 'changeTextToTopic',
  part: '',
  style: [],
  changed: [],
  features: [],
  added: [],
  removed: [],
  children: [],
  floating: [],
  collapsed: [],
  relationships: { removed: [], changed: [], added: 0 },
};

const pair = async (xml = SAMPLE_MAP) => {
  const room = new Room(xml);
  return { room, ana: await room.join(1), bob: await room.join(2) };
};

describe('A map that several people edit', () => {
  const told: string[] = [];

  beforeEach(() => {
    told.length = 0;
    jest.spyOn(notifier, '$notify').mockImplementation((text: string) => {
      told.push(text);
    });
  });

  afterEach(() => {
    INodeModel.setIdSlot();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('shows a change at once, and the one of somebody else that came first under it', async () => {
    const { room, ana, bob } = await pair();
    ana.actions().changeTextToTopic([1], 'Ana');
    bob.actions().changeTextToTopic([1], 'Bob');
    bob.actions().changeBackgroundColorToTopic([1], '#ff0000');
    expect(ana.map.topic(1).getText()).toBe('Ana');
    expect(bob.map.topic(1).getText()).toBe('Bob');

    room.take(bob);
    await ana.receive();
    expect(ana.map.topic(1).getText()).toBe('Ana');

    await room.settle();
    room.expectSame();
    expect(bob.map.topic(1).getText()).toBe('Ana');
    expect(ana.map.topic(1).getModel().getBackgroundColor()).toBe('#ff0000');
  });

  it('keeps the topics both add under the same one, and with different ids', async () => {
    const { room, ana, bob } = await pair();
    ana.act(({ designer, topic }) => designer.addChildTopic(topic(1), 'From Ana'));
    bob.act(({ designer, topic }) => designer.addChildTopic(topic(1), 'From Bob'));
    ana.act(({ designer, topic }) => designer.addChildTopic(topic(0), 'Main from Ana'));
    bob.act(({ designer, topic }) => designer.addChildTopic(topic(0), 'Main from Bob'));
    await room.settle();
    room.expectSame();
    const xml = serialize(room.mindmap);
    ['From Ana', 'From Bob', 'Main from Ana', 'Main from Bob'].forEach((text) =>
      expect(xml).toContain(`"${text}"`),
    );
  });

  it('drops a change of a topic that somebody deleted meanwhile', async () => {
    const { room, ana, bob } = await pair();
    ana.actions().deleteEntities([1], []);
    bob.act(({ designer, topic }) => designer.addChildTopic(topic(2), 'Lost'));
    bob.actions().changeTextToTopic([2], 'Lost too');
    await room.settle();
    room.expectSame();
    expect(serialize(room.mindmap)).not.toContain('Lost');
  });

  it('never makes a topic hang from itself', async () => {
    const { room, ana, bob } = await pair();
    ana.actions().dragTopic(1, { x: 0, y: 0 }, 0, ana.map.topic(3));
    bob.actions().dragTopic(3, { x: 0, y: 0 }, 0, bob.map.topic(1));
    await room.settle();
    room.expectSame();
    expect(room.mindmap.findNodeById(1)!.getParent()!.getId()).toBe(3);
    expect(room.mindmap.findNodeById(3)!.getParent()!.getId()).toBe(0);
  });

  it('takes back a change that the API refuses', async () => {
    const { ana } = await pair();
    ana.actions().changeTextToTopic([1], 'Refused');
    ana.actions().changeTextToTopic([2], 'Kept');
    await ana.map.designer.refuseAction(ana.sent[0]!.number);
    expect(ana.map.topic(1).getText()).toBe('A');
    expect(ana.map.topic(2).getText()).toBe('Kept');
  });

  it('brings what was not saved when the others come', async () => {
    const room = new Room(SAMPLE_MAP);
    const container = document.body.appendChild(document.createElement('div'));
    const map = await buildDesigner(SAMPLE_MAP, container, 'edition-owner');
    const edited = map.designer.getEditedMap()!;
    const actions = map.designer.getActionDispatcher();
    actions.changeTextToTopic([1], 'Saved');
    edited.acceptOwn(edited.getLastNumber());
    expect(edited.isUnsaved()).toBe(false);
    room.mindmap = parse(map.save());

    actions.changeTextToTopic([1], 'Not saved');
    actions.deleteEntities([4], []);
    map.designer.addChildTopic(map.topic(3), 'New');

    await map.designer.replaceMap(parse(serialize(room.mindmap)));
    expect(edited.getPending()).toHaveLength(3);
    room.mindmap = playActions(
      room.mindmap,
      edited.getPending().map(({ action }) => action),
    );
    expect(comparable(serialize(room.mindmap))).toEqual(comparable(map.save()));
    expect(map.topic(1).getText()).toBe('Not saved');

    // What was done before they came can still be undone.
    [1, 2, 3, 4].forEach(() => map.designer.undo());
    expect(map.topic(1).getText()).toBe('A');
    expect(map.topic(4)).toBeDefined();
    expect(told).toEqual([]);
  });

  it('has again what the API accepted and lost before saving it', async () => {
    const { ana } = await pair();
    const edited = ana.map.designer.getEditedMap()!;
    const database = parse(serialize(edited.getShown()));
    ana.actions().changeTextToTopic([1], 'Saved');
    ana.actions().changeTextToTopic([2], 'Lost');
    ana.actions().changeTextToTopic([3], 'Never got there');
    const [first, second] = edited.getPending();
    await ana.map.designer.acceptActions([
      { ...first!, seq: 1 },
      { ...second!, seq: 2 },
    ]);
    expect(edited.getPending()).toHaveLength(1);
    edited.confirmSaved(1);
    expect(edited.isUnsaved()).toBe(true);

    await ana.map.designer.replaceMap(database);
    expect(edited.getPending().map(({ action }) => action.changed[0]![0])).toEqual([2, 3]);
    expect(ana.map.topic(2).getText()).toBe('Lost');

    // The same, when the API says that it has the first one.
    await ana.map.designer.replaceMap(parse(serialize(edited.getShown())));
    await ana.map.designer.includeActions(edited.getPending()[0]!.number, 1);
    expect(edited.getPending()).toHaveLength(1);
    expect(ana.map.topic(2).getText()).toBe('Lost');
    expect(edited.isUnsaved()).toBe(true);
  });

  describe('undo', () => {
    it('takes back what this person did, and nothing of the others', async () => {
      const { room, ana, bob } = await pair();
      ana.actions().changeTextToTopic([1], 'Ana');
      ana.actions().changeBackgroundColorToTopic([1], '#ff0000');
      bob.actions().changeTextToTopic([2], 'Bob');
      await room.settle();

      ana.map.designer.undo();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(bob.map.topic(1).getText()).toBe('A');
      expect(bob.map.topic(2).getText()).toBe('Bob');

      ana.map.designer.redo();
      await room.settle();
      room.expectSame();
      expect(bob.map.topic(1).getText()).toBe('Ana');
    });

    it('leaves what somebody else changed since, and says so', async () => {
      const { room, ana, bob } = await pair();
      ana.actions().changeTextToTopic([1], 'Ana');
      await room.settle();
      bob.actions().changeTextToTopic([1], 'Bob');
      await room.settle();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(ana.map.topic(1).getText()).toBe('Bob');
      expect(told).toEqual([expect.stringContaining('can not be undone')]);
    });

    it('brings back a deleted branch, with its relationships', async () => {
      const { room, ana, bob } = await pair();
      const before = comparable(serialize(room.mindmap));
      ana.actions().deleteEntities([1, 3], []);
      await room.settle();
      expect(bob.map.designer.getModel().findTopicById(1)).toBeUndefined();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(comparable(serialize(room.mindmap))).toEqual(before);
    });

    it('does not delete a topic where somebody else worked', async () => {
      const { room, ana, bob } = await pair();
      let id = 0;
      ana.act(({ designer, topic }) => {
        designer.addChildTopic(topic(1), 'From Ana');
        id = Math.max(...designer.getMindmap().getNodeIds());
      });
      await room.settle();
      bob.actions().changeTextToTopic([id], 'From Bob');
      await room.settle();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(ana.map.topic(id).getText()).toBe('From Bob');
    });

    it('takes back every topic of a selection when two changes are one step', async () => {
      const { room, ana, bob } = await pair(
        SAMPLE_MAP.replace('text="A" ', 'text="A" bgColor="#ff0000" '),
      );
      const colours = () =>
        [1, 2, 3].map((id) => ana.map.topic(id).getModel().getBackgroundColor());
      const before = serialize(room.mindmap);
      // The first one does not change A, and the second one does.
      ana.actions().changeBackgroundColorToTopic([1, 2, 3], '#ff0000');
      ana.actions().changeBackgroundColorToTopic([1, 2, 3], '#00ff00');
      ana.map.designer.undo();
      expect(colours()).toEqual(['#ff0000', undefined, undefined]);
      await room.settle();
      room.expectSame();
      expect(serialize(room.mindmap)).toEqual(before);

      ana.map.designer.redo();
      expect(colours()).toEqual(['#00ff00', '#00ff00', '#00ff00']);
      ana.map.designer.undo();
      expect(colours()).toEqual(['#ff0000', undefined, undefined]);
      await room.settle();
      room.expectSame();
      expect(bob.map.topic(1).getModel().getBackgroundColor()).toBe('#ff0000');
    });

    it('leaves what somebody else changed between two changes that are one step', async () => {
      const { room, ana, bob } = await pair(
        SAMPLE_MAP.replace('text="A" ', 'text="A" bgColor="#ff0000" '),
      );
      ana.actions().changeBackgroundColorToTopic([1, 2, 3], '#ff0000');
      await room.settle();
      bob.actions().changeBackgroundColorToTopic([3], '#0000ff');
      await room.settle();
      ana.actions().changeBackgroundColorToTopic([1, 2, 3], '#00ff00');
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      const colours = [1, 2].map((id) => room.mindmap.findNodeById(id)!.getBackgroundColor());
      expect(colours).toEqual(['#ff0000', undefined]);
    });

    it('does not delete a topic that somebody else joined to another one, and says so', async () => {
      const { room, ana, bob } = await pair();
      let id = 0;
      ana.act(({ designer, topic }) => {
        id = designer.addChildTopic(topic(1), 'From Ana')!;
      });
      await room.settle();
      const model = bob.map.designer.getMindmap().createRelationship(id, 3);
      bob.actions().addRelationship(model);
      await room.settle();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(room.mindmap.findNodeById(id)).toBeDefined();
      expect(room.mindmap.getRelationships()).toHaveLength(2);
      expect(told).toEqual([expect.stringContaining('can not be undone')]);
    });

    it('says when a relationship that somebody else changed can not be taken back', async () => {
      const { room, ana, bob } = await pair();
      const only = ({ map }: typeof ana) => map.designer.getModel().getRelationships();
      ana.actions().changeRelationshipColor(only(ana), '#ff0000');
      await room.settle();
      bob.actions().changeRelationshipColor(only(bob), '#0000ff');
      await room.settle();
      ana.map.designer.undo();
      await room.settle();
      room.expectSame();
      expect(room.mindmap.getRelationships()[0]!.getStrokeColor()).toBe('#0000ff');
      expect(told).toEqual([expect.stringContaining('can not be undone')]);
    });

    it('goes on once this person is alone again', async () => {
      const { room, ana, bob } = await pair();
      ana.actions().changeTextToTopic([1], 'Shared');
      bob.actions().deleteEntities([3], []);
      await room.settle();
      ana.actions().changeTextToTopic([1], 'Alone');

      ana.map.designer.undo();
      expect(ana.map.topic(1).getText()).toBe('Shared');
      ana.map.designer.undo();
      expect(ana.map.topic(1).getText()).toBe('A');
      ana.map.designer.redo();
      ana.map.designer.redo();
      expect(ana.map.topic(1).getText()).toBe('Alone');
      expect(ana.map.designer.getModel().findTopicById(3)).toBeUndefined();
    });
  });

  describe('what a saved map can not have', () => {
    const NOT_SAVED: [string, (person: Member) => void][] = [
      ['a carriage return', (person) => person.actions().changeTextToTopic([1, 2], 'One\r\ntwo\r')],
      ['control characters', (person) => person.actions().changeTextToTopic([1, 2], 'a\u0001b')],
      ['no character', (person) => person.actions().changeTextToTopic([1, 2], 'a\uFFFEb\uD83D')],
      ['in a note', (person) => note(person, 'One\r\ntwo\u0002')],
      [
        'in a link',
        (person) =>
          person
            .actions()
            .addFeatureToTopic([1, 2], 'link', { url: 'https://example.org/\u0001a' }),
      ],
      ['a decimal size', (person) => person.actions().changeFontSizeToTopic([1, 2], 10.6)],
      [
        'capitals in an icon',
        (person) => person.actions().changeImageGalleryIconNameToTopic([1, 2], 'Home'),
      ],
      [
        'in a new branch',
        ({ map: { designer } }) => {
          const child = designer.getMindmap().createNode('MainTopic', 101);
          child.setText('a\u0001b\r\nc');
          const branch = designer.getMindmap().createNode('MainTopic', 100);
          branch.setText('a\u0001b');
          branch.setPosition(10, 10);
          child.setPosition(10, 10);
          branch.append(child);
          designer.getActionDispatcher().addTopics([branch], [1]);
        },
      ],
      [
        'a background without a pattern',
        ({ map: { designer } }) => {
          designer.setCanvasStyle({ backgroundColor: '#eeeeee', backgroundPattern: 'grid' });
          designer.setCanvasStyle({ backgroundColor: '#ffffff' });
        },
      ],
    ];
    const note = (person: Member, text: string) =>
      person.actions().addFeatureToTopic([1, 2], 'note', { text });

    it.each(NOT_SAVED)('is not on the canvas either: %s', async (_name, edit) => {
      const { room, ana } = await pair();
      edit(ana);
      expectSameMap(ana.map);
      await room.settle();
      room.expectSame();

      // It would go with the next change of the same topics.
      ana.actions().changeBorderColorToTopic([1, 2], '#445566');
      const next = ana.sent[ana.sent.length - 1]!.action;
      expect(next.changed).toEqual([
        [1, ['borderColor']],
        [2, ['borderColor']],
      ]);
      expect([next.features, next.style]).toEqual([[], []]);
    });

    it('is not a relationship twice', async () => {
      const { room, ana } = await pair();
      const { designer } = ana.map;
      const [first] = designer.getModel().getRelationships();
      ana.actions().addRelationship(first!.getModel().clone());
      expect(designer.getModel().getRelationships()).toHaveLength(1);
      expectSameMap(ana.map);
      await room.settle();
      room.expectSame();
    });
  });

  it('keeps nothing of a change that can not be played', async () => {
    const { ana } = await pair();
    const failed = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const edited = ana.map.designer.getEditedMap()!;
    const shown = edited.getShown();
    const action = { ...EMPTY_ACTION, part: '<map' };
    expect(() => edited.add(action)).toThrow();
    expect(() => edited.accept([{ action }])).toThrow();
    expect(edited.getPending()).toEqual([]);
    expect(edited.getShown()).toBe(shown);
    expect(edited.getMoment()).toBe(0);
    failed.mockRestore();
  });

  describe('locks', () => {
    it('keeps the others from changing a topic somebody writes in', async () => {
      const { ana } = await pair();
      const { designer } = ana.map;
      designer.setLocks([{ kind: 'text', topics: [2], name: 'Bob' }]);
      ana.actions().changeTextToTopic([2], 'No');
      ana.actions().deleteEntities([1], []);
      ana.actions().dragTopic(1, { x: 0, y: 0 }, 0, ana.map.topic(3));
      designer.changeLayout('tree');
      ana.map.topic(2).showTextEditor('');
      expect(designer.getTextEditor().isActive()).toBe(false);
      expect(ana.sent).toEqual([]);
      expect(told).toEqual(Array(5).fill(expect.stringContaining('Bob')));

      ana.actions().changeTextToTopic([1], 'Yes');
      ana.actions().shrinkBranch([1], true);
      designer.setLocks([]);
      ana.actions().changeTextToTopic([2], 'Yes');
      expect(ana.sent).toHaveLength(3);
    });

    it('keeps a dragged topic and where it goes, but not what they say', async () => {
      const { ana } = await pair();
      ana.map.designer.setLocks([{ kind: 'drag', topics: [2], target: 3, name: 'Bob' }]);
      ana.actions().deleteEntities([3], []);
      ana.actions().deleteEntities([2], []);
      expect(ana.sent).toEqual([]);
      ana.actions().changeBackgroundColorToTopic([2], '#ff0000');
      expect(ana.sent).toHaveLength(1);
    });

    it('waits for them to undo, and can then', async () => {
      const { ana } = await pair();
      ana.actions().changeTextToTopic([1], 'Ana');
      ana.map.designer.setLocks([{ kind: 'note', topics: [1], name: 'Bob' }]);
      ana.map.designer.undo();
      expect(ana.map.topic(1).getText()).toBe('Ana');
      ana.map.designer.setLocks([]);
      ana.map.designer.undo();
      expect(ana.map.topic(1).getText()).toBe('A');
    });
  });

  describe('the text being typed', () => {
    const type = (text: string) => {
      const area = document.querySelector('textarea')!;
      area.value = text;
      area.dispatchEvent(new Event('input'));
      return area;
    };

    it('shows the one of each person, and is in nobody else’s change', async () => {
      const { room, ana } = await pair();
      const { designer } = ana.map;
      designer.showTypings([
        { topicId: 1, text: 'Draft' },
        { topicId: 3, text: 'Another' },
      ]);
      expect(ana.map.topic(1).getText()).toBe('Draft');
      ana.actions().changeBackgroundColorToTopic([1], '#ff0000');
      expect(ana.map.topic(1).getText()).toBe('Draft');
      designer.showTypings([{ topicId: 3, text: 'Another' }]);
      expect(ana.map.topic(1).getText()).toBe('A');
      designer.showTypings([]);
      await room.settle();
      room.expectSame();
      expect(room.mindmap.findNodeById(1)!.getText()).toBe('A');
    });

    it('stays in the editor while the others change the map', async () => {
      const { room, ana, bob } = await pair();
      ana.map.topic(1).showTextEditor('');
      type('Ana types');
      bob.actions().changeBackgroundColorToTopic([1], '#ff0000');
      bob.act(({ designer, topic }) => designer.addChildTopic(topic(0), 'New'));
      room.take(bob);
      room.take(bob);
      await ana.receive();
      expect(document.querySelector('textarea')!.value).toBe('Ana types');
      expect(ana.map.topic(1).getText()).toBe('Ana types');

      document
        .querySelector('textarea')!
        .dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      await room.settle();
      room.expectSame();
      expect(bob.map.topic(1).getText()).toBe('Ana types');
    });

    it('is finished when its topic goes elsewhere, and closed when it is deleted', async () => {
      const { room, ana, bob } = await pair();
      ana.map.topic(2).showTextEditor('');
      type('Ana types');
      bob.actions().dragTopic(1, { x: 0, y: 0 }, 0, bob.map.topic(3));
      room.take(bob);
      await ana.receive();
      expect(document.querySelector('textarea')).toBeNull();
      await room.settle();
      room.expectSame();
      expect(bob.map.topic(2).getText()).toBe('Ana types');

      ana.map.topic(2).showTextEditor('');
      type('Gone');
      bob.actions().deleteEntities([2], []);
      room.take(bob);
      await ana.receive();
      expect(document.querySelector('textarea')).toBeNull();
      await room.settle();
      room.expectSame();
    });
  });

  it('keeps open a collapsed branch where this person works', async () => {
    const { room, ana, bob } = await pair();
    ana.map.topic(2).setOnFocus(true);
    bob.actions().shrinkBranch([1], true);
    await room.settle();
    expect(ana.map.topic(2).isVisible()).toBe(true);
    expect(bob.map.topic(2).isVisible()).toBe(false);
  });

  const samples = path.join(__dirname, '../export/input');
  const maps = fs.readdirSync(samples).filter((name) => name.endsWith('.wxml'));

  it.each(maps)(
    'ends the same for three people who edit %s at random',
    async (name) => {
      jest.spyOn(console, 'log').mockImplementation(() => undefined);
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const failed = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const room = new Room(fs.readFileSync(path.join(samples, name), 'utf-8'));
      const people = [await room.join(1), await room.join(2), await room.join(3)];
      failed.mockClear();
      const random = randomFrom(name.length * 7);

      for (let round = 0; round < 8; round += 1) {
        for (let i = 0; i < 12; i += 1) {
          const person = people[random(people.length)]!;
          const what = random(10);
          if (what < 5) {
            person.act((map) => randomEdit(map, random));
          } else if (what === 5) {
            person.act((map) => map.designer.undo());
          } else if (what === 6) {
            person.act((map) => map.designer.redo());
          } else if (what === 7) {
            room.take(person);
          } else {
            await person.receive(random(person.inbox.length + 1));
          }
        }
        await room.settle();
        room.expectSame();
      }
      expect(failed.mock.calls).toEqual([]);

      // Whoever comes now has it too.
      const late = await room.join(4, 'edition-viewer');
      expect(comparable(late.map.save())).toEqual(comparable(serialize(room.mindmap)));
    },
    60000,
  );
});
