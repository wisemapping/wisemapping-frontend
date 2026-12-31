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
import { wrapLine } from '@wisemapping/web2d';
import { toTextWeight } from '../FontWeightType';
import type ConnectedTopic from '../layout/strategy/ConnectedTopic';
import type { TopicShapeType } from '../model/INodeModel';
import type NodeModel from '../model/NodeModel';
import type PositionType from '../PositionType';
import type SizeType from '../SizeType';
import type StyledTopic from '../theme/StyledTopic';
import type Theme from '../theme/Theme';
import type { ThemeVariant } from '../theme/Theme';
import { topicBoxSize } from '../topicBox';
import { previewLines, type MeasuredText, type MeasureText } from './previewText';

/**
 * A topic of a preview: what the themes and the layouts ask of a topic of the canvas, without the
 * canvas. Its colours, its shape and the ends of its lines are then those of the editor.
 */
class PreviewTopic implements StyledTopic, ConnectedTopic {
  readonly lines: readonly string[];

  readonly text: MeasuredText;

  readonly padding: number;

  private readonly _size: SizeType;

  private _position: PositionType = { x: 0, y: 0 };

  /**
   * @param level how far it is from the top of its branch: 0 for the central topic
   */
  constructor(
    private readonly _model: NodeModel,
    private readonly _parent: PreviewTopic | undefined,
    readonly level: number,
    readonly theme: Theme,
    readonly variant: ThemeVariant,
    measure: MeasureText,
  ) {
    const font = {
      size: theme.getFontSize(this),
      bold: toTextWeight(theme.getFontWeight(this)) === 'bold',
    };
    const text = _model.getText() || theme.getText(this);
    const textWidth = _model.getTextWidth();
    this.lines = previewLines(
      text,
      textWidth === undefined
        ? undefined
        : (line) => wrapLine(line, textWidth, (part) => measure([part], font).width),
    );
    const measured = measure(this.lines, font);
    this.text = textWidth === undefined ? measured : { ...measured, width: textWidth };
    this.padding = theme.getInnerPadding(this);
    const { width, height } = topicBoxSize(this.text, this.text.fontHeight, this.padding);
    this._size = { width: Math.ceil(width), height: Math.ceil(height) };
  }

  getId(): number {
    return this._model.getId();
  }

  getModel(): NodeModel {
    return this._model;
  }

  getParent(): PreviewTopic | undefined {
    return this._parent;
  }

  getOutgoingConnectedTopic(): PreviewTopic | undefined {
    return this._parent;
  }

  isCentralTopic(): boolean {
    return this._model.getType() === 'CentralTopic';
  }

  getOrder(): number | undefined {
    return this._model.getOrder();
  }

  getTextFontHeight(): number {
    return this.text.fontHeight;
  }

  getShapeType(): TopicShapeType {
    return this.theme.getShapeType(this);
  }

  getBorderColor(): string {
    return this.theme.getBorderColor(this);
  }

  getConnectionColor(): string {
    return this.theme.getConnectionColor(this);
  }

  getPosition(): PositionType {
    return this._position;
  }

  setPosition(position: PositionType): void {
    this._position = position;
  }

  getSize(): SizeType {
    return this._size;
  }

  /** The top left corner. */
  getCorner(): PositionType {
    const { x, y } = this._position;
    return { x: x - this._size.width / 2, y: y - this._size.height / 2 };
  }

  getInnerShape(): { getSize(): SizeType } {
    return { getSize: () => this._size };
  }

  get2DElement(): { getPosition(): PositionType } {
    return { getPosition: () => this.getCorner() };
  }
}

export default PreviewTopic;
