/*
 *    Copyright [2007-2025] [wisemapping]
 *
 *   Licensed under WiseMapping Public License, Version 1.0 (the "License").
 *   It is basically the Apache License, Version 2.0 (the "License") plus the
 *   "powered by wisemapping" text requirement on every single page;
 *   you may obtain a copy of the license at
 *
 *       https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md
 *
 *   Unless required by applicable law or agreed to in writing, software
 *   distributed under the License is distributed on an "AS IS" BASIS,
 *   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *   See the License for the specific language governing permissions and
 *   limitations under the License.
 */

import type { IntlShape } from 'react-intl';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const partsOf = (ms: number): [number, string][] => {
  const days = Math.floor(ms / DAY);
  const hours = Math.floor((ms % DAY) / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  const seconds = Math.floor((ms % MINUTE) / SECOND);
  if (days > 0) {
    return [
      [days, 'day'],
      [hours, 'hour'],
      [minutes, 'minute'],
    ];
  }
  if (hours > 0) {
    return [
      [hours, 'hour'],
      [minutes, 'minute'],
    ];
  }
  if (minutes > 0) {
    return [
      [minutes, 'minute'],
      [seconds, 'second'],
    ];
  }
  return seconds > 0 ? [[seconds, 'second']] : [[Math.floor(ms), 'millisecond']];
};

/** A length of time in the page's language, by its largest units: 2d 3h 4m, 3m 9s or 850ms in English. */
export const formatDuration = (
  intl: Pick<IntlShape, 'formatList' | 'formatNumber'>,
  ms: number,
): string =>
  intl.formatList(
    partsOf(Math.max(0, ms)).map(([value, unit]) =>
      intl.formatNumber(value, { style: 'unit', unit, unitDisplay: 'narrow' }),
    ),
    { type: 'unit', style: 'narrow' },
  );
