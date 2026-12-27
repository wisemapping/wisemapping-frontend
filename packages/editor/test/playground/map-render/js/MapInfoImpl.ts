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
import { MapInfo } from '../../../../src';

class MapInfoImpl implements MapInfo {
  private id: string;
  private title: string;
  private starred: boolean;
  private creatorFullName: string;

  constructor(id: string, title: string, creatorFullName: string) {
    this.id = id;
    this.title = title;
    this.starred = true;
    this.creatorFullName = creatorFullName;
  }

  getCreatorFullName(): string {
    return this.creatorFullName;
  }

  isStarred(): Promise<boolean> {
    return Promise.resolve(this.starred);
  }

  updateStarred(value: boolean): Promise<void> {
    this.starred = value;
    return Promise.resolve();
  }

  getTitle(): string {
    return this.title;
  }

  updateTitle(title: string): Promise<void> {
    this.title = title;
    return Promise.resolve();
  }

  getZoom(): number {
    return 0.8;
  }

  getId(): string {
    return this.id;
  }
}
export default MapInfoImpl;
