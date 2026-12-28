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
import type { RemoteAction } from '@wisemapping/editor';
import type { Arrival, RoomConnection, RoomEvents } from '../../../src/classes/collaboration/room';
import { ANSWER_MS, connectToRoom, roomUrl } from '../../../src/classes/collaboration/stompRoom';

type Handler = (message: { body: string }) => void;

class FakeClient {
  static last: FakeClient | undefined;
  connected = false;
  connectHeaders: Record<string, string> = {};
  beforeConnect: () => void = () => undefined;
  onConnect: () => void = () => undefined;
  onStompError: (frame: unknown) => void = () => undefined;
  onWebSocketClose: () => void = () => undefined;
  readonly topics = new Map<string, Handler>();
  readonly headers = new Map<string, Record<string, string> | undefined>();
  readonly publish = jest.fn();
  readonly activate = jest.fn();
  readonly forceDisconnect = jest.fn();
  readonly deactivate = jest.fn(() => Promise.resolve());

  constructor(readonly config: { brokerURL: string }) {
    FakeClient.last = this;
  }

  subscribe(topic: string, handler: Handler, headers?: Record<string, string>): void {
    this.topics.set(topic, handler);
    this.headers.set(topic, headers);
  }

  connect(): void {
    this.beforeConnect();
    this.connected = true;
    this.onConnect();
  }

  receive(topic: string, body: object): void {
    this.topics.get(topic)?.({ body: JSON.stringify(body) });
  }
}

jest.mock('@stomp/stompjs', () => ({
  Client: jest.fn((config: { brokerURL: string }) => new FakeClient(config)),
  ReconnectionTimeMode: {},
  TickerStrategy: {},
}));
jest.mock('../../../src/classes/app-config', () => ({
  __esModule: true,
  default: { getApiBaseUrl: () => 'https://api.example.org' },
}));
jest.mock('../../../src/classes/jwt-token-config', () => ({
  __esModule: true,
  default: { retreiveToken: () => 'token' },
}));
jest.mock('../../../src/utils/logger', () => ({
  appLogger: { warn: jest.fn(), error: jest.fn() },
}));

const presence = { type: 'presence', version: 1, people: [], seat: 'FREE', editor: null };

