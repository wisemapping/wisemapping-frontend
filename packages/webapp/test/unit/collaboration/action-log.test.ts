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

import { ActionLog } from '../../../src/classes/collaboration/ActionLog';

describe('ActionLog', () => {
  let log: ActionLog;
  const add = (number: number, savedNumber = 0, base = `v${savedNumber}`, copy = 'c') =>
    log.addAction({ copy, number, action: number, base, savedNumber });
  const save = (number: number, version = `v${number}`, copy = 'c') =>
    log.addSave({ version, mark: { copy, number } });

  beforeEach(() => {
    log = new ActionLog();
  });

  it('gives each change once, in order', () => {
    expect(log.showVersion('v0')).toEqual([]);
    add(1);
    expect(log.takeNext()).toEqual([1]);
    add(1);
    add(2);
    add(3);
    expect(log.takeNext()).toEqual([2, 3]);
    add(2);
    expect(log.takeNext()).toEqual([]);
  });

  it('waits for a save when one is missing', () => {
    log.showVersion('v0');
    add(1);
    log.takeNext();
    add(3);
    add(4);
    expect(log.takeNext()).toEqual([]);
    save(2);
    expect(log.takeNext()).toEqual([]);
    expect(log.showVersion('v2')).toEqual([3, 4]);
  });

  it('knows where it is only by a version it was told of', () => {
    log.showVersion('v2');
    add(3, 1);
    expect(log.takeNext()).toEqual([]);
    // The notice of the save comes after the download: the version is on the view already.
    save(2);
    expect(log.takeNext()).toEqual([3]);
  });

  it('plays again what an older save does not have', () => {
    log.showVersion('v0');
    [1, 2, 3].forEach((number) => add(number));
    log.takeNext();
    save(1);
    expect(log.showVersion('v1')).toEqual([2, 3]);
  });

  it('takes the last change of a content that was saved twice', () => {
    log.showVersion('v0');
    add(1);
    add(2);
    // The second one took the first one back.
    save(2, 'v0');
    add(3);
    expect(log.showVersion('v0')).toEqual([3]);
  });

  it('does not mix the changes of two copies of the map', () => {
    log.showVersion('v0');
    add(1);
    log.takeNext();
    add(2, 0, 'x0', 'other');
    expect(log.takeNext()).toEqual([]);
    save(2, 'x2', 'other');
    add(3, 2, 'x2', 'other');
    expect(log.showVersion('x2')).toEqual([3]);
  });

  it('gives nothing once it is lost, until a version is shown', () => {
    log.showVersion('v0');
    log.lose();
    add(1);
    expect(log.takeNext()).toEqual([]);
    expect(log.showVersion(undefined)).toEqual([]);
    expect(log.showVersion('v0')).toEqual([1]);
  });

  it('forgets the oldest ones', () => {
    for (let number = 1; number <= 600; number++) {
      add(number);
      save(number);
    }
    expect(log.showVersion('v1')).toEqual([]);
    expect(log.showVersion('v598')).toEqual([599, 600]);
  });
});
