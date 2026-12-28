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
import PersistenceManager, { MAP_SEQUENCE_HEADER, MAP_VERSION_HEADER } from './PersistenceManager';

/**
 * A save the server refused for what the map has: sent again as it is, it would be refused again.
 */
export type SaveRefusedError = PersistenceError & { isFinal: true };

type PendingSave = {
  mapId: string;
  data: { id: string; xml: string; properties: string };
  urgent: boolean;
  events: SaveEvents[];
};

class RESTPersistenceManager extends PersistenceManager {
  private documentUrl: string;

  private revertUrl: string;

  private getJwt: () => string | undefined;

  // The version this copy of the map comes from, sent with each save: the server refuses one that
  // would undo what somebody else saved after it.
  private _mapVersion: string | undefined;

  private _mapSequence: string | undefined;

  // The last save sent. It never rejects.
  private _saving: Promise<void> = Promise.resolve();

  /**
   * @param options.jwt the token of the user, or how to read it: a session renewed while the map is
   * open has another one.
   * @param options.mapVersion the version of a map that is not loaded through this manager.
   */
  constructor(options: {
    documentUrl: string;
    revertUrl: string;
    jwt?: string | (() => string | undefined) | undefined;
    mapVersion?: string | undefined;
  }) {
    $assert(options.documentUrl, 'documentUrl can not be null');
    $assert(options.revertUrl, 'revertUrl can not be null');
    super();

    this.documentUrl = options.documentUrl;
    this.revertUrl = options.revertUrl;
    const { jwt } = options;
    this.getJwt = typeof jwt === 'function' ? jwt : () => jwt;
    this._mapVersion = options.mapVersion;
  }

  override getMapVersion(): string | undefined {
    return this._mapVersion;
  }

  override setMapVersion(version: string | undefined): void {
    this._mapVersion = version;
  }

  override getMapSequence(): string | undefined {
    return this._mapSequence;
  }

  override settle(): Promise<void> {
    this.discardPendingSaves();
    return this._saving;
  }

  override isSafeToLeave(): boolean {
    return this._pendingSaves.size === 0 && (!this._saveInFlight || this._outlivesPage);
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
  // overlaps the request in flight.
  private static readonly MIN_SAVE_INTERVAL_MS = 3000;

  // Browsers cap the bodies of all the in flight keepalive requests at 64 KB. Leave some
  // room for other requests; larger saves are sent as regular requests.
  private static readonly KEEPALIVE_MAX_BODY_BYTES = 60 * 1024;

  // A save with no answer for this long has failed: no other one is sent meanwhile. A large map also
  // gets the time that a slow connection takes to send it.
  private static readonly SAVE_TIMEOUT_MS = 30000;

  private static readonly SLOWEST_BYTES_PER_MS = 32;

  // Refused for now: too slow, or too often.
  private static readonly TEMPORARY_REFUSALS: readonly number[] = [408, 429];

  private _saveInFlight = false;

  // Whether the save in flight goes on when the page closes.
  private _outlivesPage = false;

  private _lastSaveStartedAt: number | undefined;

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
    const wait =
      next.urgent || this._lastSaveStartedAt === undefined
        ? 0
        : this._lastSaveStartedAt + RESTPersistenceManager.MIN_SAVE_INTERVAL_MS - Date.now();
    // The save waited for may be due sooner now: an urgent one was requested meanwhile.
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

    const { mapId, data, urgent, events } = pending;
    const headers = this._buildHttpHeader('application/json; charset=utf-8', 'application/json');
    if (this._mapVersion) {
      // Not in the URL: with one that never changes, a browser asks an API on another origin for
      // permission (a CORS preflight) once, and not before each save.
      headers[MAP_VERSION_HEADER] = this._mapVersion;
    }
    // Blob helps to reduce the memory on large payload.
    const body = new Blob([JSON.stringify(data)], { type: 'text/plain' });
    // An urgent save may be sent while the page unloads: keepalive lets it outlive the page.
    this._outlivesPage = urgent && body.size <= RESTPersistenceManager.KEEPALIVE_MAX_BODY_BYTES;
    const timeout = new AbortController();
    const timer = setTimeout(
      () => timeout.abort(),
      RESTPersistenceManager.SAVE_TIMEOUT_MS +
        body.size / RESTPersistenceManager.SLOWEST_BYTES_PER_MS,
    );
    this._saving = fetch(`${this.documentUrl.replace('{id}', mapId)}?minor=true`, {
      method: 'PUT',
      body,
      headers,
      keepalive: this._outlivesPage,
      signal: timeout.signal,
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
            const error = await this._buildError(response);
            const isRefused =
              response.status >= 400 &&
              response.status < 500 &&
              !RESTPersistenceManager.TEMPORARY_REFUSALS.includes(response.status);
            const refused: SaveRefusedError = { ...error, isFinal: true };
            return isRefused ? refused : error;
          }
        }
      })
      .catch((): PersistenceError => ({
        severity: 'SEVERE',
        errorType: 'unexpected',
        message: $msg('SAVE_COULD_NOT_BE_COMPLETED'),
      }))
      .then((error) => {
        clearTimeout(timer);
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
    events?: SaveEvents,
    options?: SaveOptions,
  ): void {
    const urgent = Boolean(options?.urgent);
    const data = {
      id: mapId,
      xml: new XMLSerializer().serializeToString(mapXml),
      properties: pref,
    };

    const pending = this._pendingSaves.get(mapId);
    if (pending) {
      pending.data = data;
      pending.urgent = pending.urgent || urgent;
      if (events) {
        pending.events.push(events);
      }
    } else {
      this._pendingSaves.set(mapId, {
        mapId,
        data,
        urgent,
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
        this._mapSequence = response.headers.get(MAP_SEQUENCE_HEADER) ?? undefined;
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

    const jwt = this.getJwt();
    if (jwt) {
      headers['Authorization'] = `Bearer ${jwt}`;
    }
    return headers;
  }
}

export default RESTPersistenceManager;
