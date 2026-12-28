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

import type { AcceptedAction, OwnAction, RefreshResult, Saver } from '@wisemapping/editor';
import type {
  Joined,
  RejectionReason,
  RoomAction,
  RoomConnection,
  RoomLive,
  RoomSave,
} from './room';

/** How long to wait to download the map again when it could not be. */
export const RETRY_MS = 3000;
const MAX_RETRY_MS = 30000;

/** How long a change may go without an answer. A large one takes a while to be sent. */
export const UNANSWERED_MS = 20000;

/** How long a missing change is waited for before the map is downloaded instead. */
export const GAP_MS = 1000;

/** How long to wait after a refused save, longer each time in a row; the last one repeats. */
export const CONFLICT_MS: readonly number[] = [1000, 3000, 10000, 30000];

/** A refused save later than this after the previous one is not one more in a row. */
const CONFLICT_MEMORY_MS = 60000;

/** The changes sent and not answered at the same time... */
const MAX_IN_FLIGHT = 50;

/** ...and in each slice of time: the server refuses those of a tab that sends too many. */
const SLICE_MS = 250;
const MAX_PER_SLICE = 50;

/** The editor's model, as far as keeping it in step with the server goes. */
export type SyncedMap = {
  isMapLoadded: () => boolean;
  getMapVersion: () => string | undefined;
  getMapSequence: () => string | undefined;
  settle: () => Promise<void>;
  refreshMap: (mapId: string) => Promise<{ result: RefreshResult; sequence?: string | undefined }>;
  getPendingActions: () => readonly OwnAction[];
  acceptActions: (actions: readonly AcceptedAction[]) => Promise<RefreshResult>;
  includeActions: (number: number, seq: number) => Promise<RefreshResult>;
  refuseAction: (number: number) => Promise<RefreshResult>;
  confirmSaved: (seq: number, version: string | undefined) => void;
  setSaver: (saver: Saver) => void;
  retrySave: () => void;
  followActions: (listener: () => void) => () => void;
};

/** A place in the changes of the map: see RoomAction. */
type Position = { epoch: number; seq: number };

/** Somebody else works there, it is too large, what it has is not allowed, or the user can not edit. */
type RefusedChange = 'change' | 'size' | 'content' | 'permission';

type SyncOptions = {
  model: SyncedMap;
  mapId: string;
  /** Names this page: its changes are numbered. */
  copy: string;
  editing: boolean;
  sendAction: RoomConnection['sendAction'];
  /** The canvas can not show the map any more: it has to be opened again. */
  onFailed: () => void;
  /** A change made here was taken back. */
  onRefused: (reason: RefusedChange) => void;
  /** The server does not answer: the connection has to be opened again. */
  reconnect: () => void;
};

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

const toPosition = (sequence: string | undefined): Position | undefined => {
  const [, epoch, seq] = /^(\d+):(\d+)$/.exec(sequence ?? '') ?? [];
  return epoch && seq ? { epoch: Number(epoch), seq: Number(seq) } : undefined;
};

/**
 * Keeps an open copy of the map in step with the server.
 *
 * - Alone, the browser saves the map, and there is nothing to do here, except to go on from the
 *   server's map when somebody else changed it.
 * - While several tabs have it open ("live") the server keeps it. Each change made here is sent, and
 *   those of everybody come back in one order, which every copy plays: so they all end the same.
 *
 * In every case the changes made here that are not in the database stay in the model, on top of
 * whatever comes, and are sent or saved again. Nothing here ever drops one.
 *
 * What happens is handled one thing at a time, in the order it came.
 */
export class MapSync {
  private readonly options: SyncOptions;

  private queue: Promise<void>;

  private mapLoaded: () => void = () => undefined;

  private stopped = false;

  private connected = true;

  /** The order the changes go in now; undefined while the browser saves the map. */
  private liveEpoch: number | undefined;

  /** The last change that the copy has. Undefined when it is a map saved by a browser. */
  private position: Position | undefined;

  /** The changes that came and are not on the map yet, by their place. */
  private readonly waiting = new Map<number, RoomAction>();

  private waitingEpoch = 0;

  /** Those of this copy that the server accepted in this order. */
  private accepted: { number: number; seq: number }[] = [];

  private saved: { seq: number; version: string | undefined } | undefined;

  /** The number of the last change sent. */
  private sentUpTo = 0;

  private slice = { start: 0, sent: 0 };

  private sendTimer: number | undefined;

