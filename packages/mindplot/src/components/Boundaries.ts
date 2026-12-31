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
import { Rect, Text } from '@wisemapping/web2d';
import {
  BOUNDARY_FONT,
  BOUNDARY_FILL_OPACITY,
  BOUNDARY_LABEL_HEIGHT,
  BOUNDARY_LABEL_PADDING,
  BOUNDARY_LABEL_RADIUS,
  BOUNDARY_RADIUS,
  BOUNDARY_STROKE_WIDTH,
  boundariesOf,
  boundaryExtent,
  boundaryLabelBox,
  boundaryTextColor,
  fitBoundaryText,
  type Box,
} from './boundaryBox';
import type Canvas from './Canvas';
import type Topic from './Topic';
import { borderStrokeStyle } from './topicBox';

/** Tells the boundaries from the other rectangles, as the export has to frame them too. */
export const BOUNDARY_CLASS = 'mindplot-boundary';

/** The label with its text. */
export const BOUNDARY_LABEL_CLASS = 'mindplot-boundary-label';

const buildShape = (): Rect => {
  const result = new Rect(0);
  result.setCornerRadius(BOUNDARY_RADIUS);
  // Only seen: what is inside it, and the background, are used as without it.
  result.setPointerEvents(false);
  result.peer.addClass(BOUNDARY_CLASS);
  return result;
};

/** What a boundary says, on a background of its colour. */
class Label {
  private readonly _back = new Rect(0);

  private readonly _text = new Text();

  // What the text was cut for: measuring it is slow, and it is drawn after every layout.
  private _cutFor = '';

  constructor(private readonly _canvas: Canvas) {
    this._back.setCornerRadius(BOUNDARY_LABEL_RADIUS);
    this._back.peer.addClass(BOUNDARY_LABEL_CLASS);
    [this._back, this._text].forEach((part) => {
      part.setPointerEvents(false);
      this._canvas.append(part);
    });
  }

  draw(text: string, font: string, color: string, box: Box): void {
    const cutFor = JSON.stringify([text, font, box.width]);
    if (cutFor !== this._cutFor) {
      this._cutFor = cutFor;
      this._text.setFont(font, BOUNDARY_FONT.size, 'normal', 'bold');
      this._text.setText(
        fitBoundaryText(text, box, (part) => {
          this._text.setText(part);
          return this._text.getShapeWidth();
        }),
      );
    }
    const { width, height } = this._text.measure();
    const label = boundaryLabelBox(box, width);
    this._back.setPosition(label.x, label.y);
    this._back.setSize(label.width, label.height);
    this._back.setFill(color);
    this._back.setStroke(0);
    this._text.setPosition(
      label.x + BOUNDARY_LABEL_PADDING,
      label.y + (BOUNDARY_LABEL_HEIGHT - height) / 2,
    );
    this._text.setColor(boundaryTextColor(color));
  }

  moveToBack(): void {
    this._text.moveToBack();
    this._back.moveToBack();
  }

  remove(): void {
    this._canvas.removeChild(this._text);
    this._canvas.removeChild(this._back);
  }
}

/**
 * The boundaries on the canvas, behind everything else. They depend on where the whole branch is, so
 * they are worked out together, once the topics are in their places.
 */
class Boundaries {
  private readonly _shapes = new Map<Topic, Rect>();

  private readonly _labels = new Map<Topic, Label>();

  // From the innermost ones to the outermost.
  private _boxes = new Map<Topic, Box>();

  constructor(private readonly _canvas: Canvas) {}

  /** Draws the boundaries of the map as it is now. */
  refresh(topics: readonly Topic[]): void {
    const isOnCanvas = (topic: Topic) => topic.isInWorkspace() && topic.isVisible();
    const boundaries = topics
      .filter((topic) => topic.getParent() === undefined && isOnCanvas(topic))
      .flatMap((root) =>
        boundariesOf(root, (topic) =>
          topic.areChildrenShrunken() ? [] : topic.getShownChildren().filter(isOnCanvas),
        ),
      );
    this._boxes = new Map(boundaries.map(({ topic, box }) => [topic, box]));

    this._shapes.forEach((shape, topic) => {
      if (!this._boxes.has(topic)) {
        this._canvas.removeChild(shape);
        this._shapes.delete(topic);
        this.removeLabel(topic);
      }
    });
    this._boxes.forEach((box, topic) => this.draw(topic, box));
    this.moveToBack();
  }

  private draw(topic: Topic, box: Box): void {
    let shape = this._shapes.get(topic);
    if (!shape) {
      shape = buildShape();
      this._shapes.set(topic, shape);
      this._canvas.append(shape);
    }
    const model = topic.getModel();
    const color = model.getBoundaryColor() ?? topic.getConnectionColor(topic.getThemeVariant());
    shape.setPosition(box.x, box.y);
    shape.setSize(box.width, box.height);
    shape.setFill(color, BOUNDARY_FILL_OPACITY);
    shape.setStroke(BOUNDARY_STROKE_WIDTH, borderStrokeStyle(model.getBoundaryStyle()), color);

    const text = model.getBoundaryText();
    if (!text) {
      this.removeLabel(topic);
      return;
    }
    let label = this._labels.get(topic);
    if (!label) {
      label = new Label(this._canvas);
      this._labels.set(topic, label);
    }
    label.draw(text, topic.getFontFamily(), color, box);
  }

  private removeLabel(topic: Topic): void {
    this._labels.get(topic)?.remove();
    this._labels.delete(topic);
  }

  /** Behind what was put at the back since, as a new relationship, and each one behind those inside. */
  moveToBack(): void {
    this._boxes.forEach((_box, topic) => {
      this._labels.get(topic)?.moveToBack();
      this._shapes.get(topic)?.moveToBack();
    });
  }

  /** The room that the boundary around the branch of a topic takes, if it is drawn. */
  boxOf(topic: Topic): Box | undefined {
    const box = this._boxes.get(topic);
    return box && boundaryExtent(topic.getModel(), box);
  }
}

export default Boundaries;
