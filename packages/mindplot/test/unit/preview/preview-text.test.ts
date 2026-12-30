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
import { estimateText, previewLines } from '../../../src/components/preview/previewText';

const font = { size: 10, bold: false };
const width = (text: string, changes = {}) => estimateText([text], { ...font, ...changes }).width;

describe('previewLines', () => {
  it('keeps a short text as it is', () => {
    expect(previewLines('Buy milk')).toEqual(['Buy milk']);
  });

  it.each(['a\nb', 'a\r\nb', 'a\rb'])('splits %j in its lines', (text) => {
    expect(previewLines(text)).toEqual(['a', 'b']);
  });

  it('cuts a long line, at 32 characters', () => {
    const [line] = previewLines('x'.repeat(200));
    expect(line).toBe(`${'x'.repeat(31)}…`);
    expect(previewLines('x'.repeat(32))).toEqual(['x'.repeat(32)]);
  });

  it('leaves no space before the ellipsis', () => {
    expect(previewLines(`${'x'.repeat(30)} ${'y'.repeat(20)}`)).toEqual([`${'x'.repeat(30)}…`]);
  });

  it('does not cut an emoji in two', () => {
    expect(previewLines('😀'.repeat(40))).toEqual([`${'😀'.repeat(31)}…`]);
  });

  it('keeps three lines, and says that there were more', () => {
    expect(previewLines('a\nb\nc')).toEqual(['a', 'b', 'c']);
    expect(previewLines('a\nb\nc\nd')).toEqual(['a', 'b', 'c…']);
    expect(previewLines(`a\nb\n${'c'.repeat(90)}\nd`)[2]).toBe(`${'c'.repeat(31)}…`);
  });
});

describe('estimateText', () => {
  it('grows with the text and with the font', () => {
    expect(width('Marketing plan')).toBeGreaterThan(width('Marketing'));
    expect(width('Marketing', { size: 20 })).toBeCloseTo(width('Marketing') * 2);
  });

  it('is wider in bold', () => {
    expect(width('Marketing', { bold: true })).toBeGreaterThan(width('Marketing'));
  });

  it('tells narrow, regular, uppercase and wide characters apart', () => {
    expect(width('iiii')).toBeLessThan(width('aaaa'));
    expect(width('aaaa')).toBeLessThan(width('AAAA'));
    expect(width('AAAA')).toBeLessThan(width('思维导图'));
    expect(width('😀')).toBe(width('思'));
  });

  it('does not count an accent drawn over a letter', () => {
    expect(width('e\u0301')).toBe(width('e'));
  });

  it('takes the longest line, and the height of all of them', () => {
    const one = estimateText(['Marketing'], font);
    const two = estimateText(['a', 'Marketing'], font);
    expect(two.width).toBe(one.width);
    expect(two.height).toBeCloseTo(one.height * 2);
    expect(two.fontHeight).toBe(one.fontHeight);
  });

  it('gives an empty text a height, and no width', () => {
    expect(estimateText([''], font)).toMatchObject({ width: 0 });
    expect(estimateText([''], font).height).toBeGreaterThan(0);
  });
});
