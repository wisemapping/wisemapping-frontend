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

import { CurvedLine, PolyLine, STRAIGHT_TOLERANCE_PX } from '@wisemapping/web2d';
import type { Line, StrokeStyle } from '@wisemapping/web2d';
import { $assert } from './util/assert';
import type PositionType from './PositionType';
import type Topic from './Topic';
import ArcLine from './model/ArcLine';
import BaseConnectionLine, { LineType } from './BaseConnectionLine';
import type Canvas from './Canvas';
import layoutStrategyOf from './layout/strategy/layoutStrategyOf';

export { LineType };

/**
 * A curved connection (THIN_CURVED, THICK_CURVED, THICK_CURVED_ORGANIC) whose ends are at most
 * this far apart across the layout (in y for a mind map, in x for a tree) is drawn as a straight
 * segment, as a tiny S-curve only reads as a wobble. Decided with the user: 5 px. web2d's elbow
 * styles (POLYLINE_*) use the same tolerance, so it is defined there.
 */
export { STRAIGHT_TOLERANCE_PX };

/**
 * TopicConnection represents hierarchical parent-child connections in the mindmap
 */
class TopicConnection extends BaseConnectionLine {
  private _parentTopic: Topic; // The parent topic

  private _childTopic: Topic; // The child topic

  constructor(childTopic: Topic, parentTopic: Topic, type: LineType = LineType.THIN_CURVED) {
    super(type);
    $assert(childTopic !== parentTopic, 'Circular connection');

    // Child connects to parent
    this._parentTopic = parentTopic;
    this._childTopic = childTopic;

    // Initialize line after setting topics
    this.initializeLine();
    this._color = this.updateColor();
  }

  protected getLineWidth(): number {
    return (this._parentTopic.isVisualRoot?.() ?? this._parentTopic.isCentralTopic()) ? 15 : 3;
  }

  protected getLineWidthOrganic(): number {
    return (this._parentTopic.isVisualRoot?.() ?? this._parentTopic.isCentralTopic()) ? 20 : 5;
  }

  /** The width of the curve of this line style, before the layout has its say. */
  private _getStyleWidth(): number {
    switch (this.getLineType()) {
      case LineType.THICK_CURVED:
        return this.getLineWidth();
      case LineType.THICK_CURVED_ORGANIC:
        return this.getLineWidthOrganic();
      default:
        return BaseConnectionLine.THIN_CURVE_WIDTH;
    }
  }

  protected createArcLine(): Line {
    return new ArcLine(this._childTopic, this._parentTopic);
  }

  protected buildLine(): Line {
    return this.createLine(this.getLineTypeValue());
  }

  protected override initializeLine(): void {
    super.initializeLine();
    // Set orientation for polylines and arc lines based on parent topic
    const orientation = this._parentTopic.getOrientation();
    if (this._line instanceof PolyLine) {
      this._line.setOrientation(orientation);
    } else if (this._line instanceof ArcLine) {
      this._line.setOrientation(orientation);
    }
  }

  private _getCtrlPoints(childTopic: Topic, parentTopic: Topic): [PositionType, PositionType] {
    // Child's outgoing point connects to parent's incoming point
    const childPos = childTopic.workoutOutgoingConnectionPoint(parentTopic.getPosition());
    const parentPos = parentTopic.workoutIncomingConnectionPoint(childTopic.getPosition());

    return layoutStrategyOf(parentTopic.getOrientation()).curveControlPoints(
      parentPos,
      childPos,
      this.getLineType() === LineType.THICK_CURVED_ORGANIC,
    );
  }

