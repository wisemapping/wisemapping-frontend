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
import type { ConnectToRoom, Joined, Presence, RoomCursor } from './room';

const HEARTBEAT_MS = 10000;
const RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 30000;

/** Where the socket never opens (a proxy without WebSocket, an older API), it stops trying. */
const MAX_FIRST_ATTEMPTS = 4;

// As the server writes them: what is missing is null.
type PresenceMessage = Omit<Presence, 'editor'> & { editor: string | null };
type JoinedMessage = Omit<Joined, 'presence' | 'lastModificationTime'> & {
  presence: PresenceMessage;
  lastModificationTime: string | null;
};
type RoomMessage =
  | ({ type: 'presence' } & PresenceMessage)
  | { type: 'saved'; lastModificationTime?: string | null };
type CursorMessage = Omit<RoomCursor, 'position'> & { x: number | null; y: number | null };

const toPresence = ({ version, people, seat, editor }: PresenceMessage): Presence => ({
  version,
  people,
  seat,
  editor: editor ?? undefined,
});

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
export const connectToRoom: ConnectToRoom = (mapId, events) => {
  let client: Client | undefined;
  let left = false;
  let joinedOnce = false;
  let attempts = 0;

  const close = async (): Promise<void> => {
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
      reconnectDelay: RECONNECT_MS,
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
        if (body.type === 'presence') {
          events.presence(toPresence(body));
        } else if (body.type === 'saved') {
          events.saved(body.lastModificationTime ?? undefined);
        }
      });
      opened.subscribe(`/topic/maps/${mapId}/cursors`, (message) => {
        const { cursorId, personId, x, y } = bodyOf<CursorMessage>(message);
        events.cursor({
          cursorId,
          personId,
          position: x === null || y === null ? undefined : { x, y },
        });
      });
      opened.subscribe(`/app/maps/${mapId}/room`, (message) => {
        const joined = bodyOf<JoinedMessage>(message);
        joinedOnce = true;
        events.joined({
          ...joined,
          presence: toPresence(joined.presence),
          lastModificationTime: joined.lastModificationTime ?? undefined,
        });
      });
    };
    opened.onStompError = (frame) => {
      log.warn(`The room of the map was closed: ${frame.headers['message'] ?? ''}`);
      left = true;
      void close();
      events.closed();
    };
    opened.onWebSocketClose = () => {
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
