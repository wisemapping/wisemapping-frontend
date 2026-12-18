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
import { act, renderHook } from '@testing-library/react';

jest.mock('@wisemapping/mindplot', () => ({ isMacPlatform: () => false }));
jest.mock('../../../src/utils/analytics', () => ({ trackEditorInteraction: jest.fn() }));

import { useOutlineView } from '../../../src/hooks/useOutlineView';

const ctrlO = () => {
  const event = new KeyboardEvent('keydown', { key: 'o', ctrlKey: true, cancelable: true });
  document.dispatchEvent(event);
  return event;
};

afterEach(() => {
  window.history.replaceState(null, '', '/editor.html');
});

describe('useOutlineView', () => {
  it('opens on the map, or on the outline with ?view=outline', () => {
    expect(renderHook(() => useOutlineView(new URLSearchParams(''), true)).result.current[0]).toBe(
      'map',
    );
    expect(
      renderHook(() => useOutlineView(new URLSearchParams('view=outline'), true)).result.current[0],
    ).toBe('outline');
  });

  it('keeps the view in the address, with the other parameters', () => {
    window.history.replaceState(null, '', '/editor.html?id=4');
    const { result } = renderHook(() => useOutlineView(undefined, true));

    act(() => result.current[1]('outline'));
    expect(result.current[0]).toBe('outline');
    expect(window.location.search).toBe('?id=4&view=outline');

    act(() => result.current[1]('map'));
    expect(window.location.search).toBe('?id=4');
  });

  it('switches with Ctrl+O, instead of the browser opening a file', () => {
    const { result } = renderHook(() => useOutlineView(undefined, true));

    let event: KeyboardEvent | undefined;
    act(() => {
      event = ctrlO();
    });
    expect(event?.defaultPrevented).toBe(true);
    expect(result.current[0]).toBe('outline');

    act(() => {
      ctrlO();
    });
    expect(result.current[0]).toBe('map');
  });

  it('shows the map while the outline is not available, and ignores Ctrl+O', () => {
    const { result, rerender } = renderHook(
      ({ available }) => useOutlineView(new URLSearchParams('view=outline'), available),
      { initialProps: { available: false } },
    );
    expect(result.current[0]).toBe('map');
    expect(ctrlO().defaultPrevented).toBe(false);

    // The map loaded: the outline asked for shows.
    rerender({ available: true });
    expect(result.current[0]).toBe('outline');
  });

  it('leaves the row being typed before showing the map, so its text is saved', () => {
    const { result } = renderHook(() => useOutlineView(new URLSearchParams('view=outline'), true));
    const field = document.body.appendChild(document.createElement('textarea'));
    const blur = jest.fn();
    field.addEventListener('blur', blur);
    field.focus();

    act(() => result.current[1]('map'));

    expect(blur).toHaveBeenCalled();
    field.remove();
  });
});
