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

import { RemoteCursors } from '../../../src/components/collaboration/RemoteCursors';

describe('RemoteCursors', () => {
  const at = (cursorId: string, personId: string, x: number) => ({
    cursorId,
    personId,
    position: { x, y: 0 },
  });

  it('tells its list only when a cursor appears or goes, and each move to its cursor', () => {
    const cursors = new RemoteCursors();
    const onList = jest.fn();
    const onMove = jest.fn();
    cursors.subscribe(onList);
    cursors.onMove('1', onMove);

    cursors.update(at('1', 'ana', 1));
    cursors.update(at('1', 'ana', 2));
    expect(onList).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(cursors.positionOf('1')).toEqual({ x: 2, y: 0 });

    cursors.update({ cursorId: '1', personId: 'ana', position: undefined });
    expect(cursors.getShown()).toEqual([]);
    expect(cursors.whereIs('ana')).toBeUndefined();
  });

  it('finds a person at the last of their cursors that moved', () => {
    const cursors = new RemoteCursors();
    cursors.update(at('1', 'ana', 1));
    cursors.update(at('2', 'ana', 5));
    cursors.update(at('1', 'ana', 3));
    expect(cursors.whereIs('ana')).toEqual({ x: 3, y: 0 });
  });

  it('drops the cursors of whoever left', () => {
    const cursors = new RemoteCursors();
    cursors.update(at('1', 'ana', 1));
    cursors.update(at('2', 'bruno', 1));
    cursors.keepOnly(['bruno']);
    expect(cursors.getShown()).toEqual([{ cursorId: '2', personId: 'bruno' }]);
  });
});
