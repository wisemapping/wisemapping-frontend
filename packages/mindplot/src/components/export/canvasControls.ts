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

/** What is drawn on the canvas to act on the map, and is not part of it. */
export const CANVAS_CONTROL_CLASS = 'mindplot-control';

/** A copy of the canvas without its controls: an exported map does not show them. */
export const withoutControls = (svgElement: Element): Element => {
  const result = svgElement.cloneNode(true) as Element;
  result.querySelectorAll(`.${CANVAS_CONTROL_CLASS}`).forEach((control) => control.remove());
  return result;
};
