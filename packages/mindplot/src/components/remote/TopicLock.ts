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
import type Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import type { ChangeScope } from './RemoteAction';

/** What somebody is doing with a topic that nobody else may do meanwhile. */
export type LockKind = 'text' | 'note' | 'link' | 'drag';

/** Topics that somebody else is working on. */
export type TopicLock = {
  kind: LockKind;
  topics: number[];
  /** The topic that the dragged one would hang from. */
  target?: number | undefined;
  /** Who. */
  name: string;
};

/** The topics whose content nobody else may change. */
export const lockOfContent = (
  locks: readonly TopicLock[],
  topics: readonly number[],
): TopicLock | undefined =>
  locks.find((lock) => lock.kind !== 'drag' && lock.topics.some((id) => topics.includes(id)));

/** Whether somebody works on a topic of these branches: they can not be moved nor deleted. */
export const lockOfBranches = (
  locks: readonly TopicLock[],
  branches: readonly number[],
  mindmap: Mindmap,
): TopicLock | undefined => {
  const isInside = (node: NodeModel | undefined): boolean =>
    node !== undefined && (branches.includes(node.getId()) || isInside(node.getParent()));
  return locks.find((lock) =>
    [...lock.topics, ...(lock.target === undefined ? [] : [lock.target])].some((id) =>
      isInside(mindmap.findNodeById(id)),
    ),
  );
};

/** The lock that a change has to wait for, if there is one. The API checks the same. */
export const lockOfChange = (
  locks: readonly TopicLock[],
  scope: ChangeScope,
  mindmap: Mindmap,
): TopicLock | undefined =>
  scope.type === 'changeLayout'
    ? locks[0]
    : (lockOfContent(locks, scope.content ?? []) ??
      lockOfBranches(locks, scope.tree ?? [], mindmap));
