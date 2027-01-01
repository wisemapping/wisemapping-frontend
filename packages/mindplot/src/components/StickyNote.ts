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
import { Group, Rect, Text } from '@wisemapping/web2d';
import type Canvas from './Canvas';
import type CanvasElement from './CanvasElement';
import type Designer from './Designer';
import type { Box } from './EditedText';
import buildDeleteButton from './deleteButton';
import EventDispatcher from './EventDispatcher';
import { CANVAS_CONTROL_CLASS } from './export/canvasControls';
import { $msg } from './Messages';
import type StickyNoteModel from './model/StickyNoteModel';
import type PositionType from './PositionType';
import {
  STICKY_NOTE_ARC,
  STICKY_NOTE_FONT,
  STICKY_NOTE_PADDING,
  stickyNoteColors,
  stickyNoteSize,
} from './stickyNoteLook';
import { markGrabTouch } from './util/objectTouch';
import { hasShortcutModifier } from './util/platform';
import isTouchDevice from './util/touchDevice';

/** The note's own events: it fires them, with itself as detail, on a focus change. */
export type StickyNoteEventMap = { ontfocus: StickyNote; ontblur: StickyNote };

const FOCUS_COLOR = '#3f96ff';

/** Larger than on an icon: it is always in sight while the note is selected. */
const DELETE_BUTTON_SIZE = 28;

/** What an empty text is drawn as: it has a place and a height, for the text editor. */
const NO_TEXT = '\u00a0';

/** A sticky note on the canvas (see StickyNoteModel). */
class StickyNote extends EventDispatcher<StickyNoteEventMap> implements CanvasElement {
  private readonly _model: StickyNoteModel;

  private readonly _designer: Designer;

  private readonly _group: Group;

  private readonly _box: Rect;

  private readonly _text: Text;

  private _deleteButton: Group | undefined;

  private _onFocus = false;

  constructor(model: StickyNoteModel, designer: Designer) {
    super();
    this._model = model;
    this._designer = designer;

    this._group = new Group({ width: 100, height: 100, coordSizeWidth: 100, coordSizeHeight: 100 });
    this._group.setTestId(`sticky-note-${model.getId()}`);
    this._box = new Rect(STICKY_NOTE_ARC, { x: 0, y: 0, stroke: '1 solid black' });
    this._text = new Text();
    this._text.setFont(STICKY_NOTE_FONT.family, STICKY_NOTE_FONT.size, 'normal', 'normal');
    this._group.append(this._box);
    this._group.append(this._text);
    this._text.setPosition(STICKY_NOTE_PADDING, STICKY_NOTE_PADDING);

    if (!designer.isReadOnly()) {
      this._group.setCursor('move');
      this.registerEvents();
    }
  }

  private registerEvents(): void {
    const group = this._group;
    group.addEvent('mousedown', (event: Event) => {
      const mouseEvent = event as MouseEvent;
      let focus = true;
      if (hasShortcutModifier(mouseEvent) || this._designer.isMultiSelecting()) {
        focus = !this.isOnFocus();
        mouseEvent.preventDefault();
      }
      this._designer.selectOnClick(this, focus, mouseEvent);
      this._designer.dragStickyNote(this, mouseEvent);
      // On the canvas it would start a pan, whose release unselects everything.
      mouseEvent.stopPropagation();
    });
    group.addEvent('click', (event: Event) => event.stopPropagation());
    group.addEvent('dblclick', (event: Event) => {
      // On the canvas it would add a topic.
      event.stopPropagation();
      this._designer.editStickyNote(this);
    });
    group.addEvent('touchstart', (event: Event) =>
      markGrabTouch(event, { element: group.getNode(), kind: 'topic' }),
    );
  }

