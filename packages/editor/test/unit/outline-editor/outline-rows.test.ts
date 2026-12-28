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

import type { Designer, Topic } from '@wisemapping/mindplot';

jest.mock('@wisemapping/mindplot', () => ({
  SvgImageIcon: { getImageUrl: (id: string) => `/icons/${id}.svg` },
  // The progress of a task is mindplot's to work out: here it is the one the stub is given.
  shownTaskOf: (model: { progress?: number }) =>
    model.progress === undefined
      ? undefined
      : {
          progress: model.progress,
          derived: false,
          priority: 2,
          dueDate: '2026-12-01',
          overdue: true,
        },
  DONE: 100,
  taskIconId: (progress: number) => `task_${progress}`,
  taskPercentage: (progress: number) => `${progress}%`,
}));

import {
  buildOutlineRows,
  keepSameRows,
} from '../../../src/components/outline-editor/outline-rows';

type Feature = { type: string; id?: string; url?: string };

type StubOptions = {
  order?: number;
  central?: boolean;
  collapsed?: boolean;
  text?: string | undefined;
  features?: Feature[];
  imageEmoji?: string;
  imageUrl?: string;
  galleryIcon?: string;
  fontWeight?: string;
  fontStyle?: string;
  progress?: number;
  hidden?: boolean;
};

/** A topic as the outline reads it; `children` are attached to it. */
const topic = (id: number, options: StubOptions = {}, children: Topic[] = []): Topic => {
  const self = {
    getId: () => id,
    getOrder: () => options.order,
    isCentralTopic: () => options.central === true,
    getParent: (): Topic | undefined => undefined,
    getChildren: () => children,
    // As the layout reads them: by order here. A mind map's two sides are mindplot's to tell.
    getChildrenInReadingOrder: () =>
      [...children].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0)),
    areChildrenShrunken: () => options.collapsed === true,
    isInHiddenBranch: () => options.hidden === true,
    getModel: () => ({
      progress: options.progress,
      getText: () => ('text' in options ? options.text : `T${id}`),
      getImageEmojiChar: () => options.imageEmoji,
      getImageUrl: () => options.imageUrl,
      getImageGalleryIconName: () => options.galleryIcon,
      getFontWeight: () => options.fontWeight,
      getFontStyle: () => options.fontStyle,
      getFeatures: () =>
        (options.features ?? []).map((feature) => ({
          isOfType: (type: string) => type === feature.type,
          getIconType: () => feature.id,
          getAttributes: () => ({ id: feature.id }),
          getUrl: () => feature.url,
          isMapLink: () => feature.url?.includes('/c/maps/') ?? false,
        })),
    }),
  } as unknown as Topic;
  children.forEach((child) => {
    (child as unknown as { getParent: () => Topic }).getParent = () => self;
  });
  return self;
};

const designerOf = (...roots: Topic[]): Designer => {
  const all: Topic[] = [];
  const collect = (node: Topic) => {
    all.push(node);
    node.getChildren().forEach(collect);
  };
  roots.forEach(collect);
  return {
    findMindmap: () => ({}),
    getModel: () => ({ getTopics: () => all }),
  } as unknown as Designer;
};

const texts = (designer: Designer) =>
  buildOutlineRows(designer).map((row) => `${'  '.repeat(row.level - 1)}${row.text}`);

