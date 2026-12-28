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
import { useEffect } from 'react';
import type { Designer } from '@wisemapping/mindplot';

const isSaveKey = ({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent): boolean =>
  (ctrlKey || metaKey) &&
  !altKey &&
  !shiftKey &&
  // By its place on a keyboard of another alphabet, where the letter is another one.
  (key.toLowerCase() === 's' || (code === 'KeyS' && !/^[a-z]$/i.test(key)));

/**
 * Everything is saved by itself: Ctrl/Cmd+S, that many press out of habit, does not open the
 * browser's dialog to save the page, wherever the focus and the pointer are. Whoever only views the
 * map keeps the key.
 */
export const useNoBrowserSave = (designer: Designer | undefined): void => {
  useEffect(() => {
    if (!designer || designer.isReadOnly()) {
      return undefined;
    }
    // Before the panels, which keep their keys for themselves.
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSaveKey(event)) {
        event.preventDefault();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [designer]);
};
