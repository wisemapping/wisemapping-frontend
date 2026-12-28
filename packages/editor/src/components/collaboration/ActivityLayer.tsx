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

import { ReactElement, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Designer, Typing } from '@wisemapping/mindplot';
import isEqual from 'lodash/isEqual';
import throttle from 'lodash/throttle';
import type {
  Collaboration,
  EditorActivity,
  Participant,
  ParticipantActivity,
  ParticipantLock,
} from '../../types/Collaboration';
import { ActivityName, CursorArea, TopicOutline } from './styled';

/** The least time between two activities sent: about as often as a text being typed is read. */
const SEND_MS = 200;

/** Tells what the user does on the map that is not a change of it. */
const useSendActivity = (
  designer: Designer,
  editing: boolean,
  sendActivity: Collaboration['sendActivity'],
): void => {
  useEffect(() => {
    if (!editing) {
      return undefined;
    }
    let typing: EditorActivity['typing'];
    let sent: EditorActivity = { topics: [], typing: undefined };

    const send = (activity: EditorActivity) => {
      if (!isEqual(activity, sent)) {
        sent = activity;
        sendActivity(activity);
      }
    };
    const update = throttle(() => {
      const selected = designer.getModel().filterSelectedTopics();
      send({ topics: selected.map((topic) => topic.getId()), typing });
    }, SEND_MS);
    const onChange = () => update();
    const onTextEdit = (event: { typing: EditorActivity['typing'] }) => {
      typing = event.typing;
      update();
      if (!typing) {
        // At once: the text typed is on the map already, or it was given up.
        update.flush();
      }
    };

    update();
    designer.addEvent('onfocus', onChange);
    designer.addEvent('onblur', onChange);
    designer.addEvent('modelUpdate', onChange);
    designer.addEvent('textEdit', onTextEdit);
    return () => {
      designer.removeEvent('onfocus', onChange);
      designer.removeEvent('onblur', onChange);
      designer.removeEvent('modelUpdate', onChange);
      designer.removeEvent('textEdit', onTextEdit);
      update.cancel();
      send({ topics: [], typing: undefined });
    };
  }, [designer, editing, sendActivity]);
};

type RemoteOutlineProps = {
  designer: Designer;
  topicId: number;
  person: Participant;
  typing: boolean;
};

/** A frame around a topic, that follows it. Not there while the topic is not shown. */
const RemoteOutline = ({ designer, topicId, person, typing }: RemoteOutlineProps): ReactElement => {
  const outlineRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const outline = outlineRef.current;
    if (!outline) {
      return undefined;
    }
    const canvas = designer.getWorkSpace();
    const screen = canvas.getScreenManager();
    const layout = designer.getLayoutEventBus();

    const place = () => {
      const topic = designer.getModel().findTopicById(topicId);
      outline.hidden = !topic?.isVisible();
      if (topic) {
        const { x, y } = topic.getPosition();
        const { width, height } = topic.getSize();
        const start = canvas.worldToClient(x - width / 2, y - height / 2);
        const end = canvas.worldToClient(x + width / 2, y + height / 2);
        outline.style.transform = `translate(${start.x}px, ${start.y}px)`;
        outline.style.width = `${end.x - start.x}px`;
        outline.style.height = `${end.y - start.y}px`;
      }
    };

    place();
    screen.addEvent('update', place);
    layout.addEvent('forceLayout', place);
    designer.addEvent('modelUpdate', place);
    return () => {
      screen.removeEvent('update', place);
      layout.removeEvent('forceLayout', place);
      designer.removeEvent('modelUpdate', place);
    };
  }, [designer, topicId]);

  return (
    <TopicOutline ref={outlineRef} personColor={person.color} data-testid="collaboration-outline">
      {typing && <ActivityName personColor={person.color}>{person.name}</ActivityName>}
    </TopicOutline>
  );
};

type ActivityLayerProps = {
  designer: Designer;
  collaboration: Collaboration;
};

/** What is seen on a topic of somebody who edits the map. */
type Shown = { key: string; topicId: number; person: Participant; writing: boolean };

/** Which topics the others have selected or write in, and the texts they are typing on them. */
const ActivityLayer = ({
  designer,
  collaboration: { people, status, sendActivity, subscribeActivity, subscribeLocks },
}: ActivityLayerProps): ReactElement => {
  const [activities, setActivities] = useState<readonly ParticipantActivity[]>([]);
  const [locks, setLocks] = useState<readonly ParticipantLock[]>([]);
  useSendActivity(designer, status === 'editing', sendActivity);

  useEffect(
    () =>
      subscribeActivity((activity) => {
        const isIdle = activity.topics.length === 0 && !activity.typing;
        setActivities((current) => [
          ...current.filter(({ cursorId }) => cursorId !== activity.cursorId),
          ...(isIdle ? [] : [activity]),
        ]);
      }),
    [subscribeActivity],
  );
  useEffect(() => subscribeLocks(setLocks), [subscribeLocks]);

  const editorOf = (personId: string) =>
    people.find(({ id, editing }) => editing && id === personId);

  const typings = activities.flatMap(({ personId, typing }) =>
    typing && editorOf(personId) ? [typing] : [],
  );
  const shown = new Map<string, Shown>();
  const show = (
    { cursorId, personId }: { cursorId: string; personId: string },
    topicId: number,
    writing: boolean,
  ) => {
    const person = editorOf(personId);
    if (person) {
      const key = `${cursorId}:${topicId}`;
      shown.set(key, { key, topicId, person, writing });
    }
  };
  activities.forEach((activity) => {
    activity.topics.forEach((topicId) => show(activity, topicId, false));
    if (activity.typing) {
      show(activity, activity.typing.topicId, true);
    }
  });
  // A note or a link being written is not seen: only by whom.
  locks.forEach((lock) => {
    if (lock.kind !== 'drag') {
      lock.topics.forEach((topicId) => show(lock, topicId, true));
    }
  });

  // The same texts are not drawn again each time that the page is.
  const typed = JSON.stringify(typings);
  useEffect(() => {
    designer.showTypings(JSON.parse(typed) as Typing[]);
  }, [designer, typed]);
  useEffect(() => () => designer.showTypings([]), [designer]);

  return (
    <CursorArea className="no-print" aria-hidden>
      {[...shown.values()].map(({ key, topicId, person, writing }) => (
        <RemoteOutline
          key={key}
          designer={designer}
          topicId={topicId}
          person={person}
          typing={writing}
        />
      ))}
    </CursorArea>
  );
};

export default ActivityLayer;
