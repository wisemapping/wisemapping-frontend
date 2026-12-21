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
/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DesignerKeyboard } from '@wisemapping/mindplot';
import type Model from '../../../src/classes/model/editor';
import OutlineEditor from '../../../src/components/outline-editor';
import {
  buildDesigner,
  type Harness,
} from '../../../../mindplot/test/unit/commands/designer-harness';

jest.mock('../../../../mindplot/src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));
jest.mock('react-intl', () => ({
  useIntl: () => ({
    formatMessage: ({ defaultMessage }: { defaultMessage?: string }) => defaultMessage ?? '',
  }),
  // The guide's keys come from the shortcut reference, which defines its messages on import.
  defineMessage: <T,>(message: T): T => message,
  FormattedMessage: ({ defaultMessage }: { defaultMessage?: string }) => defaultMessage ?? '',
}));
jest.mock('../../../src/utils/analytics', () => ({ trackEditorInteraction: jest.fn() }));

/**
 * The outline on a real map: every key a row handles goes through the map's commands, so each
 * test checks the map as well as the rows.
 */

const MAP = [
  '<map name="outline" version="tango">',
  '  <topic id="0" central="true" text="Central">',
  '    <topic id="1" text="A" position="200,-50" order="0">',
  '      <topic id="2" text="A1" position="350,-50" order="0"/>',
  '    </topic>',
  '    <topic id="3" text="B" position="200,50" order="2"/>',
  '    <topic id="4" text="L" position="-200,0" order="1"/>',
  '  </topic>',
  '</map>',
].join('\n');

const harnesses: Harness[] = [];
let model: Model & { save: jest.Mock; addPendingEdit: jest.Mock };

const open = async (mode: 'edition-owner' | 'viewonly-private' = 'edition-owner') => {
  const harness = await buildDesigner(MAP, undefined, mode);
  harnesses.push(harness);
  model = {
    getDesigner: () => harness.designer,
    save: jest.fn(() => Promise.resolve()),
    addPendingEdit: jest.fn(() => () => undefined),
  } as unknown as typeof model;
  const view = render(<OutlineEditor model={model} />);
  return { harness, ...view };
};

const rowTexts = () =>
  screen.getAllByRole('treeitem').map((item) => {
    const level = Number(item.getAttribute('aria-level'));
    return `${'  '.repeat(level - 1)}${item.getAttribute('aria-label')}`;
  });

const fieldOf = (text: string): HTMLTextAreaElement => {
  const item = screen
    .getAllByRole('treeitem')
    .find((candidate) => candidate.getAttribute('aria-label') === text);
  if (!item) {
    throw new Error(`No row "${text}" in ${rowTexts().join(' | ')}`);
  }
  return item.querySelector('textarea')!;
};

const press = (text: string, key: string, init: KeyboardEventInit = {}) => {
  const field = fieldOf(text);
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  act(() => {
    fireEvent.keyDown(field, { key, ...init });
  });
};

const parentText = (harness: Harness, id: number) =>
  harness.topic(id).getParent()?.getModel().getText();

afterEach(() => {
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

describe('OutlineEditor on a map', () => {
  it('lists the map, the right side first, and starts on its first row', async () => {
    await open();

    expect(rowTexts()).toEqual(['Central', '  A', '    A1', '  B', '  L']);
    expect(document.activeElement).toBe(fieldOf('Central'));
  });

  it('starts on the topic selected on the map, and shows the map on the last one', async () => {
    const harness = await buildDesigner(MAP);
    harnesses.push(harness);
    harness.designer.goToNode(harness.topic(3));
    const reveal = jest.spyOn(harness.designer, 'revealNode');
    model = {
      getDesigner: () => harness.designer,
      save: jest.fn(() => Promise.resolve()),
      addPendingEdit: jest.fn(() => () => undefined),
    } as unknown as typeof model;
    const { unmount } = render(<OutlineEditor model={model} />);

    expect(document.activeElement).toBe(fieldOf('B'));
    fireEvent.focus(fieldOf('L'));
    unmount();

    expect(reveal).toHaveBeenCalledWith(harness.topic(4), true);
  });

  it('selects the topic of the row typed on the map, for the toolbar to act on', async () => {
    const { harness } = await open();
    const goToNode = jest.spyOn(harness.designer, 'goToNode');

    fireEvent.focus(fieldOf('L'));

    expect(harness.designer.getModel().filterSelectedTopics()).toEqual([harness.topic(4)]);
    goToNode.mockClear();
    fireEvent.focus(fieldOf('L'));
    expect(goToNode).not.toHaveBeenCalled();
  });

  it("pauses the map's keys while shown", async () => {
    const { unmount } = await open();
    expect(DesignerKeyboard.isDisabled()).toBe(true);

    unmount();
    expect(DesignerKeyboard.isDisabled()).toBe(false);
  });

  it('renames a topic when its row is left', async () => {
    const { harness } = await open();
    const field = fieldOf('B');

    fireEvent.change(field, { target: { value: 'B renamed' } });
    act(() => {
      fireEvent.blur(field);
    });

    expect(harness.topic(3).getModel().getText()).toBe('B renamed');
    expect(rowTexts()).toContain('  B renamed');
  });

  it('follows a change made on the map', async () => {
    const { harness } = await open();

    act(() => {
      harness.designer.renameTopic(harness.topic(4), 'L on the map');
    });

    expect(rowTexts()).toContain('  L on the map');
  });

  it('adds a topic after one with Enter, and focuses it', async () => {
    const { harness } = await open();

    press('B', 'Enter');

    expect(rowTexts()).toEqual(['Central', '  A', '    A1', '  B', '  ', '  L']);
    const added = document.activeElement as HTMLTextAreaElement;
    expect(added.tagName).toBe('TEXTAREA');
    expect(added.value).toBe('');
    expect(harness.designer.getModel().getTopics()).toHaveLength(6);
  });

  it('indents with Tab and outdents with Shift+Tab', async () => {
    const { harness } = await open();

    press('B', 'Tab');
    expect(parentText(harness, 3)).toBe('A');
    expect(rowTexts()).toEqual(['Central', '  A', '    A1', '    B', '  L']);
    expect(document.activeElement).toBe(fieldOf('B'));

    press('B', 'Tab', { shiftKey: true });
    expect(parentText(harness, 3)).toBe('Central');
    expect(rowTexts()).toEqual(['Central', '  A', '    A1', '  B', '  L']);
  });

  it('moves a topic up with Ctrl+Up', async () => {
    await open();

    press('B', 'ArrowUp', { ctrlKey: true });

    expect(rowTexts()).toEqual(['Central', '  B', '  A', '    A1', '  L']);
  });

  it('collapses and expands a branch on the map', async () => {
    const { harness } = await open();

    press('A', 'ArrowUp', { ctrlKey: true, shiftKey: true });
    expect(harness.topic(1).areChildrenShrunken()).toBe(true);
    expect(rowTexts()).toEqual(['Central', '  A', '  B', '  L']);

    press('A', 'ArrowDown', { ctrlKey: true, shiftKey: true });
    expect(harness.topic(1).areChildrenShrunken()).toBe(false);
    expect(rowTexts()).toContain('    A1');
  });

  it('removes an empty topic with Backspace and goes to the row above', async () => {
    const { harness } = await open();
    press('B', 'Enter');
    const added = document.activeElement as HTMLTextAreaElement;

    act(() => {
      fireEvent.keyDown(added, { key: 'Backspace' });
    });

    expect(harness.designer.getModel().getTopics()).toHaveLength(5);
    expect(document.activeElement).toBe(fieldOf('B'));
  });

  it('goes to the next and previous rows with the arrows', async () => {
    await open();

    press('A', 'ArrowDown');
    expect(document.activeElement).toBe(fieldOf('A1'));
    press('A1', 'ArrowUp');
    expect(document.activeElement).toBe(fieldOf('A'));
  });

  it('undoes and redoes with the map', async () => {
    const { harness } = await open();
    press('B', 'Tab');

    press('B', 'z', { ctrlKey: true });
    expect(parentText(harness, 3)).toBe('Central');

    press('B', 'y', { ctrlKey: true });
    expect(parentText(harness, 3)).toBe('A');
  });

  it('saves with Ctrl+S, the text typed first', async () => {
    const { harness } = await open();
    fireEvent.change(fieldOf('B'), { target: { value: 'B typed' } });

    press('B', 's', { ctrlKey: true });

    expect(harness.topic(3).getModel().getText()).toBe('B typed');
    expect(model.save).toHaveBeenCalledWith(true);
  });

  it('hands the editor the text typed, for a save before the row is left', async () => {
    const { harness } = await open();

    fireEvent.change(fieldOf('B'), { target: { value: 'B typed' } });
    const commit = model.addPendingEdit.mock.calls.at(-1)![0] as () => void;
    act(() => commit());

    expect(harness.topic(3).getModel().getText()).toBe('B typed');
  });

  it('pastes an indented list as topics, in place of an empty topic', async () => {
    const { harness } = await open();
    press('B', 'Enter');
    const added = document.activeElement as HTMLTextAreaElement;

    act(() => {
      fireEvent.paste(added, {
        clipboardData: { getData: () => 'Pasted\n  Pasted child\nPasted 2' },
      });
    });

    expect(rowTexts()).toEqual([
      'Central',
      '  A',
      '    A1',
      '  B',
      '  Pasted',
      '    Pasted child',
      '  Pasted 2',
      '  L',
    ]);
    expect(harness.designer.getModel().getTopics()).toHaveLength(8);
    expect(document.activeElement).toBe(fieldOf('Pasted 2'));
  });

  it('leaves a paste of one line to the text', async () => {
    const { harness } = await open();

    act(() => {
      fireEvent.paste(fieldOf('B'), { clipboardData: { getData: () => 'one line' } });
    });

    expect(harness.designer.getModel().getTopics()).toHaveLength(5);
  });
});

describe('OutlineEditor on a read-only map', () => {
  it('opens and closes branches for itself, and changes nothing on the map', async () => {
    const { harness } = await open('viewonly-private');
    const before = harness.save();

    press('A', 'ArrowUp', { ctrlKey: true, shiftKey: true });
    expect(rowTexts()).toEqual(['Central', '  A', '  B', '  L']);
    press('A', 'ArrowDown', { ctrlKey: true, shiftKey: true });
    expect(rowTexts()).toContain('    A1');
    press('B', 'Tab');
    press('B', 'Enter');

    expect(harness.save()).toBe(before);
    expect(fieldOf('B').readOnly).toBe(true);
  });

  it('opens a note to read it, sanitized, with no editor', async () => {
    const { harness } = await open('viewonly-private');
    act(() => {
      harness.topic(3).setNoteValue('<p>Read me</p><script>alert(1)</script>');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Open the note' }));

    const note = screen.getByTestId('outline-note');
    expect(note.textContent).toBe('Read me');
    expect(note.querySelector('script')).toBeNull();
    expect(document.querySelector('[contenteditable="true"]')).toBeNull();
  });
});

describe('OutlineEditor on the try page', () => {
  it('opens with a guide to its keys, which closes back to the rows', async () => {
    const harness = await buildDesigner(MAP);
    harnesses.push(harness);
    model = {
      getDesigner: () => harness.designer,
      save: jest.fn(() => Promise.resolve()),
      addPendingEdit: jest.fn(() => () => undefined),
    } as unknown as typeof model;
    render(<OutlineEditor model={model} showHelp />);

    const guide = screen.getByRole('region', { name: 'How to use the outline' });
    expect(guide.textContent).toContain('Indent / outdent the topic');
    expect(guide.textContent).toContain('Switch between the mind map and the outline');
    const typing = document.activeElement;
    expect(typing).toBeInstanceOf(HTMLTextAreaElement);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('region', { name: 'How to use the outline' })).toBeNull();
    expect(document.activeElement).toBe(typing);
  });

  it('has no guide elsewhere', async () => {
    await open();
    expect(screen.queryByRole('region', { name: 'How to use the outline' })).toBeNull();
  });
});
