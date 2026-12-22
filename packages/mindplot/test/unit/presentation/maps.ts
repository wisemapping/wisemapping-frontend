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
 * Central (0)
 * ├── A (1)               right
 * │   ├── A1 (2)
 * │   └── A2 (3)
 * │       └── A2a (4)
 * ├── B (5), collapsed    left
 * │   └── B1 (6)
 * └── C (7)               right
 *     └── C1 (10)
 * Floating (8)
 * └── F1 (9)
 */
export const TOUR_MAP = (layout?: 'tree' | 'list'): string =>
  [
    `<map name="tour" version="tango"${layout ? ` layout="${layout}"` : ''}>`,
    '  <topic id="0" central="true" text="Central">',
    '    <topic id="1" text="A" position="200,-100" order="0">',
    '      <topic id="2" text="A1" position="350,-120" order="0"/>',
    '      <topic id="3" text="A2" position="350,-80" order="1">',
    '        <topic id="4" text="A2a" position="500,-80" order="0"/>',
    '      </topic>',
    '    </topic>',
    '    <topic id="5" text="B" position="-200,0" order="1" shrink="true">',
    '      <topic id="6" text="B1" position="-350,0" order="0"/>',
    '    </topic>',
    '    <topic id="7" text="C" position="200,100" order="2">',
    '      <topic id="10" text="C1" position="350,100" order="0"/>',
    '    </topic>',
    '  </topic>',
    '  <topic id="8" text="Floating" position="600,400">',
    '    <topic id="9" text="F1" position="750,400" order="0"/>',
    '  </topic>',
    '</map>',
  ].join('\n');

/** Central (0) with two leaves: everything is on the first slide. */
export const FLAT_MAP = [
  '<map name="flat" version="tango">',
  '  <topic id="0" central="true" text="Central">',
  '    <topic id="1" text="A" position="200,0" order="0"/>',
  '    <topic id="2" text="B" position="-200,0" order="1"/>',
  '  </topic>',
  '</map>',
].join('\n');
