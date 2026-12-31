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

import type FontPeer from '../../src/components/peer/svg/FontPeer';
import Text from '../../src/components/Text';
import { wrapLine } from '../../src/components/geometry/wrapText';

/** Every character is 10 wide. */
const wrap = (line: string, characters: number): string[] =>
  wrapLine(line, characters * 10, (text) => Array.from(text).length * 10);

describe('wrapLine', () => {
  it.each<[string, string, number, string[]]>([
    ['keeps a line that fits', 'one two', 7, ['one two']],
    ['breaks at the spaces', 'one two three', 7, ['one two', 'three']],
    ['does not count the spaces at the end of a line', 'one two   three', 7, ['one two', 'three']],
    ['cuts a word longer than a line', 'a abcdefgh b', 3, ['a', 'abc', 'def', 'gh', 'b']],
    ['breaks after a hyphen between letters', 'well-known', 6, ['well-', 'known']],
    ['but not before a number', 'at -10 now', 6, ['at -10', 'now']],
    ['breaks between ideographs', '思维导图软件', 4, ['思维导图', '软件']],
    ['but starts no line with a full stop', '思维导图。软件', 4, ['思维导', '图。软件']],
    ['keeps a no-break space together', 'aa b\u00a0c', 4, ['aa', 'b\u00a0c']],
    ['has a character per line at least', 'abc', 0, ['a', 'b', 'c']],
    ['keeps an empty line', '', 5, ['']],
  ])('%s', (_name, line, characters, expected) => {
    expect(wrap(line, characters)).toEqual(expected);
  });

  it('never cuts an emoji', () => {
    expect(wrapLine('👩‍👩‍👧👩‍👩‍👧', 1, (text) => text.length)).toEqual(['👩‍👩‍👧', '👩‍👩‍👧']);
  });

  it('cuts by code point where the browser can not tell the characters', () => {
    const { Segmenter } = Intl;
    Object.assign(Intl, { Segmenter: undefined });
    try {
      expect(wrap('ab😀cd', 3)).toEqual(['ab😀', 'cd']);
    } finally {
      Object.assign(Intl, { Segmenter });
    }
  });
});

describe('measureTextWidth', () => {
  const font = {
    getStyle: () => 'italic',
    getWeight: () => 'bold',
    getGraphSize: () => 20,
    getFontName: () => 'Arial',
  } as unknown as FontPeer;

  afterEach(() => {
    jest.restoreAllMocks();
    Reflect.deleteProperty(globalThis, 'CanvasRenderingContext2D');
  });

  const load = async (): Promise<(text: string, font: FontPeer) => number> => {
    jest.resetModules();
    return (await import('../../src/components/peer/utils/measureTextWidth')).measureTextWidth;
  };

  it('measures on one canvas, with the font of the text', async () => {
    const context = { font: '', measureText: (text: string) => ({ width: text.length * 7 }) };
    Object.assign(globalThis, { CanvasRenderingContext2D: class {} });
    const getContext = jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context as unknown as null);

    const measure = await load();
    expect(measure('abc', font)).toBe(21);
    expect(measure('ab', font)).toBe(14);
    expect(context.font).toBe('italic bold 20px Arial');
    expect(getContext).toHaveBeenCalledTimes(1);
  });

  it('estimates it by the size of the font without a canvas', async () => {
    const measure = await load();
    expect(measure('abc', font)).toBeCloseTo(36);
  });
});

describe('Text with a wrap width', () => {
  const lines = (text: Text) =>
    Array.from(text.peer._native.querySelectorAll('tspan')).map((tspan) => tspan.textContent);

  const build = (value: string): Text => {
    const text = new Text();
    text.setFont('Arial', 10, 'normal', 'normal');
    text.setText(value);
    return text;
  };

  it('draws more lines, and keeps its text', () => {
    const text = build('one two\nthree');
    // Without a canvas to measure on, a character is 0.6 of its font size: 8.04.
    text.setWrapWidth(30);
    expect(lines(text)).toEqual(['one', 'two', 'thr', 'ee']);
    expect(text.getLineCount()).toBe(4);
    expect(text.getText()).toBe('one two\nthree');

    text.setWrapWidth(undefined);
    expect(lines(text)).toEqual(['one two', 'three']);
  });

  it('is as wide as it wraps at, also when its lines are shorter', () => {
    const text = build('one');
    text.setWrapWidth(300);
    expect(text.measure().width).toBe(300);
    expect(text.getHtmlWrapWidth()).toBe(300);
    text.setWrapWidth(undefined);
    expect(text.measure().width).toBeLessThan(300);
    expect(text.getHtmlWrapWidth()).toBeUndefined();
  });

  it('wraps again with another font', () => {
    const text = build('one two');
    text.setWrapWidth(60);
    expect(lines(text)).toEqual(['one two']);
    text.setFontSize(20);
    expect(lines(text)).toEqual(['one', 'two']);
  });
});
