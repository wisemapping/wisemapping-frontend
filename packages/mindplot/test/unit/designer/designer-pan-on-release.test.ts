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
import type Topic from '../../../src/components/Topic';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/*
 * Selecting a topic pans the map to it. On a click, the map must not move while the button is
 * pressed: the icon that was pressed would leave the pointer, and its click would be lost.
 */

const groupOf = (topic: Topic): SVGElement =>
  (topic.get2DElement() as unknown as { peer: { _native: SVGElement } }).peer._native;

const harnesses: Harness[] = [];

afterEach(() => {
  // Ends a drag a test leaves in progress ...
  document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  jest.restoreAllMocks();
});

const open = async () => {
  const harness = await buildDesigner();
  harnesses.push(harness);
  harness.designer.deselectAll();
  const ensureVisible = jest.spyOn(harness.designer.getWorkSpace(), 'ensureVisible');
  const press = (id: number, init: MouseEventInit = {}) =>
    groupOf(harness.topic(id)).dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, ...init }),
    );
  const release = () => document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  return { ...harness, ensureVisible, press, release };
};

describe('Designer pan to a clicked topic', () => {
  it('waits for the button to be released, and pans once', async () => {
    const { ensureVisible, press, release, topic } = await open();

    press(3);
    expect(topic(3).isOnFocus()).toBe(true);
    expect(ensureVisible).not.toHaveBeenCalled();

    release();
    expect(ensureVisible).toHaveBeenCalledTimes(1);

    release();
    expect(ensureVisible).toHaveBeenCalledTimes(1);
  });

  it('pans when the window loses focus with the button pressed', async () => {
    const { ensureVisible, press } = await open();
    press(3);
    window.dispatchEvent(new Event('blur'));
    expect(ensureVisible).toHaveBeenCalledTimes(1);
  });

  it('pans at once on a right click, which has no click to lose', async () => {
    const { ensureVisible, press } = await open();
    press(3, { button: 2 });
    expect(ensureVisible).toHaveBeenCalledTimes(1);
  });

  it('pans at once when the topic is not selected with the mouse', async () => {
    const { ensureVisible, topic } = await open();
    topic(3).setOnFocus(true);
    expect(ensureVisible).toHaveBeenCalledTimes(1);
  });

  it('does not pan after a drag', async () => {
    const { ensureVisible, press, release } = await open();
    press(3);
    document.dispatchEvent(
      new MouseEvent('mousemove', { bubbles: true, clientX: 300, clientY: 200 }),
    );
    ensureVisible.mockClear();
    release();
    expect(ensureVisible).not.toHaveBeenCalled();
  });

  it('does not pan to a topic unselected or deleted before the release', async () => {
    const { designer, ensureVisible, press, release, topic } = await open();
    press(3);
    topic(3).setOnFocus(false);
    release();
    expect(ensureVisible).not.toHaveBeenCalled();

    press(5);
    designer.deleteTopics([topic(5)]);
    ensureVisible.mockClear();
    release();
    expect(ensureVisible).not.toHaveBeenCalled();
  });

  it('does not pan once the designer is disposed', async () => {
    const { designer, ensureVisible, press, release } = await open();
    press(3);
    designer.dispose();
    release();
    expect(ensureVisible).not.toHaveBeenCalled();
  });
});
