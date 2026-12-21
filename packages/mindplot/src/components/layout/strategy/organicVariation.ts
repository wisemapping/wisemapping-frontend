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
import type PositionType from '../../PositionType';

/**
 * How the curve of an organic line differs from the others: random-looking, yet the same every
 * time for the same ends, so that a line does not change when it is drawn again.
 */
const organicVariation = (
  from: PositionType,
  to: PositionType,
): { intensity: number; asymmetry: number } => {
  const seed = Math.abs(to.x + to.y + from.x + from.y);
  const random1 = (Math.sin(seed * 0.1) + 1) / 2;
  const random2 = (Math.sin(seed * 0.15 + 1) + 1) / 2;
  return {
    intensity: 1.2 + random1 * 0.6, // 1.2 to 1.8
    asymmetry: (random2 - 0.5) * 0.4, // -0.2 to 0.2
  };
};

export default organicVariation;
