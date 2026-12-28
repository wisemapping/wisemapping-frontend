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
import type Command from './Command';
import type { ChangeScope, RemoteAction } from './remote/RemoteAction';

/** The 'modelUpdate' payload: how many steps can be undone and redone. */
export type ModelUpdateEvent = { undoSteps: number; redoSteps: number };

/** How to take a change back. */
export type Reversal = {
  action: RemoteAction;
  scope: ChangeScope;
  /** What other people changed after this moment stays: see EditedMap.getMoment. */
  moment: number;
};

/** A step to undo or redo, with the command that did it the first time. */
export type UndoStep = { command?: Command; reversal: Reversal };

class DesignerUndoManager {
  private _undoQueue: UndoStep[] = [];

  private _redoQueue: UndoStep[] = [];

  /** @param combine the way back of two changes in a row that are taken back as one. */
  enqueue(
    command: Command,
    reversal: Reversal,
    combine: (first: Reversal, second: Reversal) => Reversal,
  ): void {
    $assert(command, 'Command can  not be null');

    const last = this._undoQueue[this._undoQueue.length - 1];
    // Successive changes of the same kind (e.g. picking colors) collapse into one undo step,
    // but only when the new command can take over the previous one (same targets) ...
    const isMerged =
      last?.command !== undefined &&
      command.getDiscardDuplicated() !== undefined &&
      last.command.getDiscardDuplicated() === command.getDiscardDuplicated() &&
      command.mergeWith(last.command);
    if (isMerged) {
      this._undoQueue[this._undoQueue.length - 1] = {
        command,
        reversal: combine(last.reversal, reversal),
      };
    } else {
      this._undoQueue.push({ command, reversal });
    }
    this._redoQueue = [];
  }

  takeUndo(): UndoStep | undefined {
    return this._undoQueue.pop();
  }

  takeRedo(): UndoStep | undefined {
    return this._redoQueue.pop();
  }

  pushUndo(step: UndoStep): void {
    this._undoQueue.push(step);
  }

  pushRedo(step: UndoStep): void {
    this._redoQueue.push(step);
  }

  canUndo(): boolean {
    return this._undoQueue.length > 0;
  }

  canRedo(): boolean {
    return this._redoQueue.length > 0;
  }

  buildEvent(): ModelUpdateEvent {
    return { undoSteps: this._undoQueue.length, redoSteps: this._redoQueue.length };
  }
}

export default DesignerUndoManager;
