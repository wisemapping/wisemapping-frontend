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
import type { RoomConnection, RoomEvents } from '../../../src/classes/collaboration/room';
import { connectToRoom, roomUrl } from '../../../src/classes/collaboration/stompRoom';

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
  readonly publish = jest.fn();
  readonly activate = jest.fn();
  readonly deactivate = jest.fn(() => Promise.resolve());

  constructor(readonly config: { brokerURL: string }) {
    FakeClient.last = this;
  }

  subscribe(topic: string, handler: Handler): void {
    this.topics.set(topic, handler);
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

  beforeEach(async () => {
    events = {
      joined: jest.fn(),
      presence: jest.fn(),
      saved: jest.fn(),
      cursor: jest.fn(),
      action: jest.fn(),
      activity: jest.fn(),
      disconnected: jest.fn(),
      closed: jest.fn(),
    };
    FakeClient.last = undefined;
    room = connectToRoom(7, events);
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
      '/topic/maps/7/cursors',
      '/app/maps/7/room',
    ]);

    client.receive('/app/maps/7/room', {
      personId: 'me',
      cursorId: 'mine',
      presence,
      version: null,
      savedByMe: false,
    });
    expect(events.joined).toHaveBeenCalledWith(
      expect.objectContaining({ personId: 'me', version: undefined }),
    );
    client.receive('/topic/maps/7', presence);
    expect(events.presence).toHaveBeenCalledWith({
      version: 1,
      people: [],
      seat: 'FREE',
      editor: undefined,
    });
    client.receive('/topic/maps/7', { type: 'saved' });
    expect(events.saved).toHaveBeenLastCalledWith({ version: undefined, mark: undefined });
    client.receive('/topic/maps/7', { type: 'saved', version: 'v2', action: 'c-1:12' });
    expect(events.saved).toHaveBeenLastCalledWith({
      version: 'v2',
      mark: { copy: 'c-1', number: 12 },
    });
    client.receive('/topic/maps/7/cursors', { cursorId: 'c', personId: 'p', x: 0, y: 5 });
    client.receive('/topic/maps/7/cursors', { cursorId: 'c', personId: 'p', x: null, y: null });
    expect(events.cursor.mock.calls.map(([{ position }]) => position)).toEqual([
      { x: 0, y: 5 },
      undefined,
    ]);
  });

  describe('what is not saved yet', () => {
    const joined = { personId: 'me', cursorId: 'mine', presence, version: 'v1', savedByMe: false };

    it('is followed only where the server knows of it: another one would close the connection', () => {
      client.connect();
      client.receive('/app/maps/7/room', joined);
      expect(events.joined).toHaveBeenLastCalledWith(
        expect.objectContaining({ liveActions: false }),
      );
      expect(client.topics.size).toBe(3);

      client.receive('/app/maps/7/room', { ...joined, liveActions: true });
      expect([...client.topics.keys()].slice(3)).toEqual([
        '/topic/maps/7/actions',
        '/topic/maps/7/activity',
      ]);
      const action = { copy: 'c', number: 2, action: {}, savedNumber: 1 };
      client.receive('/topic/maps/7/actions', { ...action, base: null });
      expect(events.action).toHaveBeenCalledWith({ ...action, base: undefined });

      const activity = { cursorId: 'c', personId: 'p', topics: [3] };
      client.receive('/topic/maps/7/activity', { ...activity, editing: 3, text: 'Dra' });
      client.receive('/topic/maps/7/activity', { ...activity, editing: null, text: null });
      expect(events.activity.mock.calls.map(([{ typing }]) => typing)).toEqual([
        { topicId: 3, text: 'Dra' },
        undefined,
      ]);
    });

    it('is sent, unless it is so large that the server would close the connection', () => {
      client.connect();
      const action = { copy: 'c', number: 2, base: 'v1', savedNumber: 1 };
      room.sendAction({ ...action, action: 'ñ'.repeat(7000) });
      room.sendAction({ ...action, action: 'small' });
      room.sendActivity({ topics: [3], typing: { topicId: 3, text: 'Dra' } });
      room.sendActivity({ topics: [], typing: undefined });
      expect(client.publish.mock.calls.map(([{ body }]) => JSON.parse(body))).toEqual([
        { ...action, action: 'small' },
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
});
