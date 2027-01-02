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
import {
  CURVED_CHAMFER,
  ElementPeer,
  FONT_PT_TO_PX,
  arcPathData,
  arrowPathData,
  buildChamferedElbowPath,
  buildElbowPath,
  buildMiddleStraightPath,
  curvePathData,
  heartbeatPathData,
  neuronPathData,
  neuronSeed,
} from '@wisemapping/web2d';
import {
  BOUNDARY_FILL_OPACITY,
  BOUNDARY_FONT,
  BOUNDARY_LABEL_PADDING,
  BOUNDARY_LABEL_RADIUS,
  BOUNDARY_RADIUS,
  BOUNDARY_STROKE_WIDTH,
  boundaryLabelBox,
  boundaryTextColor,
  fitBoundaryText,
  type Box,
} from '../boundaryBox';
import { connectionStrokeWidth, curveStyleWidth } from '../connectionWidth';
import { toTextWeight } from '../FontWeightType';
import type { OrientationType } from '../layout/LayoutType';
import layoutStrategyOf from '../layout/strategy/layoutStrategyOf';
import { LineType } from '../LineType';
import type RelationshipModel from '../model/RelationshipModel';
import type PositionType from '../PositionType';
import DEFAULT_RELATIONSHIP_COLOR from '../relationshipColor';
import RelationshipSnap from '../RelationshipSnap';
import SHAPE_ARC from '../shape/shapeArc';
import { borderStrokeStyle, textIconSpacing } from '../topicBox';
import Shape from '../util/Shape';
import type PreviewTopic from './PreviewTopic';
import type StickyNoteModel from '../model/StickyNoteModel';
import type SizeType from '../SizeType';
import {
  STICKY_NOTE_ARC,
  STICKY_NOTE_FONT,
  STICKY_NOTE_PADDING,
  stickyNoteColors,
  stickyNoteSize,
} from '../stickyNoteLook';
import { estimateText, previewLines, type MeasureText } from './previewText';
import { element, escapeXml } from './svg';

/*
 * The parts of a preview as SVG text. Where the lines go, their paths, the colours and the shapes
 * come from the code that draws the canvas: here is only how they are written.
 */

/** How strong the bar that stands for a text too small to read is. */
const BAR_OPACITY = 0.35;

const drawBox = (topic: PreviewTopic): string => {
  const { x, y } = topic.getCorner();
  const { width, height } = topic.getSize();
  const shape = topic.getShapeType();
  const stroke = topic.getBorderColor();
  switch (shape) {
    case 'none':
    case 'image':
      return '';
    case 'line':
      return element('line', {
        x1: x,
        y1: y + height,
        x2: x + width,
        y2: y + height,
        stroke,
        'stroke-width': 2,
      });
    default:
      return element('rect', {
        x,
        y,
        width,
        height,
        rx: (Math.min(width, height) / 2) * SHAPE_ARC[shape],
        fill: topic.theme.getBackgroundColor(topic),
        stroke,
        'stroke-width': 2,
        'stroke-dasharray':
          ElementPeer.dashArray(borderStrokeStyle(topic.getModel().getBorderStyle()), 2) ||
          undefined,
      });
  }
};

const drawText = (topic: PreviewTopic, readable: boolean): string => {
  if (topic.getShapeType() === 'image') {
    return '';
  }
  const { theme, lines, text } = topic;
  const corner = topic.getCorner();
  const fill = theme.getFontColor(topic);
  const x = corner.x + topic.padding + textIconSpacing(text.fontHeight);
  const y = corner.y + topic.padding;

  if (!readable) {
    const height = text.fontHeight / 2;
    return lines
      .map((_line, i) =>
        element('rect', {
          x,
          y: y + i * text.fontHeight + height / 2,
          width: text.width,
          height,
          rx: height / 2,
          fill,
          opacity: String(BAR_OPACITY),
        }),
      )
      .join('');
  }

  const fontSize = theme.getFontSize(topic) * FONT_PT_TO_PX;
  const content = lines
    .map((line, i) =>
      element('tspan', { x, y: y + i * text.fontHeight + fontSize }, escapeXml(line)),
    )
    .join('');
  return element(
    'text',
    {
      fill,
      'font-family': `${theme.getFontFamily(topic)}, sans-serif`,
      'font-size': fontSize,
      'font-style': theme.getFontStyle(topic),
      'font-weight': toTextWeight(theme.getFontWeight(topic)),
    },
    content,
  );
};

