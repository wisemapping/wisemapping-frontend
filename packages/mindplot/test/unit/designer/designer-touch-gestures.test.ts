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
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';
import type PositionType from '../../../src/components/PositionType';
import type Topic from '../../../src/components/Topic';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/*
 * What the fingers do on the canvas (TouchGestures) and what the bars of a touch screen ask of the
 * designer. jsdom has no layout: where things are dropped is tested in the browser (the editor's
 * touch.spec.ts).
 */

const LONG_PRESS = 450;

const groupOf = (topic: Topic): SVGElement =>
  (topic.get2DElement() as unknown as { peer: { _native: SVGElement } }).peer._native;

const harnesses: Harness[] = [];

afterEach(() => {
  document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const open = async () => {
  const harness = await buildDesigner();
  harnesses.push(harness);
  harness.designer.deselectAll();
  jest.useFakeTimers();
  const touch = (type: string, target: Element, ...points: PositionType[]): Event => {
    const touches = points.map(({ x, y }) => ({ clientX: x, clientY: y, target }));
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
      touches,
      targetTouches: touches,
      changedTouches: touches,
    });
    target.dispatchEvent(event);
    return event;
  };
  const tap = (target: Element, at: PositionType): Event => {
    touch('touchstart', target, at);
    return touch('touchend', target);
  };
  const heard: string[] = [];
  ['mousedown', 'mousemove', 'mouseup', 'dblclick'].forEach((type) =>
    document.addEventListener(type, () => heard.push(type), { capture: true }),
  );
  const background = harness.designer.getContainer().querySelector('svg')!;
  return { ...harness, touch, tap, heard, background };
};

const AT = { x: 100, y: 100 };

describe('Touch gestures', () => {
  it('picks a topic up only once a finger rests on it', async () => {
    const { touch, topic, heard } = await open();
    const element = groupOf(topic(3));

    touch('touchstart', element, AT);
    expect(heard).not.toContain('mousedown');
    jest.advanceTimersByTime(LONG_PRESS);
    expect(heard).toEqual(['mousedown']);
    expect(topic(3).isOnFocus()).toBe(true);

    touch('touchmove', element, { x: 160, y: 100 });
    touch('touchend', element);
    expect(heard.filter((type) => type !== 'mousemove')).toEqual(['mousedown', 'mouseup']);
    expect(heard).toContain('mousemove');
  });

  it('picks nothing up when the finger moves first', async () => {
    const { touch, topic, heard } = await open();
    const element = groupOf(topic(3));

    touch('touchstart', element, AT);
    touch('touchmove', element, { x: 140, y: 100 });
    jest.advanceTimersByTime(LONG_PRESS);

    expect(heard).not.toContain('mousedown');
  });

  it('picks nothing up on a map that is only viewed', async () => {
    const { touch, topic, heard, designer } = await open();
    jest.spyOn(designer, 'isReadOnly').mockReturnValue(true);

    touch('touchstart', groupOf(topic(3)), AT);
    jest.advanceTimersByTime(LONG_PRESS);

    expect(heard).not.toContain('mousedown');
  });

  it('takes two taps near each other as a double click, and not two far apart', async () => {
    const { tap, topic, heard } = await open();
    const element = groupOf(topic(3));

    tap(element, AT);
    tap(element, { x: 200, y: 100 });
    expect(heard).not.toContain('dblclick');

    jest.advanceTimersByTime(1000);
    tap(element, AT);
    expect(tap(element, { x: 104, y: 98 }).defaultPrevented).toBe(true);
    expect(heard).toContain('dblclick');
  });

  it('zooms with two fingers, within the range of the zoom', async () => {
    const { touch, background, designer } = await open();
    const zoom = designer.getModel().getZoom();

    touch('touchstart', background, { x: 100, y: 100 }, { x: 200, y: 100 });
    touch('touchmove', background, { x: 90, y: 100 }, { x: 215, y: 100 });
    expect(designer.getModel().getZoom()).toBeCloseTo(zoom / 1.25);

    touch('touchmove', background, { x: 150, y: 100 }, { x: 151, y: 100 });
    const furthest = designer.getModel().getZoom();
    touch('touchmove', background, { x: 150, y: 100 }, { x: 150, y: 100 });
    expect(designer.getModel().getZoom()).toBe(furthest);
    expect(furthest).toBeLessThan(zoom * 100);
  });
});

describe('Selecting several topics without a keyboard', () => {
  const press = (topic: Topic) =>
    groupOf(topic).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

  it('adds each topic pressed, and takes it out when pressed again', async () => {
    const { designer, topic } = await open();
    const changes: boolean[] = [];
    designer.addEvent('multiSelect', ({ active }) => changes.push(active));

    designer.setMultiSelecting(true);
    press(topic(2));
    press(topic(3));
    expect(topic(2).isOnFocus() && topic(3).isOnFocus()).toBe(true);
    press(topic(2));
    expect(topic(2).isOnFocus()).toBe(false);

    designer.setMultiSelecting(false);
    press(topic(2));
    expect(topic(3).isOnFocus()).toBe(false);
    expect(changes).toEqual([true, false]);
  });
});

describe('Relating topics without a pointer to follow', () => {
  const press = (topic: Topic) =>
    groupOf(topic).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

  it('relates the selected topic to the next one pressed, and tells when it is over', async () => {
    const { designer, topic } = await open();
    const changes: boolean[] = [];
    designer.addEvent('relationshipPivot', ({ active }) => changes.push(active));
    const count = designer.getMindmap().getRelationships().length;
    press(topic(2));

    designer.startRelationship();
    press(topic(3));

    expect(designer.getMindmap().getRelationships()).toHaveLength(count + 1);
    expect(changes).toEqual([true, false]);
  });

  it('adds nothing when it is cancelled', async () => {
    const { designer, topic } = await open();
    const count = designer.getMindmap().getRelationships().length;
    press(topic(2));

    designer.startRelationship();
    designer.cancelRelationship();
    press(topic(3));

    expect(designer.getMindmap().getRelationships()).toHaveLength(count);
  });
});
