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
import { describe, expect, it } from '@jest/globals';
import LayoutManager from '../../../src/components/layout/LayoutManager';
import { SPINE_GAP, boneLean } from '../../../src/components/layout/spine/spineGeometry';

/*
 * The timeline and the fishbone: where their sorters put the topics of maps of any shape.
 */

const LAYOUTS = ['timeline', 'fishbone'] as const;

/** The same numbers for the same seed. */
const numbers = (seed: number) => {
  let value = seed * 7919 + 1;
  return (below: number): number => {
    value = (value * 48271) % 2147483647;
    return value % below;
  };
};

type Built = { manager: LayoutManager; parents: Map<number, number>; mains: number[] };

const build = (layout: (typeof LAYOUTS)[number], seed: number): Built => {
  const random = numbers(seed);
  const manager = new LayoutManager(
    0,
    { width: 60 + random(150), height: 30 + random(60) },
    layout,
  );
  const parents = new Map<number, number>();
  const counts = new Map<number, number>();
  const mains: number[] = [];
  let id = 0;
  const add = (parent: number): number => {
    id += 1;
    const order = counts.get(parent) ?? 0;
    counts.set(parent, order + 1);
    manager.addNode(id, { width: 20 + random(220), height: 15 + random(70) }, { x: 0, y: 0 });
    manager.connectNode(parent, id, order);
    parents.set(id, parent);
    return id;
  };
  for (let i = random(9); i >= 0; i--) {
    mains.push(add(0));
  }
  for (let i = random(40); i >= 0; i--) {
    add(1 + random(id));
  }
  for (let i = random(4); i > 0; i--) {
    manager.updateShrinkState(1 + random(id), true);
  }
  for (let i = random(4); i > 0; i--) {
    manager.updateBoundaryPadding(1 + random(id), 12);
  }
  manager.layout(true);
  return { manager, parents, mains };
};

type Box = { left: number; right: number; top: number; bottom: number };

const boxOf = (manager: LayoutManager, id: number): Box => {
  const { x, y } = manager.find(id).getPosition();
  const { width, height } = manager.find(id).getSize();
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};

const shownIds = ({ manager, parents }: Built): number[] => {
  const isShown = (id: number): boolean => {
    const parent = parents.get(id);
    return parent === undefined || (!manager.find(parent).areChildrenShrunken() && isShown(parent));
  };
  return [0, ...parents.keys()].filter(isShown);
};

const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right - 0.01 &&
  b.left < a.right - 0.01 &&
  a.top < b.bottom - 0.01 &&
  b.top < a.bottom - 0.01;

/** The boxes with a boundary around a branch, with the room it takes. */
const branchBox = (built: Built, id: number): Box => {
  const inBranch = (candidate: number | undefined): boolean =>
    candidate !== undefined && (candidate === id || inBranch(built.parents.get(candidate)));
  const boxes = shownIds(built)
    .filter(inBranch)
    .map((topic) =>
      topic !== id && built.manager.find(topic).getBoundaryPadding() > 0
        ? branchBox(built, topic)
        : boxOf(built.manager, topic),
    );
  const padding = built.manager.find(id).getBoundaryPadding();
  return {
    left: Math.min(...boxes.map(({ left }) => left)) - padding,
    right: Math.max(...boxes.map(({ right }) => right)) + padding,
    top: Math.min(...boxes.map(({ top }) => top)) - padding,
    bottom: Math.max(...boxes.map(({ bottom }) => bottom)) + padding,
  };
};

const SEEDS = Array.from({ length: 150 }, (_, seed) => seed);

