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
import { Group, Rect, StraightLine } from '@wisemapping/web2d';

/** Its size on an icon of a topic. */
const ICON_BUTTON_SIZE = 21;

/** The trash can that removes something of the canvas: an icon of a topic, or a sticky note. */
const buildDeleteButton = (size = ICON_BUTTON_SIZE): Group => {
  const result = new Group({
    width: size,
    height: size,
    x: 0,
    y: 0,
    // Use topic group coordinate system (100x100) for consistent scaling
    coordSizeWidth: 100,
    coordSizeHeight: 100,
  });

  // Fixed trash can design
  const strokeWidth = 4;

  // Trash can body (main rectangle)
  const trashBody = new Rect(0, {
    x: 25,
    y: 35,
    width: 50,
    height: 44,
    stroke: `${strokeWidth} solid white`,
    fillColor: '#666666', // Gray color for delete widget
  });
  result.append(trashBody);

  // Trash can lid (top rectangle)
  const trashLid = new Rect(0, {
    x: 20,
    y: 30,
    width: 60,
    height: 9,
    stroke: `${strokeWidth} solid white`,
    fillColor: '#666666', // Gray color for delete widget
  });
  result.append(trashLid);

  // Trash can handle (small rectangle on top)
  const trashHandle = new Rect(0, {
    x: 35,
    y: 22,
    width: 30,
    height: 8,
    stroke: `${strokeWidth} solid white`,
    fillColor: '#666666', // Gray color for delete widget
  });
  result.append(trashHandle);

  // Vertical lines inside trash can (to show it's a trash can)
  const line1 = new StraightLine({ stroke: `${strokeWidth} solid white` });
  line1.setFrom(38, 40);
  line1.setTo(38, 72);
  result.append(line1);

  const line2 = new StraightLine({ stroke: `${strokeWidth} solid white` });
  line2.setFrom(50, 40);
  line2.setTo(50, 72);
  result.append(line2);

  const line3 = new StraightLine({ stroke: `${strokeWidth} solid white` });
  line3.setFrom(62, 40);
  line3.setTo(62, 72);
  result.append(line3);

  // Hover effects
  result.addEvent('mouseover', () => {
    trashBody.setFill('#FF4444'); // Red on hover
    trashLid.setFill('#FF4444');
    trashHandle.setFill('#FF4444');
  });
  result.addEvent('mouseout', () => {
    trashBody.setFill('#666666'); // Back to gray
    trashLid.setFill('#666666');
    trashHandle.setFill('#666666');
  });

  return result;
};

export default buildDeleteButton;
