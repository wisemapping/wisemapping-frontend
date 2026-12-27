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
import type { Designer } from '@wisemapping/mindplot';
import isEqual from 'lodash/isEqual';
import throttle from 'lodash/throttle';
import type {
  Collaboration,
  EditorActivity,
  Participant,
  ParticipantActivity,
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

/** Which topics the editor of the map has selected, and the text they are typing on it. */
const ActivityLayer = ({
  designer,
  collaboration: { people, status, sendActivity, subscribeActivity },
}: ActivityLayerProps): ReactElement => {
  const [activity, setActivity] = useState<ParticipantActivity | undefined>(undefined);
  useSendActivity(designer, status === 'editing', sendActivity);

  // Only one person edits the map: the last activity is theirs.
  useEffect(() => subscribeActivity(setActivity), [subscribeActivity]);

  const editor =
    status === 'viewing'
      ? people.find(({ id, editing }) => editing && id === activity?.personId)
      : undefined;
  const typing = editor && activity?.typing;
  const typedTopic = typing?.topicId;
  const topics = new Set(editor ? activity?.topics : []);
  if (typedTopic !== undefined) {
    topics.add(typedTopic);
  }

  useEffect(() => {
    designer.showTyping(typing);
  }, [designer, typing]);
  useEffect(() => () => designer.showTyping(undefined), [designer]);

  return (
    <CursorArea className="no-print" aria-hidden>
      {editor &&
        [...topics].map((topicId) => (
          <RemoteOutline
            key={topicId}
            designer={designer}
            topicId={topicId}
            person={editor}
            typing={topicId === typedTopic}
          />
        ))}
    </CursorArea>
  );
};

export default ActivityLayer;
