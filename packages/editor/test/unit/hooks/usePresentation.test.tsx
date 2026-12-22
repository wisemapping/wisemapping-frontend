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
import { DesignerKeyboard } from '@wisemapping/mindplot';
import type { PresentationOptions, SlideKey } from '@wisemapping/mindplot';
import type Model from '../../../src/classes/model/editor';
import { readPresentationLink, usePresentation } from '../../../src/hooks/usePresentation';
import { trackEditorInteraction } from '../../../src/utils/analytics';

jest.mock('../../../src/utils/analytics', () => ({
  trackEditorInteraction: jest.fn(),
}));

/** mindplot's Presentation, as the hook uses it: slides named by topic id, then 'overview'. */
class FakePresentation {
  readonly keys: SlideKey[] = [0, 1, 3, 'overview'];

  slide = 0;

  active = true;

  goTo = jest.fn((slide: number) => {
    if (!this.active) return;
    const target = Math.min(Math.max(slide, 0), this.keys.length - 1);
    const changed = target !== this.slide;
    this.slide = target;
    if (changed) this.notify();
  });

  private readonly listeners = new Set<() => void>();

  constructor(options: PresentationOptions) {
    if (options.at !== undefined) {
      this.slide = Math.max(this.keys.indexOf(options.at), 0);
    }
  }

  getSlide = () => this.slide;

  getSlideCount = () => this.keys.length;

  keyOf = (slide = this.slide) => this.keys[slide] ?? 'overview';

  isActive = () => this.active;

  next = () => this.goTo(this.slide + 1);

  previous = () => this.goTo(this.slide - 1);

  stop = jest.fn(() => {
    if (!this.active) return;
    this.active = false;
    this.notify();
  });

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private notify() {
    [...this.listeners].forEach((listener) => listener());
  }
}

let presentations: FakePresentation[];
const startPresentation = jest.fn((options: PresentationOptions = {}) => {
  const presentation = new FakePresentation(options);
  presentations.push(presentation);
  return presentation;
});

const latest = (): FakePresentation => {
  const presentation = presentations[presentations.length - 1];
  if (!presentation) throw new Error('No presentation started');
  return presentation;
};

/** The editor's model: `loaded.current` says whether its map has loaded. */
const makeModel = (loaded: { current: boolean }): Model =>
  ({
    isMapLoadded: () => loaded.current,
    getDesigner: () => ({ startPresentation }),
  }) as unknown as Model;

const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => {
    document.body.dispatchEvent(event);
  });
  return event;
};

const presentParam = () => new URL(window.location.href).searchParams.get('present');

// Full screen, as a browser that allows it: requestFullscreen and exitFullscreen settle at once.
const fullscreen = {
  element: null as Element | null,
  enabled: true,
  refuse: false,
};
const setFullscreen = (element: Element | null) => {
  fullscreen.element = element;
  act(() => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};

beforeAll(() => {
  Object.defineProperty(document, 'fullscreenEnabled', {
    configurable: true,
    get: () => fullscreen.enabled,
  });
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => fullscreen.element,
  });
});

beforeEach(() => {
  presentations = [];
  startPresentation.mockClear();
  (trackEditorInteraction as jest.Mock).mockClear();
  fullscreen.element = null;
  fullscreen.enabled = true;
  fullscreen.refuse = false;
  document.documentElement.requestFullscreen = jest.fn(() =>
    fullscreen.refuse ? Promise.reject(new Error('denied')) : Promise.resolve(),
  );
  document.exitFullscreen = jest.fn(() => Promise.resolve());
  window.history.replaceState(null, '', '/c/maps/7/edit');
  // The hook frames the first slide again on the next frame.
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0);
    return 1;
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  while (DesignerKeyboard.isDisabled()) {
    DesignerKeyboard.resume();
  }
});

/** Renders the hook as the editor does: `available` once the model's map has loaded. */
const render = (search = '', loaded = true) => {
  const state = { current: loaded };
  const model = makeModel(state);
  const params = new URLSearchParams(search);
  const hook = renderHook(
    ({ available }: { available: boolean }) => usePresentation(model, params, available),
    { initialProps: { available: loaded } },
  );
  return {
    ...hook,
    /** The map loads, or another one starts loading. */
    load: (value: boolean) => {
      state.current = value;
      hook.rerender({ available: value });
    },
  };
};

