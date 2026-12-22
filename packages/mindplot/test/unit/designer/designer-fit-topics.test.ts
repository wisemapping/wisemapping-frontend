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

import { buildDesigner } from '../commands/designer-harness';
import type Designer from '../../../src/components/Designer';
import type { FitTopicsOptions } from '../../../src/components/Designer';
import type Topic from '../../../src/components/Topic';
import { resize, sizeContainer, toScreen, viewportOf } from './viewport';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const designers: Designer[] = [];

/** The sample map: Central (0) with A (1) > A1 (2) on the right, B (3) > B1 (4) on the left. */
const build = async (width: number, height: number) => {
  const harness = await buildDesigner();
  designers.push(harness.designer);
  sizeContainer(harness.designer, width, height);
  return harness;
};

/** The view a plain fitTopics of the same topics gives at a size, on a fresh designer. */
const fittedAt = async (
  width: number,
  height: number,
  ids: number[],
  options: FitTopicsOptions = {},
) => {
  const { designer, topic } = await build(width, height);
  designer.fitTopics(
    ids.map((id) => topic(id)),
    options,
  );
  return viewportOf(designer);
};

const expectSameView = (actual: ReturnType<typeof viewportOf>, expected: typeof actual) => {
  expect(actual.origin.x).toBeCloseTo(expected.origin.x, 6);
  expect(actual.origin.y).toBeCloseTo(expected.origin.y, 6);
  expect(actual.size.width).toBeCloseTo(expected.size.width, 6);
  expect(actual.size.height).toBeCloseTo(expected.size.height, 6);
};

/** Whether the whole topic is drawn inside the container. */
const isOnScreen = (designer: Designer, topic: Topic, width: number, height: number) => {
  const { x, y } = topic.getPosition();
  const { width: w, height: h } = topic.getSize();
  const topLeft = toScreen(designer, { x: x - w / 2, y: y - h / 2 });
  const bottomRight = toScreen(designer, { x: x + w / 2, y: y + h / 2 });
  return topLeft.x >= 0 && topLeft.y >= 0 && bottomRight.x <= width && bottomRight.y <= height;
};

