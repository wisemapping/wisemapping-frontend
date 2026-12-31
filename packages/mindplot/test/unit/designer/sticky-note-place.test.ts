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
import { placeForStickyNote } from '../../../src/components/stickyNotePlace';

const SIZE = { width: 100, height: 100 };
const AREA = { x: -500, y: -300, width: 1000, height: 600 };

describe('Where a new sticky note goes', () => {
  it('is the middle of what is seen, when it is free', () => {
    expect(placeForStickyNote(SIZE, AREA, [], [])).toEqual({ x: -50, y: -50 });
  });

  it('is the nearest free place to the middle', () => {
    const central = { x: -80, y: -20, width: 160, height: 40 };
    const { x, y } = placeForStickyNote(SIZE, AREA, [central], []);
    // Above or below: the sides of a wide topic are further.
    expect(x).toBe(-50);
    expect(y + SIZE.height <= central.y || y >= central.y + central.height).toBe(true);
    expect(Math.abs(y + 50)).toBeLessThanOrEqual(100);
  });

  it('is not where another sticky note is', () => {
    const other = { x: -50, y: -50, ...SIZE };
    const { x, y } = placeForStickyNote(SIZE, AREA, [], [other]);
    expect(Math.max(Math.abs(x + 50), Math.abs(y + 50))).toBeGreaterThanOrEqual(110);
  });

  it('is within what is seen, over the topics when nothing there is free', () => {
    const everything = { x: -1000, y: -1000, width: 2000, height: 2000 };
    const first = placeForStickyNote(SIZE, AREA, [everything], []);
    expect(first).toEqual({ x: -50, y: -50 });
    const second = placeForStickyNote(SIZE, AREA, [everything], [{ ...first, ...SIZE }]);
    expect(second).toEqual({ x: -30, y: -30 });
  });

  it('takes a canvas too small for it', () => {
    const nothing = { x: 0, y: 0, width: 0, height: 0 };
    expect(placeForStickyNote(SIZE, nothing, [], [])).toEqual({ x: -50, y: -50 });
  });
});
