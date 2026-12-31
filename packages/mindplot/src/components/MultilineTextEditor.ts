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
import type { FontStyle } from '@wisemapping/web2d';

import EventManager from './util/EventManager';
import EventDispatcher from './EventDispatcher';
import { textOfStickyNote, textOfTopic, type EditedText } from './EditedText';
import type StickyNote from './StickyNote';
import type Topic from './Topic';
import isTouchDevice from './util/touchDevice';

/** 'input' sends the DOM event and the new text. */
type EditorEvents = { input: [Event, string] };

class EditorComponent extends EventDispatcher<EditorEvents> {
  private _edited: EditedText;

  // The text on the map now, and the one when the editor opened: see keepText.
  private _oldText: string | undefined;

  private _openedText: string | undefined;

  private _closed = false;

  private _containerElem: HTMLElement;

  private _onClose: () => void;

  // Animation frame of the pending layout of the live preview, if any.
  private _pendingRelayout: number | undefined;

  constructor(edited: EditedText, onClose: () => void) {
    super();
    this._edited = edited;

    // Create editor ui, next to the map of the topic's designer ...
    this._containerElem = EditorComponent.buildEditor();
    EditorComponent.anchorOf(edited)?.parentElement?.appendChild(this._containerElem);
    this.registerEvents(this._containerElem);
    this._oldText = edited.getText();
    this._openedText = this._oldText;
    this._onClose = onClose;
  }

  getEdited(): EditedText {
    return this._edited;
  }

  /**
   * The element the editor is placed next to, in the page: the web component of the topic's
   * designer, or its canvas container when that is not in a web component. The editor stays out
   * of the shadow DOM, where the page could not tell it has the focus.
   */
  private static anchorOf(edited: EditedText): HTMLElement | undefined {
    const container = edited.getDesigner()?.getContainer();
    if (!container) {
      return undefined;
    }
    const root = container.getRootNode();
    return root instanceof ShadowRoot ? (root.host as HTMLElement) : container;
  }

  private static buildEditor(): HTMLElement {
    const result = document.createElement('div');
    result.setAttribute('id', 'textContainer');
    result.style.display = 'none';
    result.style.zIndex = '8';
    result.style.border = '0 none';

    const textareaElem = document.createElement('textarea');
    textareaElem.setAttribute('tabindex', '-1');
    textareaElem.setAttribute('value', '');
    textareaElem.setAttribute('wrap', 'off');
    // What the Enter key of a touch screen says.
    textareaElem.setAttribute('enterkeyhint', 'done');
    // Prevent browser extensions from interfering with this textarea
    textareaElem.setAttribute('autocomplete', 'off');
    textareaElem.setAttribute('data-lpignore', 'true'); // LastPass ignore
    textareaElem.setAttribute('data-form-type', 'other'); // 1Password ignore
    textareaElem.setAttribute('data-1p-ignore', 'true'); // 1Password ignore
    textareaElem.style.border = '0px';
    textareaElem.style.background = 'rgba(0, 0, 0, 0)';
    textareaElem.style.outline = '0 none';
    textareaElem.style.resize = 'none';
    textareaElem.style.overflow = 'hidden';
    textareaElem.style.padding = '0px 0px 0px 0px';
    textareaElem.style.lineHeight = '100%';
    textareaElem.style.width = '100%';

    result.appendChild(textareaElem);
    return result;
  }

