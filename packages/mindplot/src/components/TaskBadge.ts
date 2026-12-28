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
const FONT_SIZE = 48;

/** Black as the note and the link icons, and red for what needs attention. */
const COLOR = '#000000';
const OVERDUE_COLOR = '#c62828';

/** The Material "event" icon, on its 24x24 grid: the notes and links are icons of that family. */
const CALENDAR_PATH =
  'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z';
const CALENDAR_SIZE = 50;

type BadgeStyle = {
  /** What it reads, short. */
  text: string;
  /** The browser's own tooltip: what it says in full. */
  title: string;
  testId: string;
  background: string;
  /** With a calendar before the text. */
  calendar: boolean;
};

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

  private constructor(model: TaskModel, { text, title, testId, background, calendar }: BadgeStyle) {
    const textStart = calendar ? CALENDAR_SIZE + 24 : 0;
    const width = calendar ? textStart + Math.ceil(textWidth(text)) + 22 : HEIGHT;
    super(TaskBadge._draw(text, width, textStart, background));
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
    return new TaskBadge(model, {
      text: String(priority),
      title,
      testId: 'topic-task-priority',
      background: COLOR,
      calendar: false,
    });
  }

  static forDueDate(model: TaskModel, text: string, title: string, overdue: boolean): TaskBadge {
    return new TaskBadge(model, {
      text,
      title,
      testId: 'topic-task-due',
      background: overdue ? OVERDUE_COLOR : COLOR,
      calendar: true,
    });
  }

  /** A solid square, as the Material "looks one" icon, or a longer one with a calendar. */
  private static _draw(text: string, width: number, textStart: number, background: string): string {
    // The space Material leaves around a square: 3 of its 24 units.
    const margin = HEIGHT / 8;
    const end = width - margin;
    const center = (Math.max(textStart, margin) + (textStart > 0 ? end - 6 : end)) / 2;
    const scale = CALENDAR_SIZE / 24;
    const svg = [
      `<svg xmlns="${SVG_NAMESPACE}" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}">`,
      `<rect x="${margin}" y="${margin}" width="${width - 2 * margin}" height="${HEIGHT - 2 * margin}"`,
      ` rx="8" fill="${background}"/>`,
      textStart > 0
        ? `<path transform="translate(18 19) scale(${scale})" fill="#ffffff" d="${CALENDAR_PATH}"/>`
        : '',
      `<text x="${center}" y="62" text-anchor="middle" font-family="Arial, sans-serif"`,
      ` font-size="${FONT_SIZE}" font-weight="bold" fill="#ffffff">${escapeXml(text)}</text></svg>`,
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
