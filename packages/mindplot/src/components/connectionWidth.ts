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
import { LineType } from './LineType';

/*
 * How wide the line from a topic to its child is. Its own module, without the canvas, so that the
 * canvas (TopicConnection) and the preview of a map draw the same.
 */

export const THIN_CURVE_WIDTH = 10;

/** The width a curved line of this style leaves its parent with, before the layout has its say. */
export const curveStyleWidth = (type: LineType, fromCentralTopic: boolean): number => {
  switch (type) {
    case LineType.THICK_CURVED:
      return fromCentralTopic ? 15 : 3;
    case LineType.THICK_CURVED_ORGANIC:
      return fromCentralTopic ? 20 : 5;
    default:
      return THIN_CURVE_WIDTH;
  }
};

/** The stroke of a line of this style. */
export const connectionStrokeWidth = (type: LineType, fromCentralTopic: boolean): number => {
  switch (type) {
    case LineType.HEARTBEAT:
      return fromCentralTopic ? 4.5 : 3;
    case LineType.NEURON:
      return fromCentralTopic ? 4 : 3;
    default:
      return 2;
  }
};
