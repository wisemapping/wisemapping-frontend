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

jest.mock('@wisemapping/mindplot', () => ({
  isMacPlatform: () => false,
  longDueDate: (due: string, locale: string) => `${due} in ${locale}`,
  shortDueDate: (due: string) => due.slice(5),
}));
jest.mock('react-intl', () => ({
  useIntl: () => ({
    locale: 'en',
    formatMessage: (
      { defaultMessage }: { defaultMessage?: string },
      values: Record<string, unknown> = {},
    ) => (defaultMessage ?? '').replace(/\{(\w+)\}/g, (_match, key: string) => String(values[key])),
  }),
  FormattedMessage: ({ defaultMessage }: { defaultMessage?: string }) => defaultMessage ?? '',
}));

import OutlineRowView, {
  OutlineActions,
  TYPING_PAUSE_MS,
} from '../../../src/components/outline-editor/row';
import type { OutlineRow } from '../../../src/components/outline-editor/outline-rows';

const ROW: OutlineRow = {
  id: 7,
  text: 'Online',
  level: 3,
  isRoot: false,
  hasChildren: false,
  collapsed: false,
  bold: false,
  italic: false,
  iconUrls: [],
  emojis: [],
  linksToMap: false,
  hasNote: false,
  hasImage: false,
  hasFeatures: false,
};

const actions = (): jest.Mocked<OutlineActions> => ({
  rename: jest.fn(),
  addSibling: jest.fn(),
  move: jest.fn(),
  setCollapsed: jest.fn(),
  removeEmpty: jest.fn(),
  focusNext: jest.fn(),
  undo: jest.fn(),
  paste: jest.fn().mockReturnValue(true),
  typing: jest.fn().mockReturnValue(jest.fn()),
  isTaken: jest.fn().mockReturnValue(false),
  write: jest.fn().mockReturnValue(jest.fn()),
  focused: jest.fn(),
  openNote: jest.fn(),
  registerNoteButton: jest.fn(),
  register: jest.fn(),
});

const show = (row: Partial<OutlineRow> = {}, readOnly = false) => {
  const spy = actions();
  const view = render(
    <OutlineRowView row={{ ...ROW, ...row }} readOnly={readOnly} actions={spy} />,
  );
  const field = screen.getByRole('textbox', { name: 'Topic text' }) as HTMLTextAreaElement;
  return { spy, field, unmount: view.unmount };
};

/** Presses `key` in the field with the caret at `caret` (its end by default). */
const press = (
  field: HTMLTextAreaElement,
  key: string,
  init: KeyboardEventInit = {},
  caret?: number,
) => {
  const at = caret ?? field.value.length;
  field.setSelectionRange(at, at);
  return fireEvent.keyDown(field, { key, ...init });
};

describe('the key hints of a row', () => {
  const hints = () => screen.queryByTestId('outline-key-hints');

  it('show while the row is typed', () => {
    const { field } = show();
    expect(hints()).toBeNull();
    fireEvent.focus(field);
    expect(hints()).not.toBeNull();
    fireEvent.blur(field);
    expect(hints()).toBeNull();
  });

  it.each([
    [2, false],
    [3, true],
    [5, true],
  ])('offer to outdent a topic of level %i: %s', (level, offered) => {
    const { field } = show({ level });
    fireEvent.focus(field);
    expect(hints()?.textContent?.includes('outdent')).toBe(offered);
  });

  it.each([
    ['the central topic', { isRoot: true, level: 1 }, false],
    ['a topic with children', { hasChildren: true }, false],
    ['a read-only map', {}, true],
  ] as const)('do not show on %s', (_name, row, readOnly) => {
    const { field } = show(row, readOnly);
    fireEvent.focus(field);
    expect(hints()).toBeNull();
  });
});

