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

import type { ActionMark, RoomAction, RoomSave } from './room';

/** How many changes, and how many saved versions, are remembered. */
const MAX_ACTIONS = 500;
const MAX_VERSIONS = 50;

/**
 * Which changes of the editor a view of the map has, and which ones are next.
 *
 * A change is only shown right after the one before it. When one is missing (it was lost, or it is
 * of a kind that is not sent) the rest wait for a save that has it: each save tells its last change.
 */
export class ActionLog {
  private actions: RoomAction[] = [];

  private readonly versions = new Map<string, ActionMark>();

  /** The last change on the view. Undefined when it is not known. */
  private shown: ActionMark | undefined;

  /** The saved version on the view, while no change was added to it. */
  private version: string | undefined;

  addAction(action: RoomAction): void {
    this.actions = [...this.actions, action].slice(-MAX_ACTIONS);
    this.remember(action.base, { copy: action.copy, number: action.savedNumber });
  }

  addSave({ version, mark }: RoomSave): void {
    if (mark) {
      this.remember(version, mark);
    }
  }

  /** The view shows a saved version. Returns the changes that come after it. */
  showVersion(version: string | undefined): unknown[] {
    this.version = version;
    this.shown = undefined;
    return this.takeNext();
  }

  /** What the view shows is not known any more: it waits for a saved version. */
  lose(): void {
    this.version = undefined;
    this.shown = undefined;
  }

  /** The changes that come after the last one on the view, which are taken as shown. */
  takeNext(): unknown[] {
    let last = this.shown ?? (this.version ? this.versions.get(this.version) : undefined);
    const result: unknown[] = [];
    // In the order they came: one received twice, or late, does not follow the last one.
    this.actions.forEach(({ copy, number, action }) => {
      if (last && copy === last.copy && number === last.number + 1) {
        result.push(action);
        last = { copy, number };
      }
    });
    this.shown = last;
    return result;
  }

  private remember(version: string | undefined, mark: ActionMark): void {
    if (!version) {
      return;
    }
    // The same content again, after undoing something: the changes since then are in it.
    const known = this.versions.get(version);
    if (known?.copy === mark.copy && known.number >= mark.number) {
      return;
    }
    this.versions.delete(version);
    this.versions.set(version, mark);
    const [oldest] = this.versions.keys();
    if (this.versions.size > MAX_VERSIONS && oldest !== undefined) {
      this.versions.delete(oldest);
    }
  }
}