describe('connectToRoom', () => {
  let events: { [K in keyof RoomEvents]: jest.Mock };
  let room: RoomConnection;
  let client: FakeClient;
  let arrival: Arrival;

  beforeEach(async () => {
    events = {
      joined: jest.fn(),
      presence: jest.fn(),
      saved: jest.fn(),
      cursor: jest.fn(),
      live: jest.fn(),
      liveEnded: jest.fn(),
      action: jest.fn(),
      rejected: jest.fn(),
      locks: jest.fn(),
      activity: jest.fn(),
      disconnected: jest.fn(),
      closed: jest.fn(),
    };
    FakeClient.last = undefined;
    arrival = { copy: 'c-1', position: undefined };
    room = connectToRoom('7', events, () => arrival);
    while (!FakeClient.last) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    client = FakeClient.last;
  });

  it('opens the socket of the API with the session of the user', () => {
    expect(client.config.brokerURL).toBe('wss://api.example.org/api/ws');
    expect(roomUrl('http://localhost:8080')).toBe('ws://localhost:8080/api/ws');
    client.connect();
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer token' });
  });

  it('follows the room before entering it, and gives what is missing as undefined', () => {
    client.connect();
    expect([...client.topics.keys()]).toEqual([
      '/topic/maps/7',
      '/topic/maps/7/actions',
      '/topic/maps/7/activity',
      '/topic/maps/7/cursors',
      '/app/maps/7/room',
    ]);
    expect(client.headers.get('/app/maps/7/room')).toEqual({ shares: 'true', copy: 'c-1' });
    arrival = { copy: 'c-1', position: { epoch: 5, seq: 9 } };
    client.connect();
    expect(client.headers.get('/app/maps/7/room')).toMatchObject({ position: '5:9' });

    client.receive('/app/maps/7/room', {
      personId: 'me',
      cursorId: 'mine',
      presence,
      version: null,
    });
    expect(events.joined).toHaveBeenCalledWith(
      expect.objectContaining({
        personId: 'me',
        version: undefined,
        live: undefined,
        idSlot: undefined,
      }),
    );
    client.receive('/topic/maps/7', presence);
    expect(events.presence).toHaveBeenCalledWith({
      version: 1,
      people: [],
      seat: 'FREE',
      editor: undefined,
      shared: false,
    });
    client.receive('/topic/maps/7', { type: 'saved' });
    expect(events.saved).toHaveBeenLastCalledWith({ version: undefined, epoch: 0, seq: 0 });
    client.receive('/topic/maps/7', { type: 'saved', version: 'v2', epoch: 5, seq: 9 });
    expect(events.saved).toHaveBeenLastCalledWith({ version: 'v2', epoch: 5, seq: 9 });
    client.receive('/topic/maps/7/cursors', { cursorId: 'c', personId: 'p', x: 0, y: 5 });
    client.receive('/topic/maps/7/cursors', { cursorId: 'c', personId: 'p', x: null, y: null });
    expect(events.cursor.mock.calls.map(([{ position }]) => position)).toEqual([
      { x: 0, y: 5 },
      undefined,
    ]);
  });

  describe('a map that several people edit', () => {
    const lock = { kind: 'NOTE', topics: [3], target: null, cursorId: 'c', personId: 'p' };
    const locks = { version: 2, locks: [lock], refused: null };
    const heard = {
      version: 2,
      locks: [{ ...lock, kind: 'note', target: undefined }],
      refused: undefined,
    };
    const action = { copy: 'c', number: 2, epoch: 5, seq: 9, action: { type: 'x' } };

    beforeEach(() => client.connect());

    it('is entered where it is', () => {
      const joined = { personId: 'me', cursorId: 'mine', version: 'v1', idSlot: 3, idSlots: 64 };
      const live = { epoch: 5, seq: 9, savedSeq: 8, accepted: 0, locks };
      client.receive('/app/maps/7/room', {
        ...joined,
        presence: {
          ...presence,
          shared: true,
          people: [{ id: 'me', tabs: 2 }, { id: 'old' }],
        },
        live: { ...live, actions: [action] },
      });
      client.receive('/app/maps/7/room', { ...joined, presence, live: { ...live, actions: null } });
      const [first, second] = events.joined.mock.calls.map(([given]) => given);
      expect(first).toMatchObject({
        idSlot: { slot: 3, slots: 64 },
        presence: { shared: true, people: [{ tabs: 2 }, { tabs: 1 }] },
        live: { ...live, actions: [action], locks: heard },
      });
      expect(second.live.actions).toBeUndefined();
    });

    it('is followed', () => {
      const live = { epoch: 5, seq: 0, version: 'v1' };
      client.receive('/topic/maps/7', { type: 'live', ...live });
      client.receive('/topic/maps/7', { type: 'live-ended', ...live });
      expect(events.live).toHaveBeenCalledWith(expect.objectContaining(live));
      expect(events.liveEnded).toHaveBeenCalledWith(expect.objectContaining(live));
      client.receive('/topic/maps/7', { type: 'locks', ...locks });
      const refused = { cursorId: 'c', request: 4 };
      client.receive('/topic/maps/7', { type: 'locks', ...locks, refused });
      expect(events.locks.mock.calls).toEqual([[heard], [{ ...heard, refused }]]);

      client.receive('/topic/maps/7/actions', action);
      client.receive('/topic/maps/7/actions', { copy: 'c', number: 3, rejected: true });
      // As an older API sends them.
      client.receive('/topic/maps/7/actions', { copy: 'c', number: 4, action: {} });
      expect(events.action.mock.calls).toEqual([[action]]);
      expect(events.rejected).toHaveBeenCalledWith(expect.objectContaining({ number: 3 }));

      const activity = { cursorId: 'c', personId: 'p', topics: [3] };
      client.receive('/topic/maps/7/activity', { ...activity, editing: 3, text: 'Dra' });
      client.receive('/topic/maps/7/activity', { ...activity, editing: null, text: null });
      expect(events.activity.mock.calls.map(([{ typing }]) => typing)).toEqual([
        { topicId: 3, text: 'Dra' },
        undefined,
      ]);
    });

    it('is sent what is done, unless the server would close the connection by its size', () => {
      const small = { copy: 'c', number: 2, epoch: 5, action: 'small' as unknown as RemoteAction };
      const large = { ...small, action: 'ñ'.repeat(260 * 1024) as unknown as RemoteAction };
      expect(room.sendAction(large)).toBe(false);
      expect(room.sendAction(small)).toBe(true);
      room.lock(1, { kind: 'drag', topics: [3], target: 4 });
      room.lock(2, { kind: 'note', topics: [3] });
      room.lock(3, undefined);
      room.sendActivity({ topics: [3], typing: { topicId: 3, text: 'Dra' } });
      room.sendActivity({ topics: [3], typing: { topicId: 3, text: 'a'.repeat(13 * 1024) } });
      room.sendActivity({ topics: [], typing: undefined });
      expect(client.publish.mock.calls.map(([{ body }]) => JSON.parse(body))).toEqual([
        small,
        { request: 1, kind: 'DRAG', topics: [3], target: 4 },
        { request: 2, kind: 'NOTE', topics: [3], target: null },
        { request: 3 },
        { topics: [3], editing: 3, text: 'Dra' },
        { topics: [], editing: null, text: null },
      ]);
    });
  });

  it('sends only while connected', () => {
    room.claim();
    expect(client.publish).not.toHaveBeenCalled();
    client.connect();
    room.moveCursor({ x: 1, y: 2 });
    room.moveCursor(undefined);
    room.leave();
    expect(client.publish.mock.calls.map(([{ destination, body }]) => [destination, body])).toEqual(
      [
        ['/app/maps/7/cursor', '{"x":1,"y":2}'],
        ['/app/maps/7/cursor', '{"x":null,"y":null}'],
        ['/app/maps/7/leave', '{}'],
      ],
    );
    expect(client.deactivate).toHaveBeenCalledTimes(1);
  });

  it('stops trying when the server refuses the user', () => {
    client.connect();
    client.onStompError({ headers: { message: 'refused' } });
    client.onWebSocketClose();
    expect(client.deactivate).toHaveBeenCalled();
    expect(events.closed).toHaveBeenCalledTimes(1);
    expect(events.disconnected).not.toHaveBeenCalled();
  });

  it('stops trying where the socket never opens, but not after a cut', () => {
    for (let i = 0; i < 4; i++) {
      client.beforeConnect();
      client.onWebSocketClose();
    }
    expect(events.closed).toHaveBeenCalledTimes(1);
  });

  describe('an API that does not answer', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('is asked again when it does not let the user in, nor refuses', () => {
      client.connect();
      jest.advanceTimersByTime(ANSWER_MS);
      expect(client.forceDisconnect).toHaveBeenCalledTimes(1);
      client.onWebSocketClose();
      client.connect();
      client.receive('/app/maps/7/room', { personId: 'me', cursorId: 'mine', presence });
      jest.advanceTimersByTime(ANSWER_MS * 2);
      expect(client.forceDisconnect).toHaveBeenCalledTimes(1);
    });

    it('is not asked again after leaving, nor without a connection', async () => {
      client.connect();
      await room.leave();
      jest.advanceTimersByTime(ANSWER_MS);
      room.reconnect();
      expect(client.forceDisconnect).not.toHaveBeenCalled();
    });

    it('is left and entered again on demand', () => {
      room.reconnect();
      expect(client.forceDisconnect).not.toHaveBeenCalled();
      client.connect();
      room.reconnect();
      expect(client.forceDisconnect).toHaveBeenCalledTimes(1);
    });
  });

  it('knows why a change was not accepted', () => {
    client.connect();
    ['CONTENT', 'permission', 'size', 'LOCKED', 'something new', null, undefined].forEach(
      (reason) =>
        client.receive('/topic/maps/7/actions', { copy: 'c', number: 1, rejected: true, reason }),
    );
    expect(events.rejected.mock.calls.map(([{ reason }]) => reason)).toEqual([
      'content',
      'permission',
      'size',
      'locked',
      'locked',
      'locked',
      'locked',
    ]);
  });
});