describe('the note of a row', () => {
  it('opens from its button, or a new one is added', () => {
    const { spy, unmount } = show({ hasNote: true });
    fireEvent.click(screen.getByRole('button', { name: 'Open the note' }));
    expect(spy.openNote).toHaveBeenCalledWith(7);
    unmount();

    const other = show();
    fireEvent.click(screen.getByRole('button', { name: 'Add Note' }));
    expect(other.spy.openNote).toHaveBeenCalledWith(7);
  });

  it('opens with Ctrl+K, the text typed first', () => {
    const { spy, field } = show();
    fireEvent.change(field, { target: { value: 'Typed' } });
    expect(press(field, 'k', { ctrlKey: true })).toBe(false);
    expect(spy.rename).toHaveBeenCalledWith(7, 'Typed');
    expect(spy.openNote).toHaveBeenCalledWith(7);
  });

  it('can be read on a read-only map, but not added', () => {
    const { spy, field, unmount } = show({}, true);
    expect(screen.queryByRole('button', { name: 'Add Note' })).toBeNull();
    press(field, 'k', { ctrlKey: true });
    expect(spy.openNote).not.toHaveBeenCalled();
    unmount();

    show({ hasNote: true }, true);
    expect(screen.queryByRole('button', { name: 'Open the note' })).not.toBeNull();
  });
});

