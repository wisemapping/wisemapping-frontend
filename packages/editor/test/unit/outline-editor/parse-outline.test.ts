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

import { parseOutline } from '../../../src/components/outline-editor/parse-outline';

/** Pasted text read as an outline: one topic per line, nested by indentation. */
describe('parseOutline', () => {
  it('nests by spaces, drops list markers and blank lines', () => {
    const text = ['- Plan', '  - Goals', '    * Revenue', '', '  - Risks', '- Team'].join('\n');

    expect(parseOutline(text)).toEqual([
      {
        text: 'Plan',
        children: [
          { text: 'Goals', children: [{ text: 'Revenue', children: [] }] },
          { text: 'Risks', children: [] },
        ],
      },
      { text: 'Team', children: [] },
    ]);
  });

  it('nests by tabs, and reads numbered lists and Windows line ends', () => {
    expect(parseOutline('1. One\r\n\t2) Two\r\n• Three')).toEqual([
      { text: 'One', children: [{ text: 'Two', children: [] }] },
      { text: 'Three', children: [] },
    ]);
  });

  it('makes a line indented much deeper a child of the line before', () => {
    expect(parseOutline('A\n        B\n  C')).toEqual([
      {
        text: 'A',
        children: [
          { text: 'B', children: [] },
          { text: 'C', children: [] },
        ],
      },
    ]);
  });

  it('reads lines without indentation as siblings', () => {
    expect(parseOutline('A\nB\nC').map((branch) => branch.text)).toEqual(['A', 'B', 'C']);
  });

  it('keeps a marker that is part of the text', () => {
    expect(parseOutline('-5 degrees\n2024 plan')).toEqual([
      { text: '-5 degrees', children: [] },
      { text: '2024 plan', children: [] },
    ]);
  });

  it('answers no branch for a single line, which is pasted as text', () => {
    expect(parseOutline('Just text')).toEqual([]);
    expect(parseOutline('Just text\n\n')).toEqual([]);
  });
});
