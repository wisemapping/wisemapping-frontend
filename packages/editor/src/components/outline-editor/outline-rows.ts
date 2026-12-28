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

import isEqual from 'lodash/isEqual';
import type { Designer, Topic } from '@wisemapping/mindplot';
import {
  DONE,
  shownTaskOf,
  SvgImageIcon,
  taskIconId,
  taskPercentage,
  type TaskProgressCache,
} from '@wisemapping/mindplot';

/** One line of the outline: a topic, at its depth, as the outline draws it. */
export type OutlineRow = {
  id: number;
  /** The topic's own text; empty when it has none. */
  text: string;
  /** 1 for the central topic (and a floating one), 2 for its children, and so on. */
  level: number;
  /** The central topic or a floating topic: no parent, so no level to change. */
  isRoot: boolean;
  hasChildren: boolean;
  collapsed: boolean;
  /** The font the topic was given on the map, bold or italic, shown on its row. */
  bold: boolean;
  italic: boolean;
  /** The progress of a task, or the one worked out from the task subtopics, as the map shows it. */
  task?:
    | {
        iconUrl: string;
        percentage: string;
        priority: number | undefined;
        /** The day it is due, YYYY-MM-DD. */
        dueDate: string | undefined;
        overdue: boolean;
        /** Finished, so struck through; the heading, the central topic, is not. */
        done: boolean;
      }
    | undefined;
  iconUrls: string[];
  emojis: string[];
  linkUrl?: string | undefined;
  /** The link opens another mind map. */
  linksToMap: boolean;
  hasNote: boolean;
  /** The emoji the topic shows as its image. */
  imageEmoji?: string | undefined;
  /** The topic shows another image: a picture or one of the gallery's. */
  hasImage: boolean;
  /**
   * The topic holds more than its text: icons, a link, a note or an image. Such a topic is not
   * empty when its text is, so Backspace does not remove it.
   */
  hasFeatures: boolean;
};

/** Not hidden with the finished topics. */
const isShown = (topic: Topic): boolean => !topic.isInHiddenBranch();

const describe = (
  topic: Topic,
  level: number,
  collapsed: boolean,
  progressCache: TaskProgressCache,
): OutlineRow => {
  const model = topic.getModel();
  const task = shownTaskOf(model, progressCache);
  const iconUrls: string[] = [];
  const emojis: string[] = [];
  let linkUrl: string | undefined;
  let linksToMap = false;
  let hasNote = false;
  model.getFeatures().forEach((feature) => {
    if (feature.isOfType('icon')) {
      iconUrls.push(SvgImageIcon.getImageUrl(feature.getIconType()));
    } else if (feature.isOfType('eicon')) {
      const emoji = feature.getAttributes()['id'];
      if (typeof emoji === 'string') {
        emojis.push(emoji);
      }
    } else if (feature.isOfType('link')) {
      linkUrl = feature.getUrl();
      linksToMap = feature.isMapLink();
    } else if (feature.isOfType('note')) {
      hasNote = true;
    }
  });
  const imageEmoji = model.getImageEmojiChar() || undefined;
  const hasImage = !imageEmoji && Boolean(model.getImageGalleryIconName() || model.getImageUrl());
  return {
    id: topic.getId(),
    text: model.getText() ?? '',
    level,
    isRoot: !topic.getParent(),
    hasChildren: topic.getChildren().some(isShown),
    collapsed,
    bold: model.getFontWeight() === 'bold' || model.getFontWeight() === '600',
    italic: model.getFontStyle() === 'italic',
    task: task && {
      iconUrl: SvgImageIcon.getImageUrl(taskIconId(task.progress)),
      percentage: taskPercentage(task.progress),
      priority: task.priority,
      dueDate: task.dueDate,
      overdue: task.overdue,
      done: task.progress === DONE && !topic.isCentralTopic(),
    },
    iconUrls,
    emojis,
    linkUrl,
    linksToMap,
    hasNote,
    imageEmoji,
    hasImage,
    hasFeatures: model.getFeatures().length > 0 || imageEmoji !== undefined || hasImage,
  };
};

/**
 * The rows of the outline of the map in `designer`: the central topic first, then its branch,
 * depth first; then each floating topic with its branch. The children of a collapsed topic are
 * not listed, nor the finished topics when the designer hides them. `collapsedOverride` replaces
 * the map's collapsed state of a topic (a read-only map, whose branches the outline opens and
 * closes for itself).
 */
export const buildOutlineRows = (
  designer: Designer,
  collapsedOverride: ReadonlyMap<number, boolean> = new Map(),
): OutlineRow[] => {
  if (!designer.findMindmap()) {
    return [];
  }
  const rows: OutlineRow[] = [];
  const progressCache: TaskProgressCache = new Map();
  const visit = (topic: Topic, level: number) => {
    const collapsed =
      !topic.isCentralTopic() &&
      topic.getChildren().some(isShown) &&
      (collapsedOverride.get(topic.getId()) ?? topic.areChildrenShrunken());
    rows.push(describe(topic, level, collapsed, progressCache));
    if (!collapsed) {
      topic
        .getChildrenInReadingOrder()
        .filter(isShown)
        .forEach((child) => visit(child, level + 1));
    }
  };
  const roots = designer
    .getModel()
    .getTopics()
    .filter((topic) => !topic.getParent() && isShown(topic));
  const central = roots.filter((topic) => topic.isCentralTopic());
  const floating = roots
    .filter((topic) => !topic.isCentralTopic())
    .sort((a, b) => a.getId() - b.getId());
  [...central, ...floating].forEach((topic) => visit(topic, 1));
  return rows;
};

/** The rows, with those that did not change as the same objects, for them not to be drawn again. */
export const keepSameRows = (
  before: readonly OutlineRow[],
  rows: readonly OutlineRow[],
): OutlineRow[] => {
  const known = new Map(before.map((row) => [row.id, row]));
  return rows.map((row) => {
    const same = known.get(row.id);
    return same && isEqual(same, row) ? same : row;
  });
};
