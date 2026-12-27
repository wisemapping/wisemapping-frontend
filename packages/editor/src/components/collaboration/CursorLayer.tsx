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

import { ReactElement, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { Designer } from '@wisemapping/mindplot';
import throttle from 'lodash/throttle';
import type { Collaboration, Participant } from '../../types/Collaboration';
import { initialsOf } from './initials';
import type { RemoteCursors } from './RemoteCursors';
import { CursorArea, CursorMarker, CursorName, CursorTag, PersonAvatar } from './styled';

/** How long the name stays once a cursor is still. */
const NAME_MS = 3000;

/** The least time between two positions sent. */
const SEND_MS = 100;

type RemoteCursorProps = {
  designer: Designer;
  cursors: RemoteCursors;
  cursorId: string;
  person: Participant;
  highlighted: boolean;
};

const RemoteCursor = ({
  designer,
  cursors,
  cursorId,
  person,
  highlighted,
}: RemoteCursorProps): ReactElement => {
  const markerRef = useRef<HTMLDivElement>(null);

  // Placed on the element itself: it moves many times a second, with no need to render again.
  useLayoutEffect(() => {
    const marker = markerRef.current;
    if (!marker) {
      return undefined;
    }
    const canvas = designer.getWorkSpace();
    let stillTimer: number | undefined;

    const place = (gliding: boolean) => {
      const position = cursors.positionOf(cursorId);
      if (position) {
        const { x, y } = canvas.worldToClient(position.x, position.y);
        marker.dataset['gliding'] = String(gliding);
        marker.style.transform = `translate(${x}px, ${y}px)`;
      }
    };
    const showName = () => {
      marker.dataset['moving'] = 'true';
      window.clearTimeout(stillTimer);
      stillTimer = window.setTimeout(() => {
        marker.dataset['moving'] = 'false';
      }, NAME_MS);
    };
    const onCanvasMoved = () => place(false);

    place(false);
    showName();
    const stopFollowing = cursors.onMove(cursorId, () => {
      place(true);
      showName();
    });
    const screen = canvas.getScreenManager();
    screen.addEvent('update', onCanvasMoved);
    return () => {
      window.clearTimeout(stillTimer);
      stopFollowing();
      screen.removeEvent('update', onCanvasMoved);
    };
  }, [designer, cursors, cursorId]);

  return (
    <CursorMarker
      ref={markerRef}
      personColor={person.color}
      data-highlighted={highlighted}
      data-testid="collaboration-cursor"
    >
      <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden>
        <path d="M1 1 L1 16 L5 12.5 L8 19 L11 17.7 L8 11.5 L14 11 Z" fill="currentColor" />
      </svg>
      <CursorTag>
        <PersonAvatar personColor={person.color} small>
          {initialsOf(person.name)}
        </PersonAvatar>
        <CursorName personColor={person.color} data-cursor-name>
          {person.name}
        </CursorName>
      </CursorTag>
    </CursorMarker>
  );
};

/** Tells where the user's pointer is on the map, while the map is shown. */
const useSendCursor = (designer: Designer, sendCursor: Collaboration['sendCursor']): void => {
  useEffect(() => {
    const container = designer.getContainer();
    const send = throttle((x: number, y: number) => {
      sendCursor(designer.getWorkSpace().clientToWorld(x, y));
    }, SEND_MS);
    const onMove = (event: PointerEvent) => send(event.clientX, event.clientY);
    const hide = () => {
      send.cancel();
      sendCursor(undefined);
    };

    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', hide);
    return () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', hide);
      hide();
    };
  }, [designer, sendCursor]);
};

type CursorLayerProps = {
  designer: Designer;
  collaboration: Collaboration;
  cursors: RemoteCursors;
};

/** The pointers of the others on the map, in its coordinates: over the same topic at any zoom. */
const CursorLayer = ({
  designer,
  collaboration: { people, sendCursor },
  cursors,
}: CursorLayerProps): ReactElement => {
  const shown = useSyncExternalStore(cursors.subscribe, cursors.getShown);
  const highlighted = useSyncExternalStore(cursors.subscribe, cursors.getHighlighted);
  useSendCursor(designer, sendCursor);

  return (
    <CursorArea className="no-print" aria-hidden>
      {shown.map(({ cursorId, personId }) => {
        const person = people.find(({ id }) => id === personId);
        return (
          person && (
            <RemoteCursor
              key={cursorId}
              designer={designer}
              cursors={cursors}
              cursorId={cursorId}
              person={person}
              highlighted={personId === highlighted}
            />
          )
        );
      })}
    </CursorArea>
  );
};

export default CursorLayer;
