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

import { useCallback, useState } from 'react';
import { readStorage, writeStorage } from '../../../utils/storage';

export type MapsView = 'list' | 'grid';

const STORAGE_KEY = 'mapsView';

/** A grid of 12 has no holes with 2, 3, 4 or 6 maps in a row. */
export const ROWS_PER_PAGE: Record<MapsView, number> = { list: 10, grid: 12 };

/** How the maps are shown, as thumbnails at first: the choice is still there the next time. */
export const useMapsView = (): [MapsView, (view: MapsView) => void] => {
  const [view, setView] = useState<MapsView>(() =>
    readStorage(STORAGE_KEY) === 'list' ? 'list' : 'grid',
  );
  const changeView = useCallback((next: MapsView): void => {
    setView(next);
    writeStorage(STORAGE_KEY, next);
  }, []);
  return [view, changeView];
};