describe.each(LAYOUTS)('the %s', (layout) => {
  const joint = ({ manager }: Built, main: number): number => {
    const box = boxOf(manager, main);
    const { x, y } = manager.find(main).getPosition();
    return layout === 'timeline' ? box.left : x + boneLean(y < 0 ? -box.bottom : box.top);
  };

  it('puts no topic over another one', () => {
    SEEDS.forEach((seed) => {
      const built = build(layout, seed);
      const boxes = shownIds(built).map((id) => ({ id, box: boxOf(built.manager, id) }));
      boxes.forEach((a, index) =>
        boxes.slice(index + 1).forEach((b) => {
          expect({ seed, a: a.id, b: b.id, overlap: overlaps(a.box, b.box) }).toMatchObject({
            overlap: false,
          });
        }),
      );
    });
  });

  it('leaves the topics out of the boundaries of other branches', () => {
    SEEDS.forEach((seed) => {
      const built = build(layout, seed);
      const shown = shownIds(built);
      const isIn = (id: number | undefined, root: number): boolean =>
        id !== undefined && (id === root || isIn(built.parents.get(id), root));
      shown
        .filter((id) => id !== 0 && built.manager.find(id).getBoundaryPadding() > 0)
        .forEach((bounded) => {
          const boundary = branchBox(built, bounded);
          shown
            .filter((id) => !isIn(id, bounded))
            .forEach((id) =>
              expect({
                seed,
                bounded,
                id,
                inside: overlaps(boundary, boxOf(built.manager, id)),
              }).toMatchObject({
                inside: false,
              }),
            );
        });
    });
  });

  it('takes the main topics in turns over and under the spine, and keeps it clear', () => {
    SEEDS.forEach((seed) => {
      const built = build(layout, seed);
      built.mains.forEach((main, index) => {
        const box = boxOf(built.manager, main);
        const toSpine = index % 2 === 0 ? -box.bottom : box.top;
        expect(toSpine).toBeGreaterThanOrEqual(SPINE_GAP);
      });
    });
  });

  it('follows the order along the spine, away from the central topic', () => {
    SEEDS.forEach((seed) => {
      const built = build(layout, seed);
      const heading = layout === 'timeline' ? 1 : -1;
      const half = built.manager.find(0).getSize().width / 2;
      const along = built.mains.map((main) => joint(built, main) * heading);
      // A narrow topic has its stem nearer to its left edge than another one.
      const slack = layout === 'timeline' ? 20 : 0;
      along.forEach((value, index) =>
        expect(value).toBeGreaterThan(index === 0 ? half : along[index - 1]! - slack),
      );
    });
  });

  it('draws no bone through a topic', () => {
    if (layout === 'timeline') {
      // Its stems are left of all their rows: nothing overlaps them, as the next test tells.
      return;
    }
    SEEDS.forEach((seed) => {
      const built = build(layout, seed);
      const boxes = shownIds(built).map((id) => ({ id, ...boxOf(built.manager, id) }));
      built.mains.forEach((main) => {
        const end = boxOf(built.manager, main);
        const over = end.bottom < 0;
        const at = joint(built, main);
        boxes
          .filter(({ id, bottom }) => id !== main && id !== 0 && bottom < 0 === over)
          .forEach(({ id, left, right, top, bottom }) => {
            const near = over ? -bottom : top;
            const length = over ? -end.bottom : end.top;
            if (near >= length) {
              return;
            }
            const far = Math.min(length, over ? -top : bottom);
            const [from, to] = [at - boneLean(far), at - boneLean(near)];
            expect({ seed, main, id, crossed: from < right && to > left }).toMatchObject({
              crossed: false,
            });
          });
      });
    });
  });

  it('keeps a topic that is dropped where it was', () => {
    SEEDS.forEach((seed) => {
      const { manager, parents } = build(layout, seed);
      parents.forEach((parent, id) => {
        if (manager.find(parent).areChildrenShrunken()) {
          return;
        }
        const node = manager.find(id);
        const { order } = manager.predict(parent, id, node.getPosition());
        expect({ seed, id, order }).toEqual({ seed, id, order: node.getOrder() });
      });
    });
  });

  it('adds a topic last', () => {
    const { manager, mains } = build(layout, 3);
    expect(manager.predict(0, undefined, undefined).order).toBe(mains.length);
  });

  it('reads a mind map one side after the other, and gives it its sides back', () => {
    const manager = new LayoutManager(0, { width: 100, height: 40 }, 'mindmap');
    [1, 2, 3, 4, 5].forEach((id) =>
      manager.addNode(id, { width: 80, height: 20 }, { x: 0, y: 0 }).connectNode(0, id, id - 1),
    );
    manager.layout(true);
    manager.setLayoutType(layout);
    expect([1, 3, 5, 2, 4].map((id) => manager.find(id).getOrder())).toEqual([0, 1, 2, 3, 4]);
    manager.setLayoutType('mindmap');
    expect([1, 2, 3, 4, 5].map((id) => manager.find(id).getOrder())).toEqual([0, 1, 2, 3, 4]);
  });

  it('lays a floating topic out as a list', () => {
    const manager = new LayoutManager(0, { width: 100, height: 40 }, layout);
    manager.addNode(5, { width: 80, height: 20 }, { x: 0, y: 900 });
    manager.addNode(6, { width: 80, height: 20 }, { x: 0, y: 0 }).connectNode(5, 6, 0);
    manager.layout(true);
    expect(manager.find(6).getPosition()).toEqual({ x: 40, y: 936 });
  });
});
