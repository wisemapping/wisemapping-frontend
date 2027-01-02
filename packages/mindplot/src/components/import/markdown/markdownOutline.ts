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

/*
 * The outline of a Markdown document: its headings and its lists, as topics one under another, and
 * what is between them, as the lines of the notes. What the lines say is read later, as a link or a
 * footnote may be defined further down.
 */

/** Lines of a note that go together, as they are written but without the indentation of its topic. */
export type NoteBlock = { type: 'text' | 'code'; lines: string[] };

export type OutlineTopic = {
  /** In Markdown. */
  text: string;
  /** Whether it is in a list, and not a heading. */
  isItem: boolean;
  note: NoteBlock[];
  children: OutlineTopic[];
};

export type Outline = {
  /** Holds the topics that are under no other. */
  root: OutlineTopic;
  /** The one of its front matter. */
  title: string | undefined;
  /** The lines of each footnote, by its id. */
  footnotes: Map<string, string[]>;
  /** The url of each link by reference, by its label in lower case. */
  links: Map<string, string>;
};

const TAB = 4;

/** How deep a topic of a list is under the one before it, at least. */
const MIN_INDENT = 2;

const HEADING = /^(#{1,6})(?:[ \t]+(.*))?$/;
const UNDERLINE = /^(=+|-+)[ \t]*$/;
const RULE = /^([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
export const LIST_ITEM = /^([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const FENCE = /^(`{3,}|~{3,})([^]*)$/;
const FOOTNOTE = /^\[\^([^\]\s]+)\]:[ \t]*(.*)$/;
const LINK_DEFINITION = /^\[([^\]]+)\]:[ \t]*<?([^\s<>]+)>?(?:[ \t]+["'(].*)?$/;

/** The columns before the text of a line: a tab goes to the next multiple of four. */
export const indentOf = (line: string): number => {
  let columns = 0;
  for (const char of line) {
    if (char === '\t') {
      columns += TAB - (columns % TAB);
    } else if (char === ' ') {
      columns += 1;
    } else {
      break;
    }
  }
  return columns;
};

/** A line with up to that many columns less. */
const outdent = (line: string, columns: number): string => {
  const indent = indentOf(line);
  return ' '.repeat(Math.max(0, indent - columns)) + line.trimStart();
};

/** Reads a block of code that starts at `at`: its lines, and where the next one is. */
export const readFence = (
  lines: readonly string[],
  at: number,
): { code: string[]; end: number } | undefined => {
  const first = lines[at] ?? '';
  const mark = FENCE.exec(first.trim());
  const fence = mark?.[1];
  if (fence === undefined || (fence.startsWith('`') && mark?.[2]?.includes('`'))) {
    return undefined;
  }
  const code: string[] = [];
  let end = at + 1;
  for (; end < lines.length; end++) {
    const line = lines[end] ?? '';
    const closing = line.trim();
    if (closing.length >= fence.length && closing === (fence[0] ?? '').repeat(closing.length)) {
      break;
    }
    code.push(outdent(line, indentOf(first)));
  }
  return { code, end: end + 1 };
};

/** The title of the front matter, and where the document starts after it. */
const readFrontMatter = (lines: readonly string[]): { title: string | undefined; end: number } => {
  const end =
    lines[0]?.trimEnd() === '---'
      ? lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line))
      : -1;
  // Between two rules there may be anything: only what has a `key:` first is front matter.
  if (end < 0 || (end > 1 && !/^(#|[\w-]+\s*:)/.test(lines[1] ?? ''))) {
    return { title: undefined, end: 0 };
  }
  const title = lines
    .slice(1, end)
    .map((line) => /^title\s*:\s*(.*?)\s*$/i.exec(line)?.[1])
    .find((value) => value !== undefined)
    ?.replace(/^(["'])(.*)\1$/, '$2');
  return { title: title || undefined, end: end + 1 };
};

const newTopic = (text: string, isItem: boolean): OutlineTopic => ({
  text,
  isItem,
  note: [],
  children: [],
});

export const readOutline = (markdown: string): Outline => {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const root = newTopic('', false);
  const footnotes = new Map<string, string[]>();
  const links = new Map<string, string>();
  const { title, end: start } = readFrontMatter(lines);

  // The open headings, and the open items of the list, from the outermost one.
  let headings: { level: number; topic: OutlineTopic }[] = [];
  let items: { indent: number; topic: OutlineTopic }[] = [];
  const heading = (): OutlineTopic => headings[headings.length - 1]?.topic ?? root;
  const owner = (): OutlineTopic => items[items.length - 1]?.topic ?? heading();

  // The text being read, and whether a line can still be the rest of that of the last item.
  let paragraph: string[] = [];
  let isItemOpen = false;
  let isAfterBlank = false;
  const endParagraph = (): void => {
    if (paragraph.length > 0) {
      owner().note.push({ type: 'text', lines: paragraph });
      paragraph = [];
    }
    isItemOpen = false;
  };
  /** Leaves the items that a line with that indentation is not in. */
  const leaveItems = (indent: number): void => {
    items = items.filter((item) => indent >= item.indent + MIN_INDENT);
  };
  const addHeading = (level: number, text: string): void => {
    items = [];
    headings = headings.filter((open) => open.level < level);
    const topic = newTopic(text, false);
    heading().children.push(topic);
    headings.push({ level, topic });
  };

  for (let i = start; i < lines.length;) {
    const line = lines[i] ?? '';
    const content = line.trim();
    const indent = indentOf(line);
    const isFirst = isAfterBlank || paragraph.length === 0;
    i += 1;

    if (content === '') {
      endParagraph();
      isAfterBlank = true;
      continue;
    }
    const wasAfterBlank = isAfterBlank;
    isAfterBlank = false;

    const fence = readFence(lines, i - 1);
    if (fence) {
      endParagraph();
      if (wasAfterBlank || indent > 0) {
        leaveItems(indent);
      }
      owner().note.push({ type: 'code', lines: fence.code });
      i = fence.end;
      continue;
    }

    const isBlockStart = indent < TAB;
    const underline = UNDERLINE.exec(content);
    if (underline && isBlockStart && items.length === 0 && paragraph.length > 0) {
      const text = paragraph.join('\n');
      paragraph = [];
      addHeading(content.startsWith('=') ? 1 : 2, text);
      continue;
    }
    if (RULE.test(content) && isBlockStart) {
      endParagraph();
      items = [];
      continue;
    }
    const head = isBlockStart ? HEADING.exec(content) : undefined;
    if (head) {
      endParagraph();
      addHeading(head[1]?.length ?? 1, (head[2] ?? '').replace(/(^|[ \t]+)#+$/, ''));
      continue;
    }
    if (content.startsWith('<!--')) {
      endParagraph();
      let end = i - 1;
      while (end < lines.length && !(lines[end] ?? '').includes('-->')) {
        end += 1;
      }
      // One that does not end is text.
      const rest = (lines[end] ?? '').split('-->').slice(1).join('-->').trim();
      if (end < lines.length && rest === '') {
        i = end + 1;
        continue;
      }
    }

    const item = LIST_ITEM.exec(content);
    if (item) {
      endParagraph();
      leaveItems(indent);
      const topic = newTopic(item[2] ?? '', true);
      owner().children.push(topic);
      items.push({ indent, topic });
      isItemOpen = true;
      continue;
    }

    const footnote = isBlockStart ? FOOTNOTE.exec(content) : undefined;
    if (footnote) {
      endParagraph();
      const note = [footnote[2] ?? ''];
      // Its other lines are indented, with blank ones between them.
      for (let next = i; next < lines.length; next++) {
        const more = lines[next] ?? '';
        if (more.trim() !== '' && indentOf(more) < TAB) {
          break;
        }
        if (more.trim() !== '') {
          note.push(...lines.slice(i, next + 1).map((text) => outdent(text, TAB)));
          i = next + 1;
        }
      }
      footnotes.set(footnote[1] ?? '', note);
      continue;
    }
    const definition = isBlockStart && isFirst ? LINK_DEFINITION.exec(content) : undefined;
    if (definition && !isItemOpen) {
      links.set((definition[1] ?? '').toLowerCase(), definition[2] ?? '');
      continue;
    }

    // Text: the rest of an item or of a paragraph, or a new one.
    const last = items[items.length - 1]?.topic;
    if (isItemOpen && last) {
      last.text += `\n${line.trimStart()}`;
      continue;
    }
    if (wasAfterBlank && items.length > 0) {
      leaveItems(indent);
    }
    paragraph.push(paragraph.length === 0 ? line.trimStart() : line);
  }
  endParagraph();
  return { root, title, footnotes, links };
};
