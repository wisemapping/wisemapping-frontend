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
 * A map in the list layout, for the tests of the list on a live designer. Its rows:
 *
 *   C (0)
 *   ├── A (1)
 *   │   ├── A1 (11)
 *   │   └── A2 (12)
 *   │       └── A2a (121)
 *   ├── B (2)
 *   └── D (3), collapsed
 *       └── D1 (31)
 *
 *   F (5), floating
 *   └── F1 (51)
 */
export const LIST_MAP = `<map name="list" version="tango" layout="list">
<topic id="0" central="true" text="C">
  <topic id="1" text="A" order="0">
    <topic id="11" text="A1" order="0"/>
    <topic id="12" text="A2" order="1"><topic id="121" text="A2a" order="0"/></topic>
  </topic>
  <topic id="2" text="B" order="1"/>
  <topic id="3" text="D" order="2" shrink="true"><topic id="31" text="D1" order="0"/></topic>
</topic>
<topic id="5" text="F" position="900,900"><topic id="51" text="F1" order="0"/></topic>
</map>`;

/** The topics on screen under the central one, itself included, from top to bottom. */
export const LIST_ROWS = [0, 1, 11, 12, 121, 2, 3];