afterEach(() => {
  jest.useRealTimers();
  designers.splice(0).forEach((designer) => designer.dispose());
  // A test that mocked matchMedia leaves jsdom as it was.
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('Designer.fitTopics', () => {
  it('frames only the topics given, centred', async () => {
    const { designer, topic } = await build(400, 300);

    designer.fitTopics([topic(1), topic(2)]);

    expect(isOnScreen(designer, topic(1), 400, 300)).toBe(true);
    expect(isOnScreen(designer, topic(2), 400, 300)).toBe(true);
    // The left side is not in the frame.
    expect(isOnScreen(designer, topic(4), 400, 300)).toBe(false);
    const left = topic(1).getPosition().x - topic(1).getSize().width / 2;
    const right = topic(2).getPosition().x + topic(2).getSize().width / 2;
    expect(toScreen(designer, { x: (left + right) / 2, y: 0 }).x).toBeCloseTo(200, 6);
  });

  it('fits the whole map like zoomToFit when given every visible topic', async () => {
    const { designer } = await build(400, 300);
    designer.zoomToFit();
    const fitted = viewportOf(designer);

    designer.fitTopics(designer.getModel().getTopics());

    expectSameView(viewportOf(designer), fitted);
  });

  it('does not magnify by default, as zoomToFit', async () => {
    const { designer, topic } = await build(1000, 800);

    designer.fitTopics([topic(2)]);

    expect(designer.getModel().getZoom()).toBe(1);
    expect(viewportOf(designer).size.width).toBe(1000);
  });

  it('magnifies up to minZoom', async () => {
    const { designer, topic } = await build(1000, 800);

    designer.fitTopics([topic(2)], { minZoom: 0.5 });

    // A1 alone fills far less than half the screen: the fit stops at twice its size.
    expect(designer.getModel().getZoom()).toBe(0.5);
    expect(designer.getWorkSpace().getZoom()).toBe(0.5);
    expect(viewportOf(designer).size.width).toBeCloseTo(500, 6);
    expect(toScreen(designer, topic(2).getPosition()).x).toBeCloseTo(500, 6);
  });

  it('never magnifies past the zoomIn() limit', async () => {
    const { designer, topic } = await build(1000, 800);

    designer.fitTopics([topic(2)], { minZoom: 0.01 });

    expect(designer.getModel().getZoom()).toBe(0.3);
  });

  it('centres the topics in the part the insets leave uncovered', async () => {
    const { designer, topic } = await build(1000, 800);

    designer.fitTopics([topic(2)], { insets: { bottom: 100 }, minZoom: 0.5 });

    expect(toScreen(designer, topic(2).getPosition()).y).toBeCloseTo(350, 6);
  });

  it('centres the origin when given no topic', async () => {
    const { designer } = await build(400, 300);

    designer.fitTopics([]);

    expect(toScreen(designer, { x: 0, y: 0 })).toEqual({ x: 200, y: 150 });
  });
});

describe('Designer.fitTopics with animate', () => {
  it('glides to the view a plain fit gives, and is on it at the end', async () => {
    const expected = await fittedAt(400, 300, [1, 2], { minZoom: 0.5 });
    const { designer, topic } = await build(400, 300);
    const before = viewportOf(designer);
    jest.useFakeTimers();

    designer.fitTopics([topic(1), topic(2)], { minZoom: 0.5, animate: true });

    // Nothing moves before the first frame ...
    expectSameView(viewportOf(designer), before);
    expect(designer.getWorkSpace().isViewportAnimating()).toBe(true);

    jest.advanceTimersByTime(200);
    const midway = viewportOf(designer);
    expect(midway.size.width).not.toBeCloseTo(before.size.width, 3);
    expect(midway.size.width).not.toBeCloseTo(expected.size.width, 3);
    // ... the zoom of the model is the fit's at once: it is what a save writes.
    expect(designer.getModel().getZoom()).toBeCloseTo(expected.size.width / 400, 6);

    jest.advanceTimersByTime(1000);
    expectSameView(viewportOf(designer), expected);
    expect(designer.getWorkSpace().isViewportAnimating()).toBe(false);
    expect(designer.getWorkSpace().getZoom()).toBeCloseTo(expected.size.width / 400, 6);
  });

  it('keeps the viewBox with the aspect ratio of the SVG on every frame', async () => {
    const { designer, topic } = await build(400, 300);
    jest.useFakeTimers();

    designer.fitTopics([topic(1), topic(2)], { minZoom: 0.5, animate: true });

    for (let frame = 0; frame < 30; frame += 1) {
      jest.advanceTimersByTime(16);
      const { size } = viewportOf(designer);
      expect(size.width / size.height).toBeCloseTo(400 / 300, 6);
    }
  });

  it('jumps straight to the end where the person asked for less motion', async () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as never;
    const expected = await fittedAt(400, 300, [1, 2]);
    const { designer, topic } = await build(400, 300);

    designer.fitTopics([topic(1), topic(2)], { animate: true });

    expectSameView(viewportOf(designer), expected);
    expect(designer.getWorkSpace().isViewportAnimating()).toBe(false);
    expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });

  it.each([
    ['a zoom step', (designer: Designer) => designer.zoomIn()],
    ['a pan', (designer: Designer) => designer.panBy(30, -20)],
    ['a plain fit', (designer: Designer) => designer.zoomToFit()],
  ])('stops where it is on %s, which then has the last word', async (_label, change) => {
    const { designer, topic } = await build(400, 300);
    jest.useFakeTimers();
    designer.fitTopics([topic(2)], { minZoom: 0.5, animate: true });
    jest.advanceTimersByTime(100);

    change(designer);
    const changed = viewportOf(designer);
    jest.advanceTimersByTime(1000);

    expect(designer.getWorkSpace().isViewportAnimating()).toBe(false);
    expectSameView(viewportOf(designer), changed);
  });

  it('starts a new glide from wherever the previous one had got to', async () => {
    const expected = await fittedAt(400, 300, [3, 4], { minZoom: 0.5 });
    const { designer, topic } = await build(400, 300);
    jest.useFakeTimers();
    designer.fitTopics([topic(1), topic(2)], { minZoom: 0.5, animate: true });
    jest.advanceTimersByTime(100);
    const midway = viewportOf(designer);

    designer.fitTopics([topic(3), topic(4)], { minZoom: 0.5, animate: true });

    expectSameView(viewportOf(designer), midway);
    jest.advanceTimersByTime(1000);
    expectSameView(viewportOf(designer), expected);
  });

  it('is cancelled by dispose', async () => {
    const { designer, topic } = await build(400, 300);
    jest.useFakeTimers();
    designer.fitTopics([topic(2)], { minZoom: 0.5, animate: true });

    designer.dispose();

    expect(() => jest.advanceTimersByTime(1000)).not.toThrow();
  });
});

describe('Designer.fitTopics on a container resize', () => {
  it('frames the same topics again at the new size', async () => {
    const expected = await fittedAt(800, 500, [1, 2], { minZoom: 0.5 });
    const { designer, topic } = await build(400, 300);
    designer.fitTopics([topic(1), topic(2)], { minZoom: 0.5 });

    resize(designer, 800, 500);

    expectSameView(viewportOf(designer), expected);
  });

  it('re-fits the target of a glide still going (entering full screen as a slide starts)', async () => {
    const expected = await fittedAt(800, 500, [1, 2], { minZoom: 0.5 });
    const { designer, topic } = await build(400, 300);
    jest.useFakeTimers();
    designer.fitTopics([topic(1), topic(2)], { minZoom: 0.5, animate: true });
    jest.advanceTimersByTime(100);

    resize(designer, 800, 500);

    // At once: the page is already changing size.
    expect(designer.getWorkSpace().isViewportAnimating()).toBe(false);
    expectSameView(viewportOf(designer), expected);
  });

  it('goes back to fitting the whole map after a zoomToFit', async () => {
    const { designer, topic } = await build(400, 300);
    designer.fitTopics([topic(2)], { minZoom: 0.5 });
    designer.zoomToFit();

    resize(designer, 800, 500);

    designer
      .getModel()
      .getTopics()
      .forEach((each) => expect(isOnScreen(designer, each, 800, 500)).toBe(true));
  });

  it('keeps the view the person moved to since', async () => {
    const { designer, topic } = await build(400, 300);
    designer.fitTopics([topic(2)], { minZoom: 0.5 });
    designer.panBy(40, 0);
    const zoom = designer.getWorkSpace().getZoom();

    resize(designer, 800, 500);

    expect(designer.getWorkSpace().getZoom()).toBe(zoom);
    expect(viewportOf(designer).size.width).toBeCloseTo(800 * zoom, 6);
  });
});
