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
import type ActionDispatcher from './ActionDispatcher';
import type Command from './Command';
import type CommandContext from './CommandContext';
import DesignerUndoManager, { type Reversal, type UndoStep } from './DesignerUndoManager';
import { $msg } from './Messages';
import { $notify } from './model/ToolbarNotifier';
import {
  copyMindmap,
  describeChange,
  playActions,
  touchedBy,
  withoutTouched,
  type ChangeScope,
  type RemoteAction,
} from './remote/RemoteAction';
import type EditedMap from './remote/EditedMap';
import type { OwnAction } from './remote/EditedMap';
import type Mindmap from './model/Mindmap';
import { lockOfChange } from './remote/TopicLock';

class DesignerActionRunner {
  private _undoManager: DesignerUndoManager;

  private _context: CommandContext;

  private _actionDisplatcher: ActionDispatcher;

  constructor(commandContext: CommandContext, notifier: ActionDispatcher) {
    $assert(commandContext, 'commandContext can not be null');

    this._undoManager = new DesignerUndoManager();
    this._context = commandContext;
    this._actionDisplatcher = notifier;
  }

  getCommandContext(): CommandContext {
    return this._context;
  }

  /**
   * Runs a command: what it changes of the map, as an action, goes on the canvas as those of the
   * others do.
   *
   * @param scope what it changes.
   */
  execute(command: Command, scope: ChangeScope): void {
    $assert(command, 'command can not be null');
    const { designer } = this._context;
    const map = designer.getEditedMap();
    command.prepare(this._context);
    // Somebody who only views the map collapses it for themselves.
    const own = map && !designer.isReadOnly() ? this.change(map, command, scope) : undefined;
    if (map && !designer.isReadOnly()) {
      command.finish(this._context);
    }
    this.layOut();
    this.fireChangeEvent();
    if (own) {
      this._actionDisplatcher.fireEvent('actionDone', own);
    }
  }

  /** @return undefined when nothing changed. */
  private change(map: EditedMap, command: Command, scope: ChangeScope): OwnAction | undefined {
    const { designer } = this._context;
    const before = map.getShown();
    const draft = copyMindmap(before);
    command.change(draft, this._context);
    const action = describeChange(before, draft, scope);
    if (!action) {
      return undefined;
    }
    let own: OwnAction;
    try {
      own = map.add(action);
    } catch (error) {
      // It would never be saved, nor would anybody else get it: it is not a change.
      console.error('The change could not be done:', error);
      return undefined;
    }
    designer.showMap(map.getShown(), own.action);
    this.keepWayBack(map, before, command, scope);
    return own;
  }

  undo(): void {
    // The text being typed in a topic goes on the map first, as a step of its own, which this
    // undo then takes back. Left open, the editor commits it from inside the undo (removing the
    // topic closes its editor), on top of the stack and naming a topic the undo just removed.
    this._context.designer.commitTextEdit();
    this.runStep('undo');
  }

  redo(): void {
    // As undo: the text typed is committed before the redo, not from inside it. Text that
    // changed is a new step, so nothing is left to redo; an editor opened and left alone is not.
    this._context.designer.commitTextEdit();
    this.runStep('redo');
  }

  private pushOpposite(type: 'undo' | 'redo', step: UndoStep): void {
    if (type === 'undo') {
      this._undoManager.pushRedo(step);
    } else {
      this._undoManager.pushUndo(step);
    }
  }

  private pushBack(type: 'undo' | 'redo', step: UndoStep): void {
    if (type === 'undo') {
      this._undoManager.pushUndo(step);
    } else {
      this._undoManager.pushRedo(step);
    }
  }

  /**
   * Takes back what a step did, as another change of the map. What somebody else changed since
   * stays.
   */
  private runStep(type: 'undo' | 'redo'): void {
    const { designer } = this._context;
    const map = designer.getEditedMap();
    const step = type === 'undo' ? this._undoManager.takeUndo() : this._undoManager.takeRedo();
    // Nothing changed: do not report an update ...
    if (!step || !map) {
      return;
    }
    const before = map.getShown();
    const { reversal } = step;
    const touched = map.touchedSince(reversal.moment);
    const action = withoutTouched(reversal.action, touched, before);
    const scope: ChangeScope = { ...reversal.scope, type: type === 'undo' ? 'redo' : 'undo' };
    const back = action && describeChange(playActions(before, [action]), before, scope);

    if (!action || !back) {
      if (touched.size > 0) {
        $notify($msg('UNDO_NOT_POSSIBLE'));
      }
      this.fireChangeEvent();
      return;
    }
    const lock = lockOfChange(designer.getLocks(), DesignerActionRunner.scopeOf(action), before);
    if (lock) {
      designer.notifyLock(lock);
      // For later.
      this.pushBack(type, step);
      return;
    }

    const own = map.add({ ...action, type });
    designer.showMap(map.getShown());
    // What comes back is what this person goes on with.
    action.added
      .slice(0, 1)
      .forEach((id) => designer.getModel().findTopicById(id)?.setOnFocus(true));
    action.stickyNotes?.added.forEach((id) =>
      designer.getModel().findStickyNoteById(id)?.setOnFocus(true),
    );
    this.pushOpposite(type, { reversal: { action: back, scope, moment: map.getMoment() } });
    this.layOut();
    this.fireChangeEvent();
    this._actionDisplatcher.fireEvent('actionDone', own);
  }

  private static scopeOf(action: RemoteAction): ChangeScope {
    return {
      type: action.style.includes('layout') ? 'changeLayout' : action.type,
      content: [...action.changed, ...action.features].map(([id]) => id),
      tree: [
        ...action.removed,
        ...action.floating.map(([id]) => id),
        ...action.children.flatMap(([, after, before]) =>
          after.map(([id]) => id).filter((id) => !before.includes(id)),
        ),
      ],
    };
  }

  private keepWayBack(map: EditedMap, before: Mindmap, command: Command, scope: ChangeScope): void {
    // A deleted topic takes its relationships with it.
    const wayBack: ChangeScope = {
      ...scope,
      type: 'undo',
      relationships: scope.relationships === true || scope.tree !== undefined,
    };
    const shown = map.getShown();
    const action = describeChange(shown, before, wayBack);
    if (action) {
      this._undoManager.enqueue(
        command,
        { action, scope: wayBack, moment: map.getMoment() },
        (first, second) => DesignerActionRunner.combine(first, second, shown),
      );
    }
  }

  /**
   * The way back of two changes in a row, from the map after both. That of the first one has only
   * what it changed: the second one may have changed something else, as another topic of the same
   * selection that had the colour chosen first.
   */
  private static combine(first: Reversal, second: Reversal, shown: Mindmap): Reversal {
    const known = touchedBy(first.action);
    if ([...touchedBy(second.action)].every((touch) => known.has(touch))) {
      return first;
    }
    const before = playActions(shown, [second.action, first.action]);
    const action = describeChange(shown, before, first.scope);
    // What somebody else changed between both is told by the moment of the first one.
    return action ? { ...first, action } : first;
  }

  private layOut(): void {
    this._context.designer.refreshTaskIcons();
    this._context.designer.getLayoutEventBus().fireEvent('forceLayout');
  }

  fireChangeEvent(): void {
    const event = this._undoManager.buildEvent();
    this._actionDisplatcher.fireEvent('modelUpdate', event);
  }
}

export default DesignerActionRunner;
