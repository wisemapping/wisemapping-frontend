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
import SvgImageIcon from './SvgImageIcon';
import ImageIcon from './ImageIcon';
import type Topic from './Topic';
import type TaskModel from './model/TaskModel';
import { nextTaskStep, taskIconId, taskPercentage, type TaskProgress } from './model/taskProgress';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * The progress of a topic. A click moves its task to the next step. When the progress is worked out
 * from the subtopics it is read only: it has no click and no delete widget.
 */
class TaskIcon extends ImageIcon {
  private _topic: Topic;

  private _model: TaskModel;

  private _derived: boolean;

  private _progress: number;

  private _title: SVGTitleElement;

  constructor(
    topic: Topic,
    model: TaskModel,
    { progress, derived }: TaskProgress,
    readOnly: boolean,
  ) {
    super(SvgImageIcon.getImageUrl(taskIconId(progress)));
    this._topic = topic;
    this._model = model;
    this._derived = derived;
    this._progress = progress;

    const image = this.getImageElement();
    image.setTestId('topic-task-icon');

    // The browser's own tooltip: the exact progress, which the steps of the image only approximate.
    this._title = document.createElementNS(SVG_NAMESPACE, 'title');
    image.getNode().appendChild(this._title);
    this.setProgress(progress);

    if (!readOnly && !derived) {
      image.setCursor('pointer');
      image.addEvent('click', () => this.changeProgress(nextTaskStep(this._progress)));
    }
  }

  /** Shows another progress, in the same place. */
  setProgress(progress: number): void {
    this._progress = progress;
    this.getImageElement().setHref(SvgImageIcon.getImageUrl(taskIconId(progress)));
    this._title.textContent = taskPercentage(progress);
  }

  isDerived(): boolean {
    return this._derived;
  }

  /** The task of the topic; for a derived progress, one that is not in the topic. */
  getModel(): TaskModel {
    return this._model;
  }

  override remove(): void {
    this.changeProgress(undefined);
  }

  private changeProgress(progress: number | undefined): void {
    this._topic
      .getActionDispatcher()
      .changeTaskToTopic([this._topic.getId()], progress === undefined ? undefined : { progress });
  }
}

export default TaskIcon;
