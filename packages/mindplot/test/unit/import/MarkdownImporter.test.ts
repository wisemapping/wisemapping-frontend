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

import { describe, expect, jest, test } from '@jest/globals';
import fs from 'fs';
import path from 'path';
import MDExporter from '../../../src/components/export/MDExporter';
import ImportError from '../../../src/components/import/ImportError';
import MarkdownImporter from '../../../src/components/import/MarkdownImporter';
import TextImporterFactory from '../../../src/components/import/TextImporterFactory';
import { htmlToPlainText } from '../../../src/components/import/support/HtmlText';
import type INodeModel from '../../../src/components/model/INodeModel';
import type Mindmap from '../../../src/components/model/Mindmap';
import XMLSerializerFactory from '../../../src/components/persistence/XMLSerializerFactory';

const EXPORTED = path.resolve(__dirname, '../export/expected');

const importMap = async (markdown: string, name = 'My map'): Promise<Mindmap> => {
  const xml = await new MarkdownImporter(markdown).import(name);
  const document = new DOMParser().parseFromString(xml, 'text/xml');
  expect(document.getElementsByTagName('parsererror')).toHaveLength(0);
  return XMLSerializerFactory.createFromDocument(document).loadFromDom(document, 'test');
};
const central = async (markdown: string, name?: string): Promise<INodeModel> =>
  (await importMap(markdown, name)).getCentralTopic()!;

type Tree = string | [string, ...Tree[]];
const tree = (topic: INodeModel): Tree => {
  const text = topic.getText() ?? '';
  const children = topic.getChildren().map(tree);
  return children.length === 0 ? text : [text, ...children];
};
const noteOf = (topic: INodeModel): string | undefined =>
  topic
    .getFeatures()
    .find((feature) => feature.isOfType('note'))
    ?.getText();
const linkOf = (topic: INodeModel): string | undefined =>
  topic
    .getFeatures()
    .find((feature) => feature.isOfType('link'))
    ?.getUrl();
const taskOf = (topic: INodeModel) => topic.getFeatures().find((f) => f.isOfType('task'));
const iconsOf = (topic: INodeModel): string[] =>
  topic.getFeatures().flatMap((f) => (f.isOfType('eicon') ? [f.getIconType()] : []));

