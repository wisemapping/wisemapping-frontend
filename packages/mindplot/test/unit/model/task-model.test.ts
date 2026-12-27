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
import TaskModel from '../../../src/components/model/TaskModel';
import {
  isDueDate,
  isPast,
  longDueDate,
  shortDueDate,
  today,
} from '../../../src/components/model/taskDueDate';

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the priority and the due date of a task', () => {
  it('are read from the map', () => {
    const task = new TaskModel({ progress: '50', priority: '1', due: '2026-12-27' });
    expect(task.getState()).toEqual({ progress: 50, priority: 1, dueDate: '2026-12-27' });
  });

  it('are optional', () => {
    const task = new TaskModel({ progress: '50' });
    expect(task.getState()).toEqual({ progress: 50, priority: undefined, dueDate: undefined });
    expect(task.getAttributes()).toEqual({ progress: '50' });
  });

  it.each(['0', '10', '1.5', '', 'high'])('ignores the priority %p', (priority) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(new TaskModel({ progress: '0', priority }).getPriority()).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it.each(['2026-02-30', '27/12/2026', '2026-1-1', '', 'tomorrow'])(
    'ignores the due date %p',
    (due) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect(new TaskModel({ progress: '0', due }).getDueDate()).toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it('are cleared by a state without them', () => {
    const task = new TaskModel({ progress: '50', priority: '1', due: '2026-12-27' });
    task.setState({ progress: 75, priority: undefined, dueDate: undefined });
    expect(task.getAttributes()).toEqual({ progress: '75' });
  });
});

describe('a due date', () => {
  it('is a day that exists', () => {
    expect(['2028-02-29', '2026-02-29', '2026-13-01'].map(isDueDate)).toEqual([true, false, false]);
  });

  it('is past the day after, by the clock of the user', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 27, 23, 59) });
    expect(today()).toBe('2026-12-27');
    expect(['2026-12-26', '2026-12-27', '2026-12-28'].map(isPast)).toEqual([true, false, false]);
  });

  it('reads in the language of the user, with the year when it is another one', () => {
    jest.useFakeTimers({ now: new Date(2026, 5, 1) });
    expect(shortDueDate('2026-12-27', 'en')).toBe('Dec 27');
    expect(shortDueDate('2027-01-05', 'en')).toBe('Jan 5, 2027');
    expect(shortDueDate('2026-12-27', 'es')).toBe('27 dic');
    expect(longDueDate('2026-12-27', 'fr')).toBe('27 décembre 2026');
  });
});
