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
import type { DesignerView, RefreshResult } from '@wisemapping/editor';
import {
  ALONE_CURSOR_MS,
  BECAME_EDITOR_MS,
  JOIN_TIMEOUT_MS,
  LEAVE_TIMEOUT_MS,
  MapSession,
  TELL_AGAIN_MS,
  type EditedMap,
} from '../../../src/classes/collaboration/MapSession';
import { RETRY_MS } from '../../../src/classes/collaboration/MapRefresher';
import type { Presence, RoomConnection, RoomEvents } from '../../../src/classes/collaboration/room';

const VIEW = { zoom: 2 } as unknown as DesignerView;

type Who = 'me' | 'ana' | undefined;

let version = 0;

/** The people on the map: me, and Ana unless I am alone. */
const presenceOf = (
  editor: Who,
  {
    seat,
    alone = false,
    canEdit = true,
  }: Partial<{
    seat: Presence['seat'];
    alone: boolean;
    canEdit: boolean;
  }> = {},
): Presence => ({
  version: (version += 1),
  people: [
    { id: 'me', name: 'Me', color: 0, canEdit, editing: editor === 'me' },
    ...(alone
      ? []
      : [{ id: 'ana', name: 'Ana', color: 1, canEdit: true, editing: editor === 'ana' }]),
  ],
  seat: seat ?? (editor ? 'HELD' : 'FREE'),
  editor: editor === 'me' ? 'Me' : editor === 'ana' ? 'Ana' : undefined,
});

const flushPromises = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

