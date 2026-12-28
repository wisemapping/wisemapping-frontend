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
import type { ReactElement } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import type { MindplotWebComponent } from '@wisemapping/mindplot';
import Editor from '../../../src/classes/model/editor';
import type NodeProperty from '../../../src/classes/model/node-property';
import RichTextNoteEditor from '../../../src/components/action-widget/pane/rich-text-note-editor';
import TopicLinkEditor from '../../../src/components/action-widget/pane/topic-link-editor';
import { ToolbarSubmenu } from '../../../src/components/toolbar';
import { DraftsContext } from '../../../src/contexts/DraftsContext';
import { renderPane } from './helpers';

/** A property of a topic, that keeps what is put on it. */
const propertyOf = (value: string | undefined) => {
  let current = value;
  const setValue = jest.fn((next: string | undefined) => {
    current = next;
  });
  return { getValue: () => current, setValue } as NodeProperty<string | undefined> & {
    setValue: typeof setValue;
  };
};

const createEditor = () => new Editor({ isLoaded: () => false } as unknown as MindplotWebComponent);

const show = (editor: Editor, panel: ReactElement) =>
  renderPane(<DraftsContext value={editor}>{panel}</DraftsContext>);

/** The panel as the toolbar shows it. */
const showInMenu = (editor: Editor, panel: ReactElement) => {
  const onOpenChange = jest.fn();
  show(
    editor,
    <ToolbarSubmenu
      configuration={{
        icon: <span />,
        options: [{ render: () => panel }],
        visible: true,
        open: true,
        onOpenChange,
      }}
    />,
  );
  return onOpenChange;
};

const area = (): HTMLElement => document.querySelector<HTMLElement>('[contenteditable]')!;

const write = (html: string) => {
  area().innerHTML = html;
  fireEvent.input(area());
};

const clickOutside = () => fireEvent.click(document.querySelector('.MuiBackdrop-root')!);

const closeButton = () => screen.getByTestId('CloseIcon').closest('button')!;

describe('a note being written', () => {
  it('is kept by a click outside, only if it changed', () => {
    const note = propertyOf('before');
    showInMenu(createEditor(), <RichTextNoteEditor closeModal={jest.fn()} noteModel={note} />);
    fireEvent.blur(area());
    clickOutside();
    expect(note.setValue).not.toHaveBeenCalled();
    write('after');
    clickOutside();
    expect(note.setValue.mock.calls).toEqual([['after']]);
  });

  it('is discarded by Escape', () => {
    const note = propertyOf('before');
    const closeModal = jest.fn();
    const editor = createEditor();
    show(editor, <RichTextNoteEditor closeModal={closeModal} noteModel={note} />);
    write('after');
    fireEvent.keyDown(area(), { key: 'Escape', isComposing: true });
    expect(closeModal).not.toHaveBeenCalled();
    fireEvent.keyDown(area(), { key: 'Escape' });
    expect(closeModal).toHaveBeenCalledTimes(1);
    editor.acceptDrafts();
    expect(note.setValue).not.toHaveBeenCalled();
  });

  it('is taken off the map when it is discarded after the page was hidden', () => {
    const note = propertyOf('before');
    const editor = createEditor();
    show(editor, <RichTextNoteEditor closeModal={jest.fn()} noteModel={note} />);
    write('half');
    editor.acceptDrafts();
    expect(note.getValue()).toBe('half');
    expect(area().innerHTML).toBe('half');
    fireEvent.click(closeButton());
    expect(note.getValue()).toBe('before');
  });

  it('is forgotten once its panel is gone', () => {
    const note = propertyOf('before');
    const editor = createEditor();
    const { unmount } = show(
      editor,
      <RichTextNoteEditor closeModal={jest.fn()} noteModel={note} />,
    );
    write('after');
    unmount();
    editor.acceptDrafts();
    expect(note.setValue).not.toHaveBeenCalled();
  });
});

describe('a link being written', () => {
  const type = (value: string) =>
    fireEvent.change(screen.getByRole('textbox'), { target: { value } });

  it('is kept by a click outside, if it is one', () => {
    const link = propertyOf(undefined);
    showInMenu(createEditor(), <TopicLinkEditor closeModal={jest.fn()} urlModel={link} />);
    type('not a link');
    clickOutside();
    expect(link.setValue).not.toHaveBeenCalled();
    type('https://example.com');
    clickOutside();
    expect(link.setValue.mock.calls).toEqual([['https://example.com']]);
  });

  it('is discarded by its close button, and by Escape', () => {
    const link = propertyOf('https://example.com/before');
    const editor = createEditor();
    const onOpenChange = showInMenu(
      editor,
      <TopicLinkEditor closeModal={jest.fn()} urlModel={link} />,
    );
    type('https://example.com/after');
    fireEvent.click(closeButton());
    editor.acceptDrafts();
    type('https://example.com/other');
    fireEvent.keyDown(document.querySelector('.MuiPopover-root')!, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    editor.acceptDrafts();
    expect(link.setValue).not.toHaveBeenCalled();
  });
});
