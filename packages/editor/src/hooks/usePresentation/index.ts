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

import { useCallback, useEffect, useRef, useState } from 'react';
import { DesignerKeyboard } from '@wisemapping/mindplot';
import type { Presentation, SlideKey } from '@wisemapping/mindplot';
import type Model from '../../classes/model/editor';
import { trackEditorInteraction } from '../../utils/analytics';

const PRESENT_PARAMETER = 'present';

/** Where `?present=` opens: a topic's slide, the overview, or the first slide (no value). */
export type PresentationLink = { at?: SlideKey };

/** Reads `?present=<topic id | overview>`: undefined when the page is not a presentation link. */
export const readPresentationLink = (params: URLSearchParams): PresentationLink | undefined => {
  const value = params.get(PRESENT_PARAMETER);
  if (value === null) {
    return undefined;
  }
  if (value === 'overview') {
    return { at: 'overview' };
  }
  return /^\d+$/.test(value) ? { at: Number(value) } : {};
};

/** Keeps the slide in the address, so a reload or a shared link opens it; none removes it. */
const writePresentationLink = (key: SlideKey | undefined): void => {
  const url = new URL(window.location.href);
  if (key === undefined) {
    url.searchParams.delete(PRESENT_PARAMETER);
  } else {
    url.searchParams.set(PRESENT_PARAMETER, String(key));
  }
  window.history.replaceState(window.history.state, '', url);
};

type Move = 'next' | 'previous' | 'first' | 'last' | 'stop';

/** The keys of a presentation: those of the slide tools people already know. */
const moveOf = (event: KeyboardEvent): Move | undefined => {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return undefined;
  }
  switch (event.key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case 'Enter':
      return 'next';
    case ' ':
      return event.shiftKey ? 'previous' : 'next';
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'Backspace':
      return 'previous';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    case 'Escape':
      return 'stop';
    default:
      return undefined;
  }
};

export type PresentationSlide = {
  /** The slide shown, from 0. */
  slide: number;
  count: number;
};

export type PresentationControls = {
  /** The slide shown, while presenting. */
  current: PresentationSlide | undefined;
  /** Presents the map, in full screen when the page may: call it from a click. */
  start: () => void;
  stop: () => void;
  next: () => void;
  previous: () => void;
  fullscreen: boolean;
  /** Enters or leaves full screen; undefined where the page can not (a frame that forbids it). */
  toggleFullscreen: (() => void) | undefined;
};

const canFullscreen = (): boolean => Boolean(document.fullscreenEnabled);

const requestFullscreen = (): void => {
  if (!canFullscreen() || document.fullscreenElement) {
    return;
  }
  // A refusal only means presenting in the window.
  document.documentElement.requestFullscreen().catch(() => undefined);
};

/**
 * Presents the map (see mindplot's Presentation), driven by the keys, the address and full
 * screen. Opens on a slide with `?present=<topic id>`, `?present=overview` or `?present`, once
 * `available` (the map has loaded); a link can not enter full screen, which needs a click. While
 * it runs, the slide is kept in the address, the map's own shortcuts are paused, and leaving
 * full screen (the browser takes Esc there) ends it.
 */
export const usePresentation = (
  model: Model | undefined,
  initialSearchParams: URLSearchParams | undefined,
  available: boolean,
): PresentationControls => {
  const [presentation, setPresentation] = useState<Presentation | undefined>();
  const [current, setCurrent] = useState<PresentationSlide | undefined>();
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const linkRef = useRef(
    readPresentationLink(initialSearchParams ?? new URLSearchParams(window.location.search)),
  );
  // Whether this presentation put the page in full screen, and whether it is leaving it.
  const enteredFullscreenRef = useRef(false);
  const leavingFullscreenRef = useRef(false);

  const begin = useCallback(
    (options: PresentationLink): void => {
      if (!model?.isMapLoadded()) {
        return;
      }
      const started = model.getDesigner().startPresentation(options);
      trackEditorInteraction('presentation_start', String(started.getSlideCount()));
      setPresentation(started);
      setCurrent({ slide: started.getSlide(), count: started.getSlideCount() });
      writePresentationLink(started.keyOf());
    },
    [model],
  );

  const exitFullscreen = useCallback((): void => {
    if (document.fullscreenElement) {
      leavingFullscreenRef.current = true;
      document.exitFullscreen().catch(() => {
        leavingFullscreenRef.current = false;
      });
    }
  }, []);

  // Follow the presentation: its slide in the state and the address, the map's keys paused.
  useEffect(() => {
    if (!presentation) {
      return undefined;
    }
    const sync = () => {
      if (presentation.isActive()) {
        setCurrent({ slide: presentation.getSlide(), count: presentation.getSlideCount() });
        writePresentationLink(presentation.keyOf());
        return;
      }
      trackEditorInteraction('presentation_end', String(presentation.getSlide() + 1));
      setPresentation(undefined);
      setCurrent(undefined);
      writePresentationLink(undefined);
      if (enteredFullscreenRef.current) {
        enteredFullscreenRef.current = false;
        exitFullscreen();
      }
    };
    const unsubscribe = presentation.subscribe(sync);
    DesignerKeyboard.pause();
    // The first slide was framed before the editor hid its toolbars and showed the presenter's:
    // frame it again, now that they are where they will stay.
    const frame = window.requestAnimationFrame(() => {
      presentation.goTo(presentation.getSlide());
    });
    return () => {
      window.cancelAnimationFrame(frame);
      unsubscribe();
      DesignerKeyboard.resume();
    };
  }, [presentation, exitFullscreen]);

  // A presentation link opens once the map has loaded.
  useEffect(() => {
    const options = linkRef.current;
    if (!available || !options) {
      return;
    }
    linkRef.current = undefined;
    begin(options);
  }, [available, begin]);

  // The keys, before the page's own (captured), and only while presenting.
  useEffect(() => {
    if (!presentation) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const move = moveOf(event);
      if (!move) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      switch (move) {
        case 'next':
          presentation.next();
          break;
        case 'previous':
          presentation.previous();
          break;
        case 'first':
          presentation.goTo(0);
          break;
        case 'last':
          presentation.goTo(presentation.getSlideCount() - 1);
          break;
        case 'stop':
          presentation.stop();
          break;
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [presentation]);

  // Leaving full screen ends the presentation, unless the presenter only left full screen.
  useEffect(() => {
    const onChange = () => {
      const on = Boolean(document.fullscreenElement);
      setFullscreen(on);
      if (on) {
        return;
      }
      const onPurpose = leavingFullscreenRef.current;
      leavingFullscreenRef.current = false;
      if (!onPurpose && enteredFullscreenRef.current) {
        enteredFullscreenRef.current = false;
        presentation?.stop();
      }
      enteredFullscreenRef.current = false;
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [presentation]);

  const start = useCallback(() => {
    if (canFullscreen() && !document.fullscreenElement) {
      enteredFullscreenRef.current = true;
      requestFullscreen();
    }
    begin({});
  }, [begin]);

  const stop = useCallback(() => presentation?.stop(), [presentation]);
  const next = useCallback(() => presentation?.next(), [presentation]);
  const previous = useCallback(() => presentation?.previous(), [presentation]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      enteredFullscreenRef.current = false;
      exitFullscreen();
    } else {
      enteredFullscreenRef.current = true;
      requestFullscreen();
    }
  }, [exitFullscreen]);

  return {
    current,
    start,
    stop,
    next,
    previous,
    fullscreen,
    toggleFullscreen: canFullscreen() ? toggleFullscreen : undefined,
  };
};

export default usePresentation;
