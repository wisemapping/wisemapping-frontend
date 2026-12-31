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
import {
  BOUNDARY_PADDING,
  boundariesOf,
  boundaryExtent,
  boundaryPaddingOf,
  fitBoundaryText,
  type Box,
} from '../../src/components/boundaryBox';
import LayoutManager from '../../src/components/layout/LayoutManager';
import { LAYOUT_ORIENTATION, type LayoutType } from '../../src/components/layout/LayoutType';
import type NodeModel from '../../src/components/model/NodeModel';
import Mindmap from '../../src/components/model/Mindmap';
import type PositionType from '../../src/components/PositionType';
import type SizeType from '../../src/components/SizeType';

/** The same numbers in every run. */
const randomFrom = (seed: number) => {
  let state = seed;
  return (max: number): number => {
    state = (state * 48271) % 2147483647;
    return state % max;
  };
};

class Placed {
  position: PositionType = { x: 0, y: 0 };

  readonly children: Placed[] = [];

  constructor(
    private readonly model: NodeModel,
    private readonly size: SizeType,
  ) {}

  getModel = () => this.model;

  getPosition = () => this.position;

  getSize = () => this.size;
}

const branchOf = (topic: Placed): Placed[] => [topic, ...topic.children.flatMap(branchOf)];

const boxOf = ({ position, getSize }: Placed): Box => {
  const { width, height } = getSize();
  return { x: position.x - width / 2, y: position.y - height / 2, width, height };
};

// Positions are not moved for half a pixel, nor sizes changed.
const overlap = (a: Box, b: Box): boolean =>
  a.x + a.width > b.x + 1 &&
  b.x + b.width > a.x + 1 &&
  a.y + a.height > b.y + 1 &&
  b.y + b.height > a.y + 1;

/** A map of random shape, sizes and boundaries, laid out. */
const buildMap = (seed: number, layout: LayoutType, bounded = true): Placed => {
  const random = randomFrom(seed);
  const mindmap = new Mindmap('test');
  const root = new Placed(mindmap.createNode('CentralTopic', 0), { width: 120, height: 50 });
  const manager = new LayoutManager(0, root.getSize(), layout);
  const topics = [root];
  while (topics.length < 25) {
    // Near the last ones, for deep branches and only children too.
    const from = Math.max(0, topics.length - 1 - random(6));
    const parent = topics[from]!;
    const id = topics.length;
    const topic = new Placed(mindmap.createNode('MainTopic', id), {
      width: 30 + random(150),
      height: 20 + random(3) * 25,
    });
    if (random(3) === 0 && bounded) {
      topic.getModel().setBoundaryStyle('solid');
      topic.getModel().setBoundaryText(id % 2 === 0 ? 'Group' : undefined);
    }
    manager.addNode(id, topic.getSize(), { x: 0, y: 0 });
    manager.updateBoundaryPadding(id, boundaryPaddingOf(topic.getModel()));
    manager.connectNode(
      parent.getModel().getId(),
      id,
      manager.predict(from, undefined, undefined).order,
    );
    parent.children.push(topic);
    topics.push(topic);
  }
  manager.layout(true);
  topics.forEach((topic, id) => {
    topic.position = manager.find(id).getPosition();
  });
  return root;
};

const LAYOUTS = Object.keys(LAYOUT_ORIENTATION) as LayoutType[];

describe.each(LAYOUTS)('The boundaries in the layout %s', (layout) => {
  it('do not touch what they do not enclose', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const root = buildMap(seed, layout);
      const boundaries = boundariesOf(root, (topic) => topic.children).map(({ topic, box }) => ({
        topic,
        box: boundaryExtent(topic.getModel(), box),
      }));
      expect(boundaries.length).toBeGreaterThan(0);
      boundaries.forEach(({ topic, box }, index) => {
        const enclosed = new Set(branchOf(topic));
        const touched = branchOf(root)
          .filter((other) => !enclosed.has(other) && overlap(box, boxOf(other)))
          .map((other) => other.getModel().getId());
        expect({ seed, id: topic.getModel().getId(), touched }).toEqual({
          seed,
          id: topic.getModel().getId(),
          touched: [],
        });
        boundaries.slice(index + 1).forEach((other) => {
          const nested =
            enclosed.has(other.topic) || branchOf(other.topic).some((inner) => inner === topic);
          expect(!nested && overlap(box, other.box)).toBe(false);
        });
      });
    }
  });
});

describe('boundariesOf', () => {
  const topicAt = (id: number, x: number, style?: 'dashed') => {
    const model = new Mindmap('test').createNode(id === 0 ? 'CentralTopic' : 'MainTopic', id);
    model.setBoundaryStyle(style);
    const result = new Placed(model, { width: 40, height: 20 });
    result.position = { x, y: 0 };
    return result;
  };

  it('wraps the ones inside, with the same space around each', () => {
    const outer = topicAt(1, 0, 'dashed');
    const inner = topicAt(2, 100, 'dashed');
    outer.children.push(inner);
    expect(boundariesOf(outer, (topic) => topic.children)).toEqual([
      { topic: inner, box: { x: 68, y: -22, width: 64, height: 44 } },
      {
        topic: outer,
        box: {
          x: -20 - BOUNDARY_PADDING,
          y: -22 - BOUNDARY_PADDING,
          width: 132 + 20 + BOUNDARY_PADDING * 2,
          height: 44 + BOUNDARY_PADDING * 2,
        },
      },
    ]);
  });

  it('leaves room for the text of the ones inside', () => {
    const outer = topicAt(1, 0, 'dashed');
    const inner = topicAt(2, 0, 'dashed');
    inner.getModel().setBoundaryText('Inside');
    outer.children.push(inner);
    const [, around] = boundariesOf(outer, (topic) => topic.children);
    expect(around?.box).toEqual({ x: -44, y: -44, width: 88, height: 78 });
  });

  it('goes around the topic alone when its children are not shown', () => {
    const topic = topicAt(1, 0, 'dashed');
    topic.children.push(topicAt(2, 100, 'dashed'));
    expect(boundariesOf(topic, () => [])).toEqual([
      { topic, box: { x: -32, y: -22, width: 64, height: 44 } },
    ]);
  });

  it('does not go around the central topic', () => {
    expect(boundariesOf(topicAt(0, 0, 'dashed'), () => [])).toEqual([]);
  });
});

describe('fitBoundaryText', () => {
  const fit = (text: string, width: number) =>
    fitBoundaryText(
      text,
      { x: 0, y: 0, width, height: 50 },
      (part) => Array.from(part).length * 10,
    );

  it('keeps a text that fits, and cuts the others, an emoji never in two', () => {
    expect(fit('Group', 90)).toBe('Group');
    expect(fit('Group', 89)).toBe('Gro\u2026');
    expect(fit('\u{1F600}\u{1F600}\u{1F600}', 60)).toBe('\u{1F600}\u2026');
    expect(fit('Group', 30)).toBe('\u2026');
  });
});
