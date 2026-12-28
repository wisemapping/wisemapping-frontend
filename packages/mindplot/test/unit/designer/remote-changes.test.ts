/*
 *    Copyright [2007-2025] [wisemapping]
 *
 *   Licensed under WiseMapping Public License, Version 1.0 (the "License").
 *   It is basically the Apache License, Version 2.0 (the "License") plus the
 *   "powered by wisemapping" text requirement on every single page;
 *   you may not use this file except in compliance with the License.
 *   You may obtain a copy of the license at
 *
 *       https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md
 *
 *   Unless required by applicable law or agreed to in writing, software
 *   distributed under the License is distributed on an "AS IS" BASIS,
 *   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *   See the License for the specific language governing permissions and
 *   limitations under the License.
 */
/*
 * A map updated to the version somebody else saved must be the map a fresh load of that version
 * gives, and keep the shapes of the topics that did not change.
 */
import fs from 'fs';
import path from 'path';
import type Designer from '../../../src/components/Designer';
import type Topic from '../../../src/components/Topic';
import type Mindmap from '../../../src/components/model/Mindmap';
import { mapUrlOf } from '../../../src/components/model/mapLink';
import PersistenceManager from '../../../src/components/PersistenceManager';
import AjaxUtils from '../../../src/components/util/AjaxUtils';
import { buildDesigner, SAMPLE_MAP, type Harness } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

const parse = (xml: string): Mindmap =>
  PersistenceManager.loadFromDom('sample', AjaxUtils.parseXML(xml));

const update = (viewer: Harness, xml: string) => viewer.designer.applyRemoteChanges(parse(xml));

const newContainer = () => document.body.appendChild(document.createElement('div'));
const load = (xml: string, mode: 'edition-owner' | 'edition-viewer') =>
  buildDesigner(xml, newContainer(), mode);

/** What each topic shows, as far as jsdom can tell. */
const shown = (designer: Designer) =>
  designer
    .getModel()
    .getTopics()
    .map((topic: Topic) => ({
      id: topic.getId(),
      parent: topic.getParent()?.getId(),
      children: topic
        .getChildren()
        .map((child) => child.getId())
        .sort((a, b) => a - b),
      size: topic.getSize(),
      visible: topic.isVisible(),
      text: topic.getText(),
      shape: topic.getInnerShape().getShapeType(),
      line: topic.getOutgoingLine()?.getLineType(),
      relationships: topic.getRelationships().length,
      progress: topic.getShownTaskProgress(),
    }))
    .sort((a, b) => a.id - b.id);

/**
 * Positions are saved as whole pixels, and a layout does not move a topic by less than one: the
 * same map is laid out a pixel or so apart from exact positions and from saved ones.
 */
const POSITION_TOLERANCE = 2;

/** The saved map without its positions, and its relationships in any order: it means nothing. */
const comparable = (xml: string) => {
  const relationships = xml.match(/<relationship[^>]*>/g) ?? [];
  const topics = xml.replace(/<relationship[^>]*>/g, '').replace(/ position="[^"]*"/g, '');
  return { topics, relationships: relationships.sort() };
};

const expectSameAsLoad = async (viewer: Harness, xml: string) => {
  const fresh = await load(xml, 'edition-viewer');
  expect(comparable(viewer.save())).toEqual(comparable(fresh.save()));
  expect(shown(viewer.designer)).toEqual(shown(fresh.designer));

  const misplaced = fresh.designer
    .getModel()
    .getTopics()
    .map((topic) => ({
      id: topic.getId(),
      expected: topic.getPosition(),
      actual: viewer.topic(topic.getId()).getPosition(),
    }))
    .filter(
      ({ expected, actual }) =>
        Math.abs(expected.x - actual.x) > POSITION_TOLERANCE ||
        Math.abs(expected.y - actual.y) > POSITION_TOLERANCE,
    );
  expect(misplaced).toEqual([]);
  fresh.designer.dispose();
};

/** Edits a map as a person would, and gives the version it saves. */
const edited = async (xml: string, edit: (editor: Harness) => void): Promise<string> => {
  const editor = await load(xml, 'edition-owner');
  edit(editor);
  editor.designer.getLayoutEventBus().fireEvent('forceLayout');
  const result = editor.save();
  editor.designer.dispose();
  return result;
};

const actions = (editor: Harness) => editor.designer.getActionDispatcher();