describe('an outline row, edited', () => {
  it('adds a topic after it with Enter, before it with Enter at the start', () => {
    const { spy, field } = show();

    press(field, 'Enter');
    expect(spy.addSibling).toHaveBeenLastCalledWith(7, false);

    press(field, 'Enter', {}, 0);
    expect(spy.addSibling).toHaveBeenLastCalledWith(7, true);
  });

  it('leaves Shift+Enter to the text, a line break', () => {
    const { spy, field } = show();
    expect(press(field, 'Enter', { shiftKey: true })).toBe(true);
    expect(spy.addSibling).not.toHaveBeenCalled();
  });

  it('changes the level with Tab and Shift+Tab, keeping the caret', () => {
    const { spy, field } = show();

    expect(press(field, 'Tab', {}, 3)).toBe(false);
    expect(spy.move).toHaveBeenLastCalledWith(7, 'indent', 3);
    press(field, 'Tab', { shiftKey: true }, 3);
    expect(spy.move).toHaveBeenLastCalledWith(7, 'outdent', 3);
  });

  it('moves with Ctrl+Up and Down, and with Alt+Shift+Up and Down', () => {
    const { spy, field } = show();

    press(field, 'ArrowUp', { ctrlKey: true });
    expect(spy.move).toHaveBeenLastCalledWith(7, 'up', 6);
    press(field, 'ArrowDown', { altKey: true, shiftKey: true });
    expect(spy.move).toHaveBeenLastCalledWith(7, 'down', 6);
  });

  it('collapses with Ctrl+Shift+Up and expands with Ctrl+Shift+Down', () => {
    const { spy, field } = show({ hasChildren: true });

    press(field, 'ArrowUp', { ctrlKey: true, shiftKey: true });
    expect(spy.setCollapsed).toHaveBeenLastCalledWith(7, true);
    press(field, 'ArrowDown', { ctrlKey: true, shiftKey: true });
    expect(spy.setCollapsed).toHaveBeenLastCalledWith(7, false);
    expect(spy.move).not.toHaveBeenCalled();
  });

  it('collapses and expands from its arrow', () => {
    const { spy } = show({ hasChildren: true });

    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }));
    expect(spy.setCollapsed).toHaveBeenLastCalledWith(7, true);
  });

  it('goes to the next and previous rows with the arrows, from the first and last line', () => {
    const { spy, field } = show({ text: 'two\nlines' });

    press(field, 'ArrowDown', {}, 0);
    expect(spy.focusNext).not.toHaveBeenCalled();
    press(field, 'ArrowDown');
    expect(spy.focusNext).toHaveBeenLastCalledWith(7, 1);
    press(field, 'ArrowUp', {}, 1);
    expect(spy.focusNext).toHaveBeenLastCalledWith(7, -1);
  });

  it('is removed by Backspace when empty and childless, never the central topic', () => {
    const empty = show({ text: '' });
    press(empty.field, 'Backspace');
    expect(empty.spy.removeEmpty).toHaveBeenCalledWith(7);
  });

  it.each([
    ['with text', { text: 'Online' }],
    ['with children', { text: '', hasChildren: true }],
    ['the central topic', { text: '', isRoot: true, level: 1 }],
    ['with an icon, a link, a note or an image', { text: '', hasFeatures: true }],
  ])('is not removed by Backspace %s', (_name, row) => {
    const { spy, field } = show(row);
    press(field, 'Backspace');
    expect(spy.removeEmpty).not.toHaveBeenCalled();
  });

  it('renames the topic when left, only if the text changed', () => {
    const { spy, field } = show();

    fireEvent.blur(field);
    expect(spy.rename).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: 'Online now' } });
    expect(field.value).toBe('Online now');
    fireEvent.blur(field);
    expect(spy.rename).toHaveBeenCalledWith(7, 'Online now');
  });

  it('shows the image of a topic: its emoji, or a mark for a picture', () => {
    show({ text: '', imageEmoji: '🚀', hasFeatures: true });
    expect(screen.getByText('🚀')).toBeTruthy();
    expect(screen.queryByLabelText('Has an image')).toBeNull();
  });

  const task = {
    iconUrl: '/icons/task_25.svg',
    percentage: '33%',
    priority: undefined,
    dueDate: undefined,
    overdue: false,
    done: false,
  };

  it('shows the progress of a task, with its percentage as text', () => {
    const { field } = show({ text: 'Plan', task });
    expect(screen.getByRole('img', { name: '33%' }).getAttribute('src')).toBe('/icons/task_25.svg');
    expect(screen.queryByTitle(/Priority|Due/)).toBeNull();
    expect(getComputedStyle(field).textDecoration).not.toContain('line-through');
  });

  it('shows its priority and the day it is due', () => {
    show({ text: 'Plan', task: { ...task, priority: 2, dueDate: '2026-12-28' } });
    expect(screen.getByTitle('Priority 2').textContent).toBe('2');
    expect(screen.getByTitle('Due: 2026-12-28 in en').textContent).toBe('12-28');
  });

  it('tells a task that is overdue', () => {
    show({ text: 'Plan', task: { ...task, dueDate: '2026-12-01', overdue: true } });
    expect(screen.getByTitle('Overdue: 2026-12-01 in en')).toBeTruthy();
  });

  it('strikes a finished topic through', () => {
    const { field } = show({ text: 'Plan', task: { ...task, done: true } });
    expect(getComputedStyle(field).textDecoration).toContain('line-through');
  });

  it('marks a topic with a picture', () => {
    show({ text: '', hasImage: true, hasFeatures: true });
    expect(screen.getByLabelText('Has an image')).toBeTruthy();
  });

  describe('while typing', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('renames the topic once typing pauses, so the map and its autosave have it', () => {
      const { spy, field } = show();

      fireEvent.change(field, { target: { value: 'Online n' } });
      act(() => jest.advanceTimersByTime(TYPING_PAUSE_MS - 1));
      fireEvent.change(field, { target: { value: 'Online now' } });
      act(() => jest.advanceTimersByTime(TYPING_PAUSE_MS - 1));
      expect(spy.rename).not.toHaveBeenCalled();

      act(() => jest.advanceTimersByTime(1));
      expect(spy.rename).toHaveBeenCalledTimes(1);
      expect(spy.rename).toHaveBeenCalledWith(7, 'Online now');
    });

    it('hands the editor the text typed, which it puts on the map before a save', () => {
      const { spy, field } = show();
      expect(spy.typing).not.toHaveBeenCalled();

      fireEvent.change(field, { target: { value: 'Online now' } });
      expect(spy.typing).toHaveBeenCalledTimes(1);
      const commit = spy.typing.mock.calls[0]![0];
      const stopTyping = spy.typing.mock.results[0]!.value as jest.Mock;
      act(() => commit());

      expect(spy.rename).toHaveBeenCalledWith(7, 'Online now');
      expect(stopTyping).toHaveBeenCalled();
    });

    it('renames the topic when the outline closes', () => {
      const { spy, field, unmount } = show();

      fireEvent.change(field, { target: { value: 'Online now' } });
      unmount();

      expect(spy.rename).toHaveBeenCalledWith(7, 'Online now');
    });

    it('renames nothing when nothing was typed', () => {
      const { spy, unmount } = show();

      act(() => jest.advanceTimersByTime(TYPING_PAUSE_MS * 2));
      unmount();

      expect(spy.typing).not.toHaveBeenCalled();

      expect(spy.rename).not.toHaveBeenCalled();
    });
  });

  it('saves the text typed before a key that changes the outline', () => {
    const { spy, field } = show();

    fireEvent.change(field, { target: { value: 'Online now' } });
    press(field, 'Enter');

    expect(spy.rename).toHaveBeenCalledWith(7, 'Online now');
    expect(spy.rename.mock.invocationCallOrder[0]).toBeLessThan(
      spy.addSibling.mock.invocationCallOrder[0]!,
    );
  });

  it('drops the text typed with Escape', () => {
    const { spy, field } = show();

    fireEvent.change(field, { target: { value: 'Typo' } });
    press(field, 'Escape');
    expect(field.value).toBe('Online');
    fireEvent.blur(field);
    expect(spy.rename).not.toHaveBeenCalled();
  });

  it('undoes, redoes and keeps the text with Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y and Ctrl+S', () => {
    const { spy, field } = show();

    press(field, 'z', { ctrlKey: true });
    expect(spy.undo).toHaveBeenLastCalledWith(7, false);
    press(field, 'Z', { ctrlKey: true, shiftKey: true });
    expect(spy.undo).toHaveBeenLastCalledWith(7, true);
    press(field, 'y', { ctrlKey: true });
    expect(spy.undo).toHaveBeenLastCalledWith(7, true);
    expect(press(field, 's', { ctrlKey: true })).toBe(false);
    expect(spy.rename).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'Kept' } });
    press(field, 's', { ctrlKey: true });
    expect(spy.rename).toHaveBeenCalledWith(7, 'Kept');
  });

  it('keeps the topic for the user while they type in it, and leaves it to who was first', () => {
    const { spy, field } = show();
    const end = jest.fn();
    spy.write.mockReturnValue(end);
    ['On', 'O'].forEach((value) => fireEvent.change(field, { target: { value } }));
    expect(spy.write).toHaveBeenCalledTimes(1);
    expect(spy.write).toHaveBeenCalledWith(7, expect.anything());
    fireEvent.blur(field);
    expect(end).toHaveBeenCalledTimes(1);

    fireEvent.change(field, { target: { value: 'Late' } });
    act(() => spy.write.mock.lastCall?.[1].cancel());
    expect(field.value).toBe('Online');

    spy.isTaken.mockReturnValue(true);
    fireEvent.change(field, { target: { value: 'Not mine' } });
    expect(field.value).toBe('Online');
  });

  it('pastes several lines as topics, and one line as text', () => {
    const { spy, field } = show();

    const single = fireEvent.paste(field, { clipboardData: { getData: () => 'one line' } });
    expect(single).toBe(true);
    expect(spy.paste).not.toHaveBeenCalled();

    const several = fireEvent.paste(field, { clipboardData: { getData: () => 'a\n  b' } });
    expect(several).toBe(false);
    expect(spy.paste).toHaveBeenCalledWith(7, 'a\n  b');
  });

  it('is the heading for the central topic, with no bullet or arrow', () => {
    show({ isRoot: true, level: 1, hasChildren: true });

    const item = screen.getByRole('treeitem');
    expect(item.getAttribute('aria-level')).toBe('1');
    expect(item.getAttribute('aria-expanded')).toBeNull();
    expect(screen.queryByRole('button', { name: /Collapse|Expand/ })).toBeNull();
  });
});

describe('an outline row of a read-only map', () => {
  it('changes nothing, and still moves between rows and opens branches', () => {
    const { spy, field } = show({ hasChildren: true }, true);

    expect(field.readOnly).toBe(true);
    press(field, 'Enter');
    press(field, 'Tab');
    press(field, 'ArrowUp', { ctrlKey: true });
    press(field, 'Backspace');
    fireEvent.paste(field, { clipboardData: { getData: () => 'a\nb' } });
    expect(spy.addSibling).not.toHaveBeenCalled();
    expect(spy.move).not.toHaveBeenCalled();
    expect(spy.paste).not.toHaveBeenCalled();

    press(field, 'ArrowDown');
    expect(spy.focusNext).toHaveBeenCalledWith(7, 1);
    press(field, 'ArrowUp', { ctrlKey: true, shiftKey: true });
    expect(spy.setCollapsed).toHaveBeenCalledWith(7, true);
  });
});
