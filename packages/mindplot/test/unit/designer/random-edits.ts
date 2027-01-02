/* Changes of any kind on a map, chosen at random. */
import type { CanvasStyleType } from '../../../src/components/model/CanvasStyleType';
import { mapUrlOf } from '../../../src/components/model/mapLink';
import StickyNoteModel from '../../../src/components/model/StickyNoteModel';
import type { Harness } from '../commands/designer-harness';

// The same numbers each time: a failure can be repeated.
export const randomFrom = (seed: number) => {
  let state = seed;
  return (max: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * max);
  };
};

export const randomEdit = (editor: Harness, random: (max: number) => number): void => {
  const { designer } = editor;
  const actions = designer.getActionDispatcher();
  const topics = designer.getModel().getTopics();
  const any = () => topics[random(topics.length)]!;
  const topic = any();
  const id = topic.getId();
  switch (random(28)) {
    case 0:
      actions.changeTextToTopic([id], `Text ${random(1000)}`);
      break;
    case 1:
    case 2:
      designer.addChildTopic(topic, `New ${random(1000)}`);
      break;
    case 3:
      if (!topic.isCentralTopic()) {
        actions.deleteEntities([id], []);
      }
      break;
    case 4: {
      const parent = any();
      if (!topic.isCentralTopic() && !topic.getModel().isChildNode(parent.getModel())) {
        const count = parent.getChildren().filter((child) => child !== topic).length;
        const order = parent.isCentralTopic() ? random(2) : random(count + 1);
        editor.designer
          .getActionDispatcher()
          .dragTopic(id, { x: random(500), y: random(500) }, order, parent);
      }
      break;
    }
    case 5:
      actions.changeBackgroundColorToTopic([id], '#abcdef');
      break;
    case 6:
      if (!topic.isCentralTopic()) {
        actions.shrinkBranch([id], !topic.areChildrenShrunken());
      }
      break;
    case 7: {
      const other = any();
      if (other !== topic) {
        const model = designer.getMindmap().createRelationship(id, other.getId());
        actions.addRelationship(model);
      }
      break;
    }
    case 8:
      designer.changeLayout(
        (['mindmap', 'tree', 'list', 'timeline', 'fishbone'] as const)[random(5)]!,
      );
      break;
    case 9:
      designer.changeTheme((['classic', 'prism', 'ocean'] as const)[random(5)]!);
      break;
    case 10:
    case 11: {
      const note = topic.getModel().findFeatureByType('note')[0];
      if (!note) {
        actions.addFeatureToTopic([id], 'note', { text: `<b>Note</b> ${random(9)} ]]> & more` });
      } else if (random(2) === 0) {
        actions.changeFeatureToTopic(id, note.getId(), { text: `Changed\n${random(9)}` });
      } else {
        actions.removeFeatureFromTopic(id, note.getId());
      }
      break;
    }
    case 12: {
      const link = topic.getModel().findFeatureByType('link')[0];
      const n = random(9);
      // Another page, or a map of this server: by its hash, or by the number it had before.
      const url =
        n < 5
          ? `https://example.org/?a=1&b=${n}`
          : mapUrlOf(n < 7 ? `${n}`.padStart(32, 'c0ffee') : `${n}`);
      if (link) {
        actions.changeFeatureToTopic(id, link.getId(), { url });
      } else {
        actions.addFeatureToTopic([id], 'link', { url });
      }
      break;
    }
    case 13: {
      const icon = topic.getModel().findFeatureByType('eicon')[0];
      if (icon) {
        actions.removeFeatureFromTopic(id, icon.getId());
      }
      break;
    }
    case 14:
      actions.changeTaskToTopic(
        [...new Set([id, any().getId()])],
        random(3) === 0 ? undefined : { progress: random(5) * 25, priority: 1 + random(9) },
      );
      break;
    case 15:
      actions.changeFontWeightToTopic([id]);
      actions.changeFontStyleToTopic([id]);
      break;
    case 16:
      actions.changeFontSizeToTopic([id], 6 + random(20));
      actions.changeFontFamilyToTopic([id], random(2) ? 'Arial' : undefined);
      break;
    case 17:
      actions.changeFontColorToTopic([id], random(3) ? '#112233' : undefined);
      actions.changeBorderColorToTopic([id], '#445566');
      actions.changeBorderStyleToTopic([id], 'dashed');
      // By its id, not at random: the other changes stay the ones they were.
      actions.changeTextWidthToTopic([id], id % 3 === 0 ? undefined : 60.4 + id * 10);
      actions.changeBoundaryToTopic(
        [id],
        (
          [
            { style: 'dotted' },
            { color: '#99aabb' },
            { color: undefined },
            { text: `Group <${random(9)}> & "more"` },
            { text: undefined },
            undefined,
          ] as const
        )[random(6)],
      );
      break;
    case 18:
      actions.changeShapeTypeToTopic(
        [id],
        (['elipse', 'rectangle', 'none', undefined] as const)[random(4)],
      );
      break;
    case 19:
      actions.changeConnectionStyleToTopic([id], ([0, 1, 2, undefined] as const)[random(4)]);
      actions.changeConnectionColorToTopic([id], random(2) ? '#778899' : undefined);
      break;
    case 20:
      actions.changeImageEmojiCharToTopic([id], random(2) ? '🎉' : undefined);
      break;
    case 21:
      if (!topic.isCentralTopic() && !topic.getParent()) {
        actions.moveTopic(id, { x: random(900) - 450, y: random(900) - 450 });
      } else if (!topic.isCentralTopic() && random(3) === 0) {
        actions.dragTopic(id, { x: random(900), y: random(900) }, undefined, undefined);
      }
      break;
    case 22: {
      const relationships = designer.getModel().getRelationships();
      const relationship = relationships[random(relationships.length)];
      if (relationship) {
        const changes = [
          () => actions.changeRelationshipColor([relationship], '#abc123'),
          () => actions.changeRelationshipStrokeStyle([relationship], 'solid'),
          () => actions.changeRelationshipEndArrow([relationship], random(2) === 0),
          () => actions.deleteEntities([], [relationship.getId()]),
          () =>
            actions.moveControlPoint(
              relationship.getModel(),
              { x: random(300), y: random(300) },
              random(2) as 0 | 1,
            ),
        ];
        changes[random(changes.length)]!();
      }
      break;
    }
    case 23: {
      const style: CanvasStyleType = {
        backgroundColor: '#eeeeee',
        backgroundPattern: random(2) ? 'grid' : 'dots',
        backgroundGridSize: 10 + random(30),
        backgroundGridColor: '#cccccc',
      };
      designer.setCanvasStyle(random(3) === 0 ? undefined : style);
      break;
    }
    case 24:
      actions.changeTextToTopic([id], `Two\nlines ]]> "quoted" <${random(9)}> & 'ñ'`);
      break;
    case 25:
      actions.changeTextToTopic([id], '');
      break;
    case 26:
      designer.setTasksToCentral(!designer.isTasksToCentral());
      break;
    default:
      actions.addFeatureToTopic([id], 'eicon', { id: '⭐' });
  }
};

/** The same on its sticky notes. Apart, for the changes of the topics to be the same with or without. */
export const randomStickyNoteEdit = (
  { designer }: Harness,
  random: (max: number) => number,
): void => {
  const actions = designer.getActionDispatcher();
  const notes = designer.getMindmap().getStickyNotes();
  const noteId = notes[random(notes.length)]?.getId();
  if (noteId === undefined || random(3) === 0) {
    const model = new StickyNoteModel({ x: random(900) - 450, y: random(900) - 450 });
    model.setText(random(4) ? `Sticky ${random(1000)}` : undefined);
    model.setColor(random(2) ? '#a7f3d0' : undefined);
    actions.addStickyNote(model);
    return;
  }
  const changes = [
    () => actions.moveStickyNote(noteId, { x: random(900) - 450, y: random(900) - 450.5 }),
    () => actions.changeTextToStickyNote(noteId, `Two\nlines ]]> <${random(99)}> & "ñ"`),
    () => actions.changeTextToStickyNote(noteId, random(3) ? `One ${random(99)}` : ' '),
    () => actions.changeColorToStickyNote([noteId], random(3) ? '#fbcfe8' : undefined),
    () => actions.deleteEntities([], [], [noteId]),
  ];
  changes[random(changes.length)]!();
};
