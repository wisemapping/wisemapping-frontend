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
import { CurvedLine, Arrow } from '@wisemapping/web2d';
import Relationship from './Relationship';
import RelationshipSnap from './RelationshipSnap';
import Shape from './util/Shape';
import type Canvas from './Canvas';
import type Designer from './Designer';
import type Topic from './Topic';
import type PositionType from './PositionType';

class RelationshipPivot {
  private _canvas: Canvas;

  private _designer: Designer;

  private _mouseMoveEvent: (event: Event) => void;

  private _onClickEvent: (event: Event) => void;

  private _onTopicClick: (event: CustomEvent<Topic>) => void;

  private _sourceTopic: Topic | undefined;

  private _pivot: CurvedLine | undefined;

  private _endArrow: Arrow | undefined;

  private _lastUpdateTime: number = 0;

  constructor(canvas: Canvas, designer: Designer) {
    this._canvas = canvas;
    this._designer = designer;

    this._mouseMoveEvent = this.mouseMoveHandler.bind(this);
    this._onClickEvent = this.cleanOnMouseClick.bind(this);
    this._onTopicClick = this._connectOnFocus.bind(this);
    this._sourceTopic = undefined;
    this._pivot = undefined;
    this._endArrow = undefined;
  }

  /** Without `targetPos` no line follows the pointer, and the map can be panned meanwhile. */
  start(sourceTopic: Topic, targetPos?: PositionType): void {
    this.dispose();
    this._sourceTopic = sourceTopic;
    if (targetPos) {
      this._drawPivot(sourceTopic, targetPos);
    }
    // The click on the background that the canvas tells when a press ends with no move: while the
    // canvas takes no press (above), the one of the browser is enough.
    this._canvas.getScreenManager().addEvent('click', this._onClickEvent);

    // Register focus events on all topics ...
    const model = this._designer.getModel();
    const topics = model.getTopics();
    topics.forEach((topic) => {
      topic.addEvent('ontfocus', this._onTopicClick);
    });
    this._designer.fireEvent('relationshipPivot', { active: true });
  }

  private _drawPivot(sourceTopic: Topic, targetPos: PositionType): void {
    this._canvas.enableWorkspaceEvents(false);
    this._lastUpdateTime = 0; // Reset throttling timer

    const strokeColor = Relationship.getStrokeColor();

    this._pivot = new CurvedLine();

    // Calculate proper connection points and control points like in Relationship
    const sPos = RelationshipSnap.calculateSnapPoint(sourceTopic, targetPos);
    const tPos = targetPos;

    // Use the same control point calculation as Relationship
    const ctrlPoints = Shape.calculateDefaultControlPoints(sPos, tPos);

    this._pivot.setFrom(sPos.x, sPos.y);
    this._pivot.setTo(tPos.x, tPos.y);
    this._pivot.setSrcControlPoint(ctrlPoints[0]);
    this._pivot.setDestControlPoint(ctrlPoints[1]);
    this._pivot.setStroke(2, 'dash', strokeColor);

    // Only create end arrow for pivot (showing direction toward target)
    this._endArrow = new Arrow();
    this._endArrow.setStrokeColor(strokeColor);
    this._endArrow.setStrokeWidth(2);
    this._endArrow.setFrom(tPos.x, tPos.y);
    this._endArrow.setControlPoint(ctrlPoints[1]);

    this._canvas.append(this._pivot);
    this._canvas.append(this._endArrow);

    // Ensure pivot elements are rendered below topics to avoid interference
    this._pivot.moveToBack();
    this._endArrow.moveToBack();

    this._canvas.addEvent('mousemove', this._mouseMoveEvent);
    this._canvas.addEvent('click', this._onClickEvent);
  }

