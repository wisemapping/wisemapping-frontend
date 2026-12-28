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
import EventManager from './util/EventManager';
import KeyboardManager from './util/KeyboardManager';
import layoutStrategyOf from './layout/strategy/layoutStrategyOf';
import type { ArrowDirection } from './layout/strategy/LayoutStrategy';
import TopicNavigator from './layout/strategy/TopicNavigator';
import Keyboard from './Keyboard';
import type Designer from './Designer';
import type Topic from './Topic';
import type { TopicMove } from './util/topicReorder';
import { $msg } from './Messages';
import { $notify } from './model/ToolbarNotifier';

type EventCallback = (event?: Event) => void;
class DesignerKeyboard extends Keyboard {
  // The keyboards of the live designers: one per designer, several maps can share a page ...
  private static _live: Set<DesignerKeyboard> = new Set();

  // Pauses held by the editor (pause()/resume()), e.g. while a dialog is open. A count,
  // not a flag: pauses nest (a text field inside a pane), and the inner resume must not
  // bring the shortcuts back while the outer pause is still held ...
  private static _pauseCount = 0;

  // Pauses still held when the last live keyboard was disposed. They belong to the UI of
  // the disposed designer: the resumes that come after the dispose lift them first, and the
  // next register() drops the rest, which were never going to be resumed ...
  private static _stalePauseCount = 0;

  // Paused because the pointer left the canvas. Kept apart from _pauseCount, so
  // hovering the canvas does not bring the shortcuts back behind a dialog ...
  private static _outsideCanvas = false;

  private static excludeFromEditor = [
    'Enter',
    'CapsLock',
    'Escape',
    'F1',
    'F3',
    'F4',
    'F5',
    'F6',
    'F7',
    'F8',
    'F9',
    'F10',
    'F11',
    'F12',
  ];

  // Listeners bound to the document and the canvas container, removed by dispose() ...
  private _container: HTMLElement | undefined;

  private _keypressListener: EventListener | undefined;

  private _mouseEnterListener: EventListener | undefined;

  private _mouseLeaveListener: EventListener | undefined;

  private _pointerDownListener: EventListener | undefined;

  private _disposed = false;

  constructor(designer: Designer) {
    super();
    $assert(designer, 'designer can not be null');
    this._registerEvents(designer);
  }

  override addShortcut(shortcuts: string[] | string, callback: EventCallback): void {
    super.addShortcut(shortcuts, () => {
      // The shortcuts live in a page-wide registry: a disposed keyboard must not drive its designer.
      // Not handled then: the key keeps its default action (Tab moves the focus in a dialog).
      if (this._disposed || DesignerKeyboard.isDisabled()) {
        return false;
      }
      callback();
      return true;
    });
  }

  /**
   * Removes the listeners this keyboard bound on the document and the canvas, and drops its
   * shortcuts. The other designers keep theirs.
   */
  dispose(): void {
    if (this._disposed) {
      return;
    }
    this._disposed = true;

    if (this._keypressListener) {
      EventManager.unbind(document, 'keypress', this._keypressListener);
      this._keypressListener = undefined;
    }
    if (this._container) {
      if (this._mouseEnterListener) {
        this._container.removeEventListener('mouseenter', this._mouseEnterListener);
      }
      if (this._mouseLeaveListener) {
        this._container.removeEventListener('mouseleave', this._mouseLeaveListener);
      }
      if (this._pointerDownListener) {
        this._container.removeEventListener('pointerdown', this._pointerDownListener);
      }
    }
    this._container = undefined;
    this._mouseEnterListener = undefined;
    this._mouseLeaveListener = undefined;
    this._pointerDownListener = undefined;

    KeyboardManager.removeOwner(this);
    DesignerKeyboard._live.delete(this);
    if (DesignerKeyboard._live.size === 0) {
      DesignerKeyboard._stalePauseCount = DesignerKeyboard._pauseCount;
    }
  }

  /** Whether key presses go to this keyboard's designer: the one last hovered or touched. */
  isActive(): boolean {
    return KeyboardManager.isActive(this);
  }

