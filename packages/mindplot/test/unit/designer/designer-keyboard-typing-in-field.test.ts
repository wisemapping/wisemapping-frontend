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

import Topic from '../../../src/components/Topic';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/**
 * Typing a letter with a topic selected opens that topic's text editor with the letter. A
 * letter typed in a field of the page (a panel's text box, a row of the outline) is the
 * field's: it must not open the editor of the topic still selected on the map.
 */

let harness: Harness;
let showTextEditor: jest.SpyInstance;

beforeEach(async () => {
  harness = await buildDesigner();
  harness.designer.deselectAll();
  harness.topic(1).setOnFocus(true);
  harness.designer.getContainer().dispatchEvent(new MouseEvent('mouseenter'));
  showTextEditor = jest.spyOn(Topic.prototype, 'showTextEditor').mockImplementation(() => {});
});

afterEach(() => {
  harness.designer.dispose();
  jest.restoreAllMocks();
  document.body.innerHTML = '';
});

/** Types `key` where the focus is, as the browser does: the event starts at the focused element. */
const type = (key: string): KeyboardEvent => {
  const event = new KeyboardEvent('keypress', {
    key,
    code: `Key${key.toUpperCase()}`,
    bubbles: true,
    cancelable: true,
  });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
};

describe('a letter typed with a topic selected', () => {
  it('opens the topic editor with the letter, typed on the map', () => {
    const event = type('a');

    expect(showTextEditor).toHaveBeenCalledWith('a');
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    ['a text box', '<input type="text">', 'input'],
    ['a text area', '<textarea></textarea>', 'textarea'],
    ['an editable element', '<div contenteditable="true"></div>', 'div'],
  ])('stays in %s', (_name, markup, selector) => {
    const panel = document.body.appendChild(document.createElement('div'));
    panel.innerHTML = markup;
    panel.querySelector<HTMLElement>(selector)!.focus();

    const event = type('a');

    expect(showTextEditor).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
