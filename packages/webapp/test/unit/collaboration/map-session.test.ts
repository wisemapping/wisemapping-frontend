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
import type { DesignerView, RemoteAction } from '@wisemapping/editor';
import {
  ALONE_CURSOR_MS,
  BECAME_EDITOR_MS,
  JOIN_TIMEOUT_MS,
  LEAVE_TIMEOUT_MS,
  MapSession,
  RENEW_WORK_MS,
  TELL_AGAIN_MS,
  type EditedMap,
} from '../../../src/classes/collaboration/MapSession';
import type {
  Arrival,
  LiveState,
  Presence,
  RoomConnection,
  RoomEvents,
} from '../../../src/classes/collaboration/room';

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
    shared = false,
    tabs = 1,
  }: Partial<{
    seat: Presence['seat'];
    alone: boolean;
    canEdit: boolean;
    shared: boolean;
    tabs: number;
  }> = {},
): Presence => ({
  version: (version += 1),
  people: [
    { id: 'me', name: 'Me', color: 0, canEdit, editing: editor === 'me', tabs },
    ...(alone
      ? []
      : [{ id: 'ana', name: 'Ana', color: 1, canEdit: true, editing: editor === 'ana', tabs: 1 }]),
  ],
  seat: seat ?? (editor ? 'HELD' : 'FREE'),
  editor: editor === 'me' ? 'Me' : editor === 'ana' ? 'Ana' : undefined,
  shared,
});

const liveAt = (seq = 0): LiveState => ({
  epoch: 5,
  seq,
  savedSeq: seq,
  accepted: 0,
  actions: [],
  locks: { version: 1, locks: [], refused: undefined },
});

const flushPromises = async () => {
  for (let i = 0; i < 40; i++) {
    await Promise.resolve();
  }
};

