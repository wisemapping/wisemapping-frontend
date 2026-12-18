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

import type { TopicBranch } from '@wisemapping/mindplot';

// A list marker at the start of a line: a bullet, or a number as "1." or "1)".
const MARKER = /^(?:[-*+•◦▪‣]|\d+[.)])\s+/;
const TAB_WIDTH = 4;

/** The width of the indentation of `line`: a tab counts as TAB_WIDTH spaces. */
const indentOf = (line: string): number => {
  let width = 0;
  for (const char of line) {
    if (char === ' ') {
      width += 1;
    } else if (char === '\t') {
      width += TAB_WIDTH;
    } else {
      break;
    }
  }
  return width;
};

/**
 * Reads pasted text as an outline: one topic per line, nested by indentation (tabs or spaces),
 * list markers ("-", "*", "•", "1.") dropped. A line indented deeper than the one before it is
 * a child of that one, however much deeper. Blank lines are skipped. Answers no branch for text
 * of a single line, which is pasted as text.
 */
export const parseOutline = (text: string): TopicBranch[] => {
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => ({ indent: indentOf(line), text: line.trim().replace(MARKER, '').trim() }));
  if (lines.length < 2) {
    return [];
  }

  const roots: TopicBranch[] = [];
  // The open branches, the deepest last, with the indentation of their line.
  const stack: { indent: number; branch: TopicBranch }[] = [];
  lines.forEach((line) => {
    const branch: TopicBranch = { text: line.text, children: [] };
    while (stack.length > 0 && stack[stack.length - 1]!.indent >= line.indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (parent) {
      parent.branch.children.push(branch);
    } else {
      roots.push(branch);
    }
    stack.push({ indent: line.indent, branch });
  });
  return roots;
};
