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

/** How long to wait to download the map again when it could not be. */
export const RETRY_MS = 5000;

/** The editor's model, as far as following the saves of somebody else goes. */
export type FollowedMap = {
  isMapLoadded: () => boolean;
  refreshMap: (mapId: string) => Promise<RefreshResult>;
};

/**
 * Keeps a view of the map up to date with its saves. One download at a time: the saves announced
 * meanwhile are dropped, and a single download of the last version follows.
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
    private readonly onFailed: () => void,
  ) {}

  /** The map was saved. Until it has loaded, loaded() is waited for. */
  request(): void {
    this.requested = true;
    this.run();
  }

  loaded(): void {
    this.run();
  }

  stop(): void {
    this.stopped = true;
    window.clearTimeout(this.timer);
  }

  private run(): void {
    if (this.stopped || this.busy || !this.requested || !this.model.isMapLoadded()) {
      return;
    }
    window.clearTimeout(this.timer);
    this.busy = true;
    this.requested = false;
    this.model.refreshMap(this.mapId).then((result) => {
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
        this.run();
      }
    });
  }
}