  private gapTimer: number | undefined;

  /** The first change that has no answer yet, and how many times the connection was opened again for it. */
  private unanswered = { number: 0, tries: 0 };

  private answerTimer: number | undefined;

  private conflicts = { count: 0, last: 0 };

  private readonly stopFollowing: () => void;

  /** @param liveEpoch the order of the changes now, if the map is already live. */
  constructor(options: SyncOptions, liveEpoch: number | undefined) {
    this.options = options;
    this.queue = new Promise((resolve) => {
      this.mapLoaded = resolve;
    });
    this.stopFollowing = options.model.followActions(() => this.sendPending());
    if (options.model.isMapLoadded()) {
      this.loaded();
    }
    if (liveEpoch !== undefined) {
      this.begin(liveEpoch);
      this.enqueue(() => this.align(undefined));
    }
  }

  /** The map of the copy has loaded: what came meanwhile is handled now. */
  loaded(): void {
    this.position ??= toPosition(this.options.model.getMapSequence());
    this.mapLoaded();
  }

  stop(): void {
    this.stopped = true;
    this.stopFollowing();
    window.clearTimeout(this.sendTimer);
    window.clearTimeout(this.gapTimer);
    window.clearTimeout(this.answerTimer);
  }

  getPosition(): Position | undefined {
    return this.position;
  }

  isLive(): boolean {
    return this.liveEpoch !== undefined;
  }

  /** Resolves when the server has every change made here, which it then saves. */
  async allAccepted(): Promise<void> {
    while (this.isLive() && !this.stopped && this.options.model.getPendingActions().length > 0) {
      await wait(50);
    }
  }

  // ---- What the room tells

  /** Back in the room after a cut. */
  joined({ version, live }: Joined): void {
    this.connected = true;
    this.sentUpTo = 0;
    if (!live) {
      const wasLive = this.isLive();
      this.liveEpoch = undefined;
      this.enqueue(async () => {
        // Somebody may have changed the map meanwhile. What was done here goes on top.
        if (wasLive || this.position || !(await this.hasVersion(version))) {
          await this.refresh();
        }
        this.chooseSaver();
      });
      return;
    }
    this.begin(live.epoch);
    if (live.accepted > 0) {
      this.accepted.push({ number: live.accepted, seq: live.seq });
    }
    this.saved = { seq: live.savedSeq, version };
    live.actions?.forEach((action) => this.addWaiting(action));
    this.enqueue(async () => {
      const isBehind = this.position?.epoch === live.epoch && this.position.seq < live.seq;
      if (isBehind && !live.actions) {
        await this.refresh();
      }
      await this.align(live.seq === live.savedSeq ? { seq: live.seq, version } : undefined);
    });
  }

  live({ epoch, seq, version }: RoomLive): void {
    this.begin(epoch);
    this.enqueue(() => this.align({ seq, version }));
  }

  liveEnded({ epoch, seq, version }: RoomLive): void {
    if (this.liveEpoch !== epoch) {
      return;
    }
    this.liveEpoch = undefined;
    this.stopWaitingForAnswers();
    this.enqueue(async () => {
      await this.playWaiting();
      if (this.position?.epoch === epoch && this.position.seq >= seq) {
        this.options.model.confirmSaved(seq, version);
        this.position = undefined;
      } else {
        await this.refresh();
      }
      this.chooseSaver();
    });
  }

  addSave({ version, epoch, seq }: RoomSave): void {
    if (epoch !== 0) {
      if (epoch === this.liveEpoch) {
        this.saved = { seq, version };
        this.enqueue(() => this.playWaiting());
      }
      return;
    }
    // Who edits the map alone has just saved it, or is told so by a refused save.
    if (!this.isLive() && !this.options.editing) {
      this.enqueue(async () => {
        if (!this.isLive() && (version === undefined || !(await this.hasVersion(version)))) {
          await this.refresh();
        }
      });
    }
  }

  addAction(action: RoomAction): void {
    this.addWaiting(action);
    this.enqueue(() => this.playWaiting());
  }

  rejected(number: number, reason: RejectionReason): void {
    this.refuse(number, reason === 'locked' ? 'change' : reason);
  }

  disconnected(): void {
    this.connected = false;
    this.stopWaitingForAnswers();
    if (this.isLive()) {
      this.chooseSaver();
    }
  }

  /** There is no room any more: the browser saves the map, as without others. */
  closed(): void {
    this.stopWaitingForAnswers();
    this.liveEpoch = undefined;
    this.chooseSaver();
  }