/** Collects what the editor tells to whoever follows the map, as it goes through the network. */
const follow = (editor: Harness): unknown[] => {
  const sent: unknown[] = [];
  editor.designer.setActionsFollowed(true);
  editor.designer.addEvent('actionDone', ({ action }) =>
    sent.push(action && JSON.parse(JSON.stringify(action))),
  );
  return sent;
};

const EDITS: Record<string, (editor: Harness) => void> = {
  'the text of a topic': (e) => actions(e).changeTextToTopic([2], 'Renamed'),
  'a text cleared': (e) => actions(e).changeTextToTopic([2], ''),
  'the colours of a topic': (e) => {
    actions(e).changeBackgroundColorToTopic([1], '#ff0000');
    actions(e).changeBorderColorToTopic([1], '#00ff00');
    actions(e).changeFontColorToTopic([1], '#0000ff');
  },
  'the font of a topic': (e) => {
    actions(e).changeFontSizeToTopic([1], 20);
    actions(e).changeFontWeightToTopic([1]);
    actions(e).changeFontStyleToTopic([1]);
    actions(e).changeFontFamilyToTopic([1], 'Arial');
  },
  'the shape of a topic': (e) => actions(e).changeShapeTypeToTopic([1, 2], 'elipse'),
  'the lines of a branch': (e) => {
    actions(e).changeConnectionStyleToTopic([1], 0);
    actions(e).changeConnectionColorToTopic([1], '#123456');
  },
  'an emoji': (e) => actions(e).changeImageEmojiCharToTopic([1], '🎉'),
  'features added': (e) => {
    actions(e).addFeatureToTopic([1], 'eicon', { id: '🔥' });
    actions(e).addFeatureToTopic([1], 'note', { text: 'A note' });
    actions(e).addFeatureToTopic([3], 'link', { url: 'https://example.org' });
  },
  'a link that turns into one to a map': (e) => {
    const link = () => e.topic(3).getModel().findFeatureByType('link')[0]!;
    actions(e).addFeatureToTopic([3], 'link', { url: 'https://example.org' });
    actions(e).changeFeatureToTopic(3, link().getId(), { url: mapUrlOf(42) });
    expect(e.save()).toContain('url="42"');
  },
  'a link to a map that turns into another': (e) => {
    const link = () => e.topic(3).getModel().findFeatureByType('link')[0]!;
    actions(e).addFeatureToTopic([3], 'link', { url: mapUrlOf(42) });
    actions(e).changeFeatureToTopic(3, link().getId(), { url: 'https://example.org' });
    expect(e.save()).not.toContain('url="42"');
  },
  'a task of a subtopic': (e) => actions(e).changeTaskToTopic([2, 4], { progress: 100 }),
  'a topic added': (e) => {
    e.designer.addChildTopic(e.topic(1), 'New');
  },
  'a first child added': (e) => {
    e.designer.addChildTopic(e.topic(2), 'First');
  },
  'main topics added': (e) => {
    e.designer.addChildTopic(e.topic(0), 'Main 1');
    e.designer.addChildTopic(e.topic(0), 'Main 2');
    e.designer.addChildTopic(e.topic(0), 'Main 3');
  },
  'a branch deleted': (e) => actions(e).deleteEntities([1], []),
  'the topic of a relationship deleted': (e) => actions(e).deleteEntities([3], []),
  'a floating topic moved': (e) => actions(e).moveTopic(5, { x: -300, y: 500 }),
  'a floating topic connected': (e) => actions(e).dragTopic(5, { x: 300, y: 0 }, 0, e.topic(1)),
  'a branch moved to another parent': (e) =>
    actions(e).dragTopic(1, { x: -400, y: 0 }, 0, e.topic(3)),
  'a topic taken off its parent': (e) =>
    actions(e).dragTopic(2, { x: 600, y: 300 }, undefined, undefined),
  'a relationship added': (e) =>
    actions(e).addRelationship(e.designer.getMindmap().createRelationship(2, 4)),
  'a relationship removed': (e) => {
    const [relationship] = e.designer.getModel().getRelationships();
    actions(e).deleteEntities([], [relationship!.getId()]);
  },
  'a relationship changed': (e) =>
    actions(e).changeRelationshipColor(e.designer.getModel().getRelationships(), '#ff00ff'),
  'a branch collapsed': (e) => actions(e).shrinkBranch([1], true),
  'another theme': (e) => e.designer.changeTheme('prism'),
  'another layout': (e) => e.designer.changeLayout('tree'),
  'the list layout and a new topic': (e) => {
    e.designer.changeLayout('list');
    e.designer.addChildTopic(e.topic(0), 'New');
  },
  'another background': (e) =>
    e.designer.setCanvasStyle({
      backgroundColor: '#eeeeee',
      backgroundPattern: 'grid',
      backgroundGridSize: 30,
      backgroundGridColor: '#cccccc',
    }),
};

