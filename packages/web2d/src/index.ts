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

import Workspace from './components/Workspace';
import Ellipse from './components/Ellipse';
import StraightLine from './components/StraightLine';
import PolyLine from './components/PolyLine';
import CurvedLine from './components/CurvedLine';
import Arrow from './components/Arrow';
import Group from './components/Group';
import Rect from './components/Rect';
import Text from './components/Text';
import Point from './components/Point';
import Image from './components/Image';
import ArcLine from './components/ArcLine';
import HeartbeatLine from './components/HeartbeatLine';
import NeuronLine from './components/NeuronLine';
import WorkspaceElement from './components/WorkspaceElement';
import type Line from './components/Line';
import type { ControlPointLine } from './components/Line';
import ElementPeer from './components/peer/svg/ElementPeer';
import type { FontStyle } from './components/peer/svg/FontPeer';
import type {
  CustomEventMap,
  ElementEvent,
  ElementListener,
  EventDetail,
} from './components/peer/svg/ElementPeer';
import type { ElementEventListener } from './components/WorkspaceElement';
import type StyleAttributes from './components/StyleAttributes';
import {
  CURVED_CHAMFER,
  SLANT,
  STRAIGHT_TOLERANCE_PX,
  buildChamferedElbowPath,
  buildElbowPath,
  buildMiddleStraightPath,
  cornerOf,
  isWithinStraightTolerance,
} from './components/geometry/polyline';
import { curvePathData, defaultControlPoints } from './components/geometry/curve';
import { arcPathData } from './components/geometry/arc';
import { arrowPathData } from './components/geometry/arrow';
import { heartbeatPathData } from './components/geometry/heartbeat';
import { neuronPathData, neuronSeed } from './components/geometry/neuron';
import { wrapLine } from './components/geometry/wrapText';
import { FONT_PT_TO_PX } from './components/peer/svg/FontPeer';
import {
  STROKE_STYLES,
  POLYLINE_STYLES,
  ORIENTATIONS,
  FONT_STYLES,
  FONT_WEIGHTS,
  ELEMENT_TYPES,
} from './components/types';
import type {
  StrokeStyle,
  PolyLineStyle,
  Orientation,
  FontStyleType,
  FontWeightType,
  ElementType,
} from './components/types';

export {
  Arrow,
  CurvedLine,
  WorkspaceElement as ElementClass,
  Ellipse,
  Group,
  Image,
  StraightLine,
  Point,
  PolyLine,
  ArcLine,
  HeartbeatLine,
  NeuronLine,
  Rect,
  Text,
  Workspace,
  ElementPeer,
  STRAIGHT_TOLERANCE_PX,
  STROKE_STYLES,
  POLYLINE_STYLES,
  ORIENTATIONS,
  FONT_STYLES,
  FONT_WEIGHTS,
  ELEMENT_TYPES,
  isWithinStraightTolerance,
  defaultControlPoints,
  // The geometry of the lines, for who writes the SVG without the elements (mindplot's preview).
  CURVED_CHAMFER,
  SLANT,
  cornerOf,
  FONT_PT_TO_PX,
  wrapLine,
  arcPathData,
  arrowPathData,
  buildChamferedElbowPath,
  buildElbowPath,
  buildMiddleStraightPath,
  curvePathData,
  heartbeatPathData,
  neuronPathData,
  neuronSeed,
};

export type {
  Line,
  ControlPointLine,
  StyleAttributes,
  FontStyle,
  CustomEventMap,
  ElementEvent,
  ElementEventListener,
  ElementListener,
  EventDetail,
  StrokeStyle,
  PolyLineStyle,
  Orientation,
  FontStyleType,
  FontWeightType,
  ElementType,
};
