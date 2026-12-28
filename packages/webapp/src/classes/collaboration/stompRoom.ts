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

import type { Client, IMessage } from '@stomp/stompjs';
import AppConfig from '../app-config';
import JwtTokenConfig from '../jwt-token-config';
import { appLogger as log } from '../../utils/logger';
import type {
  ConnectToRoom,
  Joined,
  LiveState,
  Presence,
  RoomAction,
  RoomCursor,
  RoomLive,
  RoomLock,
  RoomLocks,
  RejectionReason,
} from './room';

const HEARTBEAT_MS = 10000;
const RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;
/** How long the API may take to answer who connects, and who enters the room. */
export const ANSWER_MS = 15000;

/** Where the socket never opens (a proxy without WebSocket, an older API), it stops trying. */
const MAX_FIRST_ATTEMPTS = 4;

/** The server closes the connection on a message over 512 KB. */
const MAX_MESSAGE_BYTES = 500 * 1024;

/** The text being typed is only shown: a very long one is not. */
const MAX_ACTIVITY_BYTES = 12 * 1024;

// As the server writes them: what is missing is null.
type PresenceMessage = Omit<Presence, 'editor' | 'people' | 'shared'> & {
  // An API from before a map was edited by several people at once does not send `tabs` nor `shared`.
  people: (Omit<Presence['people'][number], 'tabs'> & { tabs?: number })[];
  editor: string | null;
  shared?: boolean;
};
type LocksMessage = {
  version: number;
  locks: (Omit<RoomLock, 'kind' | 'target'> & { kind: string; target: number | null })[];
  refused: { cursorId: string; request: number } | null;
};
type LiveMessage = Omit<LiveState, 'actions' | 'locks'> & {
  actions: RoomAction[] | null;
  locks: LocksMessage;
};
type JoinedMessage = {
  personId: string;
  cursorId: string;
  presence: PresenceMessage;
  version: string | null;
  live?: LiveMessage | null;
  idSlot?: number;
  idSlots?: number;
};
type SavedMessage = { version?: string | null; epoch?: number; seq?: number };
type ActivityMessage = {
  cursorId: string;
  personId: string;
  topics: number[];
  editing: number | null;
  text: string | null;
};
type RoomMessage =
  | ({ type: 'presence' } & PresenceMessage)
  | ({ type: 'saved' } & SavedMessage)
  | ({ type: 'live' | 'live-ended' } & RoomLive)
  | ({ type: 'locks' } & LocksMessage);
type RejectedMessage = { copy: string; number: number; rejected: true; reason?: string | null };
type ActionMessage = RoomAction | RejectedMessage;
type CursorMessage = Omit<RoomCursor, 'position'> & { x: number | null; y: number | null };

const toPresence = (message: PresenceMessage): Presence => ({
  version: message.version,
  people: message.people.map((person) => ({ ...person, tabs: person.tabs ?? 1 })),
  seat: message.seat,
  editor: message.editor ?? undefined,
  shared: message.shared ?? false,
});

const toReason = (reason: string | null | undefined): RejectionReason => {
  const known = reason?.toLowerCase();
  // An older API does not tell it: most often somebody else works there.
  return known === 'content' || known === 'size' || known === 'permission' ? known : 'locked';
};

const toLocks = ({ version, locks, refused }: LocksMessage): RoomLocks => ({
  version,
  locks: locks.map(({ kind, target, ...lock }) => ({
    ...lock,
    kind: kind.toLowerCase() as RoomLock['kind'],
    target: target ?? undefined,
  })),
  refused: refused ?? undefined,
});

const toJoined = (message: JoinedMessage): Joined => {
  const { personId, cursorId, presence, version, live, idSlot, idSlots } = message;
  return {
    personId,
    cursorId,
    presence: toPresence(presence),
    version: version ?? undefined,
    live: live
      ? { ...live, actions: live.actions ?? undefined, locks: toLocks(live.locks) }
      : undefined,
    idSlot:
      idSlot !== undefined && idSlots !== undefined ? { slot: idSlot, slots: idSlots } : undefined,
  };
};

const bodyOf = <T>(message: IMessage): T => JSON.parse(message.body) as T;

