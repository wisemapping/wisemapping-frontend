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
import type Mindmap from '../model/Mindmap';
import { describeChange, playActions, touchedBy, type RemoteAction } from './RemoteAction';

/** A change of this copy of the map, with its number. */
export type OwnAction = { number: number; action: RemoteAction };

/** A change the API accepted, with its place. The number is set when it is one of this copy. */
export type AcceptedAction = {
  number?: number | undefined;
  /** Its place among those of everybody: `confirmSaved` tells later up to which one are saved. */
  seq?: number | undefined;
  action: RemoteAction;
};

// Never repeated while the page is open: the API ignores a number that it already got.
let lastNumber = 0;

/**
 * The map that is edited, as the list of changes done to it. A change done here shows at once, and
 * is pending until it is accepted:
 *
 * - alone, by the save of this browser that has it (acceptOwn);
 * - with other people, by the API, that puts the changes of all of them in one order (accept).
 *   Everybody applies them in that order, so all of them end with the same map. It saves them a
 *   little later (confirmSaved).
 *
 * So whatever is not in the database is here, and can be sent again.
 */
class EditedMap {
  // The map with the accepted changes: with other people, the same one for everybody.
  private _accepted: Mindmap;

  private _pending: OwnAction[] = [];

  // The changes of this copy that the API accepted and did not save yet, with their places.
  private _unsaved: { own: OwnAction; seq: number }[] = [];

  private _shown: Mindmap;

  // What each change of somebody else changed, for an undo to leave it.
  private readonly _touched: Set<string>[] = [];

  constructor(accepted: Mindmap) {
    this._accepted = accepted;
    this._shown = accepted;
  }

  /** The map as it is to be on the canvas. It is not to be changed. */
  getShown(): Mindmap {
    return this._shown;
  }

  /** The changes of this copy that were not accepted yet, the first one first. */
  getPending(): readonly OwnAction[] {
    return this._pending;
  }

  /** Whether some change of this copy is not in the database, as far as it knows. */
  isUnsaved(): boolean {
    return this._pending.length + this._unsaved.length > 0;
  }

  /** Where the changes of the others are now, to ask later what they changed since. */
  getMoment(): number {
    return this._touched.length;
  }

  touchedSince(moment: number): Set<string> {
    return new Set(this._touched.slice(moment).flatMap((touched) => [...touched]));
  }

  /** Adds a change done here. */
  add(action: RemoteAction): OwnAction {
    // First of all, as it throws when the action can not be played: it is not a change then.
    const shown = playActions(this._shown, [action]);
    lastNumber += 1;
    const result = { number: lastNumber, action };
    this._pending.push(result);
    this._shown = shown;
    return result;
  }

  /** The number of the last change done here: a save that starts now has up to it. */
  getLastNumber(): number {
    return this._pending[this._pending.length - 1]?.number ?? 0;
  }

  /** This browser saved the map, with its changes up to that number. */
  acceptOwn(lastSaved: number): void {
    const saved = this._pending.filter(({ number }) => number <= lastSaved);
    const left = this._pending.filter(({ number }) => number > lastSaved);
    const actions = saved.map(({ action }) => action);
    this._accepted = left.length === 0 ? this._shown : playActions(this._accepted, actions);
    this._pending = left;
  }

  /** Adds what the API accepted, in its order. */
  accept(actions: readonly AcceptedAction[]): void {
    const accepted = playActions(
      this._accepted,
      actions.map(({ action }) => action),
    );
    let inOrder = true;
    actions.forEach(({ number, seq, action }) => {
      const index = this._pending.findIndex((own) => own.number === number);
      const [own] = index === -1 ? [] : this._pending.splice(index, 1);
      if (!own) {
        this._touched.push(touchedBy(action));
      } else if (seq !== undefined) {
        this._unsaved.push({ own, seq });
      }
      inOrder &&= index === 0;
    });
    this._accepted = accepted;
    // Its own first pending changes were accepted as they were: they show already.
    if (!inOrder) {
      this.playPending();
    }
  }

  /** The API saved the map, with the changes up to that place. */
  confirmSaved(seq: number): void {
    this._unsaved = this._unsaved.filter((change) => change.seq > seq);
  }

  /** Takes back a change that the API refused. */
  refuse(number: number): void {
    this._pending = this._pending.filter((own) => own.number !== number);
    this.playPending();
  }

  /**
   * Goes on from another version of the map, with the changes of this copy on top: those that are
   * pending, and those the API accepted and may have lost before saving them. The version may have
   * them already: see `include`.
   */
  replace(accepted: Mindmap): void {
    this._pending = [...this._unsaved.map(({ own }) => own), ...this._pending];
    this._unsaved = [];
    this._accepted = accepted;

    const before = this._shown;
    this.playPending();
    // The rest is of the others.
    const others = describeChange(before, this._shown, { type: 'redo', everyTopic: 'all' });
    if (others) {
      this._touched.push(touchedBy(others));
    }
  }

  /** The accepted map has already the changes of this copy up to that number, at that place. */
  include(number: number, seq: number): void {
    const known = this._pending.filter((own) => own.number <= number);
    if (known.length > 0) {
      this._unsaved.push(...known.map((own) => ({ own, seq })));
      this._pending = this._pending.filter((own) => own.number > number);
      this.playPending();
    }
  }

  private playPending(): void {
    this._shown = playActions(
      this._accepted,
      this._pending.map(({ action }) => action),
    );
  }
}

export default EditedMap;
