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
import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { IntlProvider } from 'react-intl';
import type { ReactElement } from 'react';
import type { Designer } from '@wisemapping/mindplot';
import CursorLayer from '../../../src/components/collaboration/CursorLayer';
import Participants from '../../../src/components/collaboration/Participants';
import RoomNotice from '../../../src/components/collaboration/RoomNotice';
import { RemoteCursors } from '../../../src/components/collaboration/RemoteCursors';
import { initialsOf } from '../../../src/components/collaboration/initials';
import { createEditorTheme } from '../../../src/theme';
import { collaborationOf, person } from './fixtures';

jest.mock('@wisemapping/mindplot', () => ({}));

const wrap = (element: ReactElement) => (
  <ThemeProvider theme={createEditorTheme('light')}>
    <IntlProvider locale="en">{element}</IntlProvider>
  </ThemeProvider>
);

describe('initialsOf', () => {
  it.each([
    ['Ana Diaz', 'AD'],
    ['ana maria diaz', 'AD'],
    ['Bruno', 'B'],
    ['', '?'],
  ])('%s: %s', (name, initials) => expect(initialsOf(name)).toBe(initials));
});

describe('Participants', () => {
  const show = (names: string[], cursors = new RemoteCursors(), onLocate = jest.fn()) => {
    const people = names.map((name, i) => person(name, { color: i, editing: name === 'Ana' }));
    return {
      onLocate,
      element: wrap(
        <Participants
          collaboration={collaborationOf({ people, me: 'bruno' })}
          cursors={cursors}
          onLocate={onLocate}
        />,
      ),
    };
  };

  it('shows nothing to somebody alone on the map', () => {
    render(show(['Bruno']).element);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('shows the editor first, with a pencil, and the user last', () => {
    render(show(['Bruno', 'Carla', 'Ana']).element);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Ana, Editing',
      'Carla, Viewing',
      'Bruno (you), Viewing',
    ]);
    expect(
      within(screen.getByRole('button', { name: 'Ana, Editing' })).getByTestId(
        'collaboration-editing',
      ),
    ).toBeInTheDocument();
  });

  it('counts those who do not fit, and lists everybody', () => {
    render(show(['Ana', 'Bruno', 'Carla', 'Dan', 'Eve', 'Flo']).element);
    fireEvent.click(screen.getByRole('button', { name: 'Show everybody' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(6);
  });

  it('announces who joins, to a screen reader too', () => {
    const { rerender } = render(show(['Ana', 'Bruno']).element);
    rerender(show(['Ana', 'Bruno', 'Carla']).element);
    expect(screen.getByRole('status')).toHaveTextContent('Carla joined');
    expect(screen.getByTestId('collaboration-announcement')).toHaveTextContent('Carla joined');
  });

  it('announces together several people, and those who left once they do not come back', () => {
    jest.useFakeTimers();
    const { rerender } = render(show(['Ana', 'Bruno']).element);
    rerender(show(['Ana', 'Bruno', 'Carla', 'Dan']).element);
    expect(screen.getByRole('status')).toHaveTextContent('2 people joined');
    act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    rerender(show(['Ana', 'Bruno', 'Carla']).element);
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByRole('status')).toHaveTextContent('Dan left');
    act(() => jest.advanceTimersByTime(3000));

    rerender(show(['Bruno']).element);
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByRole('status')).toHaveTextContent('2 people left');
    act(() => jest.advanceTimersByTime(3000));
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    jest.useRealTimers();
  });

  it('goes to a person of the full list, and closes it', () => {
    const { element, onLocate } = show(['Ana', 'Bruno', 'Carla', 'Dan', 'Eve']);
    render(element);
    fireEvent.click(screen.getByRole('button', { name: 'Show everybody' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Eve/ }));
    expect(onLocate).toHaveBeenCalledWith('eve');
  });

  it('points out the cursor of a person, and goes to it on a click', () => {
    const cursors = new RemoteCursors();
    const { element, onLocate } = show(['Ana', 'Bruno'], cursors);
    render(element);
    const ana = screen.getByRole('button', { name: 'Ana, Editing' });

    fireEvent.pointerEnter(ana);
    expect(cursors.getHighlighted()).toBe('ana');
    fireEvent.pointerLeave(ana);
    expect(cursors.getHighlighted()).toBeUndefined();
    fireEvent.click(ana);
    expect(onLocate).toHaveBeenCalledWith('ana');
  });
});

describe('RoomNotice', () => {
  const show = (more: Parameters<typeof collaborationOf>[0]) =>
    render(wrap(<RoomNotice collaboration={collaborationOf(more)} />));

  it('says nothing to the editor', () => {
    show({ status: 'editing' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('tells the user that they have become the editor', () => {
    show({ status: 'editing', becameEditor: true });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Nobody else is editing, so you can edit this map now.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('names the editor, with no button while they edit', () => {
    show({});
    expect(screen.getByRole('status')).toHaveTextContent(
      'Ana Diaz is editing. Only one person can edit at a time, so you can edit once they leave.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('never tells somebody who can only view the map that they will edit it', () => {
    const [ana, me] = collaborationOf({}).people;
    show({ people: [ana!, { ...me!, canEdit: false }] });
    expect(screen.getByRole('status')).toHaveTextContent(
      /^Ana Diaz is editing. Their changes appear here as they are saved.$/,
    );
  });

  it('offers to edit a free map to those who can', () => {
    const startEditing = jest.fn();
    show({ seat: 'free', editorName: undefined, startEditing });
    fireEvent.click(screen.getByRole('button', { name: 'Start editing' }));
    expect(startEditing).toHaveBeenCalled();
  });

  it('offers nothing on a free map to somebody who can only view it', () => {
    show({ seat: 'free', editorName: undefined });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('says that the editor left while they may come back', () => {
    show({ seat: 'leaving' });
    expect(screen.getByRole('status')).toHaveTextContent(
      "Ana Diaz left. If they don't come back, you can edit in a few seconds.",
    );
  });

  it('only says that the editor left to somebody who can only view the map', () => {
    const [ana, me] = collaborationOf({}).people;
    show({ seat: 'leaving', people: [ana!, { ...me!, canEdit: false }] });
    expect(screen.getByRole('status')).toHaveTextContent(/^Ana Diaz left$/);
  });

  it('does not name the user as who changed the map, once they are the editor again', () => {
    show({ status: 'outdated', me: 'ana' });
    expect(screen.getByRole('status')).toHaveTextContent('Somebody else changed the map.');
  });

  it('says why the changes of an editor made viewer were not saved', () => {
    const [ana, me] = collaborationOf({}).people;
    show({ status: 'outdated', people: [ana!, { ...me!, canEdit: false }] });
    expect(screen.getByRole('status')).toHaveTextContent('You can only view this map now.');
    expect(screen.getByRole('status')).not.toHaveTextContent('Ana Diaz');
  });

  it('offers the latest version in place of an outdated copy', () => {
    const loadLatest = jest.fn();
    show({ status: 'outdated', loadLatest });
    expect(screen.getByRole('status')).toHaveTextContent('Your last changes were not saved');
    fireEvent.click(screen.getByRole('button', { name: 'Load latest version' }));
    expect(loadLatest).toHaveBeenCalled();
  });
});

describe('CursorLayer', () => {
  // A canvas that shows the map at twice its size, moved 100 px to the right.
  const createDesigner = () => {
    const listeners = new Set<() => void>();
    const container = document.createElement('div');
    let shift = 100;
    const designer = {
      getContainer: () => container,
      getWorkSpace: () => ({
        worldToClient: (x: number, y: number) => ({ x: x * 2 + shift, y: y * 2 }),
        clientToWorld: (x: number, y: number) => ({ x: (x - shift) / 2, y: y / 2 }),
        getScreenManager: () => ({
          addEvent: (_: string, l: () => void) => listeners.add(l),
          removeEvent: (_: string, l: () => void) => listeners.delete(l),
        }),
      }),
    } as unknown as Designer;
    const pan = (to: number) => {
      shift = to;
      listeners.forEach((l) => l());
    };
    return { designer, container, pan, listeners };
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('draws a cursor at its place on the map, and follows the canvas', () => {
    const { designer, pan, listeners } = createDesigner();
    const cursors = new RemoteCursors();
    const { unmount } = render(
      wrap(<CursorLayer designer={designer} collaboration={collaborationOf()} cursors={cursors} />),
    );

    act(() => cursors.update({ cursorId: '1', personId: 'ana', position: { x: 10, y: 20 } }));
    const cursor = screen.getByTestId('collaboration-cursor');
    expect(cursor).toHaveTextContent('Ana Diaz');
    expect(cursor.style.transform).toBe('translate(120px, 40px)');

    cursors.update({ cursorId: '1', personId: 'ana', position: { x: 11, y: 20 } });
    expect(cursor.style.transform).toBe('translate(122px, 40px)');
    expect(cursor.dataset['gliding']).toBe('true');

    pan(0);
    expect(cursor.style.transform).toBe('translate(22px, 40px)');
    expect(cursor.dataset['gliding']).toBe('false');

    expect(cursor.dataset['moving']).toBe('true');
    jest.advanceTimersByTime(3000);
    expect(cursor.dataset['moving']).toBe('false');

    unmount();
    expect(listeners.size).toBe(0);
  });

  it('sends where the pointer is on the map, and hides it as it leaves', () => {
    const { designer, container } = createDesigner();
    const collaboration = collaborationOf();
    const { unmount } = render(
      wrap(
        <CursorLayer
          designer={designer}
          collaboration={collaboration}
          cursors={new RemoteCursors()}
        />,
      ),
    );
    const move = (clientX: number) =>
      container.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 40 }));

    move(120);
    move(130);
    move(140);
    expect(collaboration.sendCursor).toHaveBeenCalledTimes(1);
    expect(collaboration.sendCursor).toHaveBeenCalledWith({ x: 10, y: 20 });
    jest.advanceTimersByTime(100);
    expect(collaboration.sendCursor).toHaveBeenLastCalledWith({ x: 20, y: 20 });
    expect(collaboration.sendCursor).toHaveBeenCalledTimes(2);

    container.dispatchEvent(new MouseEvent('pointerleave'));
    expect(collaboration.sendCursor).toHaveBeenLastCalledWith(undefined);
    unmount();
  });
});
