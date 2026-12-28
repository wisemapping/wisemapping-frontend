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

import type {
  Collaboration,
  DesignerView,
  DoneAction,
  EditorActivity,
  ParticipantActivity,
  ParticipantCursor,
  PositionType,
} from '@wisemapping/editor';
import type { ConnectToRoom, Joined, Presence, RoomConnection, RoomCursor } from './room';
import { ActionLog } from './ActionLog';
import { MapRefresher, type FollowedMap } from './MapRefresher';

/** How long to wait for the room before the map is opened without it. */
export const JOIN_TIMEOUT_MS = 3000;

/** The longest that leaving the page waits for the last save and for the server. */
export const LEAVE_TIMEOUT_MS = 3000;

/** Alone on the map nobody sees the cursor: it only tells the server that the editor is active. */
export const ALONE_CURSOR_MS = 60000;

/** Whoever comes listens to the activity only once they are in: it is told to them again. */
export const TELL_AGAIN_MS = 1000;

/** How long the user is told that they are the editor now. */
export const BECAME_EDITOR_MS = 8000;

/** What the session asks of the editor of the map (its model). */
export type EditedMap = FollowedMap & {
  hasUnsavedChanges: () => boolean;
  followActions: (listener: ((action: DoneAction) => void) | undefined) => void;
  abandonChanges: () => void;
  flushPendingChangesOnce: () => Promise<void>;
  getDesigner: () => { captureView: () => DesignerView };
};

/**
 * The map as it is open on the page. A canvas is built either to edit or to view, so changing from
 * one to the other opens the map again: a new `generation`.
 */
export type MapCopy = {
  generation: number;
  editing: boolean;
  /** Whether the map that came with the page can be used, or has to be downloaded again. */
  reusesLoadedMap: boolean;
  /** Somebody else changed the map: what this copy has is not saved any more. */
  outdated: boolean;
  /** What part of the map was seen before opening it again. */
  view: DesignerView | undefined;
};

export type SessionState = {
  /** Undefined while the room is being entered. */
  copy: MapCopy | undefined;
  /** Undefined without a room. */
  collaboration: Collaboration | undefined;
};

type SessionOptions = {
  mapId: number;
  /** Whether the role of the user on the map lets them edit it: used while there is no room. */
  canEdit: boolean;
  /** The version of the map that came with the page. */
  loadedVersion: string | undefined;
  connect: ConnectToRoom;
};

/**
 * A map open next to other people: decides whether this page edits it or views it.
 *
 * Only one account edits at a time, the one the server says. The rest see the map change with each
 * of its saves. The server checks every save, so this only decides what the page offers.
 */
export class MapSession {
  private readonly options: SessionOptions;

  private connection: RoomConnection | undefined;

  private joinTimer: number | undefined;

  private joined: Joined | undefined;

  private presence: Presence | undefined;

  private copy: MapCopy | undefined;

  private model: EditedMap | undefined;

  /** The last model there was: the page may drop it before the session stops. */
  private lastModel: EditedMap | undefined;

  private refresher: MapRefresher | undefined;

  /** What the editor did, for the view to show it. */
  private readonly log = new ActionLog();

  private state: SessionState = { copy: undefined, collaboration: undefined };

  private leaving: Promise<void> | undefined;

  private readonly listeners = new Set<() => void>();

  private readonly cursorListeners = new Set<(cursor: ParticipantCursor) => void>();

  /** The cursors shown: they are hidden when the connection is lost. */
  private readonly cursors = new Map<string, RoomCursor>();

  private lastCursor: { position: PositionType | undefined; at: number } | undefined;

  private cursorSentAt = 0;

  private readonly activityListeners = new Set<(activity: ParticipantActivity) => void>();

  /** What the editor was last doing. */
  private activity: ParticipantActivity | undefined;

  /** What the user was last doing, as the editor: told again to whoever comes. */
  private lastActivity: EditorActivity | undefined;

