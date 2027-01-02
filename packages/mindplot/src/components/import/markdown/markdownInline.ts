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
 * The Markdown inside a line: what it is made of, and how it is shown as plain text (the text of a
 * topic) and as html (its note). Each character is read a fixed number of times, whatever the text.
 */

export type Inline =
  | { type: 'text' | 'code'; text: string }
  | { type: 'strong' | 'em' | 's'; children: Inline[] }
  | { type: 'link'; url: string; children: Inline[] }
  | { type: 'image'; url: string; text: string }
  | { type: 'break' }
  | { type: 'footnote'; id: string };

/** What is defined elsewhere in the document. */
export type Definitions = {
  /** The urls of the links by reference, by their label in lower case. */
  readonly links: ReadonlyMap<string, string>;
  /** The lines of each footnote, by its id. */
  readonly footnotes: ReadonlyMap<string, readonly string[]>;
};

/** Deeper than this, the delimiters are text. */
const MAX_DEPTH = 16;

const ESCAPED = /\\([!-/:-@[-`{-~])/y;
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/iy;
const COMMENT = /<!--[^]*?-->/y;
// Any other name is text, as in List<String>.
const HTML_TAG =
  /<\/?(a|abbr|b|big|br|center|cite|code|del|details|div|em|font|hr|i|img|ins|kbd|mark|p|picture|q|s|small|source|span|strike|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u)(?=[\s/>])[^<>]*>/iy;
const ENTITY = /&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][a-z\d]{1,31});/iy;
const DESTINATION =
  /\(\s*(?:<([^<>\n]*)>|((?:[^\s()\\]|\\.|\([^\s()]*\))*))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/y;
const WORD = /[\p{L}\p{N}]/u;

const DELIMITERS = [
  ['**', 'strong'],
  ['__', 'strong'],
  ['~~', 's'],
  ['*', 'em'],
  ['_', 'em'],
] as const;

const matchAt = (pattern: RegExp, text: string, at: number): RegExpExecArray | undefined => {
  pattern.lastIndex = at;
  return pattern.exec(text) ?? undefined;
};

const entityText = new Map<string, string>();
const decodeEntity = (entity: string): string => {
  let text = entityText.get(entity);
  if (text === undefined) {
    text = new DOMParser().parseFromString(entity, 'text/html').body.textContent || entity;
    entityText.set(entity, text);
  }
  return text;
};

/** Where the bracket opened at each position closes. */
const matchBrackets = (source: string): Map<number, number> => {
  const result = new Map<number, number>();
  const open: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '\\') {
      i += 1;
    } else if (char === '[') {
      open.push(i);
    } else if (char === ']') {
      const start = open.pop();
      if (start !== undefined) {
        result.set(start, i);
      }
    }
  }
  return result;
};

const isSpace = (char: string | undefined): boolean => char === undefined || /\s/.test(char);
const isWord = (char: string | undefined): boolean => char !== undefined && WORD.test(char);

/** Where the span opened with `delimiter` before `from` closes. */
const closingOf = (source: string, delimiter: string, from: number): number | undefined => {
  const [char] = delimiter;
  for (let i = from; i < source.length; i++) {
    if (source[i] === '\\') {
      i += 1;
      continue;
    }
    if (!source.startsWith(delimiter, i)) {
      continue;
    }
    let end = i + delimiter.length;
    while (source[end] === char) {
      end += 1;
    }
    // Of a longer run, one of two closes with its end, and one of one is not in it.
    const start = end - delimiter.length;
    const fits = delimiter.length > 1 || end - i !== 2;
    if (fits && start > from && !isSpace(source[i - 1]) && !(char === '_' && isWord(source[end]))) {
      return start;
    }
    i = end - 1;
  }
  return undefined;
};

export const parseInline = (source: string, definitions: Definitions, depth = 0): Inline[] => {
  const result: Inline[] = [];
  let text = '';
  const add = (inline: Inline): void => {
    if (text) {
      result.push({ type: 'text', text });
      text = '';
    }
    result.push(inline);
  };
  const inside = (content: string): Inline[] => parseInline(content, definitions, depth + 1);

  const brackets = matchBrackets(source);
  // Those with nothing to close them from here on, so as not to look for it again.
  const unclosed = new Set<string>();

  /** Reads what starts at `at`. Answers where it ends, or undefined when it is only text. */
  const readSpan = (at: number): number | undefined => {
    const char = source[at];
    if (char === '`') {
      const fence = /`+/y;
      const ticks = matchAt(fence, source, at)?.[0] ?? char;
      if (!unclosed.has(ticks)) {
        for (let end = at + ticks.length; end < source.length; end++) {
          const run = source[end] === '`' ? (matchAt(fence, source, end)?.[0].length ?? 1) : 0;
          if (run === ticks.length) {
            const code = source.slice(at + ticks.length, end).replace(/\n/g, ' ');
            add({ type: 'code', text: code.replace(/^ (.*[^ ].*) $/, '$1') });
            return end + run;
          }
          end += Math.max(0, run - 1);
        }
        unclosed.add(ticks);
      }
      text += ticks;
      return at + ticks.length;
    }

    if (char === '[' || (char === '!' && source[at + 1] === '[')) {
      const open = char === '!' ? at + 1 : at;
      const close = brackets.get(open);
      if (close === undefined) {
        return undefined;
      }
      const label = source.slice(open + 1, close);
      if (char === '[' && label.startsWith('^') && definitions.footnotes.has(label.slice(1))) {
        add({ type: 'footnote', id: label.slice(1) });
        return close + 1;
      }
      const destination = matchAt(DESTINATION, source, close + 1);
      const second = brackets.get(close + 1);
      const reference = second === undefined ? '' : source.slice(close + 2, second);
      const url = destination
        ? (destination[1] ?? destination[2] ?? '').replace(/\\([!-/:-@[-`{-~])/g, '$1')
        : definitions.links.get((reference || label).toLowerCase());
      if (url === undefined || depth >= MAX_DEPTH) {
        return undefined;
      }
      const children = inside(label);
      add(
        char === '!'
          ? { type: 'image', url, text: inlineText(children) }
          : { type: 'link', url, children },
      );
      return destination ? close + 1 + destination[0].length : (second ?? close) + 1;
    }

    if (char === '<') {
      const autolink = matchAt(AUTOLINK, source, at);
      if (autolink) {
        const url = autolink[1] ?? '';
        add({
          type: 'link',
          url,
          children: [{ type: 'text', text: url.replace(/^mailto:/i, '') }],
        });
        return at + autolink[0].length;
      }
      const tag = matchAt(HTML_TAG, source, at);
      if (tag?.[1]?.toLowerCase() === 'br') {
        add({ type: 'break' });
      }
      const skipped =
        tag ?? (source.startsWith('<!--', at) ? matchAt(COMMENT, source, at) : undefined);
      return skipped && at + skipped[0].length;
    }

    if (char === '&') {
      const entity = matchAt(ENTITY, source, at);
      if (entity) {
        text += decodeEntity(entity[0]);
      }
      return entity && at + entity[0].length;
    }

    const delimiter = DELIMITERS.find(([mark]) => source.startsWith(mark, at));
    if (!delimiter) {
      return undefined;
    }
    const [mark, type] = delimiter;
    const from = at + mark.length;
    const opens =
      depth < MAX_DEPTH &&
      !unclosed.has(mark) &&
      !isSpace(source[from]) &&
      !(mark.startsWith('_') && isWord(source[at - 1]));
    if (opens) {
      const end = closingOf(source, mark, from);
      if (end !== undefined) {
        add({ type, children: inside(source.slice(from, end)) });
        return end + mark.length;
      }
      unclosed.add(mark);
    }
    text += mark;
    return from;
  };

  for (let i = 0; i < source.length;) {
    const escaped = source[i] === '\\' ? matchAt(ESCAPED, source, i) : undefined;
    const lineBreak = source[i] === '\n' || source.startsWith('\\\n', i);
    if (escaped) {
      text += escaped[1];
      i += 2;
    } else if (lineBreak) {
      if (source[i] === '\\' || text.endsWith('  ')) {
        add({ type: 'break' });
      } else {
        text += ' ';
      }
      i += source[i] === '\\' ? 2 : 1;
    } else {
      const end = readSpan(i);
      if (end === undefined) {
        text += source[i];
      }
      i = end ?? i + 1;
    }
  }
  if (text) {
    result.push({ type: 'text', text });
  }
  return result;
};

/** As it is read, without its format. */
export function inlineText(inlines: readonly Inline[]): string {
  return inlines
    .map((inline): string => {
      switch (inline.type) {
        case 'break':
          return '\n';
        case 'footnote':
          return '';
        case 'text':
        case 'code':
        case 'image':
          return inline.text;
        default:
          return inlineText(inline.children);
      }
    })
    .join('');
}

/** The links and the images that can be opened from a map, with what they say. */
export const linksOf = (inlines: readonly Inline[]): { url: string; text: string }[] =>
  inlines.flatMap((inline) => {
    const url = 'url' in inline ? openableUrl(inline.url) : undefined;
    if (url !== undefined) {
      return [{ url, text: inlineText([inline]).trim() || url }];
    }
    return 'children' in inline ? linksOf(inline.children) : [];
  });

export const footnotesOf = (inlines: readonly Inline[]): string[] =>
  inlines.flatMap((inline) => {
    if (inline.type === 'footnote') {
      return [inline.id];
    }
    return 'children' in inline ? footnotesOf(inline.children) : [];
  });

/** A web or mail address. Undefined for the rest: a file next to the document, a part of it... */
export function openableUrl(url: string): string | undefined {
  const address = /^www\./i.test(url) ? `https://${url}` : url;
  return /^(https?:\/\/[^\s/]|mailto:[^\s@]+@)\S*$/i.test(address) ? address : undefined;
}

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const linkHtml = (url: string, content: string): string =>
  `<a href="${escapeHtml(url)}">${content}</a>`;

export const inlineHtml = (inlines: readonly Inline[]): string =>
  inlines
    .map((inline): string => {
      switch (inline.type) {
        case 'text':
          return escapeHtml(inline.text);
        case 'code':
          return `<code>${escapeHtml(inline.text)}</code>`;
        case 'break':
          return '<br>';
        case 'footnote':
          return '';
        case 'image':
        case 'link': {
          const url = openableUrl(inline.url);
          // A link does not hold another one.
          const content = escapeHtml(inlineText([inline]).trim() || inline.url);
          return url === undefined ? content : linkHtml(url, content);
        }
        default:
          return `<${inline.type}>${inlineHtml(inline.children)}</${inline.type}>`;
      }
    })
    .join('');
