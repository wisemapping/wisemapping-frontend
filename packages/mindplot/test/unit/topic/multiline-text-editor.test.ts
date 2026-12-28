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

import type { CommandDispatcher } from '../../../src/components/ActionDispatcher';
import ActionDispatcher from '../../../src/components/ActionDispatcher';
import MultitTextEditor from '../../../src/components/MultilineTextEditor';
import type Topic from '../../../src/components/Topic';
import type Designer from '../../../src/components/Designer';
import LayoutEventBus from '../../../src/components/layout/LayoutEventBus';
import { buildTopics, stubSvgMeasurement } from './Helper';

let changeTextToTopic: jest.Mock;
// The canvas container of the designer: the editor is placed next to it.
let mindmapComp: HTMLElement;
let designer: Designer;
let textEditor: MultitTextEditor;

const editor = () => textEditor;

/** A central topic and a child, of a designer with no canvas but its container. */
const buildDesignerTopics = () => buildTopics({ designer });

const textarea = (): HTMLTextAreaElement =>
  document.querySelector('#textContainer textarea') as HTMLTextAreaElement;

const keydown = (init: KeyboardEventInit & { keyCode?: number }) => {
  textarea().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));
};

const openEditor = (topic: Topic, text?: string) => {
  editor().show(topic, text);
};

let topics: Topic[] = [];

beforeAll(() => {
  stubSvgMeasurement();
});

beforeEach(() => {
  const wrapper = document.createElement('div');
  mindmapComp = document.createElement('div');
  wrapper.appendChild(mindmapComp);
  document.body.appendChild(wrapper);
  textEditor = new MultitTextEditor();
  const layoutEventBus = new LayoutEventBus();
  designer = {
    getContainer: () => mindmapComp,
    fireEvent: () => undefined,
    getActionDispatcher: () => ActionDispatcher.getInstance(),
    getLayoutEventBus: () => layoutEventBus,
  } as unknown as Designer;

  changeTextToTopic = jest.fn();
  ActionDispatcher.setInstance({
    changeTextToTopic,
    getCommandContext: () => ({
      designer: { getModel: () => ({ getTopics: () => topics }) },
    }),
  } as unknown as CommandDispatcher);
});

afterEach(() => {
  editor().close(false);
  document.body.innerHTML = '';
});

describe('MultilineTextEditor Escape', () => {
  it('leaves an empty topic empty instead of saving the placeholder', () => {
    const { central } = buildDesignerTopics();
    topics = [central];
    expect(central.getModel().getText()).toBeFalsy();
    const placeholder = central.getText();
    expect(placeholder).not.toBe('');

    openEditor(central, 'x');
    keydown({ code: 'Escape', key: 'Escape' });

    expect(editor().isActive()).toBe(false);
    expect(central.getModel().getText()).toBeFalsy();
    // The placeholder is still what the topic shows.
    expect(central.getText()).toBe(placeholder);
    expect(central.getOrBuildTextShape().getText()).toBe(placeholder);
  });

  it('restores the previous text of a topic that has one', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child, 'x');
    expect(child.getModel().getText()).toBe('x');
    keydown({ code: 'Escape', key: 'Escape' });

    expect(child.getModel().getText()).toBe('Child');
    expect(changeTextToTopic).not.toHaveBeenCalled();
  });
});

describe('MultilineTextEditor IME composition', () => {
  it('does not commit on Enter while composing', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child);
    keydown({ code: 'Enter', key: 'Enter', isComposing: true });

    expect(editor().isActive()).toBe(true);
    expect(changeTextToTopic).not.toHaveBeenCalled();
  });

  it('does not commit on Enter reported with the IME key code', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child);
    keydown({ code: 'Enter', key: 'Process', keyCode: 229 });

    expect(editor().isActive()).toBe(true);
    expect(changeTextToTopic).not.toHaveBeenCalled();
  });

  it('commits on a plain Enter', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child);
    textarea().value = 'New text';
    keydown({ code: 'Enter', key: 'Enter' });

    expect(editor().isActive()).toBe(false);
    expect(changeTextToTopic).toHaveBeenCalledWith([child.getId()], 'New text');
  });

  it('keeps the Enter that commits from adding a new line to the topic', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child);
    const textareaElem = textarea();
    textareaElem.value = 'New text';
    const enter = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      code: 'Enter',
      key: 'Enter',
    });
    textareaElem.dispatchEvent(enter);

    // Browsers insert the new line as the default action of the keydown ...
    expect(enter.defaultPrevented).toBe(true);

    // ... and an input event that still arrives after closing must not touch the topic.
    textareaElem.value = 'New text\n';
    textareaElem.dispatchEvent(new Event('input', { bubbles: true }));
    expect(child.getModel().getText()).not.toBe('New text\n');
  });
});