describe('Designer.applyRemoteChanges', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each(Object.entries(EDITS))('shows %s, and takes it back', async (_name, edit) => {
    // From a version the editor saved, as the ones that follow
    const before = await edited(SAMPLE_MAP, () => undefined);
    const after = await edited(before, edit);
    expect(after).not.toEqual(before);

    const viewer = await load(before, 'edition-viewer');
    await update(viewer, after);
    await expectSameAsLoad(viewer, after);

    await update(viewer, before);
    await expectSameAsLoad(viewer, before);
  });

  it('keeps the shapes of the topics that did not change', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    const elements = new Map(
      [0, 1, 2, 3, 4, 5].map((id) => [id, viewer.topic(id).get2DElement()] as const),
    );

    await update(
      viewer,
      await edited(SAMPLE_MAP, (e) => {
        actions(e).changeTextToTopic([1], 'Renamed');
        actions(e).deleteEntities([4], []);
        e.designer.addChildTopic(e.topic(0), 'New');
      }),
    );

    [0, 1, 2, 3, 5].forEach((id) => expect(viewer.topic(id).get2DElement()).toBe(elements.get(id)));
    expect(viewer.designer.getModel().findTopicById(4)).toBeUndefined();
  });

  it('draws nothing when nothing changed', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    const redraws = viewer.designer
      .getModel()
      .getTopics()
      .map((topic) => jest.spyOn(topic, 'redraw'));

    await update(viewer, viewer.save());

    redraws.forEach((redraw) => expect(redraw).not.toHaveBeenCalled());
  });

  it('keeps the view, and a branch the viewer collapsed', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    viewer.topic(1).setChildrenShrunken(true);
    viewer.designer.panBy(123, 45);
    const view = viewer.designer.captureView();

    await update(
      viewer,
      await edited(SAMPLE_MAP, (e) => {
        actions(e).changeTextToTopic([1], 'Renamed');
        e.designer.addChildTopic(e.topic(1), 'Hidden');
      }),
    );

    expect(viewer.topic(1).getText()).toBe('Renamed');
    expect(viewer.topic(1).areChildrenShrunken()).toBe(true);
    viewer
      .topic(1)
      .getChildren()
      .forEach((child) => expect(child.isVisible()).toBe(false));
    expect(viewer.designer.captureView()).toEqual(view);
  });

  it('keeps a branch the viewer expanded, until the editor collapses it again', async () => {
    const collapsed = await edited(SAMPLE_MAP, (e) => actions(e).shrinkBranch([1], true));
    const viewer = await load(collapsed, 'edition-viewer');
    viewer.topic(1).setChildrenShrunken(false);

    await update(
      viewer,
      await edited(collapsed, (e) => actions(e).changeTextToTopic([3], 'Renamed')),
    );
    expect(viewer.topic(1).areChildrenShrunken()).toBe(false);

    await update(viewer, SAMPLE_MAP);
    await update(viewer, collapsed);
    expect(viewer.topic(1).areChildrenShrunken()).toBe(true);
    expect(viewer.topic(2).isVisible()).toBe(false);
  });

  it('waits for the end of a presentation, and shows only the last version', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    const presentation = viewer.designer.startPresentation();
    const first = await edited(SAMPLE_MAP, (e) => actions(e).changeTextToTopic([1], 'First'));
    const last = await edited(SAMPLE_MAP, (e) => actions(e).changeTextToTopic([1], 'Last'));

    const updates = [update(viewer, first), update(viewer, last)];
    expect(viewer.topic(1).getText()).toBe('A');

    presentation.stop();
    await Promise.all(updates);
    expect(viewer.topic(1).getText()).toBe('Last');
  });

  it('tells the page that the map changed', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    const changed = jest.fn();
    viewer.designer.addEvent('modelUpdate', changed);
    await update(
      viewer,
      await edited(SAMPLE_MAP, (e) => actions(e).changeTextToTopic([1], 'Renamed')),
    );
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('rejects when there is no map to update, and ignores a disposed designer', async () => {
    const viewer = await load(SAMPLE_MAP, 'edition-viewer');
    jest.spyOn(viewer.designer, 'getMindmap').mockImplementation(() => {
      throw new Error('broken');
    });
    await expect(update(viewer, SAMPLE_MAP)).rejects.toThrow('broken');

    viewer.designer.dispose();
    await expect(update(viewer, SAMPLE_MAP)).resolves.toBeUndefined();
  });
});