describe('buildOutlineRows', () => {
  it('lists the children in the order the layout reads them, not as they were added', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 0 }),
      topic(2, { order: 1 }),
      topic(3, { order: 2 }),
    ]);
    // A mind map reads its right side (1, 3) before its left one (2).
    const [first, second, third] = central.getChildren();
    (central as unknown as { getChildrenInReadingOrder: () => Topic[] }).getChildrenInReadingOrder =
      () => [first!, third!, second!];

    expect(texts(designerOf(central))).toEqual(['T0', '  T1', '  T3', '  T2']);
  });

  it('lists the central topic, then its branch depth first, then floating topics', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 0 }, [topic(11, { order: 0 }), topic(12, { order: 1 })]),
      topic(2, { order: 1 }),
    ]);
    const floating = topic(9, {}, [topic(91, { order: 0 })]);

    expect(texts(designerOf(floating, central))).toEqual([
      'T0',
      '  T1',
      '    T11',
      '    T12',
      '  T2',
      'T9',
      '  T91',
    ]);
  });

  it('does not list the children of a collapsed topic, unless the outline opened it', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 0, collapsed: true }, [topic(11, { order: 0 })]),
    ]);
    const designer = designerOf(central);

    const [, collapsed] = buildOutlineRows(designer);
    expect(collapsed).toMatchObject({ id: 1, collapsed: true, hasChildren: true });
    expect(buildOutlineRows(designer)).toHaveLength(2);
    expect(buildOutlineRows(designer, new Map([[1, false]]))).toHaveLength(3);
  });

  it('describes each row: root, text, icons, emojis, link and note', () => {
    const central = topic(0, { central: true, text: undefined }, [
      topic(1, {
        order: 0,
        features: [
          { type: 'icon', id: 'star' },
          { type: 'eicon', id: '🚀' },
          { type: 'link', url: 'https://example.com' },
          { type: 'note' },
        ],
      }),
    ]);

    const [root, child] = buildOutlineRows(designerOf(central));

    expect(root).toMatchObject({ isRoot: true, text: '', level: 1, collapsed: false });
    expect(child).toMatchObject({
      isRoot: false,
      iconUrls: ['/icons/star.svg'],
      emojis: ['🚀'],
      linkUrl: 'https://example.com',
      hasNote: true,
      hasImage: false,
      hasFeatures: true,
    });
  });

  it('tells a topic with only its text from one with an image', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 0, text: '' }),
      topic(2, { order: 2, text: '', imageEmoji: '🚀' }),
      topic(3, { order: 4, text: '', imageUrl: 'https://example.com/a.png' }),
      topic(4, { order: 6, text: '', galleryIcon: 'star' }),
    ]);

    const [, plain, emoji, picture, gallery] = buildOutlineRows(designerOf(central));

    expect(plain).toMatchObject({ hasFeatures: false, hasImage: false, imageEmoji: undefined });
    expect(emoji).toMatchObject({ hasFeatures: true, hasImage: false, imageEmoji: '🚀' });
    expect(picture).toMatchObject({ hasFeatures: true, hasImage: true });
    expect(gallery).toMatchObject({ hasFeatures: true, hasImage: true });
  });

  it('shows the font the topic was given: bold, italic, or neither', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 0 }),
      topic(2, { order: 2, fontWeight: 'bold' }),
      topic(3, { order: 4, fontStyle: 'italic', fontWeight: 'normal' }),
    ]);

    const [, plain, bold, italic] = buildOutlineRows(designerOf(central));

    expect(plain).toMatchObject({ bold: false, italic: false });
    expect(bold).toMatchObject({ bold: true, italic: false });
    expect(italic).toMatchObject({ bold: false, italic: true });
  });

  it('answers no row before a map is loaded', () => {
    const designer = { findMindmap: () => undefined } as unknown as Designer;
    expect(buildOutlineRows(designer)).toEqual([]);
  });

  it('shows the progress of a task', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 1, progress: 50 }),
      topic(2, { order: 2 }),
    ]);
    const [, task, plain] = buildOutlineRows(designerOf(central));
    expect(task!.task).toEqual({
      iconUrl: '/icons/task_50.svg',
      percentage: '50%',
      priority: 2,
      dueDate: '2026-12-01',
      overdue: true,
      done: false,
    });
    expect(plain!.task).toBeUndefined();
  });

  it('strikes finished topics through, not the central one', () => {
    const central = topic(0, { central: true, progress: 100 }, [
      topic(1, { order: 1, progress: 100 }),
    ]);
    expect(buildOutlineRows(designerOf(central)).map((row) => row.task?.done)).toEqual([
      false,
      true,
    ]);
  });

  it('leaves out the topics hidden as completed, and a parent with no other has no children', () => {
    const central = topic(0, { central: true }, [
      topic(1, { order: 1 }, [topic(2, { hidden: true })]),
      topic(3, { order: 2, hidden: true }),
    ]);
    const rows = buildOutlineRows(designerOf(central));
    expect(rows.map((row) => row.text)).toEqual(['T0', 'T1']);
    expect(rows[1]!.hasChildren).toBe(false);
  });
});

describe('keepSameRows', () => {
  it('gives the same object for each row that did not change, wherever it is now', () => {
    const row = (id: number, text: string) =>
      ({ id, text, markers: [id] }) as unknown as ReturnType<typeof buildOutlineRows>[number];
    const before = [row(1, 'a'), row(2, 'b'), row(3, 'c')];
    const after = keepSameRows(before, [row(1, 'a'), row(3, 'c'), row(2, 'changed'), row(4, 'd')]);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[2]);
    expect(after[2]).toEqual(row(2, 'changed'));
    expect(after[3]).toEqual(row(4, 'd'));
  });
});
