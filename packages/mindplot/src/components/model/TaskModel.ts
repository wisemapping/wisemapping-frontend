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
import type { FeatureAttributes } from './FeatureModel';
import FeatureModel from './FeatureModel';
import { isDueDate } from './taskDueDate';

/** The progress of a new task: not started. */
export const NOT_STARTED = 0;

/** The progress of a finished task. */
export const DONE = 100;

/** The priorities of a task, from the highest: the ones of XMind and MindManager. */
export const PRIORITIES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** What a task holds. */
export type TaskState = {
  /** A whole percentage, 0 to 100. */
  progress: number;
  /** One of PRIORITIES. */
  priority: number | undefined;
  /** The day it is due, YYYY-MM-DD: a day of the calendar, the same one everywhere. */
  dueDate: string | undefined;
};

/** A change of a task: what it leaves out stays, and what it sets to undefined is cleared. */
export type TaskChange = Partial<TaskState>;

/**
 * Marks a topic as a task, with its progress as a whole percentage (0 to 100) and, if set, its
 * priority and the day it is due. A topic has one at most. The progress of a topic with task
 * children is worked out from them: see taskProgressOf.
 */
class TaskModel extends FeatureModel {
  constructor(attributes: FeatureAttributes = {}) {
    super('task');
    this.applyProgress(attributes['progress'] ?? NOT_STARTED);
    ['priority', 'due'].forEach((key) => {
      if (attributes[key] !== undefined) {
        this.applyAttribute(key, attributes[key]);
      }
    });
  }

  getProgress(): number {
    return Number(this.getAttribute('progress'));
  }

  setProgress(progress: number): void {
    const percentage = Math.round(Math.min(DONE, Math.max(NOT_STARTED, progress)));
    this.setAttribute('progress', String(percentage));
  }

  getPriority(): number | undefined {
    const priority = this.getAttribute('priority');
    return priority === undefined ? undefined : Number(priority);
  }

  getDueDate(): string | undefined {
    return this.getAttribute('due');
  }

  getState(): TaskState {
    return {
      progress: this.getProgress(),
      priority: this.getPriority(),
      dueDate: this.getDueDate(),
    };
  }

  setState({ progress, priority, dueDate }: TaskState): void {
    this.setAttributes({ progress, priority, due: dueDate });
  }

  /** Sets a progress read from untrusted input: one that is not a number is a task not started. */
  private applyProgress(value: unknown): void {
    const progress = String(value).trim() === '' ? NaN : Number(value);
    if (Number.isFinite(progress)) {
      this.setProgress(progress);
    } else {
      console.warn(`Invalid task progress '${value}', the task is loaded as not started.`);
      this.setProgress(NOT_STARTED);
    }
  }

  override applyAttribute(key: string, value: unknown): void {
    if (key === 'progress') {
      this.applyProgress(value);
    } else if (key === 'priority' && !PRIORITIES.includes(Number(value))) {
      console.warn(`Invalid task priority '${value}', it is ignored.`);
    } else if (key === 'due' && !isDueDate(String(value))) {
      console.warn(`Invalid task due date '${value}', it is ignored.`);
    } else {
      super.applyAttribute(key, String(value));
    }
  }
}

export default TaskModel;