/** The WebSocket of the API: `https://host` gives `wss://host/api/ws`. */
export const roomUrl = (apiBaseUrl: string): string => {
  const url = new URL(`${apiBaseUrl}/api/ws`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
};

/**
 * Enters the room of a map over STOMP. A lost connection is opened again, and the room entered
 * again, until leave(). The library is loaded here: only who edits a shared map needs it.
 */
export const connectToRoom: ConnectToRoom = (mapId, events, arrival) => {
  let client: Client | undefined;
  let left = false;
  let joinedOnce = false;
  let attempts = 0;
  let answerTimer: number | undefined;

  const close = async (): Promise<void> => {
    window.clearTimeout(answerTimer);
    try {
      await client?.deactivate();
    } catch (error) {
      log.warn('The room could not be closed', error);
    }
  };

  const send = (action: string, body: object = {}) => {
    if (client?.connected) {
      client.publish({
        destination: `/app/maps/${mapId}/${action}`,
        body: JSON.stringify(body),
      });
    }
  };

  const sendIfSmall = (action: string, body: object, maxBytes: number): boolean => {
    const isSmall = new Blob([JSON.stringify(body)]).size <= maxBytes;
    if (isSmall) {
      send(action, body);
    }
    return isSmall;
  };

  const open = async (): Promise<void> => {
    const { Client, ReconnectionTimeMode, TickerStrategy } = await import('@stomp/stompjs');
    if (left) {
      return;
    }
    const opened = new Client({
      brokerURL: roomUrl(AppConfig.getApiBaseUrl()),
      heartbeatIncoming: HEARTBEAT_MS,
      heartbeatOutgoing: HEARTBEAT_MS,
      // Browsers slow down the timers of a hidden tab: the connection would be taken for lost.
      heartbeatStrategy: TickerStrategy.Worker,
      connectionTimeout: ANSWER_MS,
      // Not the same for everybody: as the API starts again, all the maps come back to it.
      reconnectDelay: RECONNECT_MS * (0.5 + Math.random()),
      maxReconnectDelay: MAX_RECONNECT_MS,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
    });
    client = opened;

    opened.beforeConnect = () => {
      attempts += 1;
      // Read each time: the session may have been renewed since.
      opened.connectHeaders = {
        Authorization: `Bearer ${JwtTokenConfig.retreiveToken() ?? ''}`,
      };
    };
    opened.onConnect = () => {
      // The topics first, so that nothing is missed between the answer and them.
      opened.subscribe(`/topic/maps/${mapId}`, (message) => {
        const body = bodyOf<RoomMessage>(message);
        switch (body.type) {
          case 'presence':
            events.presence(toPresence(body));
            break;
          case 'saved':
            events.saved({
              version: body.version ?? undefined,
              epoch: body.epoch ?? 0,
              seq: body.seq ?? 0,
            });
            break;
          case 'live':
            events.live(body);
            break;
          case 'live-ended':
            events.liveEnded(body);
            break;
          case 'locks':
            events.locks(toLocks(body));
            break;
        }
      });
      opened.subscribe(`/topic/maps/${mapId}/actions`, (message) => {
        const body = bodyOf<ActionMessage>(message);
        if ('rejected' in body) {
          events.rejected({ copy: body.copy, number: body.number, reason: toReason(body.reason) });
        } else if (body.seq !== undefined) {
          // An API from before sends here changes that were not accepted by anybody.
          events.action(body);
        }
      });
      opened.subscribe(`/topic/maps/${mapId}/activity`, (message) => {
        const { cursorId, personId, topics, editing, text } = bodyOf<ActivityMessage>(message);
        const typing = editing === null ? undefined : { topicId: editing, text: text ?? '' };
        events.activity({ cursorId, personId, topics, typing });
      });
      opened.subscribe(`/topic/maps/${mapId}/cursors`, (message) => {
        const { cursorId, personId, x, y } = bodyOf<CursorMessage>(message);
        events.cursor({
          cursorId,
          personId,
          position: x === null || y === null ? undefined : { x, y },
        });
      });
      // The API may fail as it lets somebody in, and then it does not say so.
      window.clearTimeout(answerTimer);
      answerTimer = window.setTimeout(() => opened.forceDisconnect(), ANSWER_MS);
      const { copy, position } = arrival();
      opened.subscribe(
        `/app/maps/${mapId}/room`,
        (message) => {
          window.clearTimeout(answerTimer);
          joinedOnce = true;
          events.joined(toJoined(bodyOf<JoinedMessage>(message)));
        },
        {
          shares: 'true',
          copy,
          ...(position && { position: `${position.epoch}:${position.seq}` }),
        },
      );
    };
    opened.onStompError = (frame) => {
      log.warn(`The room of the map was closed: ${frame.headers['message'] ?? ''}`);
      left = true;
      void close();
      events.closed();
    };
    opened.onWebSocketClose = () => {
      window.clearTimeout(answerTimer);
      if (left) {
        return;
      }
      events.disconnected();
      if (!joinedOnce && attempts >= MAX_FIRST_ATTEMPTS) {
        left = true;
        void close();
        events.closed();
      }
    };
    opened.activate();
  };

  open().catch((error) => {
    log.error('The room of the map could not be entered', error);
    events.closed();
  });

  return {
    moveCursor: (position) =>
      send('cursor', position ? { x: position.x, y: position.y } : { x: null, y: null }),
    sendAction: (action) => sendIfSmall('action', action, MAX_MESSAGE_BYTES),
    lock: (request, work) =>
      send(
        'lock',
        work
          ? {
              request,
              kind: work.kind.toUpperCase(),
              topics: work.topics,
              target: work.target ?? null,
            }
          : { request },
      ),
    sendActivity: ({ topics, typing }) => {
      sendIfSmall(
        'activity',
        { topics, editing: typing?.topicId ?? null, text: typing?.text ?? null },
        MAX_ACTIVITY_BYTES,
      );
    },
    reconnect: () => {
      if (client?.connected && !left) {
        client.forceDisconnect();
      }
    },
    claim: () => send('claim'),
    leave: async () => {
      if (!left) {
        left = true;
        send('leave');
        await close();
      }
    },
  };
};
