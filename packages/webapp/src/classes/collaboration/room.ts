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
  EditorActivity,
  Participant,
  ParticipantActivity,
  PositionType,
  RemoteAction,
  TopicWork,
} from '@wisemapping/editor';

/** @property tabs how many tabs they have the map open in: each one edits it on its own. */
export type RoomPerson = Participant & { tabs: number };

/** Who has the map open, as the server tells it. */
export type Presence = {
  /** Grows with each change: one older than the last received is to be ignored. */
  version: number;
  people: RoomPerson[];
  seat: 'FREE' | 'HELD' | 'LEAVING';
  /** Who edits the map, or was editing it when LEAVING. */
  editor: string | undefined;
  /** Everybody who can edit the map does at the same time: nobody has the seat. */
  shared: boolean;
};

/** A change as it was accepted: the server puts those of everybody in one order. */
export type RoomAction = {
  /** The open copy of the map it was done on, and its number there. */
  copy: string;
  number: number;
  /** Its place in the order, that starts again with each epoch. */
  epoch: number;
  seq: number;
  /** What it says is for the canvas to check. */
  action: RemoteAction;
};

/**
 * Why a change was not accepted: somebody works on that part of the map, what it adds is not allowed
 * in a map, the map would be too large to be saved, or the user can not edit it any more.
 */
export type RejectionReason = 'locked' | 'content' | 'size' | 'permission';

/** The topics that the tab of a cursor works on. */
export type RoomLock = TopicWork & { cursorId: string; personId: string };

export type RoomLocks = {
  /** Grows with each change: one older than the last received is to be ignored. */
  version: number;
  locks: RoomLock[];
  /** Whose request came after somebody else's, and which one. */
  refused: { cursorId: string; request: number } | undefined;
};

/** Where the changes of a map are, while several tabs have it open. */
export type LiveState = {
  epoch: number;
  seq: number;
  /** The last change that is in the database. */
  savedSeq: number;
  /** The last change of this copy that was accepted: its answer may have been lost. */
  accepted: number;
  /** Those this copy lacks. Without them the map has to be downloaded. */
  actions: RoomAction[] | undefined;
  locks: RoomLocks;
};

/** The server keeps the map from now on, or, as it ends, whoever stays saves it again. */
export type RoomLive = { epoch: number; seq: number; version: string };

/** The answer to entering the room of a map. */
export type Joined = {
  personId: string;
  cursorId: string;
  presence: Presence;
  /** What is saved of the map now: a copy made from another version is out of date. */
  version: string | undefined;
  /** Undefined while nobody else has the map open. */
  live: LiveState | undefined;
  /** The ids of the topics added here leave this rest, for no two tabs to give the same one. */
  idSlot: { slot: number; slots: number } | undefined;
};

/**
 * The content of the map is in the database, as this version when it is known.
 * @property epoch 0 when the server does not keep the map: a browser saved it.
 */
export type RoomSave = { version: string | undefined; epoch: number; seq: number };

export type RoomCursor = {
  cursorId: string;
  personId: string;
  position: PositionType | undefined;
};

/** What happens in the room. After a cut, `joined` comes again once the connection is back. */
export type RoomEvents = {
  joined: (joined: Joined) => void;
  presence: (presence: Presence) => void;
  saved: (save: RoomSave) => void;
  /** The server keeps the map: every change goes to it. */
  live: (live: RoomLive) => void;
  /** It does not any more: everything up to there is saved. */
  liveEnded: (live: RoomLive) => void;
  action: (action: RoomAction) => void;
  /** A change of an open copy was not accepted. */
  rejected: (change: { copy: string; number: number; reason: RejectionReason }) => void;
  locks: (locks: RoomLocks) => void;
  cursor: (cursor: RoomCursor) => void;
  activity: (activity: ParticipantActivity) => void;
  disconnected: () => void;
  /** The server does not let the user in, or any longer: there are no more attempts. */
  closed: () => void;
};

export type RoomConnection = {
  moveCursor: (position: PositionType | undefined) => void;
  /** Returns whether it is small enough to be sent. */
  sendAction: (action: Omit<RoomAction, 'seq'>) => boolean;
  /** Keeps the topics for the user, or, without them, lets them go. */
  lock: (request: number, work: TopicWork | undefined) => void;
  sendActivity: (activity: EditorActivity) => void;
  /** Something the server had to answer never was: opens the connection again. */
  reconnect: () => void;
  /** Asks to be the editor: the answer is the next presence. */
  claim: () => void;
  /** Frees the map at once. Resolves when the server has been told. */
  leave: () => Promise<void>;
};

/** What a tab tells as it enters: which copy it is, and the last change it has. */
export type Arrival = { copy: string; position: { epoch: number; seq: number } | undefined };

export type ConnectToRoom = (
  mapId: number,
  events: RoomEvents,
  /** Asked each time that the room is entered, also after a cut. */
  arrival: () => Arrival,
) => RoomConnection;
