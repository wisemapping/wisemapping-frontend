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

import Command from '../../../src/components/Command';
import DesignerUndoManager, {
  type Reversal,
  type UndoStep,
} from '../../../src/components/DesignerUndoManager';

class RecordingCommand extends Command {
  constructor(
    readonly name: string,
    private readonly merges = false,
  ) {
    super();
  }

  execute(): void {
    // Only its place matters here.
  }

  override mergeWith(): boolean {
    return this.merges;
  }
}

const reversal = (name: string) => ({ name }) as unknown as Reversal;

/** The way back of two changes that are taken back as one. */
const combine = (first: Reversal, second: Reversal): Reversal => {
  const [one, two] = [first, second] as unknown as { name: string }[];
  return reversal(`${one!.name}+${two!.name}`);
};

const nameOf = (step: UndoStep | undefined): string | undefined =>
  (step?.reversal as unknown as { name: string } | undefined)?.name;

/** @return the name of the step undone. */
const undo = (manager: DesignerUndoManager): string | undefined => {
  const step = manager.takeUndo();
  if (step) {
    manager.pushRedo(step);
  }
  return nameOf(step);
};

const redo = (manager: DesignerUndoManager): string | undefined => {
  const step = manager.takeRedo();
  if (step) {
    manager.pushUndo(step);
  }
  return nameOf(step);
};

describe('DesignerUndoManager', () => {
  it('undoes and redoes in LIFO order, and reports the queue sizes', () => {
    const manager = new DesignerUndoManager();
    expect(manager.canUndo()).toBe(false);
    expect(manager.canRedo()).toBe(false);

    manager.enqueue(new RecordingCommand('a'), reversal('a'), combine);
    manager.enqueue(new RecordingCommand('b'), reversal('b'), combine);
    expect(manager.buildEvent()).toEqual({ undoSteps: 2, redoSteps: 0 });

    expect(undo(manager)).toBe('b');
    expect(undo(manager)).toBe('a');
    expect(manager.buildEvent()).toEqual({ undoSteps: 0, redoSteps: 2 });
    expect(manager.canUndo()).toBe(false);

    expect(redo(manager)).toBe('a');
    expect(manager.buildEvent()).toEqual({ undoSteps: 1, redoSteps: 1 });
  });

  it('ignores an undo or a redo with nothing queued', () => {
    const manager = new DesignerUndoManager();
    undo(manager);
    redo(manager);
    expect(manager.buildEvent()).toEqual({ undoSteps: 0, redoSteps: 0 });
  });

  it('drops the redo queue when a new command is enqueued', () => {
    const manager = new DesignerUndoManager();
    manager.enqueue(new RecordingCommand('a'), reversal('a'), combine);
    undo(manager);
    expect(manager.canRedo()).toBe(true);

    manager.enqueue(new RecordingCommand('b'), reversal('b'), combine);
    expect(manager.canRedo()).toBe(false);
    expect(manager.buildEvent()).toEqual({ undoSteps: 1, redoSteps: 0 });
  });

  it('merges a duplicated command into the previous one only when it accepts the merge', () => {
    const manager = new DesignerUndoManager();
    const first = new RecordingCommand('first');
    first.setDiscardDuplicated('color');
    const refused = new RecordingCommand('refused', false);
    refused.setDiscardDuplicated('color');
    const merged = new RecordingCommand('merged', true);
    merged.setDiscardDuplicated('color');
    const otherKind = new RecordingCommand('other', true);
    otherKind.setDiscardDuplicated('style');

    manager.enqueue(first, reversal('first'), combine);
    manager.enqueue(refused, reversal('refused'), combine);
    expect(manager.buildEvent().undoSteps).toBe(2);

    manager.enqueue(merged, reversal('merged'), combine);
    expect(manager.buildEvent().undoSteps).toBe(2);

    // A different discard key never merges, even when the command would accept it.
    manager.enqueue(otherKind, reversal('otherKind'), combine);
    expect(manager.buildEvent().undoSteps).toBe(3);

    expect([undo(manager), undo(manager), undo(manager)]).toEqual([
      'otherKind',
      'refused+merged',
      'first',
    ]);
  });

  it('does not merge a duplicated command after a plain one', () => {
    const manager = new DesignerUndoManager();
    manager.enqueue(new RecordingCommand('plain', true), reversal('plain'), combine);
    const color = new RecordingCommand('color', true);
    color.setDiscardDuplicated('color');
    manager.enqueue(color, reversal('color'), combine);
    expect(manager.buildEvent().undoSteps).toBe(2);
  });

  it('takes back several merged changes with the combined way back', () => {
    const color = () => {
      const command = new RecordingCommand('color', true);
      command.setDiscardDuplicated('color');
      return command;
    };
    const manager = new DesignerUndoManager();
    manager.enqueue(color(), reversal('first'), combine);
    manager.enqueue(color(), reversal('second'), combine);
    expect(manager.buildEvent().undoSteps).toBe(1);
    expect(undo(manager)).toBe('first+second');
  });
});
