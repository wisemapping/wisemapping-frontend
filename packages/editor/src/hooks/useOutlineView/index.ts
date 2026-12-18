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

import { useCallback, useEffect, useState } from 'react';
import { isMacPlatform } from '@wisemapping/mindplot';
import { trackEditorInteraction } from '../../utils/analytics';

export type EditorView = 'map' | 'outline';

const VIEW_PARAMETER = 'view';

/** Keeps the view in the address, so a reload or a shared link opens the same one. */
const writeView = (view: EditorView): void => {
  const url = new URL(window.location.href);
  if (view === 'outline') {
    url.searchParams.set(VIEW_PARAMETER, 'outline');
  } else {
    url.searchParams.delete(VIEW_PARAMETER);
  }
  window.history.replaceState(window.history.state, '', url);
};

/**
 * Which view of the map the editor shows: the mind map or its outline. Opens on the outline
 * with `?view=outline`; Ctrl/Cmd+O switches. `available` is false while the map loads, or when
 * the outline is not offered (as on a phone): the map is shown then.
 */
export const useOutlineView = (
  initialSearchParams: URLSearchParams | undefined,
  available: boolean,
): [EditorView, (view: EditorView) => void] => {
  const [chosen, setChosen] = useState<EditorView>(() =>
    (initialSearchParams ?? new URLSearchParams(window.location.search)).get(VIEW_PARAMETER) ===
    'outline'
      ? 'outline'
      : 'map',
  );

  const setView = useCallback((next: EditorView) => {
    // Leaving the outline: the row being typed saves its text when it loses the focus.
    if (next === 'map' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    trackEditorInteraction(next === 'outline' ? 'outline_view' : 'map_view');
    setChosen(next);
    writeView(next);
  }, []);

  const shown: EditorView = available ? chosen : 'map';

  useEffect(() => {
    if (!available) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = isMacPlatform() ? event.metaKey : event.ctrlKey;
      if (mod && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'o') {
        // Not the browser's Open File.
        event.preventDefault();
        setView(shown === 'outline' ? 'map' : 'outline');
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [available, shown, setView]);

  return [shown, setView];
};
