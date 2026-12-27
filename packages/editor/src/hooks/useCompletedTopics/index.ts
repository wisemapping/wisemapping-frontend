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
import { useMemo, useSyncExternalStore } from 'react';
import type Model from '../../classes/model/editor';

/** The finished topics of the map: whether there are any, and whether they are hidden. */
export type CompletedTopics = {
  any: boolean;
  hidden: boolean;
};

const NONE: CompletedTopics = { any: false, hidden: false };

const EVENTS = ['modelUpdate', 'loadSuccess', 'completedHidden'] as const;

const read = (model: Model): CompletedTopics => {
  if (!model.isMapLoadded()) {
    return NONE;
  }
  const designer = model.getDesigner();
  return { any: designer.countCompletedTopics() > 0, hidden: designer.isCompletedHidden() };
};

/** The finished topics as React state, read again when the map changes or they are hidden. */
export const useCompletedTopics = (model: Model): CompletedTopics => {
  const store = useMemo(() => {
    let cached = read(model);
    return {
      subscribe: (onChange: () => void) => {
        const designer = model.getDesigner();
        const changed = () => {
          const next = read(model);
          if (next.any !== cached.any || next.hidden !== cached.hidden) {
            cached = next;
            onChange();
          }
        };
        EVENTS.forEach((event) => designer.addEvent(event, changed));
        // The map may have loaded between the render and this.
        changed();
        return () => EVENTS.forEach((event) => designer.removeEvent(event, changed));
      },
      getSnapshot: () => cached,
    };
  }, [model]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
};

export default useCompletedTopics;
