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

import type { Designer, Topic } from '@wisemapping/mindplot';
import { SvgImageIcon } from '@wisemapping/mindplot';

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
  iconUrls: string[];
  emojis: string[];
  linkUrl?: string | undefined;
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

const byOrder = (a: Topic, b: Topic): number =>
  (a.getOrder() ?? Number.MAX_SAFE_INTEGER) - (b.getOrder() ?? Number.MAX_SAFE_INTEGER);

/**
 * The children of `topic`, top to bottom as the outline lists them. Under the central topic of
 * a mind map the children sit on two sides (even orders on the right, odd on the left): the
 * outline reads the right side, then the left, so a topic added after another one on a side
 * is listed right after it.
 */
export const outlineChildren = (topic: Topic): Topic[] => {
  const children = [...topic.getChildren()].sort(byOrder);
  if (!topic.isCentralTopic() || topic.getModel().getMindmap().getLayout() !== 'mindmap') {
    return children;
  }
  const isRight = (child: Topic) => (child.getOrder() ?? 0) % 2 === 0;
  return [...children.filter(isRight), ...children.filter((child) => !isRight(child))];
};

const describe = (topic: Topic, level: number, collapsed: boolean): OutlineRow => {
  const model = topic.getModel();
  const iconUrls: string[] = [];
  const emojis: string[] = [];
  let linkUrl: string | undefined;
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
    hasChildren: topic.getChildren().length > 0,
    collapsed,
    bold: model.getFontWeight() === 'bold' || model.getFontWeight() === '600',
    italic: model.getFontStyle() === 'italic',
    iconUrls,
    emojis,
    linkUrl,
    hasNote,
    imageEmoji,
    hasImage,
    hasFeatures: model.getFeatures().length > 0 || imageEmoji !== undefined || hasImage,
  };
};

/**
 * The rows of the outline of the map in `designer`: the central topic first, then its branch,
 * depth first; then each floating topic with its branch. The children of a collapsed topic are
 * not listed. `collapsedOverride` replaces the map's collapsed state of a topic (a read-only
 * map, whose branches the outline opens and closes for itself).
 */
export const buildOutlineRows = (
  designer: Designer,
  collapsedOverride: ReadonlyMap<number, boolean> = new Map(),
): OutlineRow[] => {
  if (!designer.findMindmap()) {
    return [];
  }
  const rows: OutlineRow[] = [];
  const visit = (topic: Topic, level: number) => {
    const collapsed =
      !topic.isCentralTopic() &&
      topic.getChildren().length > 0 &&
      (collapsedOverride.get(topic.getId()) ?? topic.areChildrenShrunken());
    rows.push(describe(topic, level, collapsed));
    if (!collapsed) {
      outlineChildren(topic).forEach((child) => visit(child, level + 1));
    }
  };
  const roots = designer
    .getModel()
    .getTopics()
    .filter((topic) => !topic.getParent());
  const central = roots.filter((topic) => topic.isCentralTopic());
  const floating = roots
    .filter((topic) => !topic.isCentralTopic())
    .sort((a, b) => a.getId() - b.getId());
  [...central, ...floating].forEach((topic) => visit(topic, 1));
  return rows;
};
