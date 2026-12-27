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
import { $assert } from './util/assert';
import { $msg } from './Messages';
import { AjaxUtils } from './util/AjaxUtils';
import type { PersistenceError, SaveEvents, SaveOptions, ServerError } from './PersistenceManager';
import PersistenceManager from './PersistenceManager';

type PendingSave = {
  mapId: string;
  data: { id: string; xml: string; properties: string };
  saveHistory: boolean;
  urgent: boolean;
  live: boolean;
  action: string | undefined;
  events: SaveEvents[];
};

/** The version of the map: the one loaded or saved in an answer, the one edited in a save. */
const MAP_VERSION_HEADER = 'X-Map-Version';

/** The last change of the map that a save has: the server tells it to whoever follows the map. */
const MAP_ACTION_HEADER = 'X-Map-Action';

class RESTPersistenceManager extends PersistenceManager {
  private documentUrl: string;

  private revertUrl: string;

  private jwt: string | undefined;

  // The version this copy of the map comes from, sent with each save: the server refuses one that
  // would undo what somebody else saved after it.
  private _mapVersion: string | undefined;

  /** @param options.mapVersion the version of a map that is not loaded through this manager. */
  constructor(options: {
    documentUrl: string;
    revertUrl: string;
    jwt?: string | undefined;
    mapVersion?: string | undefined;
  }) {
    $assert(options.documentUrl, 'documentUrl can not be null');
    $assert(options.revertUrl, 'revertUrl can not be null');
    super();

    this.documentUrl = options.documentUrl;
    this.revertUrl = options.revertUrl;
    this.jwt = options.jwt;
    this._mapVersion = options.mapVersion;
  }

  override getMapVersion(): string | undefined {
    return this._mapVersion;
  }

  override discardPendingSaves(): void {
    clearTimeout(this._saveTimer);
    this._saveTimer = undefined;
    const discarded = [...this._pendingSaves.values()];
    this._pendingSaves.clear();
    discarded.forEach(({ events }) => events.forEach((e) => e.onDiscarded?.()));
  }

  private _handleError(error: PersistenceError, events: SaveEvents[]): void {
    this.triggerError(error);
    events.forEach((e) => e.onError(error));
  }

  // Server writes are rate limited: one request in flight and at most one request every
  // MIN_SAVE_INTERVAL_MS. Saves requested in between are coalesced per map into a single
  // pending save of the latest payload; every caller is notified when that save completes.
  // An urgent save (a flush, e.g. when leaving the editor) skips the interval, but still never
  // overlaps the request in flight. A live save, which other people are waiting to see, has a
  // shorter interval.
  private static readonly MIN_SAVE_INTERVAL_MS = 10000;

  private static readonly MIN_LIVE_SAVE_INTERVAL_MS = 1000;

  // Browsers cap the bodies of all the in flight keepalive requests at 64 KB. Leave some
  // room for other requests; larger saves are sent as regular requests.
  private static readonly KEEPALIVE_MAX_BODY_BYTES = 60 * 1024;

  private _saveInFlight = false;

  private _lastSaveStartedAt: number | undefined;

  private _lastSaveWasLive = false;

  private _saveTimer: ReturnType<typeof setTimeout> | undefined;

  private _pendingSaves = new Map<string, PendingSave>();

  private _scheduleNextSave(): void {
    if (this._saveInFlight) {
      return;
    }

    const pendingSaves = Array.from(this._pendingSaves.values());
    const next = pendingSaves.find((p) => p.urgent) ?? pendingSaves[0];
    // Nothing pending.
    if (!next) {
      return;
    }
    // Any save may follow a live one soon: those are sent all the time.
    const interval =
      next.live || this._lastSaveWasLive
        ? RESTPersistenceManager.MIN_LIVE_SAVE_INTERVAL_MS
        : RESTPersistenceManager.MIN_SAVE_INTERVAL_MS;
    const wait =
      next.urgent || this._lastSaveStartedAt === undefined
        ? 0
        : this._lastSaveStartedAt + interval - Date.now();
    // The save waited for may be due sooner now: a live or an urgent one was requested meanwhile.
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = undefined;
    }
    if (wait > 0) {
      this._saveTimer = setTimeout(() => {
        this._saveTimer = undefined;
        this._scheduleNextSave();
      }, wait);
      return;
    }

