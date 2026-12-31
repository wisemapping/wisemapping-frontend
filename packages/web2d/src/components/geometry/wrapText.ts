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

/** The width of a text, in the units of the width it is wrapped at. */
export type MeasureWidth = (text: string) => number;

/** What two ways of measuring the same text may differ in. */
const TOLERANCE = 0.5;

// Not a no-break space: that is what it is for.
const SPACE = /[ \t\u2000-\u2006\u2008-\u200b\u3000]/;
const LETTER = /\p{Letter}/u;
// Chinese and Japanese are written without spaces: a line may end after almost any character.
const IDEOGRAPH = /[\u3041-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
// But none starts with these, nor ends with those.
const NOT_FIRST =
  /[\u3001\u3002\u3005\u3009\u300b\u300d\u300f\u3011\u30fb\u30fc\uff01\uff09\uff0c\uff0e\uff1a\uff1b\uff1f.,:;!?)\]}]/;
const NOT_LAST = /[\u3008\u300a\u300c\u300e\u3010\uff08([{]/;

/** What a reader sees as characters: an emoji or an accented letter is never cut. */
const charactersOf = (text: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment)
    : Array.from(text);

const mayBreak = (before: string | undefined, last: string, next: string): boolean => {
  if (SPACE.test(next)) {
    return false;
  }
  if (SPACE.test(last)) {
    return true;
  }
  if (last === '-') {
    return before !== undefined && LETTER.test(before) && LETTER.test(next);
  }
  return (
    (IDEOGRAPH.test(last) || IDEOGRAPH.test(next)) && !NOT_FIRST.test(next) && !NOT_LAST.test(last)
  );
};

/** The parts that stay together, each with the spaces after it. */
const wordsOf = (line: string): string[] => {
  const characters = charactersOf(line);
  const words: string[] = [];
  let word = '';
  characters.forEach((character, i) => {
    const last = characters[i - 1];
    if (last !== undefined && mayBreak(characters[i - 2], last, character)) {
      words.push(word);
      word = '';
    }
    word += character;
  });
  return [...words, word];
};

/**
 * Splits one line of text into the lines it takes in that width, as a browser wraps a text area: at
 * the spaces, which do not count at the end of a line, and inside a word only when it alone does not
 * fit. Every line has a character at least, however narrow the width is.
 */
export const wrapLine = (line: string, width: number, measure: MeasureWidth): string[] => {
  const fits = (text: string): boolean => measure(text.trimEnd()) <= width + TOLERANCE;
  if (fits(line)) {
    return [line];
  }

  const result: string[] = [];
  let current = '';
  const add = (part: string): void => {
    if (current.trim() && !fits(current + part)) {
      result.push(current.trimEnd());
      current = '';
    }
    current += part;
  };
  wordsOf(line).forEach((word) => {
    if (fits(word)) {
      add(word);
      return;
    }
    // Longer than a line: it starts on its own one, and goes on in the next ones.
    if (current.trim()) {
      result.push(current.trimEnd());
      current = '';
    }
    charactersOf(word).forEach(add);
  });
  return [...result, current.trimEnd()];
};