  private updateColor(): string {
    // In case that the main topic has changed the color, overwrite the main topic definiton.
    const color = this._childTopic.getConnectionColor(this._childTopic.getThemeVariant());

    this._color = color;
    switch (this.getLineType()) {
      case LineType.POLYLINE_MIDDLE:
        this._line.setStroke(2, 'solid', color, 1);
        break;
      case LineType.POLYLINE_CURVED:
        this._line.setStroke(2, 'solid', color, 1);
        break;
      case LineType.POLYLINE_STRAIGHT:
        this._line.setStroke(2, 'solid', color, 1);
        break;
      case LineType.THIN_CURVED:
        this._line.setStroke(2, 'solid', color, 1);
        this._line.setFill(color, 1);
        break;
      case LineType.THICK_CURVED:
        this._line.setStroke(2, 'solid', color, 1);
        this._line.setFill(color, 1);
        break;
      case LineType.THICK_CURVED_ORGANIC:
        this._line.setStroke(2, 'solid', color, 1);
        this._line.setFill(color, 1);
        break;
      case LineType.ARC:
        this._line.setStroke(2, 'solid', color, 1);
        break;
      case LineType.HEARTBEAT:
        this._line.setStroke(
          (this._parentTopic.isVisualRoot?.() ?? this._parentTopic.isCentralTopic()) ? 4.5 : 3,
          'solid',
          color,
          1,
        );
        this._line.setFill('none', 1);
        break;
      case LineType.NEURON:
        this._line.setStroke(
          (this._parentTopic.isVisualRoot?.() ?? this._parentTopic.isCentralTopic()) ? 4 : 3,
          'solid',
          color,
          1,
        );
        this._line.setFill('none', 1);
        break;
      default:
        throw new Error(`Unhandled line type: ${this.getLineType()}`);
    }
    return color;
  }

  redraw(): void {
    const line2d = this._line;
    const childTopic = this._childTopic;
    const childPosition = childTopic.getPosition();

    const parentTopic = this._parentTopic;
    const parentPosition = parentTopic.getPosition();

    const childConnectionPos = childTopic.workoutOutgoingConnectionPoint(parentPosition);
    const parentConnectionPos = parentTopic.workoutIncomingConnectionPoint(childPosition);

    line2d.setFrom(parentConnectionPos.x, parentConnectionPos.y);
    line2d.setTo(childConnectionPos.x, childConnectionPos.y);

    // Update orientation for polylines and arc lines
    const orientation = parentTopic.getOrientation();
    if (line2d instanceof PolyLine) {
      line2d.setOrientation(orientation);
    } else if (line2d instanceof ArcLine) {
      line2d.setOrientation(orientation);
    }

    // The curved line types (thin, thick and organic) draw a CurvedLine.
    if (line2d instanceof CurvedLine) {
      line2d.setWidth(layoutStrategyOf(orientation).curveWidth(this._getStyleWidth()));
      const ctrlPoints = this._getCtrlPoints(this._childTopic, this._parentTopic);
      line2d.setSrcControlPoint(ctrlPoints[0]);
      line2d.setDestControlPoint(ctrlPoints[1]);
    }

    // Add connector ...
    this._positionLine(parentTopic);

    // Update color ...
    this.updateColor();
  }

  protected _positionLine(parentTopic: Topic): void {
    const connector = parentTopic.getShrinkConnector();
    if (!connector) {
      return;
    }
    const strategy = layoutStrategyOf(parentTopic.getOrientation());
    const { x, y } = strategy.collapseConnectorPosition(parentTopic);
    connector.setPosition(x, y);
  }

  override setStroke(color: string, style: StrokeStyle, opacity: number): void {
    this._line.setStroke(1, style, color, opacity);
    this._color = color;
  }

  getStrokeColor(): string {
    return this._color;
  }

  override addToWorkspace(workspace: Canvas): void {
    super.addToWorkspace(workspace);
    // Ensure connection lines are rendered below topics
    this._line.moveToBack();
  }

  getParentTopic(): Topic {
    return this._parentTopic;
  }

  getChildTopic(): Topic {
    return this._childTopic;
  }

  getType(): string {
    return 'TopicConnection';
  }
}

export default TopicConnection;
