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
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Designer } from '@wisemapping/mindplot';
import TaskEditor from './index';

type Task = { progress?: number; priority?: number; dueDate?: string };

/** A designer with one topic selected. */
const designerWith = (task: Task | undefined, derived = false): Designer =>
  ({
    getModel: () => ({
      filterSelectedTopics: () => [
        {
          getTask: () => task,
          isTaskProgressDerived: () => derived,
          isTaskSumFixed: () => false,
          getShownTaskProgress: () => task?.progress,
        },
      ],
    }),
    isTasksToCentral: () => false,
    setTasksToCentral: () => undefined,
    addEvent: () => undefined,
    removeEvent: () => undefined,
    toggleTask: () => undefined,
    setTaskProgress: () => undefined,
    changeTask: () => undefined,
  }) as unknown as Designer;

const meta: Meta<typeof TaskEditor> = {
  title: 'Editor/TaskEditor',
  component: TaskEditor,
  parameters: {
    layout: 'centered',
  },
  argTypes: {
    closeModal: { action: 'closeModal' },
  },
};

export default meta;
type Story = StoryObj<typeof TaskEditor>;

export const NotATask: Story = {
  args: { designer: designerWith(undefined) },
};

export const WithPriorityAndDueDate: Story = {
  args: { designer: designerWith({ progress: 60, priority: 2, dueDate: '2026-12-28' }) },
};

export const ProgressFromSubtopics: Story = {
  args: { designer: designerWith({ progress: 100 / 3 }, true) },
};