describe('Designer.applyRemoteActions', () => {
  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  /** An editor, and somebody who follows them, on the same saved version. */
  const pair = async (xml = SAMPLE_MAP) => {
    const editor = await load(await edited(xml, () => undefined), 'edition-owner');
    const viewer = await load(editor.save(), 'edition-viewer');
    return { editor, viewer, sent: follow(editor) };
  };

  it.each(Object.entries(EDITS).filter(([name]) => name !== 'features added'))(
    'shows %s',
    async (_name, edit) => {
      const { editor, viewer, sent } = await pair();
      edit(editor);
      expect(sent.length).toBeGreaterThan(0);
      for (const action of sent) {
        expect(action).toBeDefined();
        await viewer.designer.applyRemoteActions([action]);
      }
      await expectSameAsLoad(viewer, editor.save());
    },
  );

  it('shows a feature added, changed and removed, next to a note that is not sent', async () => {
    const { editor, viewer, sent } = await pair(
      SAMPLE_MAP.replace(
        'order="0">',
        'order="0"><eicon id="🔥"/><note><![CDATA[Secret]]></note><eicon id="⭐"/>',
      ),
    );
    const link = () => editor.topic(1).getModel().findFeatureByType('link')[0]!.getId();
    actions(editor).addFeatureToTopic([1, 3], 'link', { url: 'https://example.org' });
    actions(editor).changeFeatureToTopic(1, link(), { url: 'https://example.com' });
    actions(editor).removeFeatureFromTopic(1, editor.topic(1).getModel().getFeatures()[0]!.getId());
    actions(editor).changeTextToTopic([1], 'Renamed\non two lines');

    expect(JSON.stringify(sent)).not.toContain('Secret');
    for (const action of sent) {
      await viewer.designer.applyRemoteActions([action]);
    }
    await expectSameAsLoad(viewer, editor.save());
    expect(viewer.save()).toContain('Secret');
  });

  it('leaves notes, undo and redo to the save, and tells nothing when nobody follows', async () => {
    const { editor, sent } = await pair();
    actions(editor).addFeatureToTopic([1], 'note', { text: 'A note' });
    const note = editor.topic(1).getModel().findFeatureByType('note')[0]!;
    actions(editor).changeFeatureToTopic(1, note.getId(), { text: 'Another' });
    actions(editor).removeFeatureFromTopic(1, note.getId());
    editor.designer.undo();
    editor.designer.redo();
    editor.designer.setActionsFollowed(false);
    actions(editor).changeTextToTopic([1], 'Renamed');
    expect(sent).toEqual(Array(6).fill(undefined));
  });

  it('keeps the selection, the view and what the viewer collapsed, and is not an edit', async () => {
    const { editor, viewer, sent } = await pair();
    viewer.topic(1).setChildrenShrunken(true);
    viewer.topic(3).setOnFocus(true);
    viewer.designer.panBy(123, 45);
    const view = viewer.designer.captureView();
    const kept = viewer.topic(3).get2DElement();
    const selected = () =>
      viewer.designer
        .getModel()
        .filterSelectedTopics()
        .map((topic) => topic.getId());
    const before = selected();
    expect(before).toContain(3);

    editor.designer.addChildTopic(editor.topic(1), 'Hidden');
    await viewer.designer.applyRemoteActions([sent[0]]);

    expect(viewer.topic(1).areChildrenShrunken()).toBe(true);
    expect(viewer.topic(1).getChildren()).toHaveLength(2);
    expect(selected()).toEqual(before);
    expect(viewer.topic(3).get2DElement()).toBe(kept);
    expect(viewer.designer.captureView()).toEqual(view);
  });

  it('refuses an action when one was missed, and the saved version puts it right', async () => {
    const { editor, viewer, sent } = await pair();
    editor.designer.addChildTopic(editor.topic(1), 'Missed');
    const added = Math.max(...editor.designer.getMindmap().getNodeIds());
    actions(editor).changeTextToTopic([added], 'Renamed');
    editor.designer.addChildTopic(editor.topic(1), 'Another');
    const before = viewer.save();

    await expect(viewer.designer.applyRemoteActions([sent[1]])).rejects.toThrow('not there');
    await expect(viewer.designer.applyRemoteActions([sent[2]])).rejects.toThrow('not there');
    expect(viewer.save()).toEqual(before);

    await viewer.designer.applyRemoteActions([sent[0]]);
    await expect(viewer.designer.applyRemoteActions([sent[0]])).rejects.toThrow('already there');
    await update(viewer, editor.save());
    await expectSameAsLoad(viewer, editor.save());
  });

  it.each([
    undefined,
    'text',
    {},
    { name: 'changeTextToTopic' },
    { part: '<map version="tango"/>', changed: ['1'] },
  ])('refuses what is not an action: %p', async (action) => {
    const { viewer } = await pair();
    await expect(viewer.designer.applyRemoteActions([action])).rejects.toThrow('is not an action');
  });

  it('checks what an action brings as when a map is loaded', async () => {
    const { editor, viewer, sent } = await pair();
    actions(editor).addFeatureToTopic([1], 'link', { url: 'https://example.org' });
    const action = JSON.stringify(sent[0]).replace('https://example.org', 'javascript:alert(1)');
    await viewer.designer.applyRemoteActions([JSON.parse(action)]).catch(() => undefined);
    const fresh = await load(
      editor.save().replace('https://example.org', 'javascript:alert(1)'),
      'edition-viewer',
    );
    const urls = (map: Harness) =>
      map
        .topic(1)
        .getModel()
        .findFeatureByType('link')
        .map((link) => link.getUrl());
    expect(urls(viewer)).toEqual(urls(fresh));
  });

  describe('the text being typed', () => {
    it('shows it without changing the map, and takes it off when it is given up', async () => {
      const { viewer } = await pair();
      const { designer } = viewer;
      designer.showTyping({ topicId: 1, text: 'Dra' });
      designer.showTyping({ topicId: 1, text: 'Draft' });
      expect(viewer.topic(1).getText()).toBe('Draft');

      designer.showTyping({ topicId: 3, text: '' });
      expect(viewer.topic(1).getText()).toBe('A');
      designer.showTyping(undefined);
      expect(viewer.topic(3).getText()).toBe('B');
    });

    it('stays over the changes and saves that come meanwhile, and gives way to the text', async () => {
      const { editor, viewer, sent } = await pair();
      const { designer } = viewer;
      designer.showTyping({ topicId: 1, text: 'Draft' });
      actions(editor).changeBackgroundColorToTopic([1], '#ff0000');
      await designer.applyRemoteActions(sent.splice(0));
      await update(viewer, editor.save());
      expect(viewer.topic(1).getText()).toBe('Draft');

      actions(editor).changeTextToTopic([1], 'Final');
      await designer.applyRemoteActions(sent.splice(0));
      designer.showTyping(undefined);
      await expectSameAsLoad(viewer, editor.save());
    });

    it('shows the text of a topic that comes later, and forgets one that goes', async () => {
      const { editor, viewer, sent } = await pair();
      const { designer } = viewer;
      editor.designer.addChildTopic(editor.topic(1), '');
      const added = Math.max(...editor.designer.getMindmap().getNodeIds());
      designer.showTyping({ topicId: added, text: 'New' });
      await designer.applyRemoteActions(sent.splice(0));
      expect(viewer.topic(added).getText()).toBe('New');

      actions(editor).deleteEntities([added], []);
      await designer.applyRemoteActions(sent.splice(0));
      designer.showTyping(undefined);
      await expectSameAsLoad(viewer, editor.save());
    });

    it('is told by the editor as it is typed, and its end after the change', async () => {
      const { editor, sent } = await pair();
      const told: unknown[] = [];
      editor.designer.addEvent('textEdit', ({ typing }) => told.push([typing?.text, sent.length]));
      const type = (text: string) => {
        const area = document.querySelector('textarea')!;
        area.value = text;
        area.dispatchEvent(new Event('input'));
        return area;
      };
      const press = (area: HTMLTextAreaElement, code: string) =>
        area.dispatchEvent(new KeyboardEvent('keydown', { code }));

      editor.topic(1).showTextEditor('');
      press(type('Dr'), 'Escape');
      editor.topic(1).showTextEditor('');
      press(type('Draft'), 'Enter');
      expect(told).toEqual([
        ['A', 0],
        ['Dr', 0],
        [undefined, 0],
        ['A', 0],
        ['Draft', 0],
        [undefined, 1],
      ]);
    });
  });

  it('waits for the end of a presentation, with all that was done meanwhile', async () => {
    const { editor, viewer, sent } = await pair();
    const presentation = viewer.designer.startPresentation();
    actions(editor).changeTextToTopic([1], 'First');
    actions(editor).changeTextToTopic([2], 'Second');
    const shown = sent.map((action) => viewer.designer.applyRemoteActions([action]));
    expect(viewer.topic(1).getText()).toBe('A');

    presentation.stop();
    await Promise.all(shown);
    expect(viewer.topic(1).getText()).toBe('First');
    expect(viewer.topic(2).getText()).toBe('Second');
  });
});

