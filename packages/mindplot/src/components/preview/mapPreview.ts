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
import { boundariesOf, boundaryExtent, boundaryPaddingOf } from '../boundaryBox';
import LayoutManager from '../layout/LayoutManager';
import { childrenToConnect, initialPosition, orderToConnect } from '../layout/layoutInput';
import { LAYOUT_ORIENTATION } from '../layout/LayoutType';
import type Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import XMLSerializerFactory from '../persistence/XMLSerializerFactory';
import type PositionType from '../PositionType';
import type SizeType from '../SizeType';
import type { ThemeVariant } from '../theme/Theme';
import ThemeFactory from '../theme/ThemeFactory';
import ThemeResolutionCache from '../theme/ThemeResolutionCache';
import {
  drawBoundary,
  drawConnection,
  drawRelationship,
  drawStickyNote,
  drawTopic,
} from './drawPreview';
import PreviewTopic from './PreviewTopic';
import { estimateText, type MeasureText } from './previewText';
import { element } from './svg';

/*
 * A small, simplified picture of a map, from its XML and without a canvas: the first levels, with
 * the text of the top ones only.
 *
 * Outside the editor, import it by path and not from the barrel of mindplot, which brings all of it.
 *
 * The API sends the maps to preview without what is not drawn here (MapPreviewDocument.java): what is
 * drawn from now on, or deeper, has to be kept there too.
 */

/** From here on a map is only a blur at the size of a preview. */
export const DEFAULT_MAX_TOPICS = 200;

/** Notes make a map of few topics heavy too: more than this is not worth parsing. */
const MAX_XML_LENGTH = 1_000_000;

/** Below this scale the deepest level is left out, for the others to be seen. */
const MIN_SCALE = 0.25;

/** Clear space around the map. */
const MARGIN = 12;

export type MapPreviewOptions = {
  /** The size of the picture, in pixels: 320 x 200 if not given. */
  size?: SizeType;
  variant?: ThemeVariant;
  /** A map with more topics and sticky notes than these is skipped. */
  maxTopics?: number;
  /** The last level that may be drawn: the central topic is 0. 2 if not given. */
  levels?: number;
  /** The last level whose text is written: a bar stands for the others. 1 if not given. */
  textLevels?: number;
  /** How to measure the text. An estimate if not given. */
  measureText?: MeasureText;
};

export type MapPreview =
  | {
      status: 'ready';
      /** A whole SVG document. Show it in an <img>, where nothing that a map says can run or load. */
      svg: string;
    }
  | { status: 'skipped'; reason: 'too-big' }
  | { status: 'skipped'; reason: 'invalid'; error: string };

/**
 * Whether the map is too big for a preview to be worth it. It only reads the text, and stops as soon
 * as it knows, so that a huge map costs nothing. A note that quotes a map counts as topics too,
 * which at worst leaves a map without its preview.
 */
export const isTooBigToPreview = (xml: string, maxTopics = DEFAULT_MAX_TOPICS): boolean => {
  if (xml.length > MAX_XML_LENGTH) {
    return true;
  }
  const topics = /<(?:topic|sticky)[\s/>]/g;
  let count = 0;
  while (topics.test(xml)) {
    count += 1;
    if (count > maxTopics) {
      return true;
    }
  }
  return false;
};

const parse = (xml: string): Mindmap => {
  const dom = new DOMParser().parseFromString(xml, 'text/xml');
  if (dom.getElementsByTagName('parsererror').length > 0) {
    throw new Error('The map is not well-formed XML');
  }
  return XMLSerializerFactory.createFromDocument(dom).loadFromDom(dom, 'preview');
};

