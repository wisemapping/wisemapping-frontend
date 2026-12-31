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
import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { IntlShape } from 'react-intl';
import { buildWelcomeMap } from '../../../src/components/editor-page/welcomeMap';
import { Locales } from '../../../src/classes/app-i18n';

/** The tests replace react-intl by its English texts: this one reads those of a locale. */
const intlOf = (messages: Record<string, { defaultMessage: string }>): IntlShape =>
  ({
    formatMessage: ({ id }: { id: string }) => {
      const message = messages[id];
      if (!message) {
        throw new Error(`Missing text ${id}`);
      }
      return message.defaultMessage;
    },
  }) as unknown as IntlShape;

const readTexts = (code: string): Record<string, { defaultMessage: string }> =>
  JSON.parse(readFileSync(resolve(__dirname, `../../../lang/${code}.json`), 'utf8'));

const parse = (xml: string): Document => new DOMParser().parseFromString(xml, 'text/xml');

const topicTexts = (xml: string): string[] =>
  [...parse(xml).querySelectorAll('topic')].map((topic) => topic.getAttribute('text') ?? '');

/** The texts of the topics, those of the boundaries, and each line of the sticky notes. */
const allTexts = (xml: string): string[] => [
  ...topicTexts(xml),
  ...[...parse(xml).querySelectorAll('[boundaryText]')].map(
    (topic) => topic.getAttribute('boundaryText') ?? '',
  ),
  ...[...parse(xml).querySelectorAll('sticky')].flatMap((note) =>
    (note.getAttribute('text') ?? '').split('\n'),
  ),
];

const english = allTexts(buildWelcomeMap(intlOf(readTexts('en'))));

describe('buildWelcomeMap', () => {
  test.each(Object.values(Locales).map(({ code }) => code))(
    'is a well-formed map, with all its texts, in %s',
    (code) => {
      const xml = buildWelcomeMap(intlOf(readTexts(code)));

      expect(parse(xml).querySelector('parsererror')).toBeNull();
      const texts = allTexts(xml);
      expect(texts).toHaveLength(english.length);
      expect(texts).not.toContain('');
      // Translated, all of it.
      expect(texts.filter((text) => english.includes(text))).toEqual(code === 'en' ? english : []);
    },
  );

  test('gives every topic an id of its own', () => {
    const xml = buildWelcomeMap(intlOf(readTexts('en')));
    const ids = [...parse(xml).querySelectorAll('topic, sticky')].map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  test('has an example of an image, of a boundary and of a sticky note', () => {
    const map = parse(buildWelcomeMap(intlOf(readTexts('en'))));

    expect(map.querySelector('topic[imageEmoji]')?.getAttribute('text')).toBe(
      'Add images to topics',
    );
    expect(map.querySelector('topic[boundary]')?.getAttribute('boundaryText')).toBe(
      'Put a boundary around a branch',
    );
    expect(map.querySelector('sticky')?.getAttribute('text')).toBe(
      'Sticky notes\nPut them anywhere on the map',
    );
  });

  test('has a task due in a week, and a relationship between two of its topics', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 28, 12) });
    try {
      const map = parse(buildWelcomeMap(intlOf(readTexts('en'))));
      const textOf = (id: string | null | undefined) =>
        map.querySelector(`topic[id="${id}"]`)?.getAttribute('text');
      const relationship = map.querySelector('relationship');

      expect(map.querySelector('task[due]')?.getAttribute('due')).toBe('2027-01-04');
      expect(textOf(relationship?.getAttribute('srcTopicId'))).toBe('Work together');
      expect(textOf(relationship?.getAttribute('destTopicId'))).toBe('Plan your work');
    } finally {
      jest.useRealTimers();
    }
  });

  test('keeps a text with characters of XML as text', () => {
    const texts = { ...readTexts('en'), 'welcome-map.center': { defaultMessage: 'A & "B" > C' } };

    expect(topicTexts(buildWelcomeMap(intlOf(texts)))[0]).toBe('A & "B" > C');
  });
});
