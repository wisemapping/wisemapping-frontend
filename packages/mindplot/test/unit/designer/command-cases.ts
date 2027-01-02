/*
 * Every command of the ActionDispatcher with what it is tried with, on `everythingMap`. One that is
 * missing does not compile.
 */
import StickyNoteModel from '../../../src/components/model/StickyNoteModel';
import type { CanvasStyleType } from '../../../src/components/model/CanvasStyleType';
import type NodeModel from '../../../src/components/model/NodeModel';
import { StrokeStyle } from '../../../src/components/model/RelationshipModel';
import type Relationship from '../../../src/components/Relationship';
import { PivotType } from '../../../src/components/RelationshipControlPoints';
import type { Harness } from '../commands/designer-harness';
import type { CommandCases } from './command-invariants';

/** A main topic, one of its children, one of the other side, a floating one and one not shown. */
export const SEVERAL = [1, 2, 4, 5, 8];
const WITH_CENTRAL = [0, ...SEVERAL];

const actions = ({ designer }: Harness) => designer.getActionDispatcher();

const topicModel = (
  { designer }: Harness,
  id: number,
  text: string,
  order?: number,
  children: NodeModel[] = [],
): NodeModel => {
  const result = designer.getMindmap().createNode('MainTopic', id);
  result.setText(text);
  result.setPosition(120, 130);
  result.setOrder(order);
  children.forEach((child) => result.append(child));
  return result;
};

/** The one between those topics. */
export const relationship = ({ designer }: Harness, from: number, to: number): Relationship => {
  const result = designer
    .getModel()
    .getRelationships()
    .find(
      (other) => other.getModel().getFromNode() === from && other.getModel().getToNode() === to,
    );
  if (!result) {
    throw new Error(`There is no relationship from ${from} to ${to}`);
  }
  return result;
};

const bothRelationships = (map: Harness) => [relationship(map, 3, 5), relationship(map, 2, 4)];

const feature = ({ topic }: Harness, id: number, type: 'note' | 'link' | 'eicon' | 'task') =>
  topic(id).getModel().findFeatureByType(type)[0]!.getId();

const GRID: CanvasStyleType = {
  backgroundColor: '#eeeeee',
  backgroundPattern: 'grid',
  backgroundGridSize: 25,
  backgroundGridColor: '#cccccc',
};