  private tellAgainTimer: number | undefined;

  /** The user pressed the button to edit: they need not be told that they are the editor. */
  private askedToEdit = false;

  /** Runs while the user is told that they are the editor now. */
  private becameEditorTimer: number | undefined;

  constructor(options: SessionOptions) {
    this.options = options;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): SessionState => this.state;

  start(): void {
    this.joinTimer = window.setTimeout(this.openWithoutRoom, JOIN_TIMEOUT_MS);
    this.connection = this.options.connect(this.options.mapId, {
      joined: (joined) => this.onJoined(joined),
      presence: (presence) => this.onPresence(presence),
      saved: (save) => {
        this.log.addSave(save);
        this.refresher?.request();
      },
      action: (action) => {
        // The editor receives their own too.
        if (this.refresher) {
          this.log.addAction(action);
          this.refresher.actionsCame();
        }
      },
      cursor: (cursor) => this.onCursor(cursor),
      activity: (activity) => this.onActivity(activity),
      disconnected: () => this.onDisconnected(),
      closed: () => this.onClosed(),
    });
  }

  /**
   * The page is left: the pending changes are saved, and then the map is free for the rest.
   * Resolves once it is done, or after a while: it never keeps the user on the page.
   */
  stop(): Promise<void> {
    this.leaving ??= this.leave();
    return Promise.race([
      this.leaving,
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, LEAVE_TIMEOUT_MS);
      }),
    ]);
  }

  private async leave(): Promise<void> {
    window.clearTimeout(this.joinTimer);
    window.clearTimeout(this.becameEditorTimer);
    window.clearTimeout(this.tellAgainTimer);
    this.refresher?.stop();
    await this.lastModel?.flushPendingChangesOnce();
    await this.connection?.leave();
  }

  /** The editor of the current copy, once built; undefined as it goes away. */
  setModel(model: EditedMap | undefined): void {
    if (model === this.model) {
      return;
    }
    this.model = model;
    this.lastModel = model ?? this.lastModel;
    this.refresher?.stop();
    this.refresher =
      model && this.copy && !this.copy.editing
        ? new MapRefresher(model, String(this.options.mapId), this.log, () => this.open(false))
        : undefined;
    this.tellActions();
  }

  /** Alone on the map nobody is told: it is saved as it always was. */
  private tellActions(): void {
    this.model?.followActions(
      this.isFollowed() ? (action) => this.connection?.sendAction(action) : undefined,
    );
  }

  /** Whether there is somebody to see what the user does as the editor. */
  private isFollowed(): boolean {
    const { copy, joined, presence } = this;
    return (
      copy !== undefined &&
      copy.editing &&
      !copy.outdated &&
      joined !== undefined &&
      joined.liveActions &&
      (presence?.people.length ?? 0) > 1
    );
  }

  /** The current copy has loaded its map. */
  mapLoaded(): void {
    this.refresher?.loaded();
  }

  private readonly startEditing = (): void => {
    this.askedToEdit = true;
    this.connection?.claim();
  };

  private readonly loadLatest = (): void => {
    this.open(this.isEditor());
    this.takeSeatIfOnlyOne();
  };

  private readonly sendCursor = (position: PositionType | undefined): void => {
    const now = Date.now();
    this.lastCursor = { position, at: now };
    const alone = (this.presence?.people.length ?? 0) < 2;
    if (alone && (position === undefined || now - this.cursorSentAt < ALONE_CURSOR_MS)) {
      return;
    }
    this.cursorSentAt = now;
    this.connection?.moveCursor(position);
  };

  private readonly subscribeCursors = (
    listener: (cursor: ParticipantCursor) => void,
  ): (() => void) => {
    this.cursorListeners.add(listener);
    this.cursors.forEach((cursor) => listener(cursor));
    return () => {
      this.cursorListeners.delete(listener);
    };
  };

  private readonly sendActivity = (activity: EditorActivity): void => {
    this.lastActivity = activity;
    if (this.isFollowed()) {
      this.connection?.sendActivity(activity);
    }
  };

  private readonly tellLastActivity = (): void => {
    if (this.lastActivity) {
      this.sendActivity(this.lastActivity);
    }
  };

  private readonly subscribeActivity = (
    listener: (activity: ParticipantActivity) => void,
  ): (() => void) => {
    this.activityListeners.add(listener);
    if (this.activity) {
      listener(this.activity);
    }
    return () => {
      this.activityListeners.delete(listener);
    };
  };

  private onActivity(activity: ParticipantActivity): void {
    if (activity.cursorId !== this.joined?.cursorId) {
      this.activity = activity;
      this.activityListeners.forEach((listener) => listener(activity));
    }
  }

  private onJoined(joined: Joined): void {
    window.clearTimeout(this.joinTimer);
    this.joined = joined;
    // The answer is newer than any presence of the previous connection, whatever its version.
    this.presence = joined.presence;
    const editing = this.isEditor();
    const { version, savedByMe } = joined;

    if (!this.copy) {
      // With others there, somebody may be saving right now: the map is downloaded once in the room.
      const alone = joined.presence.people.length < 2;
      this.open(editing, alone && version !== undefined && version === this.options.loadedVersion);
      return;
    }

    // Still the editor after a cut, but somebody else may have edited the map in the meantime.
    const mine = this.model?.getMapVersion();
    const changed = version !== undefined && mine !== undefined && version !== mine && !savedByMe;
    if (this.copy.editing && !this.copy.outdated && editing && changed) {
      this.giveUpCopy(true);
      return;
    }
    this.refresher?.request();
    // What was asked before the cut may never have arrived.
    this.askedToEdit = false;
    this.follow();
  }

  /**
   * The server did not accept a save of a copy: somebody else edits the map, or changed it after the
   * copy was loaded. Without a room nobody can tell the user here: the editor shows the error.
   */
  saveRefused(generation: number): void {
    const { copy } = this;
    if (this.presence && copy?.generation === generation && copy.editing && !copy.outdated) {
      this.giveUpCopy(this.isEditor());
    }
  }

  private onPresence(presence: Presence): void {
    // Before the answer to entering, it does not tell which of the people is the user.
    if (!this.joined || !this.presence || presence.version <= this.presence.version) {
      return;
    }
    const known = this.presence.people.map(({ id }) => id);
    this.presence = presence;
    this.follow();
    if (presence.seat !== 'FREE') {
      // Answered: the user has the seat, or somebody else was faster.
      this.askedToEdit = false;
    }

    // Whoever comes sees the pointer where it is, and what is being done, without waiting for more.
    const { lastCursor } = this;
    if (presence.people.some(({ id }) => !known.includes(id))) {
      if (lastCursor?.position && Date.now() - lastCursor.at < ALONE_CURSOR_MS) {
        this.connection?.moveCursor(lastCursor.position);
      }
      this.tellLastActivity();
      window.clearTimeout(this.tellAgainTimer);
      this.tellAgainTimer = window.setTimeout(this.tellLastActivity, TELL_AGAIN_MS);
    }
  }

  private onCursor(cursor: RoomCursor): void {
    if (cursor.cursorId === this.joined?.cursorId) {
      return;
    }
    if (cursor.position) {
      this.cursors.set(cursor.cursorId, cursor);
    } else {
      this.cursors.delete(cursor.cursorId);
    }
    this.cursorListeners.forEach((listener) => listener(cursor));
  }

  private onDisconnected(): void {
    this.hideCursors();
  }

  private onClosed(): void {
    window.clearTimeout(this.joinTimer);
    this.hideCursors();
    this.joined = undefined;
    this.presence = undefined;
    if (this.copy) {
      this.changed();
    } else {
      this.openWithoutRoom();
    }
  }

  private hideCursors(): void {
    if (this.activity) {
      this.onActivity({ ...this.activity, topics: [], typing: undefined });
    }
    [...this.cursors.values()].forEach((cursor) => {
      this.onCursor({ ...cursor, position: undefined });
    });
  }

  /** As before there were rooms. The map is downloaded: the one of the page may be minutes old. */
  private readonly openWithoutRoom = (): void => {
    if (!this.copy) {
      this.open(this.options.canEdit);
    }
  };

  private me() {
    return this.presence?.people.find(({ id }) => id === this.joined?.personId);
  }

  /** Whether the server says that the user is who edits the map. */
  private isEditor(): boolean {
    return this.me()?.editing ?? false;
  }

  /** Edits or views the map as the presence says. */
  private follow(): void {
    const { copy } = this;
    if (copy && !copy.outdated && this.me() && copy.editing !== this.isEditor()) {
      if (copy.editing) {
        this.giveUpCopy(false);
      } else {
        if (!this.askedToEdit) {
          this.tellBecameEditor();
        }
        this.open(true);
      }
      return;
    }
    this.takeSeatIfOnlyOne();
    this.changed();
  }

  /** Whether nobody edits the map, and the user is the only one there who can. */
  private isOnlyCandidate(): boolean {
    const { presence, copy } = this;
    return (
      presence?.seat === 'FREE' &&
      copy !== undefined &&
      !copy.editing &&
      !copy.outdated &&
      this.me()?.canEdit === true &&
      presence.people.filter(({ canEdit }) => canEdit).length === 1
    );
  }

  /** With nobody to choose among, the user is not asked. The server decides, as with the button. */
  private takeSeatIfOnlyOne(): void {
    if (this.isOnlyCandidate()) {
      this.connection?.claim();
    }
  }

  private tellBecameEditor(): void {
    window.clearTimeout(this.becameEditorTimer);
    this.becameEditorTimer = window.setTimeout(() => {
      this.becameEditorTimer = undefined;
      this.changed();
    }, BECAME_EDITOR_MS);
  }

  /**
   * The copy edited is not the map any more. With nothing pending it is opened again; otherwise it
   * stays, for the user to keep what is not saved, and nothing of it is saved from now on.
   */
  private giveUpCopy(editing: boolean): void {
    if (this.copy && this.model?.hasUnsavedChanges()) {
      this.model.abandonChanges();
      this.copy = { ...this.copy, outdated: true };
      this.changed();
    } else {
      this.open(editing);
    }
  }

  private open(editing: boolean, reusesLoadedMap = false): void {
    const { copy, model } = this;
    this.copy = {
      generation: (copy?.generation ?? 0) + 1,
      editing,
      reusesLoadedMap,
      outdated: false,
      view: model?.isMapLoadded() ? model.getDesigner().captureView() : copy?.view,
    };
    this.changed();
  }

  private changed(): void {
    this.tellActions();
    this.state = { copy: this.copy, collaboration: this.describe() };
    this.listeners.forEach((listener) => listener());
  }

  private describe(): Collaboration | undefined {
    const { presence, joined, copy } = this;
    if (!presence || !joined || !copy) {
      return undefined;
    }
    const canStart =
      presence.seat === 'FREE' &&
      !copy.editing &&
      this.me()?.canEdit &&
      // The seat is already being asked for.
      !this.isOnlyCandidate();
    return {
      people: presence.people,
      me: joined.personId,
      status: copy.outdated ? 'outdated' : copy.editing ? 'editing' : 'viewing',
      seat: presence.seat === 'FREE' ? 'free' : presence.seat === 'HELD' ? 'held' : 'leaving',
      editorName: presence.editor,
      becameEditor: copy.editing && this.becameEditorTimer !== undefined,
      startEditing: canStart ? this.startEditing : undefined,
      loadLatest: this.loadLatest,
      sendCursor: this.sendCursor,
      subscribeCursors: this.subscribeCursors,
      sendActivity: this.sendActivity,
      subscribeActivity: this.subscribeActivity,
    };
  }
}