/** The topics to draw, each one after its parent. What is under a collapsed topic is not. */
const topicsOf = (
  mindmap: Mindmap,
  variant: ThemeVariant,
  levels: number,
  measure: MeasureText,
): PreviewTopic[] => {
  const theme = ThemeFactory.createById(mindmap.getTheme(), variant);
  const result: PreviewTopic[] = [];
  const add = (model: NodeModel, parent: PreviewTopic | undefined, level: number): void => {
    const topic = new PreviewTopic(model, parent, level, theme, variant, measure);
    result.push(topic);
    if (level < levels && !model.areChildrenShrunken()) {
      childrenToConnect(model.getChildren()).forEach((child) => add(child, topic, level + 1));
    }
  };
  // A floating topic is as important as a main one.
  mindmap.getBranches().forEach((branch) => {
    add(branch, undefined, branch.getType() === 'CentralTopic' ? 0 : 1);
  });
  return result;
};

/**
 * Places the topics with the layout of the editor. The positions of the XML are not used, except for
 * the floating topics: those of a map that several people edited may be out of date.
 */
const layOut = (mindmap: Mindmap, topics: PreviewTopic[]): void => {
  const central = topics.find((topic) => topic.isCentralTopic());
  if (!central) {
    throw new Error('The map has no central topic');
  }

  const byId = new Map(topics.map((topic) => [topic.getId(), topic]));
  const manager = new LayoutManager(central.getId(), central.getSize(), mindmap.getLayout());
  manager.addEvent('change', (event) => {
    const topic = byId.get(event.getId());
    const position = event.getPosition();
    const order = event.getOrder();
    if (topic && position) {
      topic.setPosition(position);
    }
    // The order picks the colour of a branch.
    if (topic && order !== undefined) {
      topic.getModel().setOrder(order);
    }
  });

  topics.forEach((topic) => {
    const model = topic.getModel();
    const parent = topic.getParent();
    if (topic !== central) {
      const position = initialPosition(model);
      topic.setPosition(position);
      manager.addNode(topic.getId(), topic.getSize(), position);
      manager.updateBoundaryPadding(topic.getId(), boundaryPaddingOf(model));
    }
    if (parent) {
      manager.connectNode(parent.getId(), topic.getId(), orderToConnect(parent.getModel(), model));
    }
  });
  manager.layout(true);
};

/** The topics a preview draws, each one in its place. */
export const previewTopics = (
  mindmap: Mindmap,
  { variant = 'light', levels = 2, measureText = estimateText }: MapPreviewOptions = {},
): PreviewTopic[] => {
  const topics = topicsOf(mindmap, variant, levels, measureText);
  layOut(mindmap, topics);
  return topics;
};

/** The boundaries around what is drawn, from the outermost to the innermost. */
const boundariesToDraw = (topics: PreviewTopic[]) => {
  const children = new Map<PreviewTopic | undefined, PreviewTopic[]>();
  topics.forEach((topic) => {
    const siblings = children.get(topic.getParent());
    if (siblings) {
      siblings.push(topic);
    } else {
      children.set(topic.getParent(), [topic]);
    }
  });
  return (children.get(undefined) ?? [])
    .flatMap((root) => boundariesOf(root, (topic) => children.get(topic) ?? []))
    .reverse();
};

const cornersOf = (topics: PreviewTopic[]): PositionType[] => [
  ...boundariesToDraw(topics).flatMap(({ topic, box }) => {
    const { x, y, width, height } = boundaryExtent(topic.getModel(), box);
    return [
      { x, y },
      { x: x + width, y: y + height },
    ];
  }),
  ...topics.flatMap((topic) => {
    const { x, y } = topic.getCorner();
    const { width, height } = topic.getSize();
    return [
      { x, y },
      { x: x + width, y: y + height },
    ];
  }),
];

/** The part of the map to show: all of it, centred, in the proportions of the picture. */
const viewBoxOf = (
  points: PositionType[],
  size: SizeType,
): PositionType & SizeType & { scale: number } => {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const left = Math.min(...xs) - MARGIN;
  const top = Math.min(...ys) - MARGIN;
  const mapWidth = Math.max(...xs) + MARGIN - left;
  const mapHeight = Math.max(...ys) + MARGIN - top;

  // A small map keeps its size: it is not blown up to fill the picture.
  const scale = Math.min(1, size.width / mapWidth, size.height / mapHeight);
  const width = size.width / scale;
  const height = size.height / scale;
  return {
    x: left - (width - mapWidth) / 2,
    y: top - (height - mapHeight) / 2,
    width,
    height,
    scale,
  };
};