describe('MapSession', () => {
  let session: MapSession;
  let events: RoomEvents;
  let arrival: () => Arrival;
  let connection: { [K in keyof RoomConnection]: jest.Mock };

  const create = (canEdit = true) => {
    connection = {
      moveCursor: jest.fn(),
      sendAction: jest.fn(() => true),
      lock: jest.fn(),
      sendActivity: jest.fn(),
      reconnect: jest.fn(),
      claim: jest.fn(),
      leave: jest.fn(() => Promise.resolve()),
    };
    session = new MapSession({
      mapId: '1',
      canEdit,
      loadedVersion: 'v1',
      connect: (_mapId, given, givenArrival) => {
        events = given;
        arrival = givenArrival;
        return connection;
      },
    });
    session.start();
  };

  const join = (presence: Presence, version = 'v1', live?: LiveState) =>
    events.joined({
      personId: 'me',
      cursorId: 'mine',
      presence,
      version,
      live,
      idSlot: { slot: 3, slots: 64 },
    });

  const copy = () => session.getState().copy;
  const room = () => session.getState().collaboration;

  const mount = (more: Partial<Record<keyof EditedMap, unknown>> = {}) => {
    const model = {
      isMapLoadded: jest.fn(() => true),
      getMapVersion: jest.fn((): string | undefined => 'v1'),
      getMapSequence: jest.fn((): string | undefined => undefined),
      settle: jest.fn(() => Promise.resolve()),
      refreshMap: jest.fn().mockResolvedValue({ result: 'updated', sequence: '5:0' }),
      getPendingActions: jest.fn((): object[] => []),
      acceptActions: jest.fn().mockResolvedValue('updated'),
      includeActions: jest.fn().mockResolvedValue('updated'),
      refuseAction: jest.fn().mockResolvedValue('updated'),
      confirmSaved: jest.fn(),
      setSaver: jest.fn(),
      retrySave: jest.fn(),
      followActions: jest.fn(() => () => undefined),
      setIdSlot: jest.fn(),
      hasUnsavedChanges: jest.fn(() => false),
      abandonChanges: jest.fn(),
      flushPendingChangesOnce: jest.fn(() => Promise.resolve()),
      getDesigner: () => ({ captureView: () => VIEW }),
      ...more,
    };
    session.setModel(model as unknown as EditedMap);
    return model;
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
    beforeEach(() => join(presenceOf('me', { alone: true })));

    it('keeps the same copy, on top of what somebody else saved meanwhile', async () => {
      const model = mount({ hasUnsavedChanges: () => true });
      events.disconnected();
      join(presenceOf('me', { alone: true }), 'v2');
      await flushPromises();
      expect(model.refreshMap).toHaveBeenCalledWith('1');
      expect(copy()).toMatchObject({ generation: 1, editing: true, outdated: false });
      expect(model.abandonChanges).not.toHaveBeenCalled();
    });

    it('goes on without the room once the user is not let in any more', () => {
      const model = mount();
      events.closed();
      expect(copy()).toMatchObject({ generation: 1, editing: true });
      expect(room()).toBeUndefined();
      expect(model.setSaver).toHaveBeenLastCalledWith('browser');
    });
  });

  it('goes on from the map of the server when a save of the current copy is refused', async () => {
    join(presenceOf('me'));
    const model = mount();
    session.saveRefused(7);
    await flushPromises();
    jest.advanceTimersByTime(1000);
    await flushPromises();
    expect(model.refreshMap).not.toHaveBeenCalled();

    session.saveRefused(1);
    await flushPromises();
    jest.advanceTimersByTime(1000);
    await flushPromises();
    expect(model.refreshMap).toHaveBeenCalledTimes(1);
    expect(model.retrySave).toHaveBeenCalledTimes(1);
    expect(copy()).toMatchObject({ generation: 1, outdated: false });
  });

  describe('following who edits alone', () => {
    const saved = () => events.saved({ version: 'v2', epoch: 0, seq: 0 });
    beforeEach(() => join(presenceOf('ana')));

    it('updates the map with each save, once it has loaded', async () => {
      const isMapLoadded = jest.fn(() => false);
      const model = mount({ isMapLoadded });
      saved();
      await flushPromises();
      expect(model.refreshMap).not.toHaveBeenCalled();
      isMapLoadded.mockReturnValue(true);
      session.mapLoaded();
      await flushPromises();
      expect(model.refreshMap).toHaveBeenCalledTimes(1);
    });

    it('opens the map again, once saved, when it can not be updated', async () => {
      const model = mount({ refreshMap: jest.fn().mockResolvedValue({ result: 'failed' }) });
      saved();
      await flushPromises();
      expect(model.flushPendingChangesOnce).toHaveBeenCalled();
      expect(copy()).toMatchObject({ generation: 2, editing: false, view: VIEW });
    });
  });

  describe('several people at once', () => {
    const shared = (more = {}) => presenceOf(undefined, { shared: true, ...more });
    const start = () => events.live({ epoch: 5, seq: 0, version: 'v1' });

    it('lets everybody who can edit the map do it, and nobody else', () => {
      join(shared(), 'v1', liveAt());
      expect(copy()).toMatchObject({ editing: true, reusesLoadedMap: false });
      expect(room()).toMatchObject({ status: 'editing', shared: true, startEditing: undefined });
      expect(room()?.people.map(({ editing }) => editing)).toEqual([true, true]);

      create();
      join(shared({ canEdit: false }), 'v1', liveAt());
      expect(copy()?.editing).toBe(false);
      expect(room()?.people.map(({ editing }) => editing)).toEqual([false, true]);
    });

    it('keeps the copy of who was alone, and makes an editor of who was viewing', () => {
      join(presenceOf('me', { alone: true }));
      const model = mount();
      events.presence(shared());
      start();
      expect(copy()).toMatchObject({ generation: 1, editing: true });
      expect(model.setSaver).toHaveBeenLastCalledWith('server');
      expect(room()?.becameEditor).toBe(false);

      create();
      join(presenceOf('ana'));
      mount();
      events.presence(shared());
      expect(copy()).toMatchObject({ generation: 2, editing: true });
      expect(room()?.becameEditor).toBe(false);
    });

    it('stops editing at once when the role is lowered', () => {
      join(shared(), 'v1', liveAt());
      const model = mount({ getPendingActions: () => [{ number: 1, action: {} }] });
      events.presence(shared({ canEdit: false }));
      expect(model.abandonChanges).toHaveBeenCalled();
      expect(room()?.status).toBe('outdated');
      room()?.loadLatest();
      expect(copy()?.editing).toBe(false);
    });

    it('counts two tabs of the same person as two', () => {
      join(presenceOf('me', { alone: true, shared: true, tabs: 2 }), 'v1', liveAt());
      room()?.sendActivity({ topics: [3], typing: undefined });
      expect(connection.sendActivity).toHaveBeenCalledTimes(1);
    });

    it('names its changes, and tells where it is when it enters again', async () => {
      join(shared(), 'v1', liveAt());
      const model = mount({ getMapSequence: () => '5:0' });
      expect(model.setIdSlot).toHaveBeenCalledWith(3, 64);
      session.mapLoaded();
      await flushPromises();
      const { copy: name, position } = arrival();
      expect(position).toEqual({ epoch: 5, seq: 0 });

      const action = {} as RemoteAction;
      events.action({ copy: name, number: 1, epoch: 5, seq: 1, action });
      await flushPromises();
      expect(model.acceptActions).toHaveBeenCalledWith([{ number: 1, seq: 1, action }]);
      expect(arrival().position).toEqual({ epoch: 5, seq: 1 });
    });

    it('tells when one of its changes is taken back, and not of those of others', async () => {
      join(shared(), 'v1', liveAt());
      const model = mount({
        getMapSequence: () => '5:0',
        getPendingActions: () => [{ number: 1, action: {} }],
      });
      const listener = jest.fn();
      room()?.subscribeRefusals(listener);
      events.rejected({ copy: 'hers', number: 1, reason: 'locked' });
      await flushPromises();
      expect(listener).not.toHaveBeenCalled();
      events.rejected({ copy: arrival().copy, number: 1, reason: 'locked' });
      await flushPromises();
      expect(model.refuseAction).toHaveBeenCalledWith(1);
      expect(listener.mock.calls).toEqual([['change']]);
    });
  });

  describe('what each one works on', () => {
    const work = { kind: 'note' as const, topics: [3] };
    const hers = { ...work, topics: [4], cursorId: 'hers', personId: 'ana' };
    const mine = { ...work, cursorId: 'mine', personId: 'me' };

    beforeEach(() => join(presenceOf(undefined, { shared: true }), 'v1', liveAt()));

    it('is told, renewed while it lasts, and told again after a cut', () => {
      room()?.workOn(work);
      jest.advanceTimersByTime(RENEW_WORK_MS);
      expect(connection.lock.mock.calls).toEqual([
        [1, work],
        [2, work],
      ]);
      join(presenceOf(undefined, { shared: true }), 'v1', liveAt());
      expect(connection.lock).toHaveBeenLastCalledWith(3, work);
      room()?.workOn(undefined);
      expect(connection.lock).toHaveBeenLastCalledWith(4, undefined);
      jest.advanceTimersByTime(RENEW_WORK_MS * 2);
      expect(connection.lock).toHaveBeenCalledTimes(4);
    });

    it('is shown with the name of the person, and taken off with the connection', () => {
      const listener = jest.fn();
      room()?.subscribeLocks(listener);
      events.locks({ version: 3, locks: [hers, mine], refused: undefined });
      events.locks({ version: 2, locks: [], refused: undefined });
      expect(listener.mock.calls).toEqual([[[]], [[{ ...hers, name: 'Ana' }]]]);
      events.disconnected();
      expect(listener).toHaveBeenLastCalledWith([]);
    });

    it('is refused when somebody else was first, only while it is still being done', () => {
      const refusals = jest.fn();
      room()?.subscribeRefusals(refusals);
      const refuse = (version: number, request: number, cursorId = 'mine') =>
        events.locks({ version, locks: [hers], refused: { cursorId, request } });
      room()?.workOn(work);
      room()?.workOn({ ...work, topics: [4] });
      refuse(2, 1);
      refuse(3, 2, 'hers');
      expect(refusals).not.toHaveBeenCalled();
      refuse(4, 2);
      expect(refusals.mock.calls).toEqual([['work']]);
      room()?.workOn(undefined);
      refuse(5, 3);
      expect(refusals).toHaveBeenCalledTimes(1);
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

  it('stays in the room when the user leaves with something that could not be saved', async () => {
    join(presenceOf('me'));
    const hasUnsavedChanges = jest.fn(() => true);
    mount({ hasUnsavedChanges });
    await session.close();
    expect(connection.leave).not.toHaveBeenCalled();
    hasUnsavedChanges.mockReturnValue(false);
    await session.close();
    expect(connection.leave).toHaveBeenCalledTimes(1);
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
