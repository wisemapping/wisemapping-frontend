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
import { usePopoverFollowsSize } from '../../../src/hooks/usePopoverFollowsSize';
import { useKeyboardInset } from '../../../src/hooks/useKeyboardInset';

describe('useKeyboardInset', () => {
  const viewport = Object.assign(new EventTarget(), { height: 0, offsetTop: 0, scale: 1 });
  const resize = (next: Partial<{ height: number; offsetTop: number; scale: number }>) =>
    act(() => {
      Object.assign(viewport, next);
      viewport.dispatchEvent(new Event('resize'));
    });

  beforeEach(() => {
    Object.assign(viewport, { height: window.innerHeight, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
  });

  it('is what the keyboard covers, less what the page scrolled for it', () => {
    const { result } = renderHook(() => useKeyboardInset());
    expect(result.current).toBe(0);
    resize({ height: window.innerHeight - 300 });
    expect(result.current).toBe(300);
    resize({ offsetTop: 120 });
    expect(result.current).toBe(180);
    resize({ height: window.innerHeight, offsetTop: 0 });
    expect(result.current).toBe(0);
  });

  it('is nothing on a zoomed page, where what is out of sight is not under a keyboard', () => {
    const { result } = renderHook(() => useKeyboardInset());
    resize({ height: window.innerHeight / 2, scale: 2 });
    expect(result.current).toBe(0);
  });

  it('no longer listens once it is not used', () => {
    const { result, unmount } = renderHook(() => useKeyboardInset());
    unmount();
    resize({ height: 100 });
    expect(result.current).toBe(0);
  });

  it('is nothing in a browser that does not tell', () => {
    Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
    expect(renderHook(() => useKeyboardInset()).result.current).toBe(0);
  });
});

describe('usePopoverFollowsSize', () => {
  const original = global.ResizeObserver;
  afterEach(() => {
    global.ResizeObserver = original;
  });

  it('places the popover again when its content changes size, until it closes', () => {
    let resized: () => void = () => undefined;
    const observe = jest.fn();
    const disconnect = jest.fn();
    global.ResizeObserver = class {
      observe = observe;
      unobserve = jest.fn();
      disconnect = disconnect;
      constructor(callback: ResizeObserverCallback) {
        resized = () => callback([], this);
      }
    };
    const { result } = renderHook(() => usePopoverFollowsSize());
    const content = document.createElement('div');
    const close = result.current.contentRef(content) as () => void;
    expect(observe).toHaveBeenCalledWith(content);

    // Not open yet.
    expect(resized).not.toThrow();
    const updatePosition = jest.fn();
    result.current.actionRef.current = { updatePosition };
    resized();
    expect(updatePosition).toHaveBeenCalledTimes(1);

    close();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