describe('MarkdownImporter', () => {
  describe('reads back what is exported', () => {
    const files = fs.readdirSync(EXPORTED).filter((file) => file.endsWith('.md'));
    test.each(files)('%s', async (file) => {
      // Several spaces together are one in Markdown.
      const exported = fs
        .readFileSync(path.join(EXPORTED, file), 'utf-8')
        .replace(/(\S) {2,}(?=\S)/g, '$1 ');

      expect(await new MDExporter(await importMap(exported)).export()).toBe(exported);
    });
  });

  describe('topics', () => {
    test('a single first level heading is the central topic', async () => {
      expect(tree(await central('# Plan\n\n## One\n\n### A\n\n### B\n\n## Two\n'))).toEqual([
        'Plan',
        ['One', 'A', 'B'],
        'Two',
      ]);
    });

    test('with several, they are under the title, or else the name of the map', async () => {
      expect(tree(await central('# One\n# Two\n'))).toEqual(['My map', 'One', 'Two']);
      expect(tree(await central('---\ntags: x\ntitle: "The title"\n---\n# One\n# Two\n'))).toEqual([
        'The title',
        'One',
        'Two',
      ]);
    });

    test('a skipped level is not a topic', async () => {
      expect(tree(await central('# Plan\n### Deep\n## Next\n#### Deeper\n'))).toEqual([
        'Plan',
        'Deep',
        ['Next', 'Deeper'],
      ]);
    });

    test('lists go under their heading, nested with spaces or tabs, bullets or numbers', async () => {
      const markdown = [
        '# Plan',
        '- a',
        '  - a1',
        '    * a11',
        '  - a2',
        '## Section',
        '1. one',
        '   1. one one',
        '2) two',
        '\t+ two one',
      ].join('\n');
      expect(tree(await central(markdown))).toEqual([
        'Plan',
        ['a', ['a1', 'a11'], 'a2'],
        ['Section', ['one', 'one one'], ['two', 'two one']],
      ]);
    });

    test('reads the underlined headings, and those closed with hashes', async () => {
      expect(tree(await central('Plan\n====\n\nOne\n---\n\n## Two ##\n## C#\n'))).toEqual([
        'Plan',
        'One',
        'Two',
        'C#',
      ]);
    });

    test('a list without headings', async () => {
      expect(tree(await central('- a\n- b\n'))).toEqual(['My map', 'a', 'b']);
      expect(tree(await central('- a\n  - b\n'))).toEqual(['a', 'b']);
    });

    test('with Windows line breaks and a byte order mark', async () => {
      expect(tree(await central('\uFEFF# Plan\r\n\r\n- a\r\n  - b\r\n'))).toEqual([
        'Plan',
        ['a', 'b'],
      ]);
    });

    test('a line that goes on in the next one is the same topic', async () => {
      expect(tree(await central('# P\n- a long\n  item\n- b\n'))).toEqual([
        'P',
        'a long item',
        'b',
      ]);
    });

    test('the format of a topic is left out', async () => {
      const markdown =
        '# P\n- **bold** and *it* `a*b*` ~~old~~ snake_case_name 2 * 3 * 4 \\*no\\* &amp; List<String>\n- a<br>b';
      expect(tree(await central(markdown))).toEqual([
        'P',
        'bold and it a*b* old snake_case_name 2 * 3 * 4 *no* & List<String>',
        'a\nb',
      ]);
    });

    test('main topics alternate their side', async () => {
      const topics = (await central('# P\n- a\n- b\n- c\n')).getChildren();
      expect(topics.map((topic) => topic.getOrder())).toEqual([0, 1, 2]);
      expect(topics.map((topic) => Math.sign(topic.getPosition()!.x))).toEqual([1, -1, 1]);
    });
  });

  describe('notes', () => {
    test('what is under a heading or an item is its note', async () => {
      const plan = await central(
        '# P\n\nIntro **bold**.\n\nMore.\n\n- a\n\n  About a.\n\n- b\n\nAfter the list.\n\n## S\n\n> quoted\n',
      );
      const [a, b, s] = plan.getChildren();
      expect(noteOf(plan)).toBe(
        '<p>Intro <strong>bold</strong>.</p><p>More.</p><p>After the list.</p>',
      );
      expect(noteOf(a!)).toBe('<p>About a.</p>');
      expect(noteOf(b!)).toBeUndefined();
      expect(noteOf(s!)).toBe('<blockquote><p>quoted</p></blockquote>');
    });

    test('code is kept as it is, and what it has is not read', async () => {
      const plan = await central('# P\n```sh\n# not a heading\n- <b>x</b>\n  y\n```\n- a\n');
      expect(tree(plan)).toEqual(['P', 'a']);
      expect(noteOf(plan)).toBe('<pre># not a heading\n- &lt;b&gt;x&lt;/b&gt;\n  y</pre>');
    });

    test('a long code keeps its lines and its indentation', async () => {
      const code = Array.from({ length: 400 }, (_, i) => `    line number ${i}`).join('\n');
      const plan = await central(`# P\n\`\`\`\n${code}\n\`\`\`\n- a\n`);
      const notes = [plan, ...plan.getChildren()].flatMap((topic) => noteOf(topic) ?? []);

      expect(notes.length).toBeGreaterThan(1);
      expect(notes.map((note) => note.replace(/<\/?pre>/g, '')).join('\n')).toBe(code);
    });

    test('a table is a line per row', async () => {
      const note = noteOf(await central('# P\n\n| a | b |\n|---|:-:|\n| 1 | 2 |\n'))!;
      expect(htmlToPlainText(note)).toBe('a | b\n1 | 2');
    });

    test('a footnote goes to the topic that refers to it, and to the central one without it', async () => {
      const plan = await central('# P\n- a[^x]\n- b[^none]\n\n[^x]: About a\n[^y]: Alone\n');
      const [a, b] = plan.getChildren();
      expect([a!.getText(), noteOf(a!)]).toEqual(['a', '<p>About a</p>']);
      expect([b!.getText(), noteOf(b!)]).toEqual(['b[^none]', undefined]);
      expect(noteOf(plan)).toBe('<p>Alone</p>');
    });

    test('comments and rules are not in the map', async () => {
      const plan = await central('# P\n<!-- one\ntwo -->\n---\n- a\n\n***\n');
      expect([tree(plan), noteOf(plan)]).toEqual([['P', 'a'], undefined]);
    });

    test('does not let html in', async () => {
      const plan = await central(
        '# P\n\n<script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1))\n',
      );
      const note = new DOMParser().parseFromString(noteOf(plan)!, 'text/html');
      expect(note.querySelectorAll('script, img, a')).toHaveLength(0);
      expect(linkOf(plan)).toBeUndefined();
    });

    test('a long one goes on in other topics, with nothing lost', async () => {
      const words = Array.from({ length: 3000 }, (_, i) => `word${i}`);
      const plan = await central(`# P\n- a\n\n  ${words.join(' ')}\n`);
      const a = plan.getChildren()[0]!;
      const notes = [a, ...a.getChildren()].map((topic) => htmlToPlainText(noteOf(topic)!));

      expect(a.getChildren().map((topic) => topic.getText())).toEqual(
        notes.slice(1).map((_, i) => `a (${i + 2})`),
      );
      notes.forEach((note) => expect(note.length).toBeLessThanOrEqual(5000));
      expect(notes.join(' ').split(/\s+/)).toEqual(words);
    });

    test('has at most nine links, and the others as text', async () => {
      const links = Array.from({ length: 12 }, (_, i) => `[l${i}](https://e.com/${i})`);
      const note = noteOf(await central(`# P\n\n${links.join(' ')}\n`))!;
      expect(note.match(/<a /g)).toHaveLength(9);
      expect(htmlToPlainText(note)).toContain('l11 (https://e.com/11)');
    });
  });

  describe('features', () => {
    test('a checkbox is a task, with its priority and its day', async () => {
      const [a, b, c] = (
        await central('# P\n- [ ] a P1 📅 2026-12-27\n- [x] b\n- c P1\n')
      ).getChildren();
      expect([a!.getText(), taskOf(a!)?.getPriority(), taskOf(a!)?.getDueDate()]).toEqual([
        'a',
        1,
        '2026-12-27',
      ]);
      expect([taskOf(a!)?.getProgress(), taskOf(b!)?.getProgress()]).toEqual([0, 100]);
      expect([c!.getText(), taskOf(c!)]).toEqual(['c P1', undefined]);
    });

    test('the first link of a topic is its link, and the others go to its note', async () => {
      const markdown =
        '# P\n- [Docs](https://a.com/x_(y) "t") and [more](https://b.com)\n- <https://c.com>\n- [ref][R]\n- [file](./x.md)\n- ![pic](https://d.com/p.png)\n\n[r]: https://e.com\n';
      const topics = (await central(markdown)).getChildren();
      expect(topics.map((topic) => [topic.getText(), linkOf(topic)])).toEqual([
        ['Docs and more', 'https://a.com/x_(y)'],
        ['https://c.com', 'https://c.com'],
        ['ref', 'https://e.com'],
        ['file', undefined],
        ['pic', 'https://d.com/p.png'],
      ]);
      expect(noteOf(topics[0]!)).toContain('href="https://b.com"');
    });

    test('the emojis at the start are icons, and other symbols are text', async () => {
      const topics = (
        await central('# P\n- 🚀 Launch\n- ❤️,👩‍💻 x\n- © 2026\n- 1 one\n')
      ).getChildren();
      expect(topics.map((topic) => [topic.getText(), iconsOf(topic)])).toEqual([
        ['Launch', ['🚀']],
        ['x', ['❤️', '👩‍💻']],
        ['© 2026', []],
        ['1 one', []],
      ]);
    });
  });

  test.each(['', ' \n\n'])('refuses an empty file', async (markdown) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(new MarkdownImporter(markdown).import('x')).rejects.toBeInstanceOf(ImportError);
    error.mockRestore();
  });

  test.each(['md', 'markdown'])('is the importer of .%s', (extension) => {
    expect(TextImporterFactory.create(extension, '# P')).toBeInstanceOf(MarkdownImporter);
  });

  test.each([
    ['brackets', '['],
    ['delimiters', '*a _b '],
    ['ticks', '`a ``b '],
    ['images', '![a]('],
    ['comments', '<!-- '],
    ['quotes', '> '],
  ])('a long line of %s does not hang', async (_name, piece) => {
    const start = performance.now();
    await importMap(`# P\n- x ${piece.repeat(20000)}\n`);
    await importMap(`# P\n\n${piece.repeat(20000)}\n`);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});