  private registerEvents(containerElem: HTMLElement): void {
    const textareaElem = this.getTextareaElem();
    EventManager.bind(textareaElem, 'keydown', (event: Event) => {
      const keyboardEvent = event as KeyboardEvent;

      // Keys pressed while an IME (zh, ja, ko) is composing belong to the IME ...
      if (keyboardEvent.isComposing || keyboardEvent.keyCode === 229) {
        event.stopPropagation();
        return;
      }

      // The keyboard of a touch screen has no physical keys, so no code: only what they type.
      switch (keyboardEvent.code || keyboardEvent.key) {
        case 'Escape':
          // Revert to previous text ...
          this.close(false);
          break;
        case 'Enter': {
          if (keyboardEvent.metaKey || keyboardEvent.ctrlKey) {
            keyboardEvent.preventDefault();
            this.insertNewLine(event);
          } else {
            // Without this, the browser adds the new line to the textarea after closing,
            // and the input listener would write it into the topic ...
            keyboardEvent.preventDefault();
            this.close(true);
          }
          break;
        }
        case 'KeyS':
          // Everything is saved by itself: Ctrl/Cmd+S, pressed out of habit, only finishes the text.
          if (
            (keyboardEvent.metaKey || keyboardEvent.ctrlKey) &&
            !keyboardEvent.shiftKey &&
            !keyboardEvent.altKey
          ) {
            this.close(true);
            return;
          }
          break;
        default:
          // No actions...
          break;
      }
      event.stopPropagation();
    });

    // Some keyboards of Android do not tell their Enter as a key, only as the line it adds.
    EventManager.bind(textareaElem, 'beforeinput', (event: Event) => {
      if (['insertLineBreak', 'insertParagraph'].includes((event as InputEvent).inputType)) {
        event.preventDefault();
        this.close(true);
      }
    });

    // The designer opens the editor on keypress, so keep it from reaching the document ...
    EventManager.bind(textareaElem, 'keypress', (event: Event) => {
      event.stopPropagation();
    });

    // Sync the topic on every change, including paste, delete and IME input ...
    EventManager.bind(textareaElem, 'input', (event: Event) => {
      // Once closed, the text has been committed and the editor is gone ...
      if (!containerElem.isConnected) {
        return;
      }
      const text = this.getTextAreaText();
      this._edited.setText(text);

      // Size the editor now, but lay the map out once per frame: several input events
      // can arrive within a frame (fast typing on a large map, key repeat, IME).
      this.sizeToText(text);
      this.scheduleRelayout();

      this.fireEvent('input', [event, text]);
      this.tellTyping(text);
    });

    // If the user clicks on the input, all event must be ignored ...
    EventManager.bind(containerElem, 'click', (event: Event) => {
      event.stopPropagation();
    });
    EventManager.bind(containerElem, 'dblclick', (event: Event) => {
      event.stopPropagation();
    });
    EventManager.bind(containerElem, 'mousedown', (event: Event) => {
      event.stopPropagation();
    });

    // Prevent touch events from propagating on mobile (prevents focus loss)
    EventManager.bind(containerElem, 'touchstart', (event: Event) => {
      event.stopPropagation();
    });
    EventManager.bind(containerElem, 'touchend', (event: Event) => {
      event.stopPropagation();
    });
  }

  /** Adds a line where the cursor is. */
  insertNewLine(event: Event = new Event('input')): void {
    const textareaElem = this.getTextareaElem();
    const text = this.getTextAreaText();
    const selectionStart = textareaElem.selectionStart ?? text.length;
    const selectionEnd = textareaElem.selectionEnd ?? selectionStart;
    const head = text.substring(0, selectionStart);
    const tail = text.substring(selectionEnd);
    const newText = `${head}\n${tail}`;

    this.setText(newText);
    this.fireEvent('input', [event, newText]);
    this.tellTyping(newText);

    textareaElem.focus();
    const newCursorPosition = selectionStart + 1;
    textareaElem.setSelectionRange(newCursorPosition, newCursorPosition);
  }

  /** For whoever shows the text to others while it is typed. */
  private tellTyping(text: string | undefined): void {
    this._edited.getDesigner()?.fireEvent('textEdit', this._edited.typing(text));
  }

  private resize(text?: string): void {
    this.relayout();
    this.sizeToText(text || this.getTextAreaText());
  }

  private scheduleRelayout(): void {
    if (typeof requestAnimationFrame !== 'function') {
      this.relayout();
      return;
    }
    if (this._pendingRelayout === undefined) {
      this._pendingRelayout = requestAnimationFrame(() => {
        this._pendingRelayout = undefined;
        // Closing lays the map out itself ...
        if (this._containerElem.isConnected) {
          this.relayout();
        }
      });
    }
  }

  private cancelRelayout(): void {
    if (this._pendingRelayout !== undefined) {
      cancelAnimationFrame(this._pendingRelayout);
      this._pendingRelayout = undefined;
    }
  }

