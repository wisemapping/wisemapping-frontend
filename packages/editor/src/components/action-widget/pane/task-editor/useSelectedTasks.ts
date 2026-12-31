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
import type { Designer } from '@wisemapping/mindplot';

/** The tasks of the selected topics. A value is undefined when there is none, or they differ. */
export type SelectedTasks = {
  /** Every selected topic that can be made a task, or no longer one, is a task. */
  isTask: boolean;
  /** The progress of all of them is worked out from their subtopics, so it is not set by hand. */
  isDerived: boolean;
  /** All of them sum up their subtopics because the map says so: being a task changes nothing. */
  isSumFixed: boolean;
  /** Every topic of the map with tasks under it sums them up, as far as the central one. */
  isTasksToCentral: boolean;
  /** The progress shown, 0 to 100. */
  progress: number | undefined;
  priority: number | undefined;
  dueDate: string | undefined;
};

const EVENTS = ['modelUpdate', 'onfocus', 'onblur'] as const;

const read = (designer: Designer): SelectedTasks => {
  const topics = designer.getModel().filterSelectedTopics();
  const [first, ...others] = topics.map((topic) => topic.getTask());
  const own = topics.filter((topic) => !topic.isTaskProgressDerived());
  const canToggle = topics.filter((topic) => !topic.isTaskSumFixed());
  // The progress that can be set, if any.
  const [progress, ...otherProgress] = (own.length > 0 ? own : topics).map((topic) =>
    topic.getShownTaskProgress(),
  );
  return {
    isTask: canToggle.length > 0 && canToggle.every((topic) => topic.getTask() !== undefined),
    isDerived: topics.length > 0 && own.length === 0,
    isSumFixed: topics.length > 0 && canToggle.length === 0,
    isTasksToCentral: designer.isTasksToCentral(),
    progress: otherProgress.every((other) => other === progress) ? progress : undefined,
    priority: others.every((task) => task?.priority === first?.priority)
      ? first?.priority
      : undefined,
    dueDate: others.every((task) => task?.dueDate === first?.dueDate) ? first?.dueDate : undefined,
  };
};

/** The tasks of the selection as React state, read again when it or the map changes. */
export const useSelectedTasks = (designer: Designer): SelectedTasks => {
  const store = useMemo(() => {
    let current = read(designer);
    return {
      subscribe: (onChange: () => void) => {
        const changed = () => {
          current = read(designer);
          onChange();
        };
        EVENTS.forEach((event) => designer.addEvent(event, changed));
        return () => EVENTS.forEach((event) => designer.removeEvent(event, changed));
      },
      getSnapshot: () => current,
    };
  }, [designer]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
};
