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
  EditorActivity,
  ParticipantActivity,
  ParticipantCursor,
  ParticipantLock,
  PositionType,
  Refusal,
  TopicWork,
} from '@wisemapping/editor';
import type {
  ConnectToRoom,
  Joined,
  Presence,
  RoomConnection,
  RoomCursor,
  RoomLocks,
} from './room';
import { MapSync, type SyncedMap } from './MapSync';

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

/** What the user works on is told again before the server takes it for abandoned (90 s). */
export const RENEW_WORK_MS = 45000;

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

/** What the session asks of the editor of the map (its model). */
export type EditedMap = SyncedMap & {
  setIdSlot: (slot: number, slots: number) => void;
  hasUnsavedChanges: () => boolean;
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
  mapId: string;
  /** Whether the role of the user on the map lets them edit it: used while there is no room. */
  canEdit: boolean;
  /** The version of the map that came with the page. */
  loadedVersion: string | undefined;
  connect: ConnectToRoom;
};

/** Names this page among those that change the map. `randomUUID` needs https: a server may not have it. */
const newCopyId = (): string =>
  Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 12)).join('-');

/**
 * A map open next to other people: decides whether this page edits it or views it.
 *
 * With several tabs on the map, everybody who can edit it does (`presence.shared`), and the server
 * keeps it: see MapSync. Otherwise only one account edits at a time, the one the server says, as when
 * some page is too old to edit along with others. The server checks every change and every save, so
 * this only decides what the page offers.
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

  private sync: MapSync | undefined;

  /** The order of the changes while the server keeps the map: see RoomAction. */
  private liveEpoch: number | undefined;

  private readonly copyId = newCopyId();

  private state: SessionState = { copy: undefined, collaboration: undefined };

  private leaving: Promise<void> | undefined;

  private readonly listeners = new Set<() => void>();

  private readonly cursorListeners = new Set<(cursor: ParticipantCursor) => void>();

  /** The cursors shown: they are hidden when the connection is lost. */
  private readonly cursors = new Map<string, RoomCursor>();

  private lastCursor: { position: PositionType | undefined; at: number } | undefined;

  private cursorSentAt = 0;

  private readonly activityListeners = new Set<(activity: ParticipantActivity) => void>();

  /** What each of the others was last doing, by the cursor of their tab. */
  private readonly activities = new Map<string, ParticipantActivity>();

  private readonly lockListeners = new Set<(locks: ParticipantLock[]) => void>();

  private readonly refusalListeners = new Set<(refusal: Refusal) => void>();

  /** What everybody works on, the user included. */
  private locks: RoomLocks | undefined;

  /** What the user works on now, and the number of the last time it was told. */
  private work: TopicWork | undefined;

  private workRequest = 0;

  private renewTimer: number | undefined;

  /** What the user was last doing, on the map: told again to whoever comes. */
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
    this.connection = this.options.connect(
      this.options.mapId,
      {
        joined: (joined) => this.onJoined(joined),
        presence: (presence) => this.onPresence(presence),
        saved: (save) => this.sync?.addSave(save),
        live: (live) => {
          this.liveEpoch = live.epoch;
          this.locks = undefined;
          this.sync?.live(live);
          this.tellWork();
        },
        liveEnded: (live) => {
          this.liveEpoch = undefined;
          this.setLocks(undefined);
          this.sync?.liveEnded(live);
        },
        action: (action) => this.sync?.addAction(action),
        rejected: ({ copy, number, reason }) => {
          if (copy === this.copyId) {
            this.sync?.rejected(number, reason);
          }
        },
        locks: (locks) => this.onLocks(locks),
        cursor: (cursor) => this.onCursor(cursor),
        activity: (activity) => this.onActivity(activity),
        disconnected: () => this.onDisconnected(),
        closed: () => this.onClosed(),
      },
      () => ({ copy: this.copyId, position: this.sync?.getPosition() }),
    );
  }

  /**
   * The user asks to leave the page. The room is only left when everything is saved, or the server
   * has it: otherwise the browser asks before closing, and the user may stay.
   */
  async close(): Promise<void> {
    await Promise.race([this.flush(), wait(LEAVE_TIMEOUT_MS)]);
    if (!this.hasUnsentChanges()) {
      await this.stop();
    }
  }

  /**
   * The page is left: the pending changes are saved, and then the map is free for the rest.
   * Resolves once it is done, or after a while: it never keeps the user on the page.
   */
  stop(): Promise<void> {
    this.leaving ??= this.leave();
    return Promise.race([this.leaving, wait(LEAVE_TIMEOUT_MS)]);
  }

  private async leave(): Promise<void> {
    window.clearTimeout(this.joinTimer);
    window.clearTimeout(this.becameEditorTimer);
    window.clearTimeout(this.tellAgainTimer);
    window.clearInterval(this.renewTimer);
    await this.flush();
    this.sync?.stop();
    await this.connection?.leave();
  }

  /** Resolves when what was done here is saved, or the server has it to save it. */
  private async flush(): Promise<void> {
    const { sync } = this;
    await this.lastModel?.flushPendingChangesOnce();
    await sync?.allAccepted();
  }

  /**
   * Whether leaving now would lose something without waiting: with other people, a change the server
   * does not have yet; alone, one not saved.
   */
  hasUnsentChanges(): boolean {
    if (this.sync?.isLive()) {
      return (this.lastModel?.getPendingActions().length ?? 0) > 0;
    }
    return this.lastModel?.hasUnsavedChanges() ?? false;
  }

  /** The editor of the current copy, once built; undefined as it goes away. */
  setModel(model: EditedMap | undefined): void {
    if (model === this.model) {
      return;
    }
    this.model = model;
    this.lastModel = model ?? this.lastModel;
    if (!model) {
      // What was done on a copy that goes away goes on being sent, until there is another one.
      return;
    }
    this.sync?.stop();
    this.sync = undefined;
    if (this.copy) {
      this.tellIdSlot();
      const { generation, editing } = this.copy;
      this.sync = new MapSync(
        {
          model,
          mapId: this.options.mapId,
          copy: this.copyId,
          editing,
          sendAction: (action) => this.connection?.sendAction(action) ?? false,
          onFailed: () => void this.openAgain(generation),
          onRefused: (reason) => this.tellRefusal(reason),
          reconnect: () => this.connection?.reconnect(),
        },
        this.liveEpoch,
      );
    }
  }

  private tellIdSlot(): void {
    const slot = this.joined?.idSlot;
    if (slot) {
      this.model?.setIdSlot(slot.slot, slot.slots);
    }
  }

  /** The canvas failed, not the map: what was done on it is saved first. */
  private async openAgain(generation: number): Promise<void> {
    await Promise.race([this.flush(), wait(LEAVE_TIMEOUT_MS)]);
    if (this.copy?.generation === generation && !this.leaving) {
      this.open(this.isEditor());
    }
  }

  /** How many tabs have the map open besides this one. */
  private countOthers(): number {
    return (this.presence?.people ?? []).reduce((count, { tabs }) => count + tabs, 0) - 1;
  }

  /** Whether there is somebody to see what the user does. */
  private isFollowed(): boolean {
    const { copy } = this;
    return copy !== undefined && copy.editing && !copy.outdated && this.countOthers() > 0;
  }

  /** The current copy has loaded its map. */
  mapLoaded(): void {
    this.sync?.loaded();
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
    const alone = this.countOthers() < 1;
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
    this.activities.forEach((activity) => listener(activity));
    return () => {
      this.activityListeners.delete(listener);
    };
  };

  private onActivity(activity: ParticipantActivity): void {
    if (activity.cursorId === this.joined?.cursorId) {
      return;
    }
    if (activity.topics.length > 0 || activity.typing) {
      this.activities.set(activity.cursorId, activity);
    } else {
      this.activities.delete(activity.cursorId);
    }
    this.activityListeners.forEach((listener) => listener(activity));
  }

  private hideActivity(isHidden: (activity: ParticipantActivity) => boolean): void {
    [...this.activities.values()].filter(isHidden).forEach((activity) => {
      this.onActivity({ ...activity, topics: [], typing: undefined });
    });
  }

  // ---- What each one works on

  private readonly workOn = (work: TopicWork | undefined): void => {
    this.work = work;
    this.tellWork(true);
    window.clearInterval(this.renewTimer);
    if (work) {
      this.renewTimer = window.setInterval(() => this.tellWork(), RENEW_WORK_MS);
    }
  };

  /** @param ended also tells that the user works on nothing. */
  private tellWork(ended = false): void {
    if (this.work || ended) {
      this.workRequest += 1;
      this.connection?.lock(this.workRequest, this.work);
    }
  }

  private readonly subscribeLocks = (
    listener: (locks: ParticipantLock[]) => void,
  ): (() => void) => {
    this.lockListeners.add(listener);
    listener(this.locksOfOthers());
    return () => {
      this.lockListeners.delete(listener);
    };
  };

  private readonly subscribeRefusals = (listener: (refusal: Refusal) => void): (() => void) => {
    this.refusalListeners.add(listener);
    return () => {
      this.refusalListeners.delete(listener);
    };
  };

  private tellRefusal(refusal: Refusal): void {
    this.refusalListeners.forEach((listener) => listener(refusal));
  }

  private locksOfOthers(): ParticipantLock[] {
    const people = this.presence?.people ?? [];
    return (this.locks?.locks ?? [])
      .filter(({ cursorId }) => cursorId !== this.joined?.cursorId)
      .map((lock) => ({
        ...lock,
        name: people.find(({ id }) => id === lock.personId)?.name ?? '',
      }));
  }

  private setLocks(locks: RoomLocks | undefined): void {
    this.locks = locks;
    const shown = this.locksOfOthers();
    this.lockListeners.forEach((listener) => listener(shown));
  }

  private onLocks(locks: RoomLocks): void {
    if (this.locks && locks.version <= this.locks.version) {
      return;
    }
    this.setLocks(locks);
    const { refused } = locks;
    const isMine = refused?.cursorId === this.joined?.cursorId;
    // Of something the user is still doing.
    if (refused && isMine && refused.request === this.workRequest && this.work) {
      this.tellRefusal('work');
    }
  }

  // ---- What the room tells

  private onJoined(joined: Joined): void {
    window.clearTimeout(this.joinTimer);
    this.joined = joined;
    // The answer is newer than any presence of the previous connection, whatever its version.
    this.presence = joined.presence;
    this.liveEpoch = joined.live?.epoch;
    this.setLocks(joined.live?.locks);
    this.tellIdSlot();
    const editing = this.isEditor();
    const { version, live } = joined;

    if (!this.copy) {
      // With others there, somebody may be changing it right now: it is downloaded once in the room.
      const alone = this.countOthers() < 1 && !live;
      this.open(editing, alone && version !== undefined && version === this.options.loadedVersion);
      return;
    }

    this.sync?.joined(joined);
    this.tellWork();
    // What was asked before the cut may never have arrived.
    this.askedToEdit = false;
    this.follow();
  }

  /** The server did not accept a save of a copy: the map changed after it was loaded. */
  saveRefused(generation: number): void {
    const { copy } = this;
    if (copy?.generation === generation && copy.editing && !copy.outdated) {
      this.sync?.saveRefused();
    }
  }

  private onPresence(presence: Presence): void {
    // Before the answer to entering, it does not tell which of the people is the user.
    if (!this.joined || !this.presence || presence.version <= this.presence.version) {
      return;
    }
    const known = this.presence.people.map(({ id }) => id);
    this.presence = presence;
    this.hideActivity(({ personId }) => !presence.people.some(({ id }) => id === personId));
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
    this.hideOthers();
    this.sync?.disconnected();
  }

  private onClosed(): void {
    window.clearTimeout(this.joinTimer);
    this.hideOthers();
    this.liveEpoch = undefined;
    this.sync?.closed();
    this.joined = undefined;
    this.presence = undefined;
    if (this.copy) {
      this.changed();
    } else {
      this.openWithoutRoom();
    }
  }

  private hideOthers(): void {
    this.hideActivity(() => true);
    this.setLocks(undefined);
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

  /** Whether the server says that the user edits the map. */
  private isEditor(): boolean {
    const me = this.me();
    return (this.presence?.shared ? me?.canEdit : me?.editing) ?? false;
  }

  /** Edits or views the map as the presence says. */
  private follow(): void {
    const { copy } = this;
    if (copy && !copy.outdated && this.me() && copy.editing !== this.isEditor()) {
      if (copy.editing) {
        this.giveUpCopy(false);
      } else {
        if (!this.askedToEdit && !this.presence?.shared) {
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
    if (this.copy && this.model && this.hasUnsentChanges()) {
      this.sync?.stop();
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
      people: presence.people.map((person) => ({
        ...person,
        editing: presence.shared ? person.canEdit : person.editing,
      })),
      me: joined.personId,
      status: copy.outdated ? 'outdated' : copy.editing ? 'editing' : 'viewing',
      shared: presence.shared,
      seat: presence.seat === 'FREE' ? 'free' : presence.seat === 'HELD' ? 'held' : 'leaving',
      editorName: presence.editor,
      becameEditor: copy.editing && !presence.shared && this.becameEditorTimer !== undefined,
      startEditing: canStart ? this.startEditing : undefined,
      loadLatest: this.loadLatest,
      sendCursor: this.sendCursor,
      subscribeCursors: this.subscribeCursors,
      sendActivity: this.sendActivity,
      subscribeActivity: this.subscribeActivity,
      workOn: this.workOn,
      subscribeLocks: this.subscribeLocks,
      subscribeRefusals: this.subscribeRefusals,
    };
  }
}
