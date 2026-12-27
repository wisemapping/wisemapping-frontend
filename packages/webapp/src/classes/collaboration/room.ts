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
} from '@wisemapping/editor';

/** Who has the map open, as the server tells it. */
export type Presence = {
  /** Grows with each change: one older than the last received is to be ignored. */
  version: number;
  people: Participant[];
  seat: 'FREE' | 'HELD' | 'LEAVING';
  /** Who edits the map, or was editing it when LEAVING. */
  editor: string | undefined;
};

/** The answer to entering the room of a map. */
export type Joined = {
  personId: string;
  cursorId: string;
  presence: Presence;
  /** What is saved of the map now: a copy made from another version is out of date... */
  version: string | undefined;
  /** ...unless it was the user who saved it, from this tab or another one: the last save wins. */
  savedByMe: boolean;
  /** Whether the server passes on what the editor does before it is saved. */
  liveActions: boolean;
};

/** The last change of an open copy of the map: they are numbered. */
export type ActionMark = { copy: string; number: number };

/** The map was saved, as this version and with this last change, when they are known. */
export type RoomSave = { version: string | undefined; mark: ActionMark | undefined };

/** A change of the editor that is not saved yet. What it says is for the canvas to check. */
export type RoomAction = ActionMark & {
  action: unknown;
  /** A saved version of the map, and the last change of that copy it has. */
  base: string | undefined;
  savedNumber: number;
};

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
  action: (action: RoomAction) => void;
  cursor: (cursor: RoomCursor) => void;
  activity: (activity: ParticipantActivity) => void;
  disconnected: () => void;
  /** The server does not let the user in, or any longer: there are no more attempts. */
  closed: () => void;
};

export type RoomConnection = {
  moveCursor: (position: PositionType | undefined) => void;
  sendAction: (action: RoomAction) => void;
  sendActivity: (activity: EditorActivity) => void;
  /** Asks to be the editor: the answer is the next presence. */
  claim: () => void;
  /** Frees the map at once. Resolves when the server has been told. */
  leave: () => Promise<void>;
};

export type ConnectToRoom = (mapId: number, events: RoomEvents) => RoomConnection;
