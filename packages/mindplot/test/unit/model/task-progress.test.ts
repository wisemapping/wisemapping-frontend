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
import Mindmap from '../../../src/components/model/Mindmap';
import type NodeModel from '../../../src/components/model/NodeModel';
import SvgImageIcon from '../../../src/components/SvgImageIcon';
import TaskModel from '../../../src/components/model/TaskModel';
import {
  addTask,
  nextTaskStep,
  progressOfIcon,
  taskIconId,
  taskPercentage,
  taskProgressOf,
  taskQuarterOf,
  taskStepOf,
} from '../../../src/components/model/taskProgress';

describe('TaskModel', () => {
  it('is not started by default', () => {
    expect(new TaskModel().getAttributes()).toEqual({ progress: '0' });
  });

  it.each([
    ['50', 50],
    ['12.5', 13],
    ['-10', 0],
    ['150', 100],
  ])('reads the progress %p as %p', (progress, expected) => {
    expect(new TaskModel({ progress }).getProgress()).toBe(expected);
  });

  it.each(['', ' ', 'half', 'NaN', 'Infinity'])(
    'loads the invalid progress %p as not started',
    (progress) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect(new TaskModel({ progress }).getProgress()).toBe(0);
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    },
  );
});

describe('taskProgressOf', () => {
  let nextId = 1;
  const topic = (progress?: number, children: NodeModel[] = []): NodeModel => {
    const result = new Mindmap('tasks').createNode('MainTopic', nextId++);
    if (progress !== undefined) {
      addTask(result, progress);
    }
    children.forEach((child) => result.append(child));
    return result;
  };

  it('is undefined for a topic that is not a task', () => {
    expect(taskProgressOf(topic(undefined, [topic(), topic()]))).toBeUndefined();
  });

  it('is the progress of the task of a topic without task children', () => {
    expect(taskProgressOf(topic(60, [topic()]))).toEqual({ progress: 60, derived: false });
  });

  it('is the average of the task children, ignoring the others and its own progress', () => {
    expect(taskProgressOf(topic(10, [topic(100), topic(50), topic()]))).toEqual({
      progress: 75,
      derived: true,
    });
  });

  it('counts a child with its own average, whatever the number of its subtopics', () => {
    const half = topic(undefined, [topic(100), topic(0), topic(50), topic(50)]);
    expect(taskProgressOf(topic(undefined, [half, topic(100)]))).toEqual({
      progress: 75,
      derived: true,
    });
  });

  it('is exactly done when every child is', () => {
    const done = topic(undefined, [topic(100), topic(100), topic(100)]);
    expect(taskProgressOf(done)?.progress).toBe(100);
  });
});

describe('the steps of a task', () => {
  it.each([
    [0, 0, 0, 25, '0%'],
    [0.4, 10, 25, 25, '1%'],
    [13, 10, 25, 25, '13%'],
    [23, 25, 25, 25, '23%'],
    [25, 25, 25, 50, '25%'],
    [33.33, 30, 25, 50, '33%'],
    [45, 50, 50, 50, '45%'],
    [50, 50, 50, 75, '50%'],
    [65, 70, 75, 75, '65%'],
    [90, 90, 75, 100, '90%'],
    [99.6, 90, 75, 100, '99%'],
    [100, 100, 100, 0, '100%'],
  ])(
    '%p is drawn as %p, is near the quarter %p, goes on to %p and reads %p',
    (progress, step, quarter, next, label) => {
      expect(taskStepOf(progress)).toBe(step);
      expect(taskQuarterOf(progress)).toBe(quarter);
      expect(taskIconId(progress)).toBe(`task_${step}`);
      expect(nextTaskStep(progress)).toBe(next);
      expect(taskPercentage(progress)).toBe(label);
    },
  );
});

describe('progressOfIcon', () => {
  it.each([
    ['task_0', 0],
    ['task_75', 75],
    ['Task_100', 100],
    // A name drawn as task_100.
    ['check-circle', 100],
  ])('reads the icon %p as %p', (id, progress) => {
    expect(progressOfIcon(id)).toBe(progress);
  });

  it.each(['flag_blue', 'task_33', 'task_', 'constructor', ''])(
    'does not take the icon %p for a progress',
    (id) => {
      expect(progressOfIcon(id)).toBeUndefined();
    },
  );
});

it.each([0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100])(
  'has an icon for %p%, which stands for it',
  (progress) => {
    expect(taskIconId(progress)).toBe(`task_${progress}`);
    expect(progressOfIcon(`task_${progress}`)).toBe(progress);
    expect(SvgImageIcon.getImageUrl(`task_${progress}`)).toContain(`task_${progress}`);
  },
);