    this._pendingSaves.delete(next.mapId);
    this._sendSave(next);
  }

  private _sendSave(pending: PendingSave): void {
    this._saveInFlight = true;
    this._lastSaveStartedAt = Date.now();

    const { mapId, data, saveHistory, urgent, live, action, events } = pending;
    this._lastSaveWasLive = live;
    const query = `minor=${!saveHistory}`;
    const headers = this._buildHttpHeader('application/json; charset=utf-8', 'application/json');
    if (this._mapVersion) {
      // Not in the URL: with one that never changes, a browser asks an API on another origin for
      // permission (a CORS preflight) once, and not before each save.
      headers[MAP_VERSION_HEADER] = this._mapVersion;
    }
    if (action) {
      headers[MAP_ACTION_HEADER] = action;
    }
    // Blob helps to reduce the memory on large payload.
    const body = new Blob([JSON.stringify(data)], { type: 'text/plain' });
    fetch(`${this.documentUrl.replace('{id}', mapId)}?${query}`, {
      method: 'PUT',
      body,
      headers,
      // An urgent save may be sent while the page unloads: keepalive lets it outlive the page.
      keepalive: urgent && body.size <= RESTPersistenceManager.KEEPALIVE_MAX_BODY_BYTES,
    })
      .then(async (response: Response): Promise<PersistenceError | undefined> => {
        if (response.ok) {
          this._mapVersion = RESTPersistenceManager._versionOf(response);
          return undefined;
        }
        switch (response.status) {
          case 401:
            console.warn('Saving error: 401 - session expired');
            return {
              severity: 'FATAL',
              errorType: 'auth',
              message: $msg('SESSION_EXPIRED'),
            };
          case 403:
            console.warn('Saving error: 403 - not allowed');
            return { ...(await this._buildError(response)), errorType: 'forbidden' };
          case 409:
            console.warn('Saving error: 409 - somebody else edits or changed the map');
            return { ...(await this._buildError(response)), errorType: 'conflict' };
          default: {
            console.error(`Saving error: ${response.status}`);
            return this._buildError(response);
          }
        }
      })
      .catch((): PersistenceError => ({
        severity: 'SEVERE',
        errorType: 'unexpected',
        message: $msg('SAVE_COULD_NOT_BE_COMPLETED'),
      }))
      .then((error) => {
        this._saveInFlight = false;
        try {
          if (error) {
            this._handleError(error, events);
          } else {
            events.forEach((e) => e.onSuccess());
          }
        } finally {
          this._scheduleNextSave();
        }
      });
  }

  saveMapXml(
    mapId: string,
    mapXml: Document,
    pref: string,
    saveHistory: boolean,
    events?: SaveEvents,
    options?: SaveOptions,
  ): void {
    const urgent = Boolean(options?.urgent);
    const live = Boolean(options?.live);
    const data = {
      id: mapId,
      xml: new XMLSerializer().serializeToString(mapXml),
      properties: pref,
    };

    const pending = this._pendingSaves.get(mapId);
    if (pending) {
      pending.data = data;
      pending.action = options?.action;
      pending.saveHistory = pending.saveHistory || saveHistory;
      pending.urgent = pending.urgent || urgent;
      pending.live = pending.live || live;
      if (events) {
        pending.events.push(events);
      }
    } else {
      this._pendingSaves.set(mapId, {
        mapId,
        data,
        saveHistory,
        urgent,
        live,
        action: options?.action,
        events: events ? [events] : [],
      });
    }
    this._scheduleNextSave();
  }

  discardChanges(mapId: string): Promise<void> {
    const headers = this._buildHttpHeader('application/json; charset=utf-8');
    return RESTPersistenceManager._settle(
      'Discard changes',
      fetch(this.revertUrl.replace('{id}', mapId), {
        method: 'POST',
        headers,
      }),
    );
  }

  private static _versionOf(response: Response): string | undefined {
    return response.headers.get(MAP_VERSION_HEADER) ?? undefined;
  }

  // Best effort requests: failures are logged, the returned promise never rejects.
  private static _settle(action: string, request: Promise<Response>): Promise<void> {
    return request
      .then((response) => {
        if (!response.ok) {
          console.error(`${action} error: ${response.status}`);
        }
      })
      .catch((error) => {
        console.error(`${action} could not be completed:`, error);
      });
  }

  private async _buildError(response: Response): Promise<PersistenceError> {
    let result: PersistenceError;
    const responseText = await response.text();
    const contentType = response.headers.get('Content-Type');

    let serverError: ServerError | undefined;
    if (contentType?.includes('application/json')) {
      try {
        serverError = JSON.parse(responseText);
      } catch {
        serverError = undefined;
      }
    }

    // This is a wise client server error ...
    if (serverError) {
      result = {
        severity: serverError.globalSeverity,
        errorType: 'expected',
        message: serverError.globalErrors?.[0] ?? $msg('SAVE_COULD_NOT_BE_COMPLETED'),
      };
    } else {
      // Unexpected error from the server ...
      result = {
        severity: 'FATAL',
        errorType: 'expected',
        message: $msg('SAVE_COULD_NOT_BE_COMPLETED'),
      };
    }
    return result;
  }

  loadMapDom(mapId: string): Promise<Document> {
    const url = `${this.documentUrl.replace('{id}', mapId)}/xml`;
    const headers = this._buildHttpHeader('text/plain; charset=utf-8', 'application/xml');

    return fetch(url, {
      method: 'GET',
      headers,
    })
      .then((response: Response) => {
        if (!response.ok) {
          console.error(`load error: ${response.status}`);
          throw new Error(`load error: ${response.status}, ${response.statusText}`);
        }
        this._mapVersion = RESTPersistenceManager._versionOf(response);
        return response.text();
      })
      .then((xmlStr) => AjaxUtils.parseXML(xmlStr));
  }

  private _buildHttpHeader(contentType: string, accept?: string) {
    const headers: Record<string, string> = {
      'Content-Type': contentType,
    };

    if (accept) {
      headers['Accept'] = accept;
    }

    if (this.jwt) {
      headers['Authorization'] = `Bearer ${this.jwt}`;
    }
    return headers;
  }
}

export default RESTPersistenceManager;
