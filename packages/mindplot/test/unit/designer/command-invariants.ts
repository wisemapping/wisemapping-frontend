/*
 * What must hold after any change of the map, however it is done: the canvas, the map that is
 * edited and the one that is saved are the same. It only drives the ActionDispatcher and looks at
 * what comes out, so it stays as it is when the way a command works changes.
 */
import ActionDispatcher, {
  type ActionDispatcherCommands,
} from '../../../src/components/ActionDispatcher';
import type { LayoutType } from '../../../src/components/layout/LayoutType';
import { relationshipKey } from '../../../src/components/model/MindmapDiff';
import type NodeModel from '../../../src/components/model/NodeModel';
import type Relationship from '../../../src/components/Relationship';
import type Topic from '../../../src/components/Topic';
import { describeChange, type RemoteAction } from '../../../src/components/remote/RemoteAction';
import AjaxUtils from '../../../src/components/util/AjaxUtils';
import { buildDesigner, type Harness } from '../commands/designer-harness';
import { parse, serialize } from './room';

/** The layout works with fractions, and which way they round depends on how it got there. */
const ROUNDING = 3;

export const LAYOUTS = [
  'mindmap',
  'tree',
  'list',
  'timeline',
  'fishbone',
] as const satisfies readonly LayoutType[];

/**
 * With a background of its own:
 *
 * Central (0)
 * ├── A (1): red, with a note
 * │   ├── A1 (2): with a link and an icon
 * │   └── A2 (6): a task
 * ├── B (3)
 * │   └── B1 (4): bold and italic, with an emoji
 * ├── C (7): collapsed
 * │   └── C1 (8)
 * │       └── C11 (9)
 * └── D (10)
 * Floating (5)
 * └── F1 (11)
 * Relationships: B to Floating, A1 to B1, and C11, which does not show, to D.
 * Sticky notes: 1, and 2 with a colour and two lines.
 */
export const everythingMap = (layout: LayoutType): string =>
  [
    `<map name="sample" version="tango" layout="${layout}"`,
    ' backgroundPattern="dots" backgroundColor="#fafafa" backgroundGridSize="20"',
    ' backgroundGridColor="#dddddd">',
    '<topic id="0" central="true" text="Central">',
    '<topic id="1" text="A" position="200,-50" order="0" bgColor="#ff0000"><note>Of A</note>',
    '<topic id="2" text="A1" position="350,-60" order="0" boundary="dotted" boundaryColor="#aabbcc" boundaryText="Group">',
    '<link url="https://example.org/"/>',
    '<eicon id="⭐"/></topic>',
    '<topic id="6" text="A2" position="350,-20" order="1"><task progress="50"/></topic></topic>',
    '<topic id="3" text="B" position="-200,50" order="1">',
    '<topic id="4" text="B1" position="-350,50" order="0" fontStyle=";;;bold;italic;"',
    ' shape="none" imageEmoji="🎉" textWidth="90"/></topic>',
    '<topic id="7" text="C" position="200,60" order="2" shrink="true">',
    '<topic id="8" text="C1" position="350,60" order="0">',
    '<topic id="9" text="C11" position="450,60" order="0"/></topic></topic>',
    '<topic id="10" text="D" position="-200,-50" order="3"/></topic>',
    '<topic id="5" text="Floating" position="400,400">',
    '<topic id="11" text="F1" position="550,400" order="0"/></topic>',
    '<relationship srcTopicId="3" destTopicId="5" lineType="3" endArrow="true" startArrow="false"/>',
    '<relationship srcTopicId="2" destTopicId="4" lineType="3" srcCtrlPoint="40,50"',
    ' endArrow="false" startArrow="false"/>',
    '<relationship srcTopicId="9" destTopicId="10" lineType="3" endArrow="true" startArrow="false"/>',
    '<sticky id="1" position="-420,-260" text="Yellow"/>',
    '<sticky id="2" position="260,-300" bgColor="#fbcfe8"><text><![CDATA[Two\nlines]]></text></sticky>',
    '</map>',
  ].join('');

/**
 * A saved map, to compare: without where the connected topics are, which each canvas works out, and
 * with the relationships in the same order always.
 */
