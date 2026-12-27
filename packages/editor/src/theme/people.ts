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

/** The colours that tell people apart, all dark enough for white text on them. */
const PEOPLE_COLORS: readonly string[] = [
  '#1976d2', // blue
  '#bf360c', // orange
  '#2e7d32', // green
  '#7b1fa2', // purple
  '#c2185b', // pink
  '#00695c', // teal
  '#6d4c41', // brown
  '#3f51b5', // indigo
  '#455a64', // grey
];

/** The colour of a person, from the number the server gave them. */
export const personColor = (color: number): string =>
  PEOPLE_COLORS[Math.abs(color) % PEOPLE_COLORS.length] ?? '#1976d2';
