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

import type { RefreshResult } from '@wisemapping/editor';
import type { ActionLog } from './ActionLog';

/** How long to wait to download the map again when it could not be. */
export const RETRY_MS = 5000;

/** The editor's model, as far as following the saves of somebody else goes. */
export type FollowedMap = {
  isMapLoadded: () => boolean;
  getMapVersion: () => string | undefined;
  refreshMap: (
    mapId: string,
    laterThan: (version: string | undefined) => readonly unknown[],
  ) => Promise<RefreshResult>;
  applyRemoteActions: (actions: readonly unknown[]) => Promise<RefreshResult>;
};

/**
 * Keeps a view of the map up to date with its saves. One download at a time: the saves announced
 * meanwhile are dropped, and a single download of the last version follows. Between saves it shows
 * the changes of the editor as they come; the save has the last word.
 */
export class MapRefresher {
  private busy = false;

  private requested = false;

  private stopped = false;

  private timer: number | undefined;

  /** @param onFailed the map can not be updated: it has to be opened again. */
  constructor(
    private readonly model: FollowedMap,
    private readonly mapId: string,
    private readonly log: ActionLog,
    private readonly onFailed: () => void,
  ) {
    // What the previous view showed says nothing of this one.
    log.lose();
  }

  /** The map was saved. Until it has loaded, loaded() is waited for. */
  request(): void {
    this.requested = true;
    this.run();
  }

  /** There are new changes in the log. */
  actionsCame(): void {
    this.run();
  }

  loaded(): void {
    this.show(this.log.showVersion(this.model.getMapVersion()));
  }

  stop(): void {
    this.stopped = true;
    window.clearTimeout(this.timer);
  }

  private run(): void {
    if (this.stopped || this.busy || !this.model.isMapLoadded()) {
      return;
    }
    if (!this.requested) {
      this.show(this.log.takeNext());
      return;
    }
    window.clearTimeout(this.timer);
    this.busy = true;
    this.requested = false;
    this.model
      .refreshMap(this.mapId, (version) => this.log.showVersion(version))
      .then((result) => this.shown(result));
  }

  /** Without changes to show, whatever else is pending. */
  private show(actions: unknown[]): void {
    if (actions.length > 0) {
      this.busy = true;
      this.model.applyRemoteActions(actions).then((result) => this.shown(result));
    } else if (this.requested) {
      this.run();
    }
  }

  private shown(result: RefreshResult): void {
    this.busy = false;
    if (this.stopped) {
      return;
    }
    if (result === 'failed') {
      this.onFailed();
    } else if (result === 'unreachable') {
      this.requested = true;
      this.timer = window.setTimeout(() => this.run(), RETRY_MS);
    } else {
      if (result === 'behind') {
        this.log.lose();
      }
      this.run();
    }
  }
}
