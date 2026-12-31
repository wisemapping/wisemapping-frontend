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

/**
 * @jest-environment jsdom
 */
import { act, fireEvent, screen } from '@testing-library/react';
import type { Designer } from '@wisemapping/mindplot';
import TaskEditor from '../../../src/components/action-widget/pane/task-editor';
import { renderPane } from './helpers';

type FakeTask = {
  progress?: number;
  priority?: number;
  dueDate?: string;
  derived?: boolean;
  fixed?: boolean;
};

/** A designer with these topics selected: a task, or undefined for a topic that is not one. */
const designerWith = (...initial: (FakeTask | undefined)[]) => {
  let tasks = initial;
  const listeners = new Set<() => void>();
  const spies = {
    toggleTask: jest.fn(),
    setTaskProgress: jest.fn(),
    changeTask: jest.fn(),
    setTasksToCentral: jest.fn(),
  };
  let tasksToCentral = false;
  const designer = {
    ...spies,
    isTasksToCentral: () => tasksToCentral,
    getModel: () => ({
      filterSelectedTopics: () =>
        tasks.map((task) => ({
          getTask: () => task,
          isTaskProgressDerived: () => task?.derived === true,
          isTaskSumFixed: () => task?.fixed === true,
          getShownTaskProgress: () => task?.progress,
        })),
    }),
    addEvent: (event: string, listener: () => void) => {
      if (event === 'modelUpdate') {
        listeners.add(listener);
      }
    },
    removeEvent: (_event: string, listener: () => void) => listeners.delete(listener),
  } as unknown as Designer;
  const update = (...next: (FakeTask | undefined)[]) =>
    act(() => {
      tasks = next;
      listeners.forEach((listener) => listener());
    });
  const updateTasksToCentral = (value: boolean) =>
    act(() => {
      tasksToCentral = value;
      listeners.forEach((listener) => listener());
    });
  return { designer, update, updateTasksToCentral, listeners, ...spies };
};

const show = (...tasks: (FakeTask | undefined)[]) => {
  const fake = designerWith(...tasks);
  const closeModal = jest.fn();
  const view = renderPane(<TaskEditor designer={fake.designer} closeModal={closeModal} />);
  return { ...fake, ...view, closeModal };
};

const taskSwitch = () => screen.getByRole<HTMLInputElement>('switch', { name: 'Task' });
const priority = (value: number) => screen.getByRole('button', { name: `Priority ${value}` });
const pressed = () =>
  screen
    .getAllByRole('button', { pressed: true })
    .map((button) => button.getAttribute('aria-label'));
const dueDate = () => screen.getByLabelText<HTMLInputElement>('Due date');

const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Progress' });

describe('TaskEditor', () => {
  it('sets the progress, and shows the one of the map', () => {
    const { setTaskProgress, update } = show({ progress: 60 });
    expect(slider().value).toBe('60');
    expect(screen.getByText('60%')).toBeTruthy();

    fireEvent.change(slider(), { target: { value: '70' } });
    expect(setTaskProgress).toHaveBeenCalledTimes(1);
    expect(setTaskProgress).toHaveBeenCalledWith(70);
    update({ progress: 70 });
    expect(screen.getByText('70%')).toBeTruthy();
  });

  it('shows the progress worked out from the subtopics, which can not be changed', () => {
    show({ progress: 100 / 3, derived: true });
    expect(screen.getByText('33%')).toBeTruthy();
    expect(slider().disabled).toBe(true);
  });

  it('sets the progress of the selected topics that have their own', () => {
    show({ progress: 100 / 3, derived: true }, { progress: 40 });
    expect(screen.getByText('40%')).toBeTruthy();
    expect(slider().disabled).toBe(false);
  });

  it('shows no percentage for topics that differ', () => {
    show({ progress: 20 }, { progress: 40 });
    expect(screen.queryByText(/%$/)).toBeNull();
  });

  it('makes the topic a task and follows the map', () => {
    const { toggleTask, update } = show(undefined);
    expect(taskSwitch().checked).toBe(false);

    fireEvent.click(taskSwitch());
    expect(toggleTask).toHaveBeenCalledTimes(1);

    update({ priority: 3, dueDate: '2026-12-28' });
    expect(taskSwitch().checked).toBe(true);
    expect(pressed()).toEqual(['Priority 3']);
    expect(dueDate().value).toBe('2026-12-28');
  });

  it('sets a priority, and clears it when it is pressed again', () => {
    const { changeTask } = show({ priority: 1 });

    fireEvent.click(priority(2));
    expect(changeTask).toHaveBeenLastCalledWith({ priority: 2 });
    fireEvent.click(priority(1));
    expect(changeTask).toHaveBeenLastCalledWith({ priority: undefined });
  });

  it('sets the due date and clears it', () => {
    const { changeTask, update } = show({});

    fireEvent.change(dueDate(), { target: { value: '2027-01-15' } });
    expect(changeTask).toHaveBeenLastCalledWith({ dueDate: '2027-01-15' });
    update({ dueDate: '2027-01-15' });
    fireEvent.change(dueDate(), { target: { value: '' } });
    expect(changeTask).toHaveBeenLastCalledWith({ dueDate: undefined });
  });

  it('waits for the whole year, and drops one left half typed', () => {
    const { changeTask } = show({ dueDate: '2026-12-28' });

    fireEvent.change(dueDate(), { target: { value: '0202-12-28' } });
    expect(dueDate().value).toBe('0202-12-28');
    expect(changeTask).not.toHaveBeenCalled();
    fireEvent.blur(dueDate());
    expect(dueDate().value).toBe('2026-12-28');
  });

  it('explains a progress worked out from the subtopics, and still takes a priority', () => {
    const { changeTask } = show({ derived: true, fixed: true });

    expect(taskSwitch().checked).toBe(true);
    expect(taskSwitch().disabled).toBe(true);
    expect(screen.getByText('Its progress is worked out from its subtopics.')).toBeTruthy();
    fireEvent.click(priority(4));
    expect(changeTask).toHaveBeenCalledWith({ priority: 4 });
  });

  it('can stop summing up the subtopics of a task', () => {
    const { toggleTask } = show({ progress: 50, derived: true });
    expect(taskSwitch().checked).toBe(true);
    expect(slider().disabled).toBe(true);
    fireEvent.click(taskSwitch());
    expect(toggleTask).toHaveBeenCalledTimes(1);
  });

  it('sums up the tasks to the central topic, or not, as the map says', () => {
    const { setTasksToCentral, updateTasksToCentral } = show({});
    const checkbox = () =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: /central topic/ });
    expect(checkbox().checked).toBe(false);
    fireEvent.click(checkbox());
    expect(setTasksToCentral).toHaveBeenLastCalledWith(true);
    updateTasksToCentral(true);
    expect(checkbox().checked).toBe(true);
    fireEvent.click(checkbox());
    expect(setTasksToCentral).toHaveBeenLastCalledWith(false);
  });

  it('shows only what the selected topics share', () => {
    show({ priority: 2, dueDate: '2026-12-28' }, { priority: 2, dueDate: '2026-12-29' });
    expect(pressed()).toEqual(['Priority 2']);
    expect(dueDate().value).toBe('');
  });

  it('is off while one of the selected topics is not a task', () => {
    show({ priority: 2 }, undefined);
    expect(taskSwitch().checked).toBe(false);
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([]);
  });

  it('closes, and stops listening to the map', () => {
    const { closeModal, unmount, listeners } = show({});
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(closeModal).toHaveBeenCalledTimes(1);
    unmount();
    expect(listeners.size).toBe(0);
  });
});
