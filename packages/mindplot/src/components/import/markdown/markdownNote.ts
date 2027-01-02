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
import htmlToPlainText from '../support/HtmlText';
import { escapeHtml, inlineHtml, linkHtml, parseInline, type Definitions } from './markdownInline';
import { indentOf, LIST_ITEM, readFence, type NoteBlock } from './markdownOutline';

/*
 * The note of a topic as html, from its Markdown: a string per block, so that a long one can be
 * divided between them.
 */

// The API refuses a map with a note over 5000 characters, or with 10 links. Some room is left, as
// it does not count the line breaks as here.
export const MAX_NOTE_LENGTH = 4500;
export const MAX_NOTE_LINKS = 9;

const TABLE_RULE = /^\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?$/;

type Item = { indent: number; html: string; isOrdered: boolean; children: Item[] };

const listHtml = (items: Item[]): string => {
  const [first] = items;
  if (!first) {
    return '';
  }
  // A list of the other kind, next to this one.
  const other = items.findIndex((item) => item.isOrdered !== first.isOrdered);
  const own = other < 0 ? items : items.slice(0, other);
  const tag = first.isOrdered ? 'ol' : 'ul';
  const content = own.map((item) => `<li>${item.html}${listHtml(item.children)}</li>`).join('');
  return `<${tag}>${content}</${tag}>${other < 0 ? '' : listHtml(items.slice(other))}`;
};

const tableHtml = (lines: string[]): string => {
  const rows = lines.filter((line) => !TABLE_RULE.test(line.trim()));
  return rows
    .map((row) =>
      row
        .trim()
        .replace(/^\||(?<!\\)\|$/g, '')
        .trim(),
    )
    .join('  \n');
};

/** The blocks of a text that may have paragraphs, lists, quotes and code. */
export const textBlocks = (lines: readonly string[], definitions: Definitions): string[] => {
  const html = (text: string) => inlineHtml(parseInline(text, definitions)).trim();
  const blocks: string[] = [];
  let paragraph: string[] = [];
  let list: Item[] = [];
  let open: Item[] = [];

  const end = (): void => {
    if (paragraph.length > 0) {
      const isTable = paragraph.length > 1 && TABLE_RULE.test((paragraph[1] ?? '').trim());
      const content = html(isTable ? tableHtml(paragraph) : paragraph.join('\n'));
      if (content) {
        blocks.push(`<p>${content}</p>`);
      }
      paragraph = [];
    }
    if (list.length > 0) {
      blocks.push(listHtml(list));
      list = [];
      open = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const content = line.trim();
    const item = LIST_ITEM.exec(content);
    const fence = readFence(lines, i);
    if (fence) {
      end();
      blocks.push(codeHtml(fence.code));
      i = fence.end - 1;
    } else if (content === '') {
      // A list goes on after a blank line.
      if (paragraph.length > 0) {
        end();
      }
    } else if (content.startsWith('>')) {
      end();
      const quote: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quote.push((lines[i] ?? '').trim().replace(/^> ?/, ''));
        i += 1;
      }
      i -= 1;
      // One inside another is a single one.
      const inner = textBlocks(
        quote.map((text) => text.replace(/^(?:> ?)+/, '')),
        definitions,
      );
      blocks.push(`<blockquote>${inner.join('')}</blockquote>`);
    } else if (item) {
      if (list.length === 0) {
        end();
      }
      const indent = indentOf(line);
      open = open.filter((parent) => indent >= parent.indent + 2);
      const added = {
        indent,
        html: html(item[2] ?? ''),
        isOrdered: /^\d/.test(content),
        children: [],
      };
      (open[open.length - 1]?.children ?? list).push(added);
      open.push(added);
    } else {
      const last = open[open.length - 1];
      if (last && (indentOf(line) > 0 || lines[i - 1]?.trim() !== '')) {
        last.html += ` ${html(content)}`;
      } else {
        if (list.length > 0) {
          end();
        }
        paragraph.push(line);
      }
    }
  }
  end();
  return blocks;
};

const codeHtml = (lines: readonly string[]): string => `<pre>${escapeHtml(lines.join('\n'))}</pre>`;

export const noteBlocks = (note: readonly NoteBlock[], definitions: Definitions): string[] =>
  note.flatMap(({ type, lines }) =>
    type === 'code' ? [codeHtml(lines)] : textBlocks(lines, definitions),
  );

/** The text of a block. That of the code keeps its spaces. */
const textOf = (block: string): string =>
  block.startsWith('<pre>')
    ? (new DOMParser().parseFromString(block, 'text/html').body.textContent ?? '')
    : htmlToPlainText(block);

/** A block longer than a note, in parts, without its format. */
const divide = (block: string): string[] => {
  const isCode = block.startsWith('<pre>');
  const parts: string[] = [];
  let rest = textOf(block);
  while (rest.length > 0) {
    const part = rest.slice(0, MAX_NOTE_LENGTH);
    const end = part.lastIndexOf('\n');
    const space = end > 0 || isCode ? end : part.lastIndexOf(' ');
    const length = rest.length > MAX_NOTE_LENGTH && space > 0 ? space + 1 : part.length;
    const text = rest.slice(0, length);
    parts.push(
      isCode
        ? codeHtml([text.replace(/\n$/, '')])
        : `<p>${escapeHtml(text.trim()).replace(/\n/g, '<br>')}</p>`,
    );
    rest = rest.slice(length);
  }
  return parts;
};

/** The notes that hold those blocks, each one as long as a note can be. */
export const fitNotes = (blocks: readonly string[]): string[] => {
  const notes: { html: string; length: number; links: number }[] = [];
  blocks
    .flatMap((block) => (textOf(block).length > MAX_NOTE_LENGTH ? divide(block) : [block]))
    .forEach((block) => {
      const length = textOf(block).length + 1;
      let note = notes[notes.length - 1];
      if (!note || note.length + length > MAX_NOTE_LENGTH) {
        note = { html: '', length: 0, links: 0 };
        notes.push(note);
      }
      const target = note;
      target.length += length;
      // The links that do not fit are left written.
      target.html += block.replace(
        /<a href="([^"]*)">([^]*?)<\/a>/g,
        (link, url: string, text: string) => {
          target.links += 1;
          if (target.links <= MAX_NOTE_LINKS) {
            return link;
          }
          return text === url ? text : `${text} (${url})`;
        },
      );
    });
  return notes.map(({ html }) => html);
};

export const linkBlock = ({ url, text }: { url: string; text: string }): string =>
  `<p>${linkHtml(url, escapeHtml(text))}</p>`;