  /** The server did not take a save of this browser: the map is live, or somebody changed it. */
  saveRefused(): void {
    if (this.isLive()) {
      return;
    }
    const now = Date.now();
    const inARow = now - this.conflicts.last < CONFLICT_MEMORY_MS;
    this.conflicts = { count: inARow ? this.conflicts.count + 1 : 1, last: now };
    const delay = CONFLICT_MS[Math.min(this.conflicts.count, CONFLICT_MS.length) - 1] ?? 0;
    this.enqueue(async () => {
      // The room may be about to tell that the map is live, or that somebody else edits it.
      await wait(delay);
      if (this.stopped || this.isLive()) {
        return;
      }
      await this.refresh();
      this.chooseSaver();
      if (!this.isLive()) {
        this.options.model.retrySave();
      }
    });
  }

  // ---- How the copy follows

  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue
      .then(() => (this.stopped ? undefined : job()))
      .catch((error) => {
        console.error('The map could not be kept in step with the server:', error);
      });
  }

  private begin(epoch: number): void {
    if (this.liveEpoch !== epoch) {
      this.accepted = [];
      this.saved = undefined;
      this.sentUpTo = 0;
    }
    this.liveEpoch = epoch;
    this.chooseSaver();
  }

  private chooseSaver(): void {
    if (this.isLive()) {
      this.options.model.setSaver(this.connected ? 'server' : 'unreachable');
    } else {
      this.options.model.setSaver('browser');
    }
  }

  private async hasVersion(version: string | undefined): Promise<boolean> {
    // A save of this browser may have been accepted, and its answer be on its way.
    await this.options.model.settle();
    const own = this.options.model.getMapVersion();
    return version === undefined || own === undefined || own === version;
  }

  /**
   * Puts the copy in the order the map is live with.
   * @param start a change after which the map is the same as a saved version.
   */
  private async align(start: { seq: number; version: string | undefined } | undefined) {
    const epoch = this.liveEpoch;
    if (epoch !== undefined && this.position?.epoch !== epoch) {
      const { model } = this.options;
      await model.settle();
      const isStart =
        !this.position && start?.version !== undefined && start.version === model.getMapVersion();
      if (isStart) {
        this.position = { epoch, seq: start.seq };
      } else {
        await this.refresh();
      }
    }
    await this.playWaiting();
  }

  /** Goes on from the map that the server has now, with what was done here on top. */
  private async refresh(): Promise<void> {
    const { model, mapId } = this.options;
    // Nothing is saved meanwhile: it would be of a map that is about to change.
    if (!this.isLive()) {
      model.setSaver('server');
    }
    for (let tries = 0; ; tries += 1) {
      const { result, sequence } = await model.refreshMap(mapId);
      if (this.stopped) {
        return;
      }
      if (result !== 'unreachable') {
        if (tries > 0 && this.isLive()) {
          this.chooseSaver();
        }
        this.position = toPosition(sequence);
        await this.includeAccepted();
        this.check(result);
        return;
      }
      // The user is told: what they do is not being saved.
      model.setSaver('unreachable');
      await wait(Math.min(RETRY_MS * 2 ** tries, MAX_RETRY_MS));
      if (this.stopped) {
        return;
      }
    }
  }

  /** The map that was downloaded has the changes of this copy that were accepted before. */
  private async includeAccepted(): Promise<void> {
    const { position } = this;
    if (position && position.epoch === this.liveEpoch) {
      const numbers = this.accepted
        .filter(({ seq }) => seq <= position.seq)
        .map(({ number }) => number);
      if (numbers.length > 0) {
        await this.options.model.includeActions(Math.max(...numbers), position.seq);
      }
    }
  }

  private addWaiting(action: RoomAction): void {
    if (action.epoch < this.waitingEpoch) {
      return;
    }
    if (action.epoch > this.waitingEpoch) {
      this.waitingEpoch = action.epoch;
      this.waiting.clear();
    }
    this.waiting.set(action.seq, action);
    if (action.copy === this.options.copy && action.epoch === this.liveEpoch) {
      this.accepted.push({ number: action.number, seq: action.seq });
    }
  }

  /** Plays the changes that came, as far as none is missing. */
  private async playWaiting(): Promise<void> {
    const { model, copy } = this.options;
    const { position } = this;
    if (!position) {
      return;
    }
    if (position.epoch === this.waitingEpoch) {
      for (const [seq, action] of [...this.waiting]) {
        if (seq <= position.seq) {
          this.waiting.delete(seq);
          // The answer to a change that was already in the map downloaded.
          if (action.copy === copy) {
            this.check(await model.includeActions(action.number, seq));
          }
        }
      }
      const next: AcceptedAction[] = [];
      let action = this.waiting.get(position.seq + 1);
      while (action) {
        this.waiting.delete(action.seq);
        next.push({
          ...(action.copy === copy && { number: action.number }),
          seq: action.seq,
          action: action.action,
        });
        action = this.waiting.get(action.seq + 1);
      }
      if (next.length > 0) {
        position.seq += next.length;
        this.check(await model.acceptActions(next));
      }
    }
    if (this.stopped) {
      return;
    }
    const { saved } = this;
    if (saved && position.epoch === this.liveEpoch) {
      model.confirmSaved(Math.min(saved.seq, position.seq), saved.version);
    }
    this.watchGap();
    this.sendPending();
  }

  private hasGap(): boolean {
    const { position, saved } = this;
    return (
      position !== undefined &&
      position.epoch === this.liveEpoch &&
      ((position.epoch === this.waitingEpoch && this.waiting.size > 0) ||
        (saved?.seq ?? 0) > position.seq)
    );
  }

  /** Some change did not come. It may be on its way; if not, the map is downloaded. */
  private watchGap(): void {
    if (!this.hasGap()) {
      window.clearTimeout(this.gapTimer);
      this.gapTimer = undefined;
      return;
    }
    this.gapTimer ??= window.setTimeout(() => {
      this.gapTimer = undefined;
      this.enqueue(async () => {
        if (this.hasGap()) {
          await this.refresh();
          await this.align(undefined);
        }
      });
    }, GAP_MS);
  }

  private check(result: RefreshResult): void {
    if (result === 'failed' && !this.stopped) {
      this.options.onFailed();
    }
  }

  // ---- What is done here

  /** Sends the changes made here, in order, while the server keeps the map. */
  private sendPending(): void {
    const { model, copy, sendAction } = this.options;
    const epoch = this.liveEpoch;
    if (epoch === undefined || !this.connected || this.stopped) {
      return;
    }
    // Not until it is known what the changes go after.
    if (this.position?.epoch !== epoch) {
      return;
    }
    window.clearTimeout(this.sendTimer);
    const pending = model.getPendingActions();
    let inFlight = pending.filter(({ number }) => number <= this.sentUpTo).length;
    this.waitForAnswers(pending[0]?.number);
    for (const { number, action } of pending) {
      if (number > this.sentUpTo) {
        // The answers to those in flight send the rest.
        if (inFlight >= MAX_IN_FLIGHT) {
          return;
        }
        if (!this.takeTurn()) {
          this.sendTimer = window.setTimeout(() => this.sendPending(), SLICE_MS);
          return;
        }
        this.sentUpTo = number;
        inFlight += 1;
        if (!sendAction({ copy, number, epoch, action })) {
          this.refuse(number, 'size');
        }
      }
    }
  }

  /**
   * Every change is answered. Without an answer for a while the server lost it, or the answer was lost:
   * coming back to the room tells which.
   */
  private waitForAnswers(first: number | undefined): void {
    if (first === undefined) {
      this.stopWaitingForAnswers();
      return;
    }
    if (first !== this.unanswered.number) {
      this.stopWaitingForAnswers();
      this.unanswered = { number: first, tries: 0 };
    }
    this.answerTimer ??= window.setTimeout(
      () => {
        this.answerTimer = undefined;
        this.unanswered.tries += 1;
        this.options.reconnect();
      },
      UNANSWERED_MS * 2 ** Math.min(this.unanswered.tries, 3),
    );
  }

  private stopWaitingForAnswers(): void {
    window.clearTimeout(this.answerTimer);
    this.answerTimer = undefined;
  }

  private takeTurn(): boolean {
    const now = Date.now();
    if (now - this.slice.start >= SLICE_MS) {
      this.slice = { start: now, sent: 0 };
    }
    this.slice.sent += 1;
    return this.slice.sent <= MAX_PER_SLICE;
  }

  private refuse(number: number, reason: RefusedChange): void {
    this.enqueue(async () => {
      if (this.options.model.getPendingActions().some((own) => own.number === number)) {
        this.check(await this.options.model.refuseAction(number));
        this.options.onRefused(reason);
        this.sendPending();
      }
    });
  }
}
