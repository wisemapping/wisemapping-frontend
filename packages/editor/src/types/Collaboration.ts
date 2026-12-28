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

import type { LockKind, PositionType, TopicLock } from '@wisemapping/mindplot';

/** Somebody who has the map open, once for all their tabs. */
export type Participant = {
  /** Identifies the person while they are on the map: a new one when they come back. */
  id: string;
  name: string;
  /** A small number, different for each person on the map. */
  color: number;
  canEdit: boolean;
  editing: boolean;
};

/** The pointer of one tab of a participant. */
export type ParticipantCursor = {
  cursorId: string;
  personId: string;
  /** In map coordinates; undefined while the pointer is not on the map. */
  position: PositionType | undefined;
};

/** What somebody who edits the map is doing on it. It is only shown: it is not a change. */
export type EditorActivity = {
  /** The selected topics. */
  topics: number[];
  /** The topic whose text is being typed, and the text so far. */
  typing: { topicId: number; text: string } | undefined;
};

/** The activity of one tab of a participant. */
export type ParticipantActivity = EditorActivity & { cursorId: string; personId: string };

/** Topics that the user works on, which nobody else can change meanwhile. */
export type TopicWork = {
  kind: LockKind;
  topics: number[];
  /** The topic that a dragged one would hang from. */
  target?: number | undefined;
};

/** The topics that a tab of a participant works on. */
export type ParticipantLock = TopicLock & { cursorId: string; personId: string };

/**
 * What the server did not accept: what the user began to work on, as somebody else was first, or a
 * change, which is undone: somebody works on that part of the map (`change`), it is too large, a map
 * can not have that content, or the user can not edit the map any more.
 */
export type Refusal = 'work' | 'change' | 'size' | 'content' | 'permission';

/**
 * What this copy of the map is: the one being edited, a view of it that follows its saves, or one
 * that was edited until somebody else took over, with changes that can not be saved any more.
 */
export type CollaborationStatus = 'editing' | 'viewing' | 'outdated';

/**
 * The people who have the map open at the same time, given by the host application: it knows how
 * to reach them. Without it the editor is as for a single person.
 */
export interface Collaboration {
  /** Everybody on the map, the user included. */
  people: Participant[];
  /** Which of the people is the user. */
  me: string;
  status: CollaborationStatus;
  /** Everybody who can edit the map does at the same time. Otherwise, only one of them. */
  shared: boolean;
  /**
   * Whether somebody edits the map: nobody (`free`), somebody (`held`), or somebody whose
   * connection was cut and who may come back (`leaving`).
   */
  seat: 'free' | 'held' | 'leaving';
  /** Who edits the map, or was editing it when `leaving`. */
  editorName: string | undefined;
  /** The user has just become the editor without asking for it, and has to be told. */
  becameEditor: boolean;
  /**
   * Becomes the editor of the map. Undefined when the user may not, somebody else is, or the user
   * is about to be, as the only one there who can edit.
   */
  startEditing: (() => void) | undefined;
  /** Replaces an outdated copy with the saved version of the map. */
  loadLatest: () => void;
  /** Shows the user's pointer to the others; undefined hides it. */
  sendCursor: (position: PositionType | undefined) => void;
  /** Calls the listener as the cursors of the others move. Returns how to stop. */
  subscribeCursors: (listener: (cursor: ParticipantCursor) => void) => () => void;
  /** Shows the others what the user is doing on the map. */
  sendActivity: (activity: EditorActivity) => void;
  /** Calls the listener with what each of the others is doing. Returns how to stop. */
  subscribeActivity: (listener: (activity: ParticipantActivity) => void) => () => void;
  /** Keeps for the user the topics they work on; undefined when they finish. */
  workOn: (work: TopicWork | undefined) => void;
  /** Calls the listener with all that the others work on. Returns how to stop. */
  subscribeLocks: (listener: (locks: ParticipantLock[]) => void) => () => void;
  subscribeRefusals: (listener: (refusal: Refusal) => void) => () => void;
}