const draw = (
  mindmap: Mindmap,
  topics: PreviewTopic[],
  size: SizeType,
  options: MapPreviewOptions,
) => {
  const { variant = 'light', textLevels = 1 } = options;
  const orientation = LAYOUT_ORIENTATION[mindmap.getLayout()];
  const byId = new Map(topics.map((topic) => [topic.getId(), topic]));

  const points = cornersOf(topics);

  const relationships = mindmap.getRelationships().flatMap((model) => {
    const source = byId.get(model.getFromNode());
    const target = byId.get(model.getToNode());
    // Its ends may be deeper than what is drawn, or not exist.
    return source && target && source !== target ? [drawRelationship(source, target, model)] : [];
  });
  relationships.forEach((relationship) => points.push(...relationship.points));

  const connections = topics.map((topic) => {
    const parent = topic.getParent();
    return parent ? drawConnection(topic, parent, orientation) : '';
  });

  const notes = mindmap
    .getStickyNotes()
    .map((note) => drawStickyNote(note, options.measureText ?? estimateText));
  notes.forEach(({ box }) =>
    points.push({ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y + box.height }),
  );

  const { x, y, width, height } = viewBoxOf(points, size);
  const background =
    mindmap.getCanvasStyle()?.backgroundColor ||
    ThemeFactory.createById(mindmap.getTheme(), variant).getCanvasBackgroundColor();

  // From back to front, as on the canvas.
  return element(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width: size.width,
      height: size.height,
      viewBox: [x, y, width, height].map((value) => value.toFixed(1)).join(' '),
    },
    [
      element('rect', { x, y, width, height, fill: background }),
      ...boundariesToDraw(topics).map(({ topic, box }) =>
        drawBoundary(topic, box, topic.level <= textLevels),
      ),
      ...relationships.map(({ svg }) => svg),
      ...connections,
      ...topics.map((topic) => drawTopic(topic, topic.level <= textLevels)),
      ...notes.map(({ svg }) => svg),
    ].join(''),
  );
};

/** The topics to draw in that size: a level less at a time, down to the main topics, until they fit. */
const topicsThatFit = (
  mindmap: Mindmap,
  size: SizeType,
  options: MapPreviewOptions,
): PreviewTopic[] => {
  let levels = options.levels ?? 2;
  let topics = previewTopics(mindmap, options);
  while (levels > 1 && viewBoxOf(cornersOf(topics), size).scale < MIN_SCALE) {
    // Not from the deepest level asked for, but from the deepest there is.
    levels = Math.min(levels, Math.max(...topics.map(({ level }) => level))) - 1;
    if (levels < 1) break;
    topics = previewTopics(mindmap, { ...options, levels });
  }
  return topics;
};

/**
 * Draws the preview of a map. It never throws: a map that is too big, or that can not be read, is
 * skipped, for whoever asked to show something else.
 */
export const createMapPreview = (xml: string, options: MapPreviewOptions = {}): MapPreview => {
  const { size = { width: 320, height: 200 } } = options;
  if (isTooBigToPreview(xml, options.maxTopics)) {
    return { status: 'skipped', reason: 'too-big' };
  }
  try {
    const mindmap = parse(xml);
    const topics = topicsThatFit(mindmap, size, options);
    const svg = ThemeResolutionCache.run(() => draw(mindmap, topics, size, options));
    return { status: 'ready', svg };
  } catch (e) {
    return { status: 'skipped', reason: 'invalid', error: e instanceof Error ? e.message : `${e}` };
  }
};

export default createMapPreview;
