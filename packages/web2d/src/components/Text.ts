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

import WorkspaceElement from './WorkspaceElement';
import TextPeer from './peer/svg/TextPeer';
import TransformUtil from './peer/utils/TransformUtils';
import {
  pointArguments,
  type AttributeArguments,
  type AttributeSetter,
  type ShapeAttributes,
} from './StyleAttributes';
import type PositionType from './PositionType';
import type SizeType from './SizeType';
import FontPeer, { type FontStyle } from './peer/svg/FontPeer';
import type { ElementType, FontStyleType, FontWeightType } from './types';

class Text extends WorkspaceElement<TextPeer> {
  constructor(attributes?: ShapeAttributes) {
    super(new TextPeer(new FontPeer('Arial')), attributes ?? {});
  }

  /** Applies the position attributes (x, y, position) too. */
  protected override applyAttribute(setter: AttributeSetter, args: AttributeArguments): void {
    if (setter === 'position') {
      this.setPosition(...pointArguments(args, this.getPosition()));
    } else {
      super.applyAttribute(setter, args);
    }
  }

  getType(): ElementType {
    return 'Text';
  }

  setText(text: string): void {
    this.peer.setText(text);
  }

  getText(): string {
    return this.peer.getText();
  }

  /** Wraps the lines wider than that, or no longer. The text stays the same: only its lines change. */
  setWrapWidth(width: number | undefined): void {
    this.peer.setWrapWidth(width);
  }

  /** The wrap width in the pixels of the page, for an HTML editor over the text. */
  getHtmlWrapWidth(): number | undefined {
    const width = this.peer.getWrapWidth();
    return width === undefined ? undefined : width * TransformUtil.workoutScale(this.peer).width;
  }

  /** Sets the font. An empty name, or a missing size, style or weight, keeps the current one. */
  setFont(font: string, size?: number, style?: FontStyleType, weight?: FontWeightType): void {
    this.peer.setFont(font, size, style, weight);
  }

  setFontName(fontName: string): void {
    this.peer.setFontName(fontName);
  }

  setColor(color: string): void {
    this.peer.setColor(color);
  }

  /** Draws a line through the text, or no longer. */
  setStrikethrough(value: boolean): void {
    this.peer.setStrikethrough(value);
  }

  getColor(): string | undefined {
    return this.peer.getColor();
  }

  setStyle(style: FontStyleType): void {
    this.peer.setStyle(style);
  }

  setWeight(weight: FontWeightType): void {
    this.peer.setWeight(weight);
  }

  setFontSize(size: number): void {
    this.peer.setFontSize(size);
  }

  getFontStyle(): FontStyle {
    return this.peer.getFontStyle();
  }

  getHtmlFontSize(): string {
    const scale = TransformUtil.workoutScale(this.peer);
    return this.peer.getHtmlFontSize(scale);
  }

  /**
   * The text bounding box size, measured once: a redraw that needs both the width and the height
   * should call this rather than getShapeWidth and getShapeHeight. The result is a copy.
   */
  measure(): SizeType {
    return this.peer.measure();
  }

  getShapeWidth(): number {
    return this.peer.getShapeWidth();
  }

  getShapeHeight(): number {
    return this.peer.getShapeHeight();
  }

  /** The number of lines drawn (an empty text has none). */
  getLineCount(): number {
    return this.peer.getTextLines().length;
  }

  /** The height of one line. An empty text has no lines and measures 0, not NaN. */
  getFontHeight(): number {
    return this.measure().height / Math.max(1, this.getLineCount());
  }

  getPosition(): PositionType {
    return this.peer.getPosition();
  }

  setPosition(x: number, y: number): void {
    this.peer.setPosition(x, y);
  }

  /**
   * The text position in pixels. Pass the offset parent of an absolutely positioned element that
   * should be placed over the text (BL5-76); without it, the position is in document coordinates.
   */
  getNativePosition(container?: Element): { left: number; top: number } {
    return this.peer.getNativePosition(container);
  }
}

export default Text;