export const savedAs = (xml: string): string[] => {
  const mindmap = parse(xml);
  const visit = (node: NodeModel) =>
    node.getChildren().forEach((child) => {
      child.setPosition(0, 0);
      visit(child);
    });
  mindmap.getBranches().forEach((branch) => {
    branch.getChildren().sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
    visit(branch);
  });
  const [central, ...floating] = mindmap.getBranches();
  central?.setPosition(0, 0);
  floating.sort((a, b) => a.getId() - b.getId());
  floating.forEach((branch) => {
    // Among no others: a canvas may keep the order it had.
    branch.setOrder(undefined);
    mindmap.removeBranch(branch);
    mindmap.addBranch(branch);
  });
  const root = AjaxUtils.parseXML(serialize(mindmap)).documentElement;
  const write = (element: Element) =>
    new XMLSerializer().serializeToString(element).replace(' position="0,0"', '');
  const topics = Array.from(root.getElementsByTagName('topic')).map((topic) => {
    const own = topic.cloneNode(true) as Element;
    Array.from(own.children)
      .filter((child) => child.tagName === 'topic')
      .forEach((child) => child.remove());
    const parent = topic.parentElement?.getAttribute('id');
    return `${parent ? `in ${parent}: ` : ''}${write(own)}`;
  });
  const relationships = Array.from(root.getElementsByTagName('relationship')).map(write).sort();
  const notes = Array.from(root.getElementsByTagName('sticky')).map(write);
  const map = root.cloneNode(false) as Element;
  return [write(map), ...topics, ...relationships, ...notes];
};

const shownMap = ({ designer }: Harness) => {
  const edited = designer.getEditedMap();
  if (!edited) {
    throw new Error('Nobody edits this map');
  }
  return edited.getShown();
};

const pairOf = (relationship: Relationship): string =>
  `${relationship.getModel().getFromNode()}-${relationship.getModel().getToNode()}`;

/** What is selected: the topics by id, and the relationships by the topics they join. */
export const selectionOf = ({ designer }: Harness): string => {
  const model = designer.getModel();
  const topics = model
    .filterSelectedTopics()
    .map((topic) => topic.getId())
    .sort((a, b) => a - b);
  const notes = model.filterSelectedStickyNotes().map((note) => `note-${note.getId()}`);
  return [...topics, ...model.filterSelectedRelationships().map(pairOf).sort(), ...notes].join(' ');
};

const hasShrinkButton = (topic: Topic): boolean => {
  const button = topic.getShrinkConnector() as unknown as
    { _ellipse: { isVisible: () => boolean } } | undefined;
  return button?._ellipse.isVisible() ?? false;
};

/** What a person sees of the map. */
const drawnTopic = (topic: Topic) => {
  const variant = topic.getThemeVariant();
  const size = topic.getSize();
  return {
    parent: topic.getParent()?.getId(),
    line: topic.getOutgoingConnectedTopic()?.getId(),
    children: topic.getChildrenInReadingOrder().map((child) => child.getId()),
    order: topic.getParent() ? topic.getOrder() : undefined,
    text: topic.getText(),
    width: Math.round(size.width),
    height: Math.round(size.height),
    isVisible: topic.isVisible(),
    isCollapsed: topic.areChildrenShrunken() && topic.getChildren().length > 0,
    hasButton: hasShrinkButton(topic),
    shape: topic.getShapeType(),
    background: topic.getBackgroundColor(variant),
    border: [topic.getBorderColor(variant), topic.getBorderStyle()],
    font: [
      topic.getFontFamily(),
      topic.getFontSize(),
      topic.getFontStyle(),
      topic.getFontWeight(),
      topic.getFontColor(variant),
    ],
    connection: [topic.getConnectionStyle(), topic.getConnectionColor(variant)],
    orientation: topic.getOrientation(),
    textWidth: topic.getModel().getTextWidth(),
    image: [topic.getImageEmojiChar(), topic.getImageGalleryIconName()],
    features: topic
      .getModel()
      .getFeatures()
      .map((feature) => [feature.getType(), feature.getAttributes()]),
    progress: topic.getShownTaskProgress(),
  };
};

/** The notes go over the topics, whatever was drawn last. */
const isStickyNoteUnderATopic = (designer: Harness['designer']): boolean => {
  const { DOCUMENT_POSITION_FOLLOWING } = Node;
  const model = designer.getModel();
  return model.getStickyNotes().some((note) =>
    model.getTopics().some((topic) => {
      const order = note.getNode().compareDocumentPosition(topic.get2DElement().getNode());
      return (order & DOCUMENT_POSITION_FOLLOWING) !== 0;
    }),
  );
};

export const drawnOn = ({ designer }: Harness) => ({
  topics: Object.fromEntries(
    designer
      .getModel()
      .getTopics()
      .map((topic) => [topic.getId(), drawnTopic(topic)]),
  ),
  relationships: designer
    .getModel()
    .getRelationships()
    .map((relationship) => [
      relationshipKey(relationship.getModel()),
      relationship.getSourceTopic().getId(),
      relationship.getTargetTopic().getId(),
      relationship.isVisible(),
    ])
    .sort(),
  // In the order they are stacked.
  stickyNotes: designer
    .getModel()
    .getStickyNotes()
    .map((note) => [note.getId(), note.getTextShape().getText(), note.getColor(), note.getBox()]),
  isStickyNoteUnderATopic: isStickyNoteUnderATopic(designer),
  layout: designer.getMindmap().getLayout(),
  theme: designer.getMindmap().getTheme(),
  canvasStyle: designer.getMindmap().getCanvasStyle(),
});

