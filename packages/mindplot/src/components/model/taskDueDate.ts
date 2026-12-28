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
/*
 * The day a task is due, as YYYY-MM-DD. It is a day of the calendar with no time zone, so it is
 * formatted in UTC, and compared, as text, with the day it is for the user.
 */

const toDate = (dueDate: string): Date => new Date(`${dueDate}T00:00:00Z`);

/** Whether a text is a day of the calendar, written YYYY-MM-DD. */
export const isDueDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = toDate(value);
  // Date takes some days that do not exist as ones of the next month: 2026-02-30.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

/** The day it is for the user. */
export const today = (): string => {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return `${String(now.getFullYear()).padStart(4, '0')}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

/** Whether the day a task is due is over. */
export const isPast = (dueDate: string): boolean => dueDate < today();

/** The day in the user's language, with the year only when it is not this one: 27 Dec. */
export const shortDueDate = (dueDate: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(dueDate.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(toDate(dueDate));

/** The whole day in the user's language: 27 December 2026. */
export const longDueDate = (dueDate: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(toDate(dueDate));
