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

import type { EditorConfiguration } from '@wisemapping/editor';

type EditorModel = NonNullable<EditorConfiguration['model']>;

/** The longest that an action waits for the map to be saved. */
export const SAVED_TIMEOUT_MS = 3000;

/** Resolves once everything done on the map is in the database, or after a while. */
export const whenSaved = async (
  model: Pick<EditorModel, 'flushPendingChangesOnce' | 'getSaveState' | 'subscribeSaveState'>,
): Promise<void> => {
  void model.flushPendingChangesOnce();
  await new Promise<void>((resolve) => {
    let stop = (): void => undefined;
    const end = () => {
      window.clearTimeout(timer);
      stop();
      resolve();
    };
    const timer = window.setTimeout(end, SAVED_TIMEOUT_MS);
    const check = () => {
      if (model.getSaveState() === 'saved') {
        end();
      }
    };
    stop = model.subscribeSaveState(check);
    check();
  });
};
