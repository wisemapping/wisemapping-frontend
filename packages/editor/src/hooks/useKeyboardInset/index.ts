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

import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void): (() => void) => {
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', onChange);
  viewport?.addEventListener('scroll', onChange);
  return () => {
    viewport?.removeEventListener('resize', onChange);
    viewport?.removeEventListener('scroll', onChange);
  };
};

const read = (): number => {
  const viewport = window.visualViewport;
  // The page can also be zoomed: what is out of sight then is not under a keyboard.
  if (!viewport || viewport.scale > 1.01) {
    return 0;
  }
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
};

/**
 * How much of the bottom of the page the keyboard of a touch screen covers, in pixels: the page
 * keeps its size when it opens, so what sticks to the bottom has to go up by this.
 */
export const useKeyboardInset = (): number => useSyncExternalStore(subscribe, read);

export default useKeyboardInset;