describe('MultilineTextEditor input', () => {
  it('updates the topic and the editor size on paste or delete', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child);
    textarea().value = 'A much longer pasted text';
    textarea().dispatchEvent(new Event('input', { bubbles: true }));

    expect(child.getModel().getText()).toBe('A much longer pasted text');
    expect(textarea().getAttribute('cols')).toBe(String('A much longer pasted text'.length));

    textarea().value = 'A';
    textarea().dispatchEvent(new Event('input', { bubbles: true }));

    expect(child.getModel().getText()).toBe('A');
    expect(textarea().getAttribute('cols')).toBe('1');
  });
});

// BL5-76 (W-NATIVEPOS): the editor is absolutely positioned inside its offset parent (the map
// component's wrapper), but was placed with the text's document coordinates, so it was off by the
// wrapper's offset whenever the wrapper was not at the page origin.
describe('MultilineTextEditor position', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is placed over the text, relative to its offset parent', () => {
    const { child } = buildDesignerTopics();
    topics = [child];
    const wrapper = mindmapComp.parentElement!;
    wrapper.style.position = 'relative';
    jest
      .spyOn(HTMLElement.prototype, 'offsetParent', 'get')
      .mockImplementation(function offsetParent(this: HTMLElement) {
        return this.parentElement;
      });
    wrapper.getBoundingClientRect = () => ({ top: 100, left: 20, width: 800 }) as DOMRect;
    const textNode = child.getOrBuildTextShape().getNode();
    textNode.getClientRects = () => [{}] as unknown as DOMRectList;
    textNode.getBoundingClientRect = () => ({ top: 130, left: 60 }) as DOMRect;

    openEditor(child);

    const container = textarea().parentElement as HTMLElement;
    expect(container.style.position).toBe('absolute');
    expect(container.style.top).toBe('30px');
    expect(container.style.left).toBe('40px');
  });
});

// BL5-248: show() focused the textarea a second time right after positionCursor had focused it
// and placed the selection; and a font style without a size was written as "undefinedpx".
describe('MultilineTextEditor show', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('focuses the textarea once, with the text selected', () => {
    const { child } = buildDesignerTopics();
    topics = [child];
    const focus = jest.spyOn(HTMLTextAreaElement.prototype, 'focus');

    openEditor(child);

    // Before: 2, the second one a no-op on the element already focused.
    expect(focus).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(textarea());
    expect([textarea().selectionStart, textarea().selectionEnd]).toEqual([
      0,
      textarea().value.length,
    ]);
  });

  it('puts the cursor at the end of a text that overwrites the topic one', () => {
    const { child } = buildDesignerTopics();
    topics = [child];

    openEditor(child, 'x');

    expect(document.activeElement).toBe(textarea());
    expect([textarea().selectionStart, textarea().selectionEnd]).toEqual([1, 1]);
  });

  it('writes the font size of the text, in pixels', () => {
    const { child } = buildDesignerTopics();
    topics = [child];
    jest.spyOn(child.getOrBuildTextShape(), 'getHtmlFontSize').mockReturnValue('13.3');

    openEditor(child);

    expect(textarea().style.getPropertyValue('font-size')).toBe('13.3px');
  });

  it('writes no font size when the text has none, rather than "undefinedpx"', () => {
    const { child } = buildDesignerTopics();
    topics = [child];
    jest
      .spyOn(child.getOrBuildTextShape(), 'getHtmlFontSize')
      .mockReturnValue(undefined as unknown as string);
    const setProperty = jest.spyOn(CSSStyleDeclaration.prototype, 'setProperty');

    openEditor(child);

    const fontSizes = setProperty.mock.calls
      .filter(([property]) => property === 'font-size')
      .map(([, value]) => value);
    expect(fontSizes.length).toBeGreaterThan(0);
    expect(fontSizes).not.toContain('undefinedpx');
    expect(textarea().style.getPropertyValue('font-size')).toBe('');
  });
});
