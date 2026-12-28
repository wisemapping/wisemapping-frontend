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
import type { SaveEvents } from './PersistenceManager';
import PersistenceManager, { MAP_SEQUENCE_HEADER, MAP_VERSION_HEADER } from './PersistenceManager';
import { AjaxUtils } from './util/AjaxUtils';

class LocalStorageManager extends PersistenceManager {
  private documentUrl: string;

  private forceLoad: boolean;

  private readOnly: boolean;

  private jwtToken: string | undefined;

  private _mapVersion: string | undefined;

  private _mapSequence: string | undefined;

  constructor(
    documentUrl: string,
    forceLoad: boolean,
    jwtToken: string | undefined,
    readOnly = true,
  ) {
    super();
    this.documentUrl = documentUrl;
    this.forceLoad = forceLoad;
    this.readOnly = readOnly;
    this.jwtToken = jwtToken;
  }

  /** Of a map downloaded from a server that tells it: whoever views it follows its changes. */
  override getMapVersion(): string | undefined {
    return this._mapVersion;
  }

  override setMapVersion(version: string | undefined): void {
    this._mapVersion = version;
  }

  override getMapSequence(): string | undefined {
    return this._mapSequence;
  }

  saveMapXml(mapId: string, mapDoc: Document, _pref: string, events?: SaveEvents): void {
    if (!this.readOnly) {
      const mapXml = new XMLSerializer().serializeToString(mapDoc);
      localStorage.setItem(`${mapId}-xml`, mapXml);
    }
    // A read-only manager has nothing to persist, but the caller must still be settled.
    events?.onSuccess();
  }

  discardChanges(mapId: string) {
    if (!this.readOnly) {
      localStorage.removeItem(`${mapId}-xml`);
    }
  }

  private buildHeader() {
    // const csrfToken = this.getCSRFToken();
    const result: Record<string, string> = {
      'Content-Type': 'text/plain',
      Accept: 'application/xml',
    };

    if (this.jwtToken) {
      result['Authorization'] = `Bearer ${this.jwtToken}`;
    }

    return result;
  }

  loadMapDom(mapId: string): Promise<Document> {
    let result: Promise<Document>;
    let localStorate: string | undefined;
    if (!this.readOnly) {
      localStorate = localStorage.getItem(`${mapId}-xml`) ?? undefined;
    }

    if (localStorate === undefined || this.forceLoad) {
      const url = this.documentUrl.replace('{id}', mapId);

      const fetchWithRetry = async (urlStr: string, retries = 3): Promise<Response> => {
        try {
          return await fetch(urlStr, {
            method: 'get',
            headers: this.buildHeader(),
          });
        } catch (error) {
          if (retries > 0) {
            console.warn(`Fetch failed for ${urlStr}, retrying in 500ms...`, error);
            await new Promise<void>((resolve) => {
              setTimeout(resolve, 500);
            });
            return fetchWithRetry(urlStr, retries - 1);
          }
          throw error;
        }
      };

      result = fetchWithRetry(url)
        .then((response: Response) => {
          if (!response.ok) {
            console.error(`load error: ${response.status}`);
            throw new Error(`load error: ${response.status}, ${response.statusText}`);
          }
          this._mapVersion = response.headers?.get(MAP_VERSION_HEADER) ?? undefined;
          this._mapSequence = response.headers?.get(MAP_SEQUENCE_HEADER) ?? undefined;
          return response.text();
        })
        .then((xmlStr) => AjaxUtils.parseXML(xmlStr));
    } else {
      try {
        result = Promise.resolve(AjaxUtils.parseXML(localStorate));
      } catch (e) {
        result = Promise.reject(e);
      }
    }
    return result;
  }
}

export default LocalStorageManager;