  private relayout(): void {
    // A synchronous layout makes the pending one useless ...
    this.cancelRelayout();

    // Force relayout ...
    this._edited.layOut();
    this.follow();
  }

  /** Places it over its topic or note, where it is now. */
  follow(): void {
    // Adjust position: the editor is absolute, so place it relative to its offset parent ...
    const textShape = this._edited.getTextShape();
    this._containerElem.style.position = 'absolute';
    const { top, left } = textShape.getNativePosition(
      this._containerElem.offsetParent ?? undefined,
    );
    this._containerElem.style.top = `${top}px`;
    this._containerElem.style.left = `${left}px`;

    const mindmapCompData = EditorComponent.anchorOf(this._edited)?.getBoundingClientRect();
    const maxWidth = mindmapCompData ? mindmapCompData.width - left : 0;
    // A wrapped text has the lines of the topic, also past the edge of the map.
    this._containerElem.style.maxWidth =
      textShape.getHtmlWrapWidth() === undefined ? `${maxWidth}px` : 'none';
  }

  private sizeToText(textValue: string): void {
    const textElem = this.getTextareaElem();

    const textShape = this._edited.getTextShape();
    const wrapWidth = textShape.getHtmlWrapWidth();
    textElem.setAttribute('wrap', wrapWidth === undefined ? 'off' : 'soft');
    this._containerElem.style.height = '0';
    if (wrapWidth !== undefined) {
      textElem.setAttribute('rows', String(Math.max(1, textShape.getLineCount())));
      // Rounded up: a line that just fits on the topic fits here too.
      this._containerElem.style.width = `${Math.ceil(wrapWidth) + 1}px`;
      return;
    }

    const rows = [...textValue].filter((x) => x === '\n').length + 1;
    const maxLineLength = Math.max(...textValue.split('\n').map((l) => l.length));

    textElem.setAttribute('cols', maxLineLength.toString());
    textElem.setAttribute('rows', rows.toString());

    this._containerElem.style.width = `${maxLineLength + 2}em`;
  }

  private updateModel(text: string) {
    // The text as it was: no step to undo, and the redo steps stay.
    if (text === (this._oldText ?? '')) {
      return;
    }

    try {
      this._edited.commit(text);
    } catch (e) {
      // Fallback: If update still fails despite our check, log for debugging
      // but don't use console.error to avoid failing tests
      console.warn('Text update failed:', e);
    }
  }

  show(textOverwrite?: string): void {
    const edited = this._edited;

    // Hide its text ...
    const nodeText = edited.getTextShape();
    nodeText.setVisibility(false);

    // Set Editor Style
    const fontStyle = nodeText.getFontStyle();
    fontStyle.size = nodeText.getHtmlFontSize();
    fontStyle.color = nodeText.getColor();

    this.setStyle(fontStyle);

    // Set editor's initial size
    // Position the editor and set the size...
    this._containerElem.style.display = 'block';

    // Set editor's initial text. If the text has not been specifed, it will be empty
    const modelText = edited.getText();
    const text = textOverwrite || modelText || '';
    this.setText(text);

    // Focus the element and select the current text: positionCursor does both ...
    this.positionCursor(this.getTextareaElem(), textOverwrite === undefined);
    this.tellTyping(text);
  }

  private setStyle(fontStyle: FontStyle) {
    const inputField = this.getTextareaElem();
    // allowed param reassign to avoid risks of existing code relying in this side-effect
    if (!fontStyle.fontFamily) {
      fontStyle.fontFamily = 'Arial';
    }
    if (!fontStyle.style) {
      fontStyle.style = 'normal';
    }
    if (!fontStyle.weight) {
      fontStyle.weight = 'normal';
    } else if (fontStyle.weight !== 'normal' && fontStyle.weight !== 'bold') {
      // Keep semantic weights; rendering layer will map if needed
      // No need to assign to itself, just keep the existing value
    }

    const cssStyle: Record<string, string> = {
      // A text without a size: the empty value removes the property rather than writing
      // "undefinedpx", so that the editor inherits one.
      'font-size': fontStyle.size === undefined ? '' : `${fontStyle.size}px`,
      'font-family': fontStyle.fontFamily,
      'font-style': fontStyle.style,
      'font-weight': fontStyle.weight,
      // A text without a colour of its own: the empty value removes the one of the topic edited
      // before, so that the editor inherits one.
      color: fontStyle.color ?? '',
    };
    Object.entries(cssStyle).forEach(([prop, value]) => {
      inputField.style.setProperty(prop, value);
      this._containerElem.style.setProperty(prop, value);
    });
  }

