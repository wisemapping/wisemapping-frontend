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

import type Topic from '../Topic';

/**
 * The topics a presentation stops at, in order: each root (the central topic first, then each
 * floating topic), then, depth first in reading order, every topic that has children. A slide
 * shows its topic with its children, so a leaf is presented on its parent's slide and has none
 * of its own. A branch the author collapsed is toured like any other: collapsing is a way of
 * looking at the map, not a part of it.
 */
export const buildTour = (roots: Topic[]): Topic[] => {
  const tour: Topic[] = [];
  const visit = (topic: Topic, isRoot: boolean): void => {
    const children = topic.getChildrenInReadingOrder();
    if (isRoot || children.length > 0) {
      tour.push(topic);
    }
    children.forEach((child) => visit(child, false));
  };
  roots.forEach((root) => visit(root, true));
  return tour;
};

/** The roots of a map: its central topic, then its floating topics, as the model lists them. */
export const rootsOf = (topics: Topic[]): Topic[] => {
  const roots = topics.filter((topic) => topic.getParent() === undefined);
  return [
    ...roots.filter((topic) => topic.isCentralTopic()),
    ...roots.filter((topic) => !topic.isCentralTopic()),
  ];
};
