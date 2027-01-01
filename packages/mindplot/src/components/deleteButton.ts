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
import { Ellipse, Group, StraightLine } from '@wisemapping/web2d';
import { CANVAS_CONTROL_CLASS } from './export/canvasControls';

const COLOR = '#555555';
const HOVER_COLOR = '#d32f2f';

/** The units it is drawn in, whatever its size. */
const UNITS = 20;
const MIDDLE = UNITS / 2;

/** How far each arm of the cross goes from the middle. */
const ARM = 3.5;

/**
 * The round button with a cross that removes something of the canvas: an icon of a topic, or a
 * sticky note. It goes over the top right corner of what it removes (see placeOnCorner).
 */
const buildDeleteButton = (size: number): Group => {
  const button = new Group({
    width: size,
    height: size,
    x: 0,
    y: 0,
    coordSizeWidth: UNITS,
    coordSizeHeight: UNITS,
  });
  button.getNode().classList.add(CANVAS_CONTROL_CLASS);
  button.setCursor('pointer');

  // The white border keeps it apart from whatever is under it.
  const circle = new Ellipse({
    x: MIDDLE,
    y: MIDDLE,
    width: UNITS - 2,
    height: UNITS - 2,
    stroke: '1.5 solid white',
    fillColor: COLOR,
  });
  button.append(circle);

  [ARM, -ARM].forEach((rise) => {
    const line = new StraightLine({ stroke: '2 solid white' });
    line.setFrom(MIDDLE - ARM, MIDDLE - rise);
    line.setTo(MIDDLE + ARM, MIDDLE + rise);
    button.append(line);
  });

  button.addEvent('mouseover', () => circle.setFill(HOVER_COLOR));
  button.addEvent('mouseout', () => circle.setFill(COLOR));
  return button;
};

/** Centres the button on a corner. */
export const placeOnCorner = (button: Group, x: number, y: number): void => {
  const { width, height } = button.getSize();
  button.setPosition(x - width / 2, y - height / 2);
};

export default buildDeleteButton;
