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
import ImageIcon from './ImageIcon';
import type TaskModel from './model/TaskModel';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const HEIGHT = ImageIcon.SIZE;
const FONT_SIZE = 50;

type BadgeStyle = {
  /** What it reads, short. */
  text: string;
  /** The browser's own tooltip: what it says in full. */
  title: string;
  testId: string;
  color: string;
  background: string;
  border: string;
};

const NEUTRAL = { color: '#333333', background: '#ffffff', border: '#999999' };
const OVERDUE = { color: '#ffffff', background: '#c62828', border: '#c62828' };

/** The colour of a priority: a warm one for the three highest, and the same one for the rest. */
const PRIORITY_COLORS: Readonly<Record<number, string>> = {
  1: '#c62828',
  2: '#d84315',
  3: '#b26a00',
};
const LOW_PRIORITY_COLOR = '#546e7a';

/** The width a text takes, near enough: a font can not be measured before it is drawn. */
const textWidth = (text: string): number =>
  // The characters of Chinese, Japanese and Korean are as wide as they are high.
  [...text].reduce((sum, char) => sum + (char > '\u2e80' ? 1 : 0.58), 0) * FONT_SIZE;

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * A label next to the progress of a task: its priority, or the day it is due. It is only read: the
 * task panel changes it.
 */
class TaskBadge extends ImageIcon {
  private _model: TaskModel;

  private _width: number;

  private constructor(model: TaskModel, { text, title, testId, ...colors }: BadgeStyle) {
    const width = Math.max(HEIGHT, Math.ceil(textWidth(text)) + 36);
    super(TaskBadge._draw(text, width, colors));
    this._model = model;
    this._width = width;

    const image = this.getImageElement();
    image.setSize(width, HEIGHT);
    image.setTestId(testId);
    const titleElement = document.createElementNS(SVG_NAMESPACE, 'title');
    titleElement.textContent = title;
    image.getNode().appendChild(titleElement);
  }

  static forPriority(model: TaskModel, priority: number, title: string): TaskBadge {
    const background = PRIORITY_COLORS[priority] ?? LOW_PRIORITY_COLOR;
    return new TaskBadge(model, {
      text: String(priority),
      title,
      testId: 'topic-task-priority',
      color: '#ffffff',
      background,
      border: background,
    });
  }

  static forDueDate(model: TaskModel, text: string, title: string, overdue: boolean): TaskBadge {
    return new TaskBadge(model, {
      text,
      title,
      testId: 'topic-task-due',
      ...(overdue ? OVERDUE : NEUTRAL),
    });
  }

  private static _draw(
    text: string,
    width: number,
    { color, background, border }: Pick<BadgeStyle, 'color' | 'background' | 'border'>,
  ): string {
    const svg = [
      `<svg xmlns="${SVG_NAMESPACE}" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}">`,
      `<rect x="2" y="7" width="${width - 4}" height="76" rx="16"`,
      ` fill="${background}" stroke="${border}" stroke-width="4"/>`,
      `<text x="${width / 2}" y="63" text-anchor="middle" font-family="Arial, sans-serif"`,
      ` font-size="${FONT_SIZE}" font-weight="bold" fill="${color}">${escapeXml(text)}</text></svg>`,
    ].join('');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  override getWidth(): number {
    return this._width;
  }

  getModel(): TaskModel {
    return this._model;
  }
}

export default TaskBadge;