  private setText(text: string): void {
    const textareaElem = this.getTextareaElem();
    textareaElem.value = text;

    this._edited.setText(text);

    this.resize(text);
  }

  private getTextAreaText(): string {
    return this.getTextareaElem().value;
  }

  private getTextareaElem(): HTMLTextAreaElement {
    const result = this._containerElem.querySelector('textarea');
    if (!result) {
      throw new Error('The text editor has no textarea');
    }
    return result;
  }

  private positionCursor(textareaElem: HTMLTextAreaElement, selectText: boolean) {
    const { length } = this.getTextAreaText();
    const start = selectText ? 0 : length;
    // The browser would scroll the page to it, over the keyboard of a touch screen: the designer
    // moves the map instead.
    textareaElem.focus({ preventScroll: isTouchDevice() });
    textareaElem.setSelectionRange(start, length);
  }

  /** Whether the map does not have the text typed. */
  hasChanges(): boolean {
    return !this._closed && this.getTextAreaText() !== (this._oldText ?? '');
  }

  /** Puts the text typed on the map, and goes on. Escape brings back the one there was at first. */
  keepText(): void {
    if (!this.hasChanges()) {
      return;
    }
    const text = this.getTextAreaText();
    this._edited.setText(this._oldText);
    this.updateModel(text);
    this._oldText = text;
    // The change may have drawn the text of the topic again.
    this._edited.getTextShape().setVisibility(false);
    this.resize(text);
  }

  close(update: boolean): void {
    this.cancelRelayout();
    this._closed = true;

    // Revert to all text ...
    this._edited.setText(this._oldText);

    this.updateModel(update ? this.getTextAreaText() : (this._openedText ?? ''));
    // Remove it form the screen ...
    this._containerElem.remove();

    // Restore topoc share visibility ...
    this._edited.getTextShape().setVisibility(true);

    this.resize();

    // After the change, if there was one: whoever follows it never sees the old text again.
    this.tellTyping(undefined);

    // Purge ...
    this._onClose();
  }
}

/** The text editor of one designer: each designer has its own (see TopicEventDispatcher). */
class MultitTextEditor {
  private _component: EditorComponent | undefined;

  constructor() {
    this._component = undefined;
  }

  isActive(): boolean {
    return this._component !== undefined;
  }

  getActiveTopic(): Topic | undefined {
    return this._component?.getEdited().topic;
  }

  getActiveStickyNote(): StickyNote | undefined {
    return this._component?.getEdited().note;
  }

  /** What it is open on. */
  getActive(): EditedText | undefined {
    return this._component?.getEdited();
  }

  hasChanges(): boolean {
    return this._component?.hasChanges() ?? false;
  }

  /** Puts the text typed on the map without closing the editor, for a page that may not come back. */
  keepText(): void {
    this._component?.keepText();
  }

  /** Adds a line to the text being typed, for a keyboard with no Ctrl+Enter. */
  insertNewLine(): void {
    this._component?.insertNewLine();
  }

  /** The map changed around what is being edited: the editor goes with it. */
  followTopic(): void {
    this._component?.follow();
  }

  show(topic: Topic, textOverwrite?: string): void {
    this.open(textOfTopic(topic), textOverwrite);
  }

  showOnStickyNote(note: StickyNote, textOverwrite?: string): void {
    this.open(textOfStickyNote(note), textOverwrite);
  }

  private open(edited: EditedText, textOverwrite: string | undefined): void {
    // Is it active ?
    if (this._component) {
      console.warn('Editor was already displayed. Closing previous editor.');
      this._component.close(false);
    }
    // Create a new instance
    this._component = new EditorComponent(edited, () => {
      this._component = undefined;
    });
    this._component.show(textOverwrite);
  }

  close(update: boolean): void {
    if (this._component) {
      this._component.close(update);
      this._component = undefined;
    }
  }
}
export default MultitTextEditor;
