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

import type { Participant } from '../../types/Collaboration';

/** People who came or left, shown for a moment under their avatars. */
export type Announcement = { kind: 'joined' | 'left'; people: Participant[] };

export type AttendanceState = {
  /** Who is on the map, then who has just left it. */
  shown: { person: Participant; leaving: boolean }[];
  announcement: Announcement | undefined;
};

/** How long an announcement stays. */
export const ANNOUNCEMENT_MS = 3000;

/** How long somebody has to come back (a reload, a short cut) before they are said to have left. */
export const RETURN_MS = 5000;

/**
 * Tells who joins and who leaves from the successive lists of people on the map. Whoever was there
 * already is not announced, nor is somebody who goes and comes back at once: the server knows them
 * by another id then, so they are recognised by their name.
 */
export class Attendance {
  private people: Participant[] | undefined;

  private readonly leaving = new Map<string, { person: Participant; timer: number }>();

  private announcement: Announcement | undefined;

  private announcementTimer: number | undefined;

  private state: AttendanceState = { shown: [], announcement: undefined };

  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): AttendanceState => this.state;

  update(people: Participant[]): void {
    const before = this.people;
    this.people = people;
    if (before) {
      const gone = before.filter((person) => !people.some(({ id }) => id === person.id));
      const came = people.filter((person) => !before.some(({ id }) => id === person.id));

      const joined = came.filter((person) => {
        const back = gone.findIndex(({ name }) => name === person.name);
        if (back !== -1) {
          gone.splice(back, 1);
          return false;
        }
        return !this.cameBack(person);
      });
      gone.forEach((person) => this.wait(person));
      this.announce('joined', joined);
    }
    this.changed();
  }

  dispose(): void {
    this.leaving.forEach(({ timer }) => window.clearTimeout(timer));
    this.leaving.clear();
    window.clearTimeout(this.announcementTimer);
    this.announcement = undefined;
    this.people = undefined;
  }

  private cameBack(person: Participant): boolean {
    const found = [...this.leaving.values()].find((other) => other.person.name === person.name);
    if (!found) {
      return false;
    }
    window.clearTimeout(found.timer);
    this.leaving.delete(found.person.id);
    return true;
  }

  private wait(person: Participant): void {
    const timer = window.setTimeout(() => {
      this.announce('left', [person]);
      this.changed();
    }, RETURN_MS);
    this.leaving.set(person.id, { person: { ...person, editing: false }, timer });
  }

  /** Several at the same time are told together. */
  private announce(kind: Announcement['kind'], people: Participant[]): void {
    if (people.length === 0) {
      return;
    }
    const current = this.announcement;
    if (current && current.kind !== kind) {
      this.forgetAnnounced(current);
    }
    this.announcement = {
      kind,
      people: current?.kind === kind ? [...current.people, ...people] : people,
    };
    window.clearTimeout(this.announcementTimer);
    this.announcementTimer = window.setTimeout(() => {
      if (this.announcement) {
        this.forgetAnnounced(this.announcement);
      }
      this.announcement = undefined;
      this.changed();
    }, ANNOUNCEMENT_MS);
  }

  /** The avatar of who left goes away with the announcement. */
  private forgetAnnounced(announcement: Announcement): void {
    if (announcement.kind === 'left') {
      announcement.people.forEach(({ id }) => this.leaving.delete(id));
    }
  }

  private changed(): void {
    this.state = {
      shown: [
        ...(this.people ?? []).map((person) => ({ person, leaving: false })),
        ...[...this.leaving.values()].map(({ person }) => ({ person, leaving: true })),
      ],
      announcement: this.announcement,
    };
    this.listeners.forEach((listener) => listener());
  }
}
