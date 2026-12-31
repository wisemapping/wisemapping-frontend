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

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { buildDesigner } from '../commands/designer-harness';
import { everythingMap } from './command-invariants';

const mouse = (type: string, clientX: number) =>
  document.dispatchEvent(new MouseEvent(type, { clientX, clientY: 0, bubbles: true }));

const press = () => new MouseEvent('mousedown', { clientX: 100, clientY: 0, button: 0 });

describe('Dragging the width of a topic', () => {
  beforeEach(() => {
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      // As if it had not run yet: only a drag that ends cancels it.
      return 0;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const start = async (id: number, edge: 'left' | 'right') => {
    const { designer } = await buildDesigner(everythingMap('mindmap'));
    const topic = designer.getModel().findTopicById(id)!;
    designer.getActionDispatcher().changeTextWidthToTopic([id], 200);
    const change = jest.spyOn(designer.getActionDispatcher(), 'changeTextWidthToTopic');
    designer.dragTopicWidth(topic, edge, press());
    return { designer, topic, change, width: () => topic.getModel().getTextWidth() };
  };

  it('is one change of the map, on release', async () => {
    const { designer, topic, change, width } = await start(1, 'right');
    mouse('mousemove', 130);
    expect(change).not.toHaveBeenCalled();
    mouse('mouseup', 130);
    expect(change).toHaveBeenCalledTimes(1);
    const wider = width()!;
    expect(wider).toBeGreaterThan(200);

    designer.undo();
    expect(topic.getModel().getTextWidth()).toBe(200);
    designer.redo();
    expect(topic.getModel().getTextWidth()).toBe(wider);
  });

  it('grows to the left on the left side, and twice as much from the centre', async () => {
    const right = await start(1, 'right');
    mouse('mousemove', 120);
    mouse('mouseup', 120);
    const step = right.width()! - 200;

    const left = await start(3, 'left');
    mouse('mousemove', 80);
    mouse('mouseup', 80);
    expect(left.width()).toBe(200 + step);

    const central = await start(0, 'right');
    mouse('mousemove', 120);
    mouse('mouseup', 120);
    expect(central.width()).toBe(200 + step * 2);
  });

  it('does nothing with Escape, nor without moving', async () => {
    const { change, width } = await start(1, 'right');
    mouse('mousemove', 160);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(width()).toBe(200);
    mouse('mouseup', 160);

    const still = await start(1, 'right');
    mouse('mouseup', 100);
    expect(change).not.toHaveBeenCalled();
    expect(still.change).not.toHaveBeenCalled();
  });

  it('ends when the topic is removed', async () => {
    const { designer, topic, change } = await start(1, 'right');
    mouse('mousemove', 160);
    designer.removeTopic(topic);
    mouse('mouseup', 160);
    expect(change).not.toHaveBeenCalled();
  });
});