describe('readPresentationLink', () => {
  it.each([
    ['', undefined],
    ['?view=outline', undefined],
    ['?present', {}],
    ['?present=', {}],
    ['?present=12', { at: 12 }],
    ['?present=overview', { at: 'overview' }],
    ['?present=intro', {}],
    ['?present=-3', {}],
  ])('reads %p as %p', (search, expected) => {
    expect(readPresentationLink(new URLSearchParams(search))).toEqual(expected);
  });
});

describe('usePresentation', () => {
  describe('start and stop', () => {
    it('is not presenting until started', () => {
      const { result } = render();
      expect(result.current.current).toBeUndefined();
      expect(startPresentation).not.toHaveBeenCalled();
    });

    it('presents from the first slide', () => {
      const { result } = render();
      act(() => result.current.start());

      expect(startPresentation).toHaveBeenCalledWith({});
      expect(result.current.current).toEqual({ slide: 0, count: 4 });
      expect(trackEditorInteraction).toHaveBeenCalledWith('presentation_start', '4');
    });

    it('frames the first slide again once the editor has made room for it', () => {
      const { result } = render();
      act(() => result.current.start());
      expect(latest().goTo).toHaveBeenCalledWith(0);
    });

    it('ends, and says so', () => {
      const { result } = render();
      act(() => result.current.start());
      act(() => result.current.stop());

      expect(result.current.current).toBeUndefined();
      expect(latest().active).toBe(false);
      expect(trackEditorInteraction).toHaveBeenCalledWith('presentation_end', '1');
    });

    it('does nothing before the map has loaded', () => {
      const { result } = render('', false);
      act(() => result.current.start());
      expect(startPresentation).not.toHaveBeenCalled();
      expect(result.current.current).toBeUndefined();
    });

    it('follows the slide the presentation shows', () => {
      const { result } = render();
      act(() => result.current.start());
      act(() => result.current.next());
      act(() => result.current.next());
      expect(result.current.current).toEqual({ slide: 2, count: 4 });
      act(() => result.current.previous());
      expect(result.current.current).toEqual({ slide: 1, count: 4 });
    });
  });

  describe('keys', () => {
    it.each(['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'])('%p goes forward', (key) => {
      const { result } = render();
      act(() => result.current.start());
      const event = press(key);

      expect(result.current.current?.slide).toBe(1);
      expect(event.defaultPrevented).toBe(true);
    });

    it.each([
      ['ArrowLeft', {}],
      ['ArrowUp', {}],
      ['PageUp', {}],
      ['Backspace', {}],
      [' ', { shiftKey: true }],
    ])('%p (%p) goes back', (key, init) => {
      const { result } = render();
      act(() => result.current.start());
      press('End');
      press(key, init);
      expect(result.current.current?.slide).toBe(2);
    });

    it('Home and End go to the first and the last slide', () => {
      const { result } = render();
      act(() => result.current.start());
      press('End');
      expect(result.current.current?.slide).toBe(3);
      press('Home');
      expect(result.current.current?.slide).toBe(0);
    });

    it('Escape ends the presentation', () => {
      const { result } = render();
      act(() => result.current.start());
      press('Escape');
      expect(result.current.current).toBeUndefined();
    });

    it("leaves the browser's own shortcuts alone", () => {
      const { result } = render();
      act(() => result.current.start());
      [{ metaKey: true }, { ctrlKey: true }, { altKey: true }].forEach((init) => {
        const event = press('ArrowRight', init);
        expect(event.defaultPrevented).toBe(false);
      });
      expect(result.current.current?.slide).toBe(0);
    });

    it("keeps the keys from the map and the page's other listeners", () => {
      const { result } = render();
      const later = jest.fn();
      document.addEventListener('keydown', later);
      act(() => result.current.start());
      press('ArrowRight');
      press('x');
      document.removeEventListener('keydown', later);

      // Only the key the presentation does not use goes on.
      expect(later).toHaveBeenCalledTimes(1);
    });

    it("pauses the map's shortcuts while presenting", () => {
      const { result } = render();
      expect(DesignerKeyboard.isDisabled()).toBe(false);
      act(() => result.current.start());
      expect(DesignerKeyboard.isDisabled()).toBe(true);
      act(() => result.current.stop());
      expect(DesignerKeyboard.isDisabled()).toBe(false);
    });

    it('lets the keys go once the presentation ends', () => {
      const { result } = render();
      act(() => result.current.start());
      press('Escape');
      const event = press('ArrowRight');
      expect(event.defaultPrevented).toBe(false);
    });

    it('lets the keys go when the editor goes away', () => {
      const { result, unmount } = render();
      act(() => result.current.start());
      unmount();

      expect(DesignerKeyboard.isDisabled()).toBe(false);
      expect(press('ArrowRight').defaultPrevented).toBe(false);
    });
  });

  describe('address', () => {
    it("names the slide by its topic, and keeps the page's other parameters", () => {
      window.history.replaceState(null, '', '/c/maps/7/edit?view=outline');
      const { result } = render();
      act(() => result.current.start());
      expect(presentParam()).toBe('0');

      press('ArrowRight');
      press('ArrowRight');
      expect(presentParam()).toBe('3');
      press('End');
      expect(presentParam()).toBe('overview');
      expect(new URL(window.location.href).searchParams.get('view')).toBe('outline');
    });

    it('forgets the slide once the presentation ends', () => {
      const { result } = render();
      act(() => result.current.start());
      press('Escape');
      expect(presentParam()).toBeNull();
    });

    it('replaces the history entry rather than adding one per slide', () => {
      const { result } = render();
      const { length } = window.history;
      act(() => result.current.start());
      press('ArrowRight');
      press('ArrowRight');
      expect(window.history.length).toBe(length);
    });
  });

  describe('presentation links', () => {
    it("opens on the slide of the link's topic once the map has loaded", () => {
      const { result, load } = render('?present=3', false);
      expect(startPresentation).not.toHaveBeenCalled();

      load(true);
      expect(startPresentation).toHaveBeenCalledWith({ at: 3 });
      expect(result.current.current).toEqual({ slide: 2, count: 4 });
    });

    it('opens on the overview', () => {
      const { result } = render('?present=overview');
      expect(result.current.current?.slide).toBe(3);
    });

    it('opens on the first slide with no topic', () => {
      render('?present');
      expect(startPresentation).toHaveBeenCalledWith({});
    });

    it('opens once: ending it does not start it again', () => {
      const { result, load } = render('?present=1');
      act(() => result.current.stop());
      load(false);
      load(true);
      expect(startPresentation).toHaveBeenCalledTimes(1);
    });

    it('does not ask for full screen, which needs a click', () => {
      render('?present=1');
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    });

    it('opens nothing without the parameter', () => {
      render('?node=3');
      expect(startPresentation).not.toHaveBeenCalled();
    });
  });

  describe('full screen', () => {
    it('asks for full screen when started from a click', () => {
      const { result } = render();
      act(() => result.current.start());
      expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    });

    it('presents in the window when the browser refuses full screen', async () => {
      fullscreen.refuse = true;
      const { result } = render();
      await act(async () => result.current.start());
      expect(result.current.current).toEqual({ slide: 0, count: 4 });
    });

    it('ends the presentation when the page leaves full screen (Esc, in the browser)', () => {
      const { result } = render();
      act(() => result.current.start());
      setFullscreen(document.documentElement);
      expect(result.current.fullscreen).toBe(true);

      setFullscreen(null);
      expect(result.current.current).toBeUndefined();
      expect(result.current.fullscreen).toBe(false);
    });

    it('keeps presenting when the presenter leaves full screen with the button', () => {
      const { result } = render();
      act(() => result.current.start());
      setFullscreen(document.documentElement);

      act(() => result.current.toggleFullscreen?.());
      expect(document.exitFullscreen).toHaveBeenCalled();
      setFullscreen(null);
      expect(result.current.current).toEqual({ slide: 0, count: 4 });
    });

    it('enters full screen again with the button', () => {
      const { result } = render('?present=1');
      act(() => result.current.toggleFullscreen?.());
      expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    });

    it('leaves the full screen it entered when the presentation ends', () => {
      const { result } = render();
      act(() => result.current.start());
      setFullscreen(document.documentElement);
      press('Escape');
      expect(document.exitFullscreen).toHaveBeenCalled();
    });

    it('leaves alone a full screen the page was already in', () => {
      fullscreen.element = document.documentElement;
      const { result } = render();
      act(() => result.current.start());
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
      act(() => result.current.stop());
      expect(document.exitFullscreen).not.toHaveBeenCalled();
    });

    it('offers no full screen where the page may not (a frame that forbids it)', () => {
      fullscreen.enabled = false;
      const { result } = render();
      act(() => result.current.start());
      expect(result.current.toggleFullscreen).toBeUndefined();
      expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
      expect(result.current.current).toEqual({ slide: 0, count: 4 });
    });
  });
});