  dispose(): void {
    const workspace = this._canvas;

    if (this._isActive()) {
      workspace.getScreenManager().removeEvent('click', this._onClickEvent);

      const model = this._designer.getModel();
      const topics = model.getTopics();

      topics.forEach((topic) => {
        topic.removeEvent('ontfocus', this._onTopicClick);
      });

      if (this._pivot) {
        workspace.removeEvent('mousemove', this._mouseMoveEvent);
        workspace.removeEvent('click', this._onClickEvent);
        workspace.removeChild(this._pivot);
        workspace.enableWorkspaceEvents(true);
      }
      if (this._endArrow) {
        workspace.removeChild(this._endArrow);
      }

      this._sourceTopic = undefined;
      this._pivot = undefined;
      this._endArrow = undefined;
      this._designer.fireEvent('relationshipPivot', { active: false });
    }
  }

  private mouseMoveHandler(event: Event): boolean {
    const mouseEvent = event as MouseEvent;
    // Set together by start(), which registers this handler.
    const pivot = this._pivot;
    const endArrow = this._endArrow;
    const sourceTopic = this._sourceTopic;
    if (!pivot || !endArrow || !sourceTopic) {
      return false;
    }
    // Throttle updates to prevent excessive redraws
    const now = Date.now();
    if (now - this._lastUpdateTime < 16) {
      // ~60fps
      return false;
    }
    this._lastUpdateTime = now;

    const screen = this._canvas.getScreenManager();
    const pos = screen.getWorkspaceMousePosition(mouseEvent);

    // Calculate proper connection points and control points like in Relationship
    const sPos = RelationshipSnap.calculateSnapPoint(sourceTopic, pos);
    const tPos = pos;

    // Use the same control point calculation as Relationship
    const ctrlPoints = Shape.calculateDefaultControlPoints(sPos, tPos);

    // Update pivot line with curved control points
    pivot.setFrom(sPos.x, sPos.y);
    pivot.setTo(tPos.x, tPos.y);
    pivot.setSrcControlPoint(ctrlPoints[0]);
    pivot.setDestControlPoint(ctrlPoints[1]);

    // Update end arrow to follow the curve
    endArrow.setFrom(tPos.x, tPos.y);
    endArrow.setControlPoint(ctrlPoints[1]);

    mouseEvent.stopPropagation();
    return false;
  }

  private cleanOnMouseClick(event: Event): void {
    // The user clicks on a desktop on in other element that is not a node.
    this.dispose();
    event.stopPropagation();
  }

  /** A topic took the focus: its 'ontfocus' event carries the topic as detail. */
  private _connectOnFocus(event: CustomEvent<Topic>): void {
    const targetTopic = event.detail;
    const sourceTopic = this._sourceTopic;
    // Set by start(), which registers this handler.
    if (!sourceTopic) {
      return;
    }
    const mindmap = this._designer.getMindmap();

    // Avoid circular connections ...
    if (targetTopic.getId() !== sourceTopic.getId()) {
      // Validate that both topics exist in the designer model before creating relationship
      const dmodel = this._designer.getModel();
      const sourceInModel = dmodel.findTopicById(sourceTopic.getId());
      const targetInModel = dmodel.findTopicById(targetTopic.getId());

      if (!sourceInModel || !targetInModel) {
        console.error(
          '[RelationshipPivot] Cannot create relationship - topic not found in designer model.\n' +
            `  Source topic ID: ${sourceTopic.getId()} (${
              sourceInModel ? 'found' : 'NOT FOUND'
            })\n` +
            `  Target topic ID: ${targetTopic.getId()} (${
              targetInModel ? 'found' : 'NOT FOUND'
            })\n` +
            `  Available topic IDs: [${dmodel
              .getTopics()
              .map((t) => t.getId())
              .join(', ')}]`,
        );
        this.dispose();
        return;
      }

      // Create relationship FROM sourceTopic TO targetTopic (arrow points to target)
      console.log(
        `[RelationshipPivot] Creating relationship: ${sourceTopic.getId()} → ${targetTopic.getId()}`,
      );
      const relModel = mindmap.createRelationship(sourceTopic.getId(), targetTopic.getId());
      this._designer.getActionDispatcher().addRelationship(relModel);
    }
    this.dispose();
  }

  private _isActive() {
    return this._sourceTopic !== undefined;
  }
}

export default RelationshipPivot;
