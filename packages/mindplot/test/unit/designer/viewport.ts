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

import type Designer from '../../../src/components/Designer';
import type PositionType from '../../../src/components/PositionType';

export type Viewport = {
  origin: PositionType;
  size: { width: number; height: number };
  svgWidth: number;
  svgHeight: number;
};

/** jsdom does no layout: the container takes the size given here. */
export const sizeContainer = (designer: Designer, width: number, height: number): void => {
  const container = designer.getContainer();
  Object.defineProperty(container, 'offsetWidth', { value: width, configurable: true });
  Object.defineProperty(container, 'offsetHeight', { value: height, configurable: true });
};

/** The viewport as the browser draws it: the SVG's size and viewBox. */
export const viewportOf = (designer: Designer): Viewport => {
  const svg = designer.getContainer().querySelector('svg')!;
  const [x = NaN, y = NaN, width = NaN, height = NaN] = svg
    .getAttribute('viewBox')!
    .split(' ')
    .map((value) => Number.parseFloat(value));
  return {
    origin: { x, y },
    size: { width, height },
    svgWidth: Number.parseFloat(svg.getAttribute('width')!),
    svgHeight: Number.parseFloat(svg.getAttribute('height')!),
  };
};

/** Where a workspace point is drawn, in pixels from the container's top-left corner. */
export const toScreen = (designer: Designer, position: PositionType): PositionType => {
  const viewport = viewportOf(designer);
  return {
    x: ((position.x - viewport.origin.x) * viewport.svgWidth) / viewport.size.width,
    y: ((position.y - viewport.origin.y) * viewport.svgHeight) / viewport.size.height,
  };
};

/** Resizes the container and lets the designer see it, as the browser's resize does. */
export const resize = (designer: Designer, width: number, height: number): void => {
  sizeContainer(designer, width, height);
  window.dispatchEvent(new Event('resize'));
};