// The same numbers each time: a failure can be repeated.
const randomFrom = (seed: number) => {
  let state = seed;
  return (max: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * max);
  };
};

const randomEdit = (editor: Harness, random: (max: number) => number): void => {
  const { designer } = editor;
  const topics = designer.getModel().getTopics();
  const any = () => topics[random(topics.length)]!;
  const topic = any();
  const id = topic.getId();
  switch (random(11)) {
    case 0:
      actions(editor).changeTextToTopic([id], `Text ${random(1000)}`);
      break;
    case 1:
    case 2:
      designer.addChildTopic(topic, `New ${random(1000)}`);
      break;
    case 3:
      if (!topic.isCentralTopic()) {
        actions(editor).deleteEntities([id], []);
      }
      break;
    case 4: {
      const parent = any();
      if (!topic.isCentralTopic() && !topic.getModel().isChildNode(parent.getModel())) {
        const count = parent.getChildren().filter((child) => child !== topic).length;
        const order = parent.isCentralTopic() ? random(2) : random(count + 1);
        actions(editor).dragTopic(id, { x: random(500), y: random(500) }, order, parent);
      }
      break;
    }
    case 5:
      actions(editor).changeBackgroundColorToTopic([id], '#abcdef');
      break;
    case 6:
      if (!topic.isCentralTopic()) {
        actions(editor).shrinkBranch([id], !topic.areChildrenShrunken());
      }
      break;
    case 7: {
      const other = any();
      if (other !== topic) {
        const model = designer.getMindmap().createRelationship(id, other.getId());
        actions(editor).addRelationship(model);
      }
      break;
    }
    case 8:
      designer.changeLayout((['mindmap', 'tree', 'list'] as const)[random(3)]!);
      break;
    case 9:
      designer.changeTheme((['classic', 'prism', 'ocean'] as const)[random(3)]!);
      break;
    default:
      actions(editor).addFeatureToTopic([id], 'eicon', { id: '⭐' });
  }
};

describe('Designer.applyRemoteChanges, on the sample maps', () => {
  const samples = path.join(__dirname, '../export/input');
  const maps = fs.readdirSync(samples).filter((name) => name.endsWith('.wxml'));

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it.each(maps)(
    'follows an editor through %s',
    async (name) => {
      const xml = fs.readFileSync(path.join(samples, name), 'utf-8');
      const editor = await load(xml, 'edition-owner');
      const viewer = await load(editor.save(), 'edition-viewer');
      const live = await load(editor.save(), 'edition-viewer');
      const sent = follow(editor);
      const random = randomFrom(name.length);

      for (let save = 0; save < 6; save += 1) {
        for (let i = 0; i < 5; i += 1) {
          randomEdit(editor, random);
        }
        const saved = editor.save();
        await update(viewer, saved);
        await expectSameAsLoad(viewer, saved);

        // Whoever got each change as it was done has the same map, before it was saved.
        for (const action of sent.splice(0)) {
          expect(action).toBeDefined();
          await live.designer.applyRemoteActions([action]);
        }
        await expectSameAsLoad(live, saved);
        await update(live, saved);
      }
    },
    60000,
  );
});