  private _registerEvents(designer: Designer) {
    // Try with the keyboard ..
    const model = designer.getModel();
    this.addShortcut(['backspace', 'del'], () => {
      designer.deleteSelectedEntities();
    });

    this.addShortcut('space', () => {
      designer.shrinkSelectedBranch();
    });

    this.addShortcut('f2', () => {
      const node = model.selectedTopic();
      if (node) {
        node.showTextEditor(node.getText());
      }
    });

    this.addShortcut('f6', () => {
      designer.focusSelectedNode();
    });

    this.addShortcut('shift+f6', () => {
      designer.exitFocusLevel();
    });

    this.addShortcut(['insert', 'tab', 'meta+enter'], () => {
      designer.createChildForSelectedNode();
    });

    this.addShortcut('enter', () => {
      designer.createSiblingForSelectedNode();
    });

    this.addShortcut(['ctrl+z', 'meta+z'], () => {
      designer.undo();
    });

    this.addShortcut(['ctrl+shift+z', 'meta+shift+z'], () => {
      designer.redo();
    });

    this.addShortcut(['ctrl+c', 'meta+c'], () => {
      designer.copyToClipboard();
    });

    this.addShortcut(['ctrl+l', 'meta+l'], () => {
      designer.addLink();
    });

    this.addShortcut(['ctrl+k', 'meta+k'], () => {
      designer.addNote();
    });

    // The checklist keys of Google Docs.
    this.addShortcut(['ctrl+shift+9', 'meta+shift+9'], () => {
      designer.toggleTask();
    });

    this.addShortcut(['ctrl+v', 'meta+v'], () => {
      designer.pasteClipboard();
    });

    // Paste as a child of the selection. Deliberately a separate binding: plain
    // Ctrl/Cmd+V keeps pasting loose on the canvas, selection or not.
    this.addShortcut(['ctrl+shift+v', 'meta+shift+v'], () => {
      const selected = designer.getModel().selectedTopic();
      if (selected) {
        designer.pasteClipboardAsChild(selected.getId());
      }
    });

    this.addShortcut(['ctrl+a', 'meta+a'], () => {
      designer.selectAll();
    });

    this.addShortcut(['ctrl+b', 'meta+b'], () => {
      designer.changeFontWeight();
    });

    this.addShortcut(['ctrl+i', 'meta+i'], () => {
      designer.changeFontStyle();
    });

    this.addShortcut(['ctrl+shift+a', 'meta+shift+a'], () => {
      designer.deselectAll();
    });

    // Zoom lives here, and only here. The editor's visualization toolbar used to
    // register ctrl/meta +/- on `document` as well, so a single keypress took
    // two zoom steps; it also bypassed the pause() that suppresses map
    // shortcuts while a dialog is open.
    this.addShortcut(['meta+=', 'ctrl+=', 'meta+plus', 'ctrl+plus'], () => {
      designer.zoomIn();
    });

    this.addShortcut(['meta+-', 'ctrl+-'], () => {
      designer.zoomOut();
    });

    this.addShortcut(['meta+0', 'ctrl+0'], () => {
      designer.zoomToFit();
    });

    const me = this;
    this.addShortcut('right', () => {
      me._moveSelection(designer, 'RIGHT');
    });

    this.addShortcut('left', () => {
      me._moveSelection(designer, 'LEFT');
    });

    this.addShortcut('up', () => {
      me._moveSelection(designer, 'UP');
    });
    this.addShortcut('down', () => {
      me._moveSelection(designer, 'DOWN');
    });

    // Structural moves, on the Word / Google Docs outline bindings:
    // alt+shift+up/down reorder among siblings, alt+shift+left/right
    // outdent/indent. Plain arrows are taken by selection navigation, and the
    // remaining modifier+arrow combinations all collide with something outside
    // the app -- alt+left/right is browser Back/Forward, ctrl+left/right
    // collapses onto cmd+left/right which is Safari Back/Forward, and
    // ctrl+up/down collapses onto the macOS Mission Control keys, which the OS
    // takes before the page sees them.
    this.addShortcut(['alt+shift+up'], () => {
      me._moveTopic(designer, 'up');
    });

    this.addShortcut(['alt+shift+down'], () => {
      me._moveTopic(designer, 'down');
    });

    this.addShortcut(['alt+shift+left'], () => {
      me._moveTopic(designer, 'outdent');
    });

    this.addShortcut(['alt+shift+right'], () => {
      me._moveTopic(designer, 'indent');
    });

    this._container = designer.getContainer();
    this._mouseEnterListener = () => {
      super.resume();
      DesignerKeyboard._outsideCanvas = false;
      KeyboardManager.activate(this);
    };
    this._container.addEventListener('mouseenter', this._mouseEnterListener);

    // A touch (no hover) or a click makes this designer the one the keys go to as well ...
    this._pointerDownListener = () => {
      KeyboardManager.activate(this);
    };
    this._container.addEventListener('pointerdown', this._pointerDownListener);

    this._mouseLeaveListener = (event: Event) => {
      // A topic's text box sits over the canvas, outside its element: the pointer is still on
      // the map, whose keys must work once the box closes.
      const to = (event as MouseEvent).relatedTarget;
      if (to instanceof Element && to.closest('#textContainer')) {
        return;
      }
      super.pause();
      DesignerKeyboard._outsideCanvas = true;
    };
    this._container.addEventListener('mouseleave', this._mouseLeaveListener);

    this._keypressListener = (event: Event) => {
      // Needs to be ignored ? A key typed in a field (a panel's text box, an outline row) is
      // that field's: it must not open the selected topic's editor, as shortcuts skip fields.
      if (
        !this.isActive() ||
        DesignerKeyboard.isDisabled() ||
        KeyboardManager.isTypingInInputField() ||
        DesignerKeyboard.excludeFromEditor.includes((event as KeyboardEvent).code)
      ) {
        return;
      }

      // Is a modifier ?
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.ctrlKey || keyboardEvent.altKey || keyboardEvent.metaKey) {
        return;
      }

      // If a node is selected, open the editor ...
      const topic = designer.getModel().selectedTopic();
      if (topic) {
        event.stopPropagation();
        event.preventDefault();
        topic.showTextEditor(keyboardEvent.key);
      }
    };
    EventManager.bind(document, 'keypress', this._keypressListener);
  }

  /**
   * Applies a structural move to the selected topic.
   *
   * Note this moves the topic, where `_moveSelection` moves the *selection* --
   * the two read similarly but do opposite things.
   */
  private _moveTopic(designer: Designer, move: TopicMove): void {
    const topic = designer.getModel().selectedTopic();
    if (!topic) {
      $notify($msg('ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }
    designer.moveTopicInTree(topic, move);
  }

  private _moveSelection(designer: Designer, direction: ArrowDirection): void {
    const model = designer.getModel();
    const node = model.selectedTopic();
    if (!node) {
      const rootTopic = designer.getFocusMode?.()?.getRootTopic() ?? model.getCentralTopic();
      this._goToNode(designer, rootTopic);
      return;
    }

    const navigator = new TopicNavigator(designer);
    const strategy = layoutStrategyOf(node.getOrientation());
    if (!strategy.moveSelection(navigator, node, direction)) {
      navigator.goToClosestTopic(node, direction);
    }
  }

  private _goToNode(designer: Designer, node: Topic): void {
    // goToNode unselects every other entity in the same change: a deselectAll first would tell
    // the editor of an empty selection before the node is selected.
    designer.goToNode(node);
  }

  /**
   * Builds the keyboard of a designer, which the keys go to until another designer is hovered
   * or touched. A pause() requested before, e.g. by the editor while its keyboard events are
   * disabled, is kept: only resume() lifts it. A pause leaked by the previous designer (held
   * when it was disposed, never resumed) is dropped.
   */
  static register(designer: Designer): DesignerKeyboard {
    if (this._stalePauseCount > 0) {
      console.warn(
        `DesignerKeyboard: dropping ${this._stalePauseCount} pause() call(s) never resumed by the previous designer. Every pause() needs a matching resume().`,
      );
      this._pauseCount -= this._stalePauseCount;
      this._stalePauseCount = 0;
    }
    const keyboard = new DesignerKeyboard(designer);
    this._live.add(keyboard);
    KeyboardManager.activate(keyboard);
    this._outsideCanvas = false;
    return keyboard;
  }

  /**
   * Pauses the shortcuts until the matching resume(). Pauses nest: each one must be resumed.
   */
  static pause() {
    this._pauseCount += 1;
  }

  /**
   * Lifts one pause. When the last one is lifted, as it always did, it lifts the hover pause
   * too, so the shortcuts work right after a dialog closes, before the pointer moves. An extra
   * resume() is ignored.
   */
  static resume() {
    this._pauseCount = Math.max(0, this._pauseCount - 1);
    this._stalePauseCount = Math.max(0, this._stalePauseCount - 1);
    if (this._pauseCount === 0) {
      this._outsideCanvas = false;
    }
  }

  static isDisabled() {
    return this._pauseCount > 0 || this._outsideCanvas;
  }
}

export default DesignerKeyboard;