describe('MapSession', () => {
  let session: MapSession;
  let events: RoomEvents;
  let connection: { [K in keyof RoomConnection]: jest.Mock };

  const create = (canEdit = true) => {
    connection = {
      moveCursor: jest.fn(),
      sendAction: jest.fn(),
      sendActivity: jest.fn(),
      claim: jest.fn(),
      leave: jest.fn(() => Promise.resolve()),
    };
    session = new MapSession({
      mapId: 1,
      canEdit,
      loadedVersion: 'v1',
      connect: (_mapId, given) => {
        events = given;
        return connection;
      },
    });
    session.start();
  };

  const join = (presence: Presence, version = 'v1', savedByMe = false, liveActions = true) =>
    events.joined({ personId: 'me', cursorId: 'mine', presence, version, savedByMe, liveActions });

  const saved = () => events.saved({ version: undefined, mark: undefined });

  const copy = () => session.getState().copy;
  const room = () => session.getState().collaboration;

  const refreshMock = () =>
    jest
      .fn<Promise<RefreshResult>, Parameters<EditedMap['refreshMap']>>()
      .mockResolvedValue('updated');

  const mount = (
    more: Partial<Record<keyof EditedMap, unknown>> = {},
    refreshMap = refreshMock(),
  ) => {
    const model = {
      isMapLoadded: jest.fn(() => true),
      refreshMap,
      applyRemoteActions: jest.fn().mockResolvedValue('updated'),
      followActions: jest.fn(),
      hasUnsavedChanges: jest.fn(() => false),
      getMapVersion: jest.fn((): string | undefined => 'v1'),
      abandonChanges: jest.fn(),
      flushPendingChangesOnce: jest.fn(() => Promise.resolve()),
      getDesigner: () => ({ captureView: () => VIEW }),
      ...more,
    };
    session.setModel(model as unknown as EditedMap);
    const { applyRemoteActions, followActions } = model as Record<string, unknown> as Record<
      string,
      jest.Mock
    >;
    return {
      ...model,
      refreshMap,
      applyRemoteActions: applyRemoteActions!,
      followActions: followActions!,
    };
  };

  beforeEach(() => {
    jest.useFakeTimers();
    create();
  });

  afterEach(() => jest.useRealTimers());

  describe('entering', () => {
    it('waits for the room, then edits the map when the server says so', () => {
      expect(copy()).toBeUndefined();
      join(presenceOf('me', { alone: true }));
      expect(copy()).toMatchObject({ editing: true, reusesLoadedMap: true });
      expect(room()).toMatchObject({ status: 'editing', me: 'me', startEditing: undefined });
    });

    it('views the map while somebody else edits it, whatever the role', () => {
      join(presenceOf('ana'));
      expect(copy()).toMatchObject({ editing: false });
      expect(room()).toMatchObject({ status: 'viewing', seat: 'held', editorName: 'Ana' });
    });

    it('downloads the map again when it was saved after the page loaded it', () => {
      join(presenceOf('me', { alone: true }), 'v2');
      expect(copy()).toMatchObject({ editing: true, reusesLoadedMap: false });
    });

    it('downloads it with others there, who may be saving it right now', () => {
      join(presenceOf('ana'));
      expect(copy()?.reusesLoadedMap).toBe(false);
    });

    it('opens the map by the role when the room does not answer', () => {
      jest.advanceTimersByTime(JOIN_TIMEOUT_MS);
      expect(copy()).toMatchObject({ editing: true, reusesLoadedMap: false });
      expect(room()).toBeUndefined();

      create(false);
      jest.advanceTimersByTime(JOIN_TIMEOUT_MS);
      expect(copy()).toMatchObject({ editing: false });
    });

    it('opens it at once when the room is refused', () => {
      events.closed();
      expect(copy()).toMatchObject({ editing: true });
    });

    it('follows the room that answers late', () => {
      jest.advanceTimersByTime(JOIN_TIMEOUT_MS);
      mount();
      join(presenceOf('ana'));
      expect(copy()).toMatchObject({ generation: 2, editing: false });
    });
  });

  describe('changing hands', () => {
    it('offers to edit once the map is free, and edits it only when the server agrees', () => {
      join(presenceOf('ana'));
      mount();
      events.presence(presenceOf('ana', { seat: 'LEAVING' }));
      expect(room()).toMatchObject({ seat: 'leaving', startEditing: undefined });

      events.presence(presenceOf(undefined));
      room()?.startEditing?.();
      expect(connection.claim).toHaveBeenCalledTimes(1);
      expect(copy()?.editing).toBe(false);

      events.presence(presenceOf('me'));
      expect(copy()).toEqual({
        generation: 2,
        editing: true,
        reusesLoadedMap: false,
        outdated: false,
        view: VIEW,
      });
    });

    it('makes the only one who can edit the editor, and tells them for a while', () => {
      join(presenceOf('ana'));
      mount();
      events.presence(presenceOf(undefined, { alone: true }));
      expect(connection.claim).toHaveBeenCalledTimes(1);
      expect(copy()?.editing).toBe(false);
      expect(room()?.startEditing).toBeUndefined();

      events.presence(presenceOf('me', { alone: true }));
      expect(copy()).toMatchObject({ generation: 2, editing: true });
      expect(room()?.becameEditor).toBe(true);
      jest.advanceTimersByTime(BECAME_EDITOR_MS);
      expect(room()?.becameEditor).toBe(false);
    });

    it('does the same when the rest can only view the map', () => {
      join(presenceOf('ana'));
      mount();
      const free = presenceOf(undefined);
      events.presence({
        ...free,
        people: free.people.map((p) => ({ ...p, canEdit: p.id === 'me' })),
      });
      expect(connection.claim).toHaveBeenCalledTimes(1);
    });

    it('lets people choose when several can edit, and does not tell who pressed the button', () => {
      join(presenceOf('ana'));
      mount();
      events.presence(presenceOf(undefined));
      expect(connection.claim).not.toHaveBeenCalled();
      room()?.startEditing?.();
      events.presence(presenceOf('me'));
      expect(room()).toMatchObject({ status: 'editing', becameEditor: false });
    });

    it('forgets the button once somebody else was faster', () => {
      join(presenceOf('ana'));
      mount();
      events.presence(presenceOf(undefined));
      room()?.startEditing?.();
      events.presence(presenceOf('ana'));
      events.presence(presenceOf(undefined, { alone: true }));
      events.presence(presenceOf('me', { alone: true }));
      expect(room()?.becameEditor).toBe(true);
    });

    it('never asks for the seat for somebody who can only view the map', () => {
      join(presenceOf('ana', { canEdit: false }));
      mount();
      events.presence(presenceOf(undefined, { alone: true, canEdit: false }));
      expect(connection.claim).not.toHaveBeenCalled();
    });

    it('waits for the user to leave an outdated copy before editing again', () => {
      join(presenceOf('me'));
      mount({ hasUnsavedChanges: () => true });
      events.presence(presenceOf('ana'));
      events.presence(presenceOf(undefined, { alone: true }));
      expect(connection.claim).not.toHaveBeenCalled();
      room()?.loadLatest();
      expect(connection.claim).toHaveBeenCalledTimes(1);
    });

    it('never offers it to somebody who can only view the map', () => {
      join(presenceOf(undefined, { canEdit: false }));
      expect(copy()?.editing).toBe(false);
      expect(room()?.startEditing).toBeUndefined();
    });

    it('goes on viewing when the role of the editor is lowered', () => {
      join(presenceOf('me'));
      mount();
      events.presence(presenceOf(undefined, { canEdit: false }));
      expect(copy()).toMatchObject({ generation: 2, editing: false, view: VIEW });
      expect(room()?.startEditing).toBeUndefined();
    });

    it('ignores a presence older than the last one', () => {
      const old = presenceOf(undefined);
      join(presenceOf('ana'));
      events.presence(old);
      expect(room()?.seat).toBe('held');
    });

    it('keeps the changes that were not saved, without saving them, until told otherwise', () => {
      join(presenceOf('me'));
      const model = mount({ hasUnsavedChanges: () => true });
      events.presence(presenceOf('ana'));

      expect(model.abandonChanges).toHaveBeenCalled();
      expect(copy()).toMatchObject({ generation: 1, outdated: true });
      expect(room()).toMatchObject({ status: 'outdated', editorName: 'Ana' });

      events.presence(presenceOf(undefined));
      expect(copy()?.generation).toBe(1);

      room()?.loadLatest();
      expect(copy()).toMatchObject({ generation: 2, editing: false, outdated: false });
    });
  });

  describe('a lost connection', () => {
    const unsaved = (version: string | undefined) =>
      mount({ getMapVersion: () => version, hasUnsavedChanges: () => true });

    beforeEach(() => join(presenceOf('me', { alone: true })));

    it('goes on editing the same copy when nobody changed the map', () => {
      unsaved('v2');
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v2');
      expect(copy()).toMatchObject({ generation: 1, editing: true, outdated: false });
    });

    it('does not overwrite what somebody else saved meanwhile, even with the map free', () => {
      const model = unsaved('v2');
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v3');
      expect(copy()?.outdated).toBe(true);
      expect(model.abandonChanges).toHaveBeenCalled();
      room()?.loadLatest();
      expect(copy()).toMatchObject({ editing: true, outdated: false, reusesLoadedMap: false });
    });

    it('notices it each time, also after opening the version of somebody else', () => {
      mount({ getMapVersion: () => 'v1' });
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v2');
      expect(copy()).toMatchObject({ generation: 2, editing: true, outdated: false });

      unsaved('v3');
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v4');
      expect(copy()?.outdated).toBe(true);
    });

    it('knows its own saves, or those of another tab, although it missed the answer', () => {
      unsaved('v2');
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v3', true);
      expect(copy()).toMatchObject({ generation: 1, outdated: false });
    });

    it('keeps the map it has just downloaded when the room answers late', () => {
      create();
      jest.advanceTimersByTime(JOIN_TIMEOUT_MS);
      unsaved('v2');
      join(presenceOf('me', { alone: true }), 'v2');
      expect(copy()).toMatchObject({ generation: 1, editing: true, outdated: false });
    });

    it('goes on with a server that does not tell the version', () => {
      unsaved(undefined);
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v3');
      expect(copy()).toMatchObject({ generation: 1, outdated: false });
    });

    it('goes on without the room once the user is not let in any more', () => {
      mount();
      events.closed();
      expect(copy()).toMatchObject({ generation: 1, editing: true });
      expect(room()).toBeUndefined();
    });
  });

  describe('a save that the server refuses', () => {
    it('stops saving the copy, and offers the latest version', () => {
      join(presenceOf('me'));
      const model = mount({ hasUnsavedChanges: () => true });
      session.saveRefused(7);
      expect(copy()?.outdated).toBe(false);
      session.saveRefused(1);
      expect(copy()).toMatchObject({ generation: 1, outdated: true });
      expect(room()?.status).toBe('outdated');
      expect(model.abandonChanges).toHaveBeenCalledTimes(1);
      session.saveRefused(1);
      expect(model.abandonChanges).toHaveBeenCalledTimes(1);
    });

    it('leaves it to the error of the editor without a room', () => {
      events.closed();
      const model = mount({ hasUnsavedChanges: () => true });
      session.saveRefused(1);
      expect(copy()?.outdated).toBe(false);
      expect(model.abandonChanges).not.toHaveBeenCalled();
    });
  });

  describe('following the saves', () => {
    beforeEach(() => join(presenceOf('ana')));

    it('updates the map with each save', async () => {
      const model = mount();
      saved();
      await flushPromises();
      saved();
      expect(model.refreshMap).toHaveBeenCalledTimes(2);
      expect(model.refreshMap).toHaveBeenCalledWith('1', expect.any(Function));
    });

    it('drops the saves of the time of a download, and downloads the last version after it', async () => {
      const downloads: ((result: RefreshResult) => void)[] = [];
      const model = mount(
        {},
        refreshMock().mockImplementation(() => new Promise((resolve) => downloads.push(resolve))),
      );
      for (let i = 2; i < 10; i++) {
        saved();
      }
      expect(model.refreshMap).toHaveBeenCalledTimes(1);

      downloads[0]?.('updated');
      await flushPromises();
      expect(model.refreshMap).toHaveBeenCalledTimes(2);
      downloads[1]?.('updated');
      await flushPromises();
      expect(model.refreshMap).toHaveBeenCalledTimes(2);
    });

    it('waits for the map to load', () => {
      const isMapLoadded = jest.fn(() => false);
      const model = mount({ isMapLoadded });
      saved();
      expect(model.refreshMap).not.toHaveBeenCalled();

      isMapLoadded.mockReturnValue(true);
      session.mapLoaded();
      expect(model.refreshMap).toHaveBeenCalledTimes(1);
    });

    it('tries again later when the server can not be reached', async () => {
      const model = mount();
      model.refreshMap.mockResolvedValueOnce('unreachable');
      saved();
      await flushPromises();
      jest.advanceTimersByTime(RETRY_MS);
      expect(model.refreshMap).toHaveBeenCalledTimes(2);
    });

    it('opens the map again when it can not be updated', async () => {
      const model = mount();
      model.refreshMap.mockResolvedValueOnce('failed');
      saved();
      await flushPromises();
      expect(copy()).toMatchObject({ generation: 2, editing: false, view: VIEW });
    });

    it('asks for what it missed during a cut', () => {
      const model = mount();
      events.disconnected();
      join(presenceOf('ana'), 'v5');
      expect(model.refreshMap).toHaveBeenCalledTimes(1);
      expect(copy()?.generation).toBe(1);
    });
  });

  describe('following the changes', () => {
    const action = (number: number, more = {}) =>
      events.action({
        copy: 'c',
        number,
        action: `change ${number}`,
        base: 'v1',
        savedNumber: 0,
        ...more,
      });

    beforeEach(() => join(presenceOf('ana')));

    it('shows each one as it comes, from the first after entering', async () => {
      const model = mount();
      session.mapLoaded();
      action(1);
      await flushPromises();
      action(2);
      await flushPromises();
      expect(model.applyRemoteActions.mock.calls).toEqual([[['change 1']], [['change 2']]]);
      expect(model.refreshMap).not.toHaveBeenCalled();
    });

    it('adds to a save those done after it, and never shows one twice', async () => {
      let download = (_version: string): void => undefined;
      const later: unknown[] = [];
      const model = mount(
        {},
        refreshMock().mockImplementation(
          (_id, laterThan) =>
            new Promise((resolve) => {
              download = (version) => {
                later.push(...laterThan(version));
                resolve('updated');
              };
            }),
        ),
      );
      session.mapLoaded();
      action(1);
      await flushPromises();
      events.saved({ version: 'v2', mark: { copy: 'c', number: 1 } });
      action(2);
      action(3);
      download('v2');
      await flushPromises();
      expect(later).toEqual(['change 2', 'change 3']);
      expect(model.applyRemoteActions).toHaveBeenCalledTimes(1);

      action(4);
      await flushPromises();
      expect(model.applyRemoteActions).toHaveBeenLastCalledWith(['change 4']);
    });

    it('waits for a save after one that could not be shown', async () => {
      const model = mount();
      session.mapLoaded();
      model.applyRemoteActions.mockResolvedValueOnce('behind');
      action(1);
      await flushPromises();
      action(2);
      await flushPromises();
      expect(model.applyRemoteActions).toHaveBeenCalledTimes(1);

      model.refreshMap.mockImplementation(async (_id, laterThan) => {
        expect(laterThan('v2')).toEqual(['change 2']);
        return 'updated';
      });
      events.saved({ version: 'v2', mark: { copy: 'c', number: 1 } });
      await flushPromises();
      expect(model.refreshMap).toHaveBeenCalledTimes(1);
      expect(copy()?.generation).toBe(1);
    });

    it('opens the map again when a change breaks it', async () => {
      const model = mount();
      session.mapLoaded();
      model.applyRemoteActions.mockResolvedValueOnce('failed');
      action(1);
      await flushPromises();
      expect(copy()).toMatchObject({ generation: 2, editing: false });
    });
  });

  describe('telling the changes', () => {
    const teller = (model: { followActions: jest.Mock }) => model.followActions.mock.lastCall?.[0];

    it('tells them only with somebody else on the map', () => {
      join(presenceOf('me', { alone: true }));
      const model = mount();
      expect(teller(model)).toBeUndefined();

      events.presence(presenceOf('me'));
      teller(model)('done');
      expect(connection.sendAction).toHaveBeenCalledWith('done');

      events.presence(presenceOf('me', { alone: true }));
      expect(teller(model)).toBeUndefined();
    });

    it('tells nothing as a viewer, nor to a server that does not pass them on', () => {
      join(presenceOf('ana'));
      expect(teller(mount())).toBeUndefined();

      create();
      join(presenceOf('me'), 'v1', false, false);
      expect(teller(mount())).toBeUndefined();
      room()?.sendActivity({ topics: [1], typing: undefined });
      expect(connection.sendActivity).not.toHaveBeenCalled();
    });
  });

  describe('what the editor is doing', () => {
    const typing = { topicId: 3, text: 'Dra' };

    it('is told while somebody sees it, and again to whoever comes', () => {
      join(presenceOf('me', { alone: true }));
      room()?.sendActivity({ topics: [3], typing });
      expect(connection.sendActivity).not.toHaveBeenCalled();

      events.presence(presenceOf('me'));
      expect(connection.sendActivity.mock.calls).toEqual([[{ topics: [3], typing }]]);
      room()?.sendActivity({ topics: [4], typing: undefined });
      expect(connection.sendActivity).toHaveBeenCalledTimes(2);
      // Once more, for who was not listening yet: what is being done by then.
      jest.advanceTimersByTime(TELL_AGAIN_MS);
      expect(connection.sendActivity).toHaveBeenCalledTimes(3);
      expect(connection.sendActivity).toHaveBeenLastCalledWith({ topics: [4], typing: undefined });
    });

    it('is shown, and taken off when the connection is lost', () => {
      join(presenceOf('ana'));
      const activity = { cursorId: 'hers', personId: 'ana', topics: [3], typing };
      events.activity(activity);
      events.activity({ ...activity, cursorId: 'mine', personId: 'me' });
      const listener = jest.fn();
      room()?.subscribeActivity(listener);
      expect(listener.mock.calls).toEqual([[activity]]);

      events.disconnected();
      expect(listener).toHaveBeenLastCalledWith({ ...activity, topics: [], typing: undefined });
    });
  });

  describe('cursors', () => {
    const ana = { cursorId: 'hers', personId: 'ana', position: { x: 1, y: 2 } };

    it('shows those of the others, and hides them when the connection is lost', () => {
      join(presenceOf('ana'));
      const listener = jest.fn();
      room()?.subscribeCursors(listener);
      events.cursor(ana);
      events.cursor({ ...ana, cursorId: 'mine', personId: 'me' });
      expect(listener.mock.calls).toEqual([[ana]]);

      events.disconnected();
      expect(listener).toHaveBeenLastCalledWith({ ...ana, position: undefined });
    });

    it('sends the pointer once a minute alone, and each move with others', () => {
      join(presenceOf('me', { alone: true }));
      room()?.sendCursor({ x: 1, y: 1 });
      room()?.sendCursor({ x: 2, y: 1 });
      expect(connection.moveCursor).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(ALONE_CURSOR_MS);
      room()?.sendCursor({ x: 3, y: 1 });
      expect(connection.moveCursor).toHaveBeenCalledTimes(2);

      // Ana comes, and sees where the pointer is.
      events.presence(presenceOf('me'));
      expect(connection.moveCursor).toHaveBeenLastCalledWith({ x: 3, y: 1 });
      room()?.sendCursor({ x: 4, y: 1 });
      room()?.sendCursor(undefined);
      expect(connection.moveCursor).toHaveBeenCalledTimes(5);
      expect(connection.moveCursor).toHaveBeenLastCalledWith(undefined);
    });
  });

  it('frees the map only after saving what was pending', async () => {
    join(presenceOf('me'));
    let saved = (): void => undefined;
    mount({ flushPendingChangesOnce: () => new Promise<void>((resolve) => (saved = resolve)) });
    session.setModel(undefined);
    const left = jest.fn();
    session.stop().then(left);
    session.stop();
    await flushPromises();
    expect(connection.leave).not.toHaveBeenCalled();

    saved();
    await flushPromises();
    expect(connection.leave).toHaveBeenCalledTimes(1);
    expect(left).toHaveBeenCalled();
  });

  it('does not keep the user on the page when the last save does not end', async () => {
    join(presenceOf('me'));
    mount({ flushPendingChangesOnce: () => new Promise<void>(() => undefined) });
    const left = jest.fn();
    session.stop().then(left);
    jest.advanceTimersByTime(LEAVE_TIMEOUT_MS);
    await flushPromises();
    expect(left).toHaveBeenCalled();
  });
});