/** @param readable whether its text is written, or only a bar in its place */
export const drawTopic = (topic: PreviewTopic, readable: boolean): string =>
  drawBox(topic) + drawText(topic, readable);

/** What a boundary says: only its background when it is too small to read. */
const drawBoundaryLabel = (
  topic: PreviewTopic,
  text: string,
  color: string,
  box: Box,
  readable: boolean,
): string => {
  const measure = (part: string) => estimateText([part], BOUNDARY_FONT);
  const fitted = fitBoundaryText(text, box, (part) => measure(part).width);
  const { width, fontHeight } = measure(fitted);
  const label = boundaryLabelBox(box, width);
  const back = element('rect', { ...label, rx: BOUNDARY_LABEL_RADIUS, fill: color });
  if (!readable) {
    return back;
  }
  const fontSize = BOUNDARY_FONT.size * FONT_PT_TO_PX;
  return (
    back +
    element(
      'text',
      {
        x: label.x + BOUNDARY_LABEL_PADDING,
        y: label.y + (label.height - fontHeight) / 2 + fontSize,
        fill: boundaryTextColor(color),
        'font-family': `${topic.theme.getFontFamily(topic)}, sans-serif`,
        'font-size': fontSize,
        'font-weight': 'bold',
      },
      escapeXml(fitted),
    )
  );
};

/** The boundary around the branch of a topic, as Boundaries draws it. */
export const drawBoundary = (topic: PreviewTopic, box: Box, readable: boolean): string => {
  const { x, y, width, height } = box;
  const color = topic.getModel().getBoundaryColor() ?? topic.getConnectionColor();
  const frame = element('rect', {
    x,
    y,
    width,
    height,
    rx: BOUNDARY_RADIUS,
    fill: color,
    'fill-opacity': String(BOUNDARY_FILL_OPACITY),
    stroke: color,
    'stroke-width': BOUNDARY_STROKE_WIDTH,
    'stroke-dasharray':
      ElementPeer.dashArray(
        borderStrokeStyle(topic.getModel().getBoundaryStyle()),
        BOUNDARY_STROKE_WIDTH,
      ) || undefined,
  });
  const text = topic.getModel().getBoundaryText();
  return text ? frame + drawBoundaryLabel(topic, text, color, box, readable) : frame;
};

/** The line from a topic to its parent, as TopicConnection draws it. */
export const drawConnection = (
  child: PreviewTopic,
  parent: PreviewTopic,
  layout: OrientationType,
): string => {
  const strategy = layoutStrategyOf(layout);
  const orientation = strategy.lineOrientation(parent);
  const to = strategy.childConnectionPoint(child, parent.getPosition());
  const from = strategy.parentConnectionPoint(parent, to);
  const type = strategy.lineType(parent.theme.getConnectionType(parent), parent);
  const stroke = child.getConnectionColor();
  const width = connectionStrokeWidth(type, parent.isCentralTopic());

  const path = (d: string | undefined, fill = 'none'): string =>
    d === undefined ? '' : element('path', { d, fill, stroke, 'stroke-width': width });
  const polyline = (points: string): string =>
    element('polyline', { points, fill: 'none', stroke, 'stroke-width': width });

  switch (type) {
    case LineType.POLYLINE_MIDDLE:
      return polyline(buildMiddleStraightPath(from.x, from.y, to.x, to.y, orientation));
    case LineType.POLYLINE_CURVED:
      return polyline(
        buildChamferedElbowPath(from.x, from.y, to.x, to.y, CURVED_CHAMFER, orientation),
      );
    case LineType.POLYLINE_STRAIGHT:
      return polyline(buildElbowPath(from.x, from.y, to.x, to.y, orientation));
    case LineType.THIN_CURVED:
    case LineType.THICK_CURVED:
    case LineType.THICK_CURVED_ORGANIC: {
      const organic = type === LineType.THICK_CURVED_ORGANIC;
      const [atParent, atChild] = strategy.curveControlPoints(from, to, organic, parent);
      const taper = strategy.curveWidth(curveStyleWidth(type, parent.isCentralTopic()));
      return path(curvePathData(from, to, atParent, atChild, taper), stroke);
    }
    case LineType.ARC:
      return path(arcPathData(strategy.arcStart(from, parent, child), to, orientation));
    case LineType.HEARTBEAT:
      return path(heartbeatPathData(from, to, width));
    case LineType.NEURON:
      return path(neuronPathData(from, to, neuronSeed(Math.hypot(to.x - from.x, to.y - from.y))));
    default: {
      const exhaustiveCheck: never = type;
      throw new Error(`Unhandled line type: ${exhaustiveCheck}`);
    }
  }
};