  /**
   * Shown over the corner of the note while it is selected. A touch screen has its own in the bar at
   * the bottom.
   */
  private showDeleteButton(shown: boolean): void {
    if (!shown || this._designer.isReadOnly() || isTouchDevice()) {
      if (this._deleteButton) {
        this._group.removeChild(this._deleteButton);
        this._deleteButton = undefined;
      }
      return;
    }
    if (!this._deleteButton) {
      this._deleteButton = this.buildDeleteButton();
      this._group.append(this._deleteButton);
      this.placeDeleteButton();
    }
  }

  private buildDeleteButton(): Group {
    const button = buildDeleteButton(DELETE_BUTTON_SIZE);
    button.setTestId('delete-sticky-note');
    button.setCursor('pointer');
    const node = button.getNode();
    node.classList.add(CANVAS_CONTROL_CLASS);
    const label = $msg('DELETE_STICKY_NOTE');
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', label);
    const tooltip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    tooltip.textContent = label;
    node.prepend(tooltip);

    // On the note they would select it, drag it or open its text.
    button.addEvent('mousedown', (event: Event) => event.stopPropagation());
    button.addEvent('dblclick', (event: Event) => event.stopPropagation());
    button.addEvent('click', (event: Event) => {
      event.stopPropagation();
      this._designer.deleteStickyNote(this);
    });
    return button;
  }

  private placeDeleteButton(): void {
    this._deleteButton?.setPosition(
      this._box.getSize().width - DELETE_BUTTON_SIZE,
      -DELETE_BUTTON_SIZE,
    );
  }

  getId(): number {
    return this._model.getId();
  }

  getModel(): StickyNoteModel {
    return this._model;
  }

  getDesigner(): Designer {
    return this._designer;
  }

  getTextShape(): Text {
    return this._text;
  }

  /** The element of the note in the SVG. */
  getNode(): Element {
    return this._group.getNode();
  }

  getBox(): Box {
    return { ...this._group.getPosition(), ...this._box.getSize() };
  }

  getColor(): string {
    return stickyNoteColors(this._model.getColor()).fill;
  }

  isOnFocus(): boolean {
    return this._onFocus;
  }

  setOnFocus(focus: boolean): void {
    if (this._onFocus !== focus) {
      this._onFocus = focus;
      this._designer.getModel().setStickyNoteSelected(this, focus);
      this.drawBorder();
      this.showDeleteButton(focus);
      this.fireEvent(focus ? 'ontfocus' : 'ontblur', this);
    }
  }

  /** Shows a text while it is typed (see EditedText). */
  setText(text: string | undefined): void {
    this._model.setText(text);
    this.redraw();
  }

  /** Draws it somewhere else, while it is dragged. Its model keeps its place. */
  showAt({ x, y }: PositionType): void {
    this._group.setPosition(x, y);
  }

  /** Shows what another version of the same note says. */
  update(next: StickyNoteModel): void {
    this._model.take(next);
    this.redraw();
  }

  redraw(): void {
    const { fill, text } = stickyNoteColors(this._model.getColor());
    this._text.setText(this._model.getText() ?? NO_TEXT);
    this._text.setColor(text);
    this._box.setFill(fill);
    this.drawBorder();

    const { width, height } = stickyNoteSize(this._text.measure());
    this._box.setSize(width, height);
    this._group.setSize(width, height);
    this._group.setCoordSize(width, height);
    this.placeDeleteButton();
    this.showAt(this._model.getPosition());
  }

  private drawBorder(): void {
    const { border } = stickyNoteColors(this._model.getColor());
    this._box.setStroke(this._onFocus ? 3 : 1, 'solid', this._onFocus ? FOCUS_COLOR : border);
  }

  /** Over the topics, also those added after it. */
  moveToFront(): void {
    this._group.moveToFront();
  }

  addToWorkspace(workspace: Canvas): void {
    workspace.append(this._group);
    // Its text is measured once it is on the page.
    this.redraw();
  }

  removeFromWorkspace(workspace: Canvas): void {
    workspace.removeChild(this._group);
  }
}

export default StickyNote;
