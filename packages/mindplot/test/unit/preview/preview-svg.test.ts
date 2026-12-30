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
import { describe, expect, it } from '@jest/globals';
import { element, escapeXml } from '../../../src/components/preview/svg';

describe('the SVG of a preview', () => {
  it('writes an element with its attributes, rounded to one decimal', () => {
    expect(element('rect', { x: 1.26, y: -3, fill: 'red' })).toBe(
      '<rect x="1.3" y="-3" fill="red"/>',
    );
  });

  it('leaves out an undefined attribute, and keeps a zero', () => {
    expect(element('rect', { x: 0, rx: undefined })).toBe('<rect x="0"/>');
  });

  it('puts the content in, as it is', () => {
    expect(element('g', {}, '<path/>')).toBe('<g><path/></g>');
  });

  it('escapes the values of the attributes', () => {
    expect(element('rect', { fill: '"/><script>' })).toBe(
      '<rect fill="&quot;/&gt;&lt;script&gt;"/>',
    );
  });

  it('drops what XML can not hold, and keeps an emoji', () => {
    expect(escapeXml('a\u0000\u000bb\ud83d & 😀')).toBe('ab &amp; 😀');
  });
});
