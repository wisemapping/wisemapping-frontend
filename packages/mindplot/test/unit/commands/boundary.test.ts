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
jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

import { afterEach, describe, expect, it, jest } from '@jest/globals';
import SVGExporter from '../../../src/components/export/SVGExporter';
import { buildDesigner, SAMPLE_MAP, type Harness } from './designer-harness';

const shapes = ({ designer }: Harness): Element[] => [
  ...designer.getContainer().querySelectorAll('.mindplot-boundary'),
];

const select = ({ designer, topic }: Harness, ...ids: number[]) => {
  designer.deselectAll();
  ids.forEach((id) => topic(id).setOnFocus(true));
};

const box = (shape: Element | undefined) =>
  ['x', 'y', 'width', 'height'].map((name) => Number(shape?.getAttribute(name)));

describe('The boundary of a branch', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('is drawn around it, and is undone and redone', async () => {
    const map = await buildDesigner(SAMPLE_MAP);
    const before = map.save();
    select(map, 1);
    map.designer.changeBoundary({ style: 'dashed' });
    map.designer.changeBoundary({ color: '#ff0000' });

    const [shape] = shapes(map);
    expect(shapes(map)).toHaveLength(1);
    expect(shape?.getAttribute('stroke')).toBe('#ff0000');
    expect(shape?.getAttribute('fill')).toBe('#ff0000');
    expect(shape?.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(shape?.getAttribute('pointer-events')).toBe('none');
    expect(map.save()).toContain('boundary="dashed" boundaryColor="#ff0000"');

    map.designer.undo();
    expect(shapes(map)[0]?.getAttribute('stroke')).toBe(
      map.topic(1).getConnectionColor(map.designer.getThemeVariant()),
    );
    map.designer.undo();
    expect(shapes(map)).toHaveLength(0);
    expect(map.save()).toBe(before);
    map.designer.redo();
    expect(shapes(map)).toHaveLength(1);
  });

  it('is solid when only its colour is chosen, and goes with its colour', async () => {
    const map = await buildDesigner(SAMPLE_MAP);
    select(map, 1, 3);
    map.designer.changeBoundary({ color: '#00ff00' });
    expect(shapes(map)).toHaveLength(2);
    expect(map.topic(3).getModel().getBoundaryStyle()).toBe('solid');
    map.designer.changeBoundary(undefined);
    expect(shapes(map)).toHaveLength(0);
    expect(map.save()).not.toContain('boundary');
  });

  it('says its text on a label, which adds the boundary and goes with it', async () => {
    const map = await buildDesigner(SAMPLE_MAP);
    const labels = () => map.designer.getContainer().querySelectorAll('.mindplot-boundary-label');
    select(map, 1);
    map.designer.changeBoundary({ text: '  First\n phase ' });
    expect(map.topic(1).getModel().getBoundaryStyle()).toBe('solid');
    expect(map.save()).toContain('boundary="solid" boundaryText="First phase"');
    expect(labels()).toHaveLength(1);
    expect(labels()[0]?.getAttribute('pointer-events')).toBe('none');

    map.designer.changeBoundary({ text: ' ' });
    expect(labels()).toHaveLength(0);
    expect(shapes(map)).toHaveLength(1);
    map.designer.undo();
    expect(labels()).toHaveLength(1);
    map.designer.changeBoundary(undefined);
    expect(labels()).toHaveLength(0);
    expect(map.save()).not.toContain('boundary');
  });

  it('is not for the central topic', async () => {
    const map = await buildDesigner(SAMPLE_MAP);
    select(map, 0, 5);
    map.designer.changeBoundary({ style: 'solid' });
    expect(map.topic(0).getModel().getBoundaryStyle()).toBeUndefined();
    expect(map.topic(5).getModel().getBoundaryStyle()).toBe('solid');
  });

  it('shrinks with a collapsed branch, and goes with a deleted topic', async () => {
    const map = await buildDesigner(SAMPLE_MAP.replace('id="1"', 'id="1" boundary="solid"'));
    const [, , open = 0] = box(shapes(map)[0]);
    map.designer.getActionDispatcher().shrinkBranch([1], true);
    const [, , collapsed = 0] = box(shapes(map)[0]);
    expect(collapsed).toBe(map.topic(1).getSize().width + 24);
    expect(collapsed).toBeLessThan(open);
    select(map, 1);
    map.designer.deleteSelectedEntities();
    expect(shapes(map)).toHaveLength(0);
  });

  it('is behind everything, the outer one first, also after a relationship is added', async () => {
    const map = await buildDesigner(
      SAMPLE_MAP.replace('id="1"', 'id="1" boundary="solid"').replace(
        'id="2"',
        'id="2" boundary="dotted"',
      ),
    );
    const { designer } = map;
    designer.getActionDispatcher().addRelationship(designer.getMindmap().createRelationship(2, 4));
    const [outer, inner] = shapes(map);
    expect([...outer!.parentElement!.children].slice(0, 2)).toEqual([outer, inner]);
    expect(box(outer)[2]).toBeGreaterThan(box(inner)[2]!);
  });

  it('is inside the picture that is exported', async () => {
    const map = await buildDesigner(SAMPLE_MAP);
    const svg = map.designer.getContainer().querySelector('svg')!;
    select(map, 5);
    const without = new SVGExporter(svg).getImgSize();
    map.designer.changeBoundary({ style: 'solid' });
    const [x = 0, , width = 0] = box(shapes(map)[0]);
    const exported = await new SVGExporter(svg).export();
    const [minX = 0, , viewWidth = 0] = /viewBox="([^"]+)"/
      .exec(exported)![1]!
      .split(/\s+/)
      .map(Number);
    expect(minX + viewWidth).toBeGreaterThanOrEqual(x + width);
    expect(new SVGExporter(svg).getImgSize().width).toBeGreaterThan(without.width);
  });
});
