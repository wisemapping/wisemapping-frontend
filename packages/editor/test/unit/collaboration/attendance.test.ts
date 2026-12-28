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
 * @jest-environment jsdom
 */
import {
  ANNOUNCEMENT_MS,
  Attendance,
  RETURN_MS,
} from '../../../src/components/collaboration/Attendance';
import { person } from './fixtures';

const ana = person('Ana');
const bruno = person('Bruno');
const carla = person('Carla');

describe('Attendance', () => {
  let attendance: Attendance;
  const names = () => attendance.getState().shown.map(({ person: { name } }) => name);
  const announced = () => {
    const { announcement } = attendance.getState();
    return announcement && [announcement.kind, ...announcement.people.map(({ name }) => name)];
  };

  beforeEach(() => {
    jest.useFakeTimers();
    attendance = new Attendance();
    attendance.update([ana, bruno]);
  });

  afterEach(() => {
    attendance.dispose();
    jest.useRealTimers();
  });

  it('does not announce the people who were there already', () => {
    expect(names()).toEqual(['Ana', 'Bruno']);
    expect(announced()).toBeUndefined();
  });

  it('announces who joins for a moment', () => {
    attendance.update([ana, bruno, carla]);
    expect(announced()).toEqual(['joined', 'Carla']);

    jest.advanceTimersByTime(ANNOUNCEMENT_MS);
    expect(announced()).toBeUndefined();
    expect(names()).toEqual(['Ana', 'Bruno', 'Carla']);
  });

  it('tells together those who join together', () => {
    attendance.update([ana, bruno, carla]);
    attendance.update([ana, bruno, carla, person('Dan')]);
    expect(announced()).toEqual(['joined', 'Carla', 'Dan']);
  });

  it('announces who left once they had time to come back, then drops their avatar', () => {
    attendance.update([ana]);
    expect(announced()).toBeUndefined();
    expect(attendance.getState().shown[1]).toEqual({ person: bruno, leaving: true });

    jest.advanceTimersByTime(RETURN_MS);
    expect(announced()).toEqual(['left', 'Bruno']);

    jest.advanceTimersByTime(ANNOUNCEMENT_MS);
    expect(names()).toEqual(['Ana']);
  });

  it('drops at once the avatars of those who left when somebody joins', () => {
    attendance.update([ana]);
    jest.advanceTimersByTime(RETURN_MS);
    attendance.update([ana, carla]);
    expect(announced()).toEqual(['joined', 'Carla']);
    expect(names()).toEqual(['Ana', 'Carla']);
  });

  it('says nothing about a reload, where the person comes back with another id', () => {
    attendance.update([ana]);
    jest.advanceTimersByTime(RETURN_MS - 1);
    attendance.update([ana, { ...bruno, id: 'bruno-again' }]);
    jest.advanceTimersByTime(RETURN_MS);

    expect(announced()).toBeUndefined();
    expect(names()).toEqual(['Ana', 'Bruno']);
  });

  it('says nothing when everybody gets another id, as after a restart of the server', () => {
    attendance.update([ana, bruno].map((one) => ({ ...one, id: `${one.id}-2` })));
    jest.advanceTimersByTime(RETURN_MS);
    expect(announced()).toBeUndefined();
    expect(names()).toEqual(['Ana', 'Bruno']);
  });
});
