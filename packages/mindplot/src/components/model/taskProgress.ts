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
import type INodeModel from './INodeModel';
import type NodeModel from './NodeModel';
import TaskModel, { DONE, NOT_STARTED, PRIORITIES } from './TaskModel';
import { isPast } from './taskDueDate';
import { mapIconNameToAsset } from '../IconMapping';

/** The progress a topic shows, from 0 to 100. */
export type TaskProgress = {
  progress: number;
  /** Worked out from the task children, so it is not set by hand. */
  derived: boolean;
};

/** The progress of topics already worked out, so that a walk of the whole map visits each once. */
export type TaskProgressCache = Map<INodeModel, TaskProgress | undefined>;

/** The steps a task is drawn in, and goes through on click. */
const STEPS: readonly number[] = [NOT_STARTED, 25, 50, 75, DONE];

/**
 * The progress a topic shows. With task children it is their average: the children that are not
 * tasks do not count, and those that have task children count with their own average. Otherwise it
 * is the progress of its task, undefined when it is not one.
 *
 * It is never stored: a topic whose task children are gone shows its own progress again.
 */
export const taskProgressOf = (
  topic: INodeModel,
  cache: TaskProgressCache = new Map(),
): TaskProgress | undefined => {
  if (cache.has(topic)) {
    return cache.get(topic);
  }
  const children = topic
    .getChildren()
    .map((child) => taskProgressOf(child, cache)?.progress)
    .filter((progress) => progress !== undefined);

  let result: TaskProgress | undefined;
  if (children.length > 0) {
    const total = children.reduce((sum, progress) => sum + progress, 0);
    result = { progress: total / children.length, derived: true };
  } else {
    const task = topic.getFeatures().find((feature) => feature.isOfType('task'));
    result = task && { progress: task.getProgress(), derived: false };
  }
  cache.set(topic, result);
  return result;
};

/**
 * The step a progress is drawn as: the nearest one, but only a task not started looks not started
 * and only a finished one looks finished.
 */
export const taskStepOf = (progress: number): number => {
  if (progress <= NOT_STARTED) {
    return NOT_STARTED;
  }
  if (progress >= DONE) {
    return DONE;
  }
  return Math.min(75, Math.max(25, Math.round(progress / 25) * 25));
};

/** The step after the one a progress is drawn as; the first one after the last. */
export const nextTaskStep = (progress: number): number =>
  STEPS[(STEPS.indexOf(taskStepOf(progress)) + 1) % STEPS.length] ?? NOT_STARTED;

/** The progress as a whole percentage to read. As drawn, 0% and 100% are only the exact ones. */
export const taskPercentage = (progress: number): string => {
  const started = progress > NOT_STARTED && progress < DONE;
  return `${started ? Math.min(99, Math.max(1, Math.round(progress))) : progress}%`;
};

/** The image of a progress: one of the "task" family of icons. */
export const taskIconId = (progress: number): string => `task_${taskStepOf(progress)}`;

/**
 * The progress an icon id stands for, undefined when it is another icon. Before tasks existed the
 * progress was an icon like any other (task_0 ... task_100, or a name drawn as one of them): the
 * saved maps still have them, and the icon gallery still offers them.
 */
export const progressOfIcon = (iconId: string): number | undefined => {
  const progress = /^task_(\d+)$/.exec(mapIconNameToAsset(iconId.toLowerCase()))?.[1];
  return progress === undefined || !STEPS.includes(Number(progress)) ? undefined : Number(progress);
};

/** What a topic shows of its task: its progress, and the priority and the due date it was given. */
export type ShownTask = TaskProgress & {
  priority: number | undefined;
  dueDate: string | undefined;
  /** Due on a day that is over, and not finished. */
  overdue: boolean;
};

export const shownTaskOf = (
  topic: INodeModel,
  cache?: TaskProgressCache,
): ShownTask | undefined => {
  const shown = taskProgressOf(topic, cache);
  if (!shown) {
    return undefined;
  }
  const task = topic.getFeatures().find((feature) => feature.isOfType('task'));
  const dueDate = task?.getDueDate();
  return {
    ...shown,
    priority: task?.getPriority(),
    dueDate,
    overdue: dueDate !== undefined && shown.progress < DONE && isPast(dueDate),
  };
};

/**
 * Gives a priority (1 to 9) to a topic being loaded, if it is a task without one. Returns whether it was: a
 * priority alone does not make a topic a task, which would count in the progress of its parents.
 */
export const addPriority = (topic: NodeModel, priority: number): boolean => {
  const [task] = topic.findFeatureByType('task');
  if (!task || task.getPriority() !== undefined || !PRIORITIES.includes(priority)) {
    return false;
  }
  task.applyAttribute('priority', priority);
  return true;
};

/** Makes a topic being loaded a task. It keeps the first progress when it is already one. */
export const addTask = (topic: NodeModel, progress: number): void => {
  if (topic.findFeatureByType('task').length === 0) {
    topic.addFeature(new TaskModel({ progress: String(progress) }));
  }
};