/** A sticky note, and where it is. */
export const drawStickyNote = (
  model: StickyNoteModel,
  measure: MeasureText,
): { svg: string; box: PositionType & SizeType } => {
  const text = model.getText();
  const lines = text === undefined ? [] : previewLines(text);
  const measured = measure(lines, { size: STICKY_NOTE_FONT.size, bold: false });
  const { x, y } = model.getPosition();
  const { width, height } = stickyNoteSize(measured);
  const colors = stickyNoteColors(model.getColor());
  const fontSize = STICKY_NOTE_FONT.size * FONT_PT_TO_PX;
  const left = x + STICKY_NOTE_PADDING;
  const top = y + STICKY_NOTE_PADDING + fontSize;
  return {
    box: { x, y, width, height },
    svg:
      element('rect', {
        x,
        y,
        width,
        height,
        rx: (Math.min(width, height) / 2) * STICKY_NOTE_ARC,
        fill: colors.fill,
        stroke: colors.border,
        'stroke-width': 1,
      }) +
      element(
        'text',
        {
          fill: colors.text,
          'font-family': `${STICKY_NOTE_FONT.family}, sans-serif`,
          'font-size': fontSize,
        },
        lines
          .map((line, i) =>
            element('tspan', { x: left, y: top + i * measured.fontHeight }, escapeXml(line)),
          )
          .join(''),
      ),
  };
};

export type DrawnRelationship = {
  svg: string;
  /** Points that hold the curve between them. */
  points: PositionType[];
};

/** A relationship with its default curve: one that somebody bent by hand is not followed. */
export const drawRelationship = (
  source: PreviewTopic,
  target: PreviewTopic,
  model: RelationshipModel,
): DrawnRelationship => {
  const from = RelationshipSnap.calculateSnapPoint(source, target.getPosition());
  const to = RelationshipSnap.calculateSnapPoint(target, source.getPosition());
  const [atSource, atTarget] = Shape.calculateDefaultControlPoints(from, to);
  const stroke = model.getStrokeColor() || DEFAULT_RELATIONSHIP_COLOR;
  const path = (d: string, dashes?: string): string =>
    element('path', {
      d,
      fill: 'none',
      stroke,
      'stroke-width': 2,
      'stroke-dasharray': dashes || undefined,
    });

  return {
    svg: [
      path(
        curvePathData(from, to, atSource, atTarget, 0),
        ElementPeer.dashArray(borderStrokeStyle(model.getStrokeStyle()), 2),
      ),
      model.getStartArrow() ? path(arrowPathData(from, atSource, 2)) : '',
      model.getEndArrow() ? path(arrowPathData(to, atTarget, 2)) : '',
    ].join(''),
    points: [
      from,
      to,
      { x: from.x + atSource.x, y: from.y + atSource.y },
      { x: to.x + atTarget.x, y: to.y + atTarget.y },
    ],
  };
};