export const CASES: CommandCases = {
  addRelationship: {
    'between shown topics': (map) =>
      actions(map).addRelationship(map.designer.getMindmap().createRelationship(6, 10)),
    'from a floating topic, with a style': (map) => {
      const model = map.designer.getMindmap().createRelationship(5, 1);
      model.setStrokeColor('#123456');
      model.setStrokeStyle(StrokeStyle.DOTTED);
      model.setStartArrow(true);
      actions(map).addRelationship(model);
    },
  },
  addTopics: {
    'a child of the central topic': (map) =>
      actions(map).addTopics([topicModel(map, 100, 'New', 4)], [0]),
    'between two': (map) => actions(map).addTopics([topicModel(map, 100, 'New', 1)], [1]),
    'several, under several': (map) =>
      actions(map).addTopics(
        [
          topicModel(map, 100, 'In A', 0),
          topicModel(map, 101, 'In D', 0),
          topicModel(map, 102, 'In F1', 0),
          topicModel(map, 103, 'In A too', 3),
        ],
        [1, 10, 11, 1],
      ),
    'a branch': (map) => {
      const leaf = topicModel(map, 102, 'Leaf', 0);
      leaf.setBackgroundColor('#00ff00');
      leaf.addFeature(leaf.createFeature('note', { text: 'Of the leaf' }));
      const branch = topicModel(map, 100, 'Branch', 0, [topicModel(map, 101, 'Middle', 0, [leaf])]);
      actions(map).addTopics([branch], [3]);
    },
    'under a collapsed topic': (map) =>
      actions(map).addTopics([topicModel(map, 100, 'New', 1)], [7]),
    'connected to nothing': (map) =>
      actions(map).addTopics([
        topicModel(map, 100, 'Free'),
        topicModel(map, 101, 'Free too', undefined, [topicModel(map, 102, 'Child', 0)]),
      ]),
  },
  deleteEntities: {
    'several branches, one inside another': (map) => actions(map).deleteEntities([1, 2, 4, 5], []),
    'a collapsed one, with a relationship from inside': (map) =>
      actions(map).deleteEntities([7], []),
    'topics and relationships': (map) =>
      actions(map).deleteEntities([10, 11], [relationship(map, 2, 4).getId()]),
    'one of each, and a sticky note': (map) =>
      actions(map).deleteEntities([4], [relationship(map, 3, 5).getId()], [1]),
    'only sticky notes': (map) => actions(map).deleteEntities([], [], [1, 2]),
    'only relationships': (map) =>
      actions(map).deleteEntities(
        [],
        bothRelationships(map).map((other) => other.getId()),
      ),
  },
  dragTopic: {
    'to another parent': (map) => actions(map).dragTopic(1, { x: -300, y: 60 }, 1, map.topic(3)),
    'to another place of the same one': (map) =>
      actions(map).dragTopic(6, { x: 300, y: -90 }, 0, map.topic(1)),
    'to the central topic': (map) => actions(map).dragTopic(4, { x: 200, y: 0 }, 0, map.topic(0)),
    'to nowhere': (map) => actions(map).dragTopic(1, { x: 320, y: 340 }, undefined, undefined),
    'a floating one': (map) => actions(map).dragTopic(5, { x: 350, y: 0 }, 2, map.topic(1)),
  },
  moveTopic: {
    'a floating one': (map) => actions(map).moveTopic(5, { x: -310, y: 420 }),
  },
  moveControlPoint: {
    'of the start': (map) =>
      actions(map).moveControlPoint(
        relationship(map, 3, 5).getModel(),
        { x: 30, y: 45 },
        PivotType.Start,
      ),
    'of the end': (map) =>
      actions(map).moveControlPoint(
        relationship(map, 2, 4).getModel(),
        { x: -30, y: 45 },
        PivotType.End,
      ),
  },
  changeFontFamilyToTopic: {
    'to one': (map) => actions(map).changeFontFamilyToTopic(WITH_CENTRAL, 'Arial'),
  },
  changeFontStyleToTopic: {
    'of some that have it': (map) => actions(map).changeFontStyleToTopic(WITH_CENTRAL),
  },
  changeFontColorToTopic: {
    'to one': (map) => actions(map).changeFontColorToTopic(WITH_CENTRAL, '#112233'),
  },
  changeFontSizeToTopic: {
    'to one': (map) => actions(map).changeFontSizeToTopic(WITH_CENTRAL, 15),
    'to a decimal one': (map) => actions(map).changeFontSizeToTopic(SEVERAL, 10.6),
  },
  changeFontWeightToTopic: {
    'of some that have it': (map) => actions(map).changeFontWeightToTopic(WITH_CENTRAL),
  },
  changeTextToTopic: {
    'to one line': (map) => actions(map).changeTextToTopic(WITH_CENTRAL, 'Same & <b>same</b>'),
    'to several': (map) => actions(map).changeTextToTopic(SEVERAL, 'One\ntwo ]]>\n"three"'),
    'to nothing': (map) => actions(map).changeTextToTopic(SEVERAL, ''),
    'to one with what is not saved': (map) =>
      actions(map).changeTextToTopic(SEVERAL, 'a\u0001b\r\nc\uFFFE\r'),
  },
  changeImageEmojiCharToTopic: {
    'to one': (map) => actions(map).changeImageEmojiCharToTopic(WITH_CENTRAL, '🚀'),
    'to none': (map) => actions(map).changeImageEmojiCharToTopic(SEVERAL, undefined),
  },
  changeImageGalleryIconNameToTopic: {
    'to one': (map) => actions(map).changeImageGalleryIconNameToTopic(WITH_CENTRAL, 'Home'),
  },
  changeBackgroundColorToTopic: {
    'to the one that one has': (map) =>
      actions(map).changeBackgroundColorToTopic(WITH_CENTRAL, '#ff0000'),
    'to that of the theme': (map) => actions(map).changeBackgroundColorToTopic(SEVERAL, undefined),
  },
  changeBorderColorToTopic: {
    'to one': (map) => actions(map).changeBorderColorToTopic(WITH_CENTRAL, '#445566'),
  },
  changeBorderStyleToTopic: {
    'to one': (map) => actions(map).changeBorderStyleToTopic(WITH_CENTRAL, 'dashed'),
  },
  changeTextWidthToTopic: {
    'to one': (map) => actions(map).changeTextWidthToTopic(WITH_CENTRAL, 120),
    'to one too narrow': (map) => actions(map).changeTextWidthToTopic(SEVERAL, 3),
    'to that of its text': (map) => actions(map).changeTextWidthToTopic(SEVERAL, undefined),
  },
  changeBoundaryToTopic: {
    'a new one': (map) => actions(map).changeBoundaryToTopic(SEVERAL, { style: 'dashed' }),
    'its colour': (map) => actions(map).changeBoundaryToTopic(SEVERAL, { color: '#99aabb' }),
    'to that of the branch': (map) =>
      actions(map).changeBoundaryToTopic(SEVERAL, { color: undefined }),
    'its text': (map) =>
      actions(map).changeBoundaryToTopic(SEVERAL, { text: ' Two\n lines \u0001 & "more" ' }),
    'to no text': (map) => actions(map).changeBoundaryToTopic(SEVERAL, { text: undefined }),
    'to none': (map) => actions(map).changeBoundaryToTopic(SEVERAL, undefined),
  },
  changeShapeTypeToTopic: {
    'to one': (map) => actions(map).changeShapeTypeToTopic(WITH_CENTRAL, 'elipse'),
    'to that of the theme': (map) => actions(map).changeShapeTypeToTopic(SEVERAL, undefined),
  },
  changeConnectionStyleToTopic: {
    'to one': (map) => actions(map).changeConnectionStyleToTopic(WITH_CENTRAL, 1),
  },
  changeConnectionColorToTopic: {
    'to one': (map) => actions(map).changeConnectionColorToTopic(WITH_CENTRAL, '#778899'),
  },
  changeRelationshipColor: {
    'of several': (map) => actions(map).changeRelationshipColor(bothRelationships(map), '#abc123'),
  },
  changeRelationshipStrokeStyle: {
    'of several': (map) =>
      actions(map).changeRelationshipStrokeStyle(bothRelationships(map), StrokeStyle.SOLID),
  },
  changeRelationshipEndArrow: {
    'of several': (map) => actions(map).changeRelationshipEndArrow(bothRelationships(map), true),
  },
  changeRelationshipStartArrow: {
    'of several': (map) => actions(map).changeRelationshipStartArrow(bothRelationships(map), true),
  },
  changeCanvasStyle: {
    'to a grid': (map) => actions(map).changeCanvasStyle(GRID),
    'to that of the theme': (map) => actions(map).changeCanvasStyle(undefined),
    'to one without a pattern': (map) =>
      actions(map).changeCanvasStyle({ ...GRID, backgroundPattern: undefined }),
  },
  changeTasksToCentral: {
    'to the central topic': (map) => actions(map).changeTasksToCentral(true),
  },
  changeTheme: {
    'to another': (map) => actions(map).changeTheme('ocean'),
  },
  changeLayout: {
    'to another': (map) => {
      const layout = map.designer.getMindmap().getLayout();
      actions(map).changeLayout(layout === 'tree' ? 'timeline' : 'tree');
    },
    'to the one of the sides': (map) => {
      const layout = map.designer.getMindmap().getLayout();
      actions(map).changeLayout(layout === 'mindmap' ? 'fishbone' : 'mindmap');
    },
  },
  shrinkBranch: {
    'of several, one inside another': (map) => actions(map).shrinkBranch([1, 3, 5, 8], true),
    'of one that was collapsed': (map) => actions(map).shrinkBranch([7], false),
  },
  addFeatureToTopic: {
    'an icon': (map) => actions(map).addFeatureToTopic(WITH_CENTRAL, 'eicon', { id: '⭐' }),
    'a note': (map) =>
      actions(map).addFeatureToTopic([0, 2, 4, 8], 'note', { text: '<b>Two</b>\nlines ]]>' }),
    'a note with what is not saved': (map) =>
      actions(map).addFeatureToTopic([2, 4], 'note', { text: 'a\u0001b\r\nc' }),
    'a link': (map) =>
      actions(map).addFeatureToTopic([1, 4, 5], 'link', { url: 'https://example.org/?a=1&b=2' }),
  },
  changeFeatureToTopic: {
    'the note': (map) =>
      actions(map).changeFeatureToTopic(1, feature(map, 1, 'note'), { text: 'Another' }),
    'the link': (map) =>
      actions(map).changeFeatureToTopic(2, feature(map, 2, 'link'), {
        url: 'https://example.org/other',
      }),
  },
  removeFeatureFromTopic: {
    'the note': (map) => actions(map).removeFeatureFromTopic(1, feature(map, 1, 'note')),
    'one of two': (map) => actions(map).removeFeatureFromTopic(2, feature(map, 2, 'link')),
  },
  changeTaskToTopic: {
    'the progress of several, parent and child': (map) =>
      actions(map).changeTaskToTopic([1, 2, 6, 4], { progress: 100 }),
    'the priority and the day': (map) =>
      actions(map).changeTaskToTopic([1, 6, 5], { priority: 2, dueDate: '2030-01-31' }),
    'to none': (map) => actions(map).changeTaskToTopic([6, 1], undefined),
  },
  addStickyNote: {
    'an empty one': (map) =>
      actions(map).addStickyNote(new StickyNoteModel({ x: 10.4, y: -20.6 }, 100)),
    'one with everything': (map) => {
      const note = new StickyNoteModel({ x: -300, y: 200 }, 100);
      note.setText('One\ntwo ]]>');
      note.setColor('#a7f3d0');
      actions(map).addStickyNote(note);
    },
  },
  moveStickyNote: {
    'to another place': (map) => actions(map).moveStickyNote(1, { x: 77.5, y: -0.2 }),
  },
  changeTextToStickyNote: {
    'to one line': (map) => actions(map).changeTextToStickyNote(2, 'Same & <b>same</b>'),
    'to several': (map) => actions(map).changeTextToStickyNote(1, 'One\ntwo ]]>\n"three"'),
    'to nothing': (map) => actions(map).changeTextToStickyNote(1, '  '),
    'to one with what is not saved': (map) =>
      actions(map).changeTextToStickyNote(1, 'a\u0001b\r\nc\uFFFE\r'),
  },
  changeColorToStickyNote: {
    'of several': (map) => actions(map).changeColorToStickyNote([1, 2], '#bfdbfe'),
    'to the usual one': (map) => actions(map).changeColorToStickyNote([2], undefined),
  },
};

export const EVERY_CASE = Object.entries(CASES).flatMap(([command, runs]) =>
  Object.entries(runs).map(([name, run]) => ({ command, name, run })),
);
