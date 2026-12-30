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
/**
 * The values are persisted (a topic's connStyle="N"), so each one is pinned: reordering the
 * members, or inserting one, must not renumber them.
 */
export enum LineType {
  THIN_CURVED = 0,
  POLYLINE_MIDDLE = 1,
  POLYLINE_CURVED = 2,
  POLYLINE_STRAIGHT = 3,
  THICK_CURVED = 4,
  THICK_CURVED_ORGANIC = 5,
  ARC = 6,
  HEARTBEAT = 7,
  NEURON = 8,
}