/** The canvas has the map that is edited, and that one is as it would be loaded once saved. */
export const expectSameMap = (map: Harness): void => {
  const { designer } = map;
  const shown = shownMap(map);
  const saved = serialize(shown);
  expect(
    describeChange(shown, designer.getMindmap(), {
      type: 'redo',
      everyTopic: 'all',
      relationships: true,
    }),
  ).toBeUndefined();
  expect(savedAs(map.save())).toEqual(savedAs(saved));
  expect(serialize(parse(saved))).toEqual(saved);
};

/** The canvas is as if the map that is edited had just been drawn on it. */
export const expectDrawn = async (map: Harness): Promise<void> => {
  const { designer } = map;
  const container = document.body.appendChild(document.createElement('div'));
  const fresh = await buildDesigner(serialize(shownMap(map)), container);
  expect(drawnOn(map)).toEqual(drawnOn(fresh));
  designer
    .getModel()
    .getTopics()
    .forEach((topic) => {
      const { x, y } = topic.getPosition();
      const drawn = fresh.topic(topic.getId()).getPosition();
      expect(Math.hypot(x - drawn.x, y - drawn.y)).toBeLessThan(ROUNDING);
    });
  fresh.designer.dispose();
  container.remove();
  // The new one had taken its place.
  ActionDispatcher.setInstance(designer.getActionDispatcher());
};

/** Both: the map that is edited, the saved one and what a person sees are the same. */
export const expectInStep = async (map: Harness): Promise<void> => {
  expectSameMap(map);
  await expectDrawn(map);
};

export const editedXml = (map: Harness): string[] => savedAs(serialize(shownMap(map)));

/** What a step changes of the saved map, and what is selected after it, its undo and its redo. */
export type Outcome = string[];

const difference = (from: string[], other: string[]): string[] => {
  const left = [...other];
  return from.filter((line) => {
    const index = left.indexOf(line);
    if (index !== -1) {
      left.splice(index, 1);
    }
    return index === -1;
  });
};

/**
 * Runs something that is one step of the undo, and takes it back and forth twice, checking the map
 * each time.
 */
export const checkStep = async (map: Harness, run: () => void): Promise<Outcome> => {
  const { designer } = map;
  const sent: RemoteAction[] = [];
  const events: number[] = [];
  const listen = ({ action }: { action: RemoteAction }) => {
    sent.push(action);
  };
  const count = ({ undoSteps }: { undoSteps: number }) => {
    events.push(undoSteps);
  };
  await expectInStep(map);
  const before = editedXml(map);
  designer.addEvent('actionDone', listen);
  designer.addEvent('modelUpdate', count);
  try {
    run();
    await expectInStep(map);
    const after = editedXml(map);
    const selected = selectionOf(map);
    const [steps] = events;
    // One change, told once: that is what the others and the API get.
    expect(events).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(after).not.toEqual(before);

    const back = async () => {
      designer.undo();
      await expectInStep(map);
      expect(editedXml(map)).toEqual(before);
      return selectionOf(map);
    };
    const forth = async () => {
      designer.redo();
      await expectInStep(map);
      expect(editedXml(map)).toEqual(after);
      return selectionOf(map);
    };
    const afterUndo = await back();
    const afterRedo = await forth();
    // Again, as each one leaves the way back of the other.
    designer.undo();
    expectSameMap(map);
    expect(editedXml(map)).toEqual(before);
    designer.redo();
    expectSameMap(map);
    expect(editedXml(map)).toEqual(after);
    expect(events).toEqual([steps, steps! - 1, steps, steps! - 1, steps]);
    expect(sent.map(({ type }) => type).slice(1)).toEqual(['undo', 'redo', 'undo', 'redo']);
    return [
      ...difference(before, after).map((line) => `- ${line}`),
      ...difference(after, before).map((line) => `+ ${line}`),
      `selected: ${selected}`,
      `selected once undone: ${afterUndo}`,
      `selected once redone: ${afterRedo}`,
    ];
  } finally {
    designer.removeEvent('actionDone', listen);
    designer.removeEvent('modelUpdate', count);
  }
};

/** What each command is tried with. */
export type CommandCases = Record<
  keyof ActionDispatcherCommands,
  Record<string, (map: Harness) => void>
>;
