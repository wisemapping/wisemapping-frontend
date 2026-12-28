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

/**
 * @jest-environment jsdom
 */
import { createEvent, fireEvent, renderHook } from '@testing-library/react';
import type { Designer } from '@wisemapping/mindplot';
import { useNoBrowserSave } from '../../../src/hooks/useNoBrowserSave';

const show = (isReadOnly: boolean) =>
  renderHook(() => useNoBrowserSave({ isReadOnly: () => isReadOnly } as unknown as Designer));

/** Presses the key in a panel that keeps its keys. Returns whether the browser is kept out. */
const press = (init: KeyboardEventInit): boolean => {
  const panel = document.createElement('div');
  panel.addEventListener('keydown', (event) => event.stopPropagation());
  document.body.append(panel);
  const event = createEvent.keyDown(panel, init);
  fireEvent(panel, event);
  panel.remove();
  return event.defaultPrevented;
};

describe('useNoBrowserSave', () => {
  it.each([
    ['Ctrl+S', { key: 's', code: 'KeyS', ctrlKey: true }, true],
    ['Cmd+S with caps lock', { key: 'S', code: 'KeyS', metaKey: true }, true],
    ['Ctrl+S on a Russian keyboard', { key: 'ы', code: 'KeyS', ctrlKey: true }, true],
    ['Ctrl+O, where a Dvorak keyboard has it', { key: 'o', code: 'KeyS', ctrlKey: true }, false],
    ['a plain S', { key: 's', code: 'KeyS' }, false],
    ['Ctrl+Shift+S', { key: 'S', code: 'KeyS', ctrlKey: true, shiftKey: true }, false],
  ])('%s', (_name, init, isKept) => {
    show(false);
    expect(press(init)).toBe(isKept);
  });

  it('leaves the key to whoever only views the map, and once the editor is gone', () => {
    const init = { key: 's', code: 'KeyS', ctrlKey: true };
    const viewer = show(true);
    expect(press(init)).toBe(false);
    viewer.unmount();
    show(false).unmount();
    expect(press(init)).toBe(false);
  });
});
