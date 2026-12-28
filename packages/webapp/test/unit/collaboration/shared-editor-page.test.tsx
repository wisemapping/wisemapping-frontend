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
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import SharedEditorPage from '../../../src/components/editor-page/SharedEditorPage';
import type { EditorMetadata } from '../../../src/components/editor-page/loader';
import type { Presence, RoomEvents } from '../../../src/classes/collaboration/room';
import type { Role } from '../../../src/classes/client';
import { mapMetadataQueryKey } from '../../../src/classes/middleware';
import queryClient from '../../../src/queryClient';

jest.mock('@wisemapping/editor', () => ({
  __esModule: true,
  EditorLoadingSkeleton: () => <div data-testid="skeleton" />,
}));
jest.mock('../../../src/classes/collaboration/stompRoom', () => ({ connectToRoom: jest.fn() }));

const presence = (version: number, editing: boolean, canEdit = true): Presence => ({
  version,
  people: [{ id: 'me', name: 'Me', color: 0, canEdit, editing, tabs: 1 }],
  seat: editing ? 'HELD' : 'FREE',
  editor: editing ? 'Me' : undefined,
  shared: false,
});

const metadata = (role: Role): EditorMetadata => ({
  editorMode: `edition-${role}` as EditorMetadata['editorMode'],
  zoom: 1,
  bootstrapXML: '<map/>',
  mapMetadata: {
    id: '7',
    title: 'Map',
    creatorFullName: 'Ana',
    jsonProps: '',
    role,
    version: 'v1',
  },
});

describe('SharedEditorPage', () => {
  let events: RoomEvents;
  const leave = jest.fn(() => Promise.resolve());

  const show = (role: Role) =>
    render(
      <SharedEditorPage
        mapId="7"
        editorMetadata={metadata(role)}
        connect={(_id, given) => {
          events = given;
          return {
            moveCursor: jest.fn(),
            sendAction: jest.fn(() => true),
            lock: jest.fn(),
            sendActivity: jest.fn(),
            reconnect: jest.fn(),
            claim: jest.fn(),
            leave,
          };
        }}
      >
        {({ editorMode, bootstrapXML }, { collaboration }) => (
          <div data-testid="editor">
            {editorMode} {bootstrapXML ? 'reused' : 'downloaded'} {collaboration?.status}
          </div>
        )}
      </SharedEditorPage>,
    );

  const join = (state: Presence, version = 'v1') =>
    act(() =>
      events.joined({
        personId: 'me',
        cursorId: 'c',
        presence: state,
        version,
        live: undefined,
        idSlot: undefined,
      }),
    );

  it('opens the map once in its room, to edit it with the role of the user', () => {
    show('owner');
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    join(presence(1, true));
    expect(screen.getByTestId('editor')).toHaveTextContent('edition-owner reused editing');
  });

  it('edits as an editor a map of somebody else, downloading it when it changed', () => {
    show('editor');
    join(presence(1, true), 'v2');
    expect(screen.getByTestId('editor')).toHaveTextContent('edition-editor downloaded editing');
  });

  it('never opens it to edit for somebody with the viewer role', () => {
    show('viewer');
    join(presence(1, false, false));
    expect(screen.getByTestId('editor')).toHaveTextContent('edition-viewer reused viewing');
  });

  it('mounts another editor when the user starts editing', () => {
    show('owner');
    join(presence(1, false));
    const viewer = screen.getByTestId('editor');
    act(() => events.presence(presence(2, true)));
    expect(screen.getByTestId('editor')).not.toBe(viewer);
    expect(screen.getByTestId('editor')).toHaveTextContent('edition-owner downloaded editing');
  });

  it('leaves the room and forgets the map it was opened with', async () => {
    queryClient.setQueryData(mapMetadataQueryKey('7', true), metadata('owner').mapMetadata);
    const { unmount } = show('owner');
    join(presence(1, true));
    leave.mockClear();
    unmount();
    await act(async () => Promise.resolve());
    expect(leave).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(mapMetadataQueryKey('7', true))).toBeUndefined();
  });
});
