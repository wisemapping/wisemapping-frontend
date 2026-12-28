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
import type Mindmap from './model/Mindmap';
import XMLSerializerFactory from './persistence/XMLSerializerFactory';

export type PersistenceError = {
  /**
   * `forbidden`: the user may not save this map. `conflict`: somebody else edits it, or changed it
   * after this copy was loaded.
   */
  errorType: 'auth' | 'forbidden' | 'conflict' | 'expected' | 'unexpected';
  severity: 'INFO' | 'WARNING' | 'SEVERE' | 'FATAL';
  message: string;
};

export type ServerError = {
  globalSeverity: 'INFO' | 'WARNING' | 'SEVERE' | 'FATAL';
  globalErrors: string[];
};

/** The version of the map: the one loaded or saved in an answer, the one edited in a save. */
export const MAP_VERSION_HEADER = 'X-Map-Version';

/** See PersistenceManager.getMapSequence. */
export const MAP_SEQUENCE_HEADER = 'X-Map-Sequence';

export type PersistenceErrorCallback = (error: PersistenceError) => void;

export type SaveEvents = {
  onSuccess: () => void;
  onError: (error: PersistenceError) => void;
  /** The save was still waiting to be sent, and it was dropped. */
  onDiscarded?: () => void;
};

export type SaveOptions = {
  // A flush (e.g. when leaving the editor): sent as soon as no other save is in flight.
  urgent?: boolean;
};

abstract class PersistenceManager {
  private _errorHandlers: PersistenceErrorCallback[] = [];

  save(
    mindmap: Mindmap,
    editorProperties: object,
    events?: SaveEvents,
    options?: SaveOptions,
  ): void {
    $assert(mindmap, 'mindmap can not be null');
    $assert(editorProperties, 'editorProperties can not be null');

    const mapId = mindmap.getId() || 'WiseMapping';
    $assert(mapId, 'mapId can not be null');

    try {
      // A map that can not be serialized is a failed save too, reported through onError ...
      const serializer = XMLSerializerFactory.createFromMindmap(mindmap);
      const domMap = serializer.toXML(mindmap);
      const pref = JSON.stringify(editorProperties);
      this.saveMapXml(mapId, domMap, pref, events, options);
    } catch (e) {
      console.error(e);
      events?.onError({
        severity: 'SEVERE',
        errorType: 'unexpected',
        message: $msg('SAVE_COULD_NOT_BE_COMPLETED'),
      });
    }
  }

  async load(mapId: string): Promise<Mindmap> {
    $assert(mapId, 'mapId can not be null');

    const document = await this.loadMapDom(mapId);
    return PersistenceManager.loadFromDom(mapId, document);
  }

  triggerError(error: PersistenceError) {
    this._errorHandlers.forEach((handler) => handler(error));
  }

  addErrorHandler(callback: PersistenceErrorCallback) {
    this._errorHandlers.push(callback);
  }

  removeErrorHandler(callback?: PersistenceErrorCallback): void {
    if (!callback) {
      this._errorHandlers.length = 0;
    }
    const index = this._errorHandlers.findIndex((handler) => handler === callback);
    if (index !== -1) {
      this._errorHandlers.splice(index, 1);
    }
  }

  /** The version of the map last loaded or saved, when the server tells it. */
  getMapVersion(): string | undefined {
    return undefined;
  }

  /** Sets it: the map was saved by the server itself. */
  setMapVersion(_version: string | undefined): void {
    // By default the versions are not told.
  }

  /**
   * How far the last map loaded has the changes of those who edit it together, as the server tells
   * it: undefined when nobody does.
   */
  getMapSequence(): string | undefined {
    return undefined;
  }

  /** Resolves once no save is being sent. Those that wait to be are dropped. */
  settle(): Promise<void> {
    this.discardPendingSaves();
    return Promise.resolve();
  }

  /** Whether the saves that were asked for end well although the page closes now. */
  isSafeToLeave(): boolean {
    return true;
  }

  /** Drops the saves that are waiting to be sent. */
  discardPendingSaves(): void {
    // By default a save does not wait.
  }

  abstract discardChanges(mapId: string): void | Promise<void>;

  abstract loadMapDom(mapId: string): Promise<Document>;

  abstract saveMapXml(
    mapId: string,
    mapXml: Document,
    pref?: string,
    events?: SaveEvents,
    options?: SaveOptions,
  ): void;

  static loadFromDom(mapId: string, mapDom: Document) {
    $assert(mapId, 'mapId can not be null');
    $assert(mapDom, 'mapDom can not be null');

    const serializer = XMLSerializerFactory.createFromDocument(mapDom);
    return serializer.loadFromDom(mapDom, mapId);
  }
}

export default PersistenceManager;
