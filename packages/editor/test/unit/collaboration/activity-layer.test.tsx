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

import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import type { Designer } from '@wisemapping/mindplot';
import ActivityLayer from '../../../src/components/collaboration/ActivityLayer';
import { createEditorTheme } from '../../../src/theme';
import type {
  Collaboration,
  ParticipantActivity,
  ParticipantLock,
} from '../../../src/types/Collaboration';
import { collaborationOf, person } from './fixtures';

type Handler = (payload?: unknown) => void;

/** Handlers by event, as the designer, its screen and its layout have them. */
const createBus = () => {
  const handlers = new Map<string, Set<Handler>>();
  return {
    addEvent: (type: string, handler: Handler) =>
      handlers.set(type, (handlers.get(type) ?? new Set()).add(handler)),
    removeEvent: (type: string, handler: Handler) => handlers.get(type)?.delete(handler),
    fire: (type: string, payload?: unknown) => handlers.get(type)?.forEach((h) => h(payload)),
    count: () => [...handlers.values()].reduce((sum, set) => sum + set.size, 0),
  };
};

/** A map at twice its size, with a topic of 40 x 20 at (100, 50). */
const createDesigner = () => {
  const bus = createBus();
  const screenBus = createBus();
  const layout = createBus();
  const topic = { x: 100, visible: true };
  let selected: number[] = [0];
  const designer = {
    ...bus,
    showTypings: jest.fn(),
    getLayoutEventBus: () => layout,
    getWorkSpace: () => ({
      worldToClient: (x: number, y: number) => ({ x: x * 2, y: y * 2 }),
      getScreenManager: () => screenBus,
    }),
    getModel: () => ({
      filterSelectedTopics: () => selected.map((id) => ({ getId: () => id })),
      findTopicById: (id: number) =>
        id === 7
          ? {
              isVisible: () => topic.visible,
              getPosition: () => ({ x: topic.x, y: 50 }),
              getSize: () => ({ width: 40, height: 20 }),
            }
          : undefined,
    }),
  };
  return {
    designer: designer as unknown as Designer & { showTypings: jest.Mock },
    fire: bus.fire,
    layout,
    topic,
    select: (...ids: number[]) => {
      selected = ids;
      bus.fire('onfocus');
    },
    listeners: () => bus.count() + screenBus.count() + layout.count(),
  };
};

const show = (designer: Designer, collaboration: Collaboration) => {
  const element = (given: Collaboration) => (
    <ThemeProvider theme={createEditorTheme('light')}>
      <ActivityLayer designer={designer} collaboration={given} />
    </ThemeProvider>
  );
  const { rerender, unmount } = render(element(collaboration));
  return { update: (given: Collaboration) => rerender(element(given)), unmount };
};

describe('ActivityLayer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  describe('for whoever views the map', () => {
    const activity: ParticipantActivity = {
      cursorId: 'c',
      personId: 'ana',
      topics: [7],
      typing: undefined,
    };
    let tell: (activity: ParticipantActivity) => void;
    const viewing = collaborationOf({
      subscribeActivity: (listener) => {
        tell = listener;
        return () => undefined;
      },
    });

    it('frames the topic the editor has selected, where it is', () => {
      const { designer, topic, layout, listeners } = createDesigner();
      const { unmount } = show(designer, viewing);
      act(() => tell(activity));
      const outline = screen.getByTestId('collaboration-outline');
      expect(outline.style.transform).toBe('translate(160px, 80px)');
      expect(outline.style.width).toBe('80px');
      expect(outline).toHaveTextContent('');

      topic.x = 200;
      layout.fire('forceLayout');
      expect(outline.style.transform).toBe('translate(360px, 80px)');
      topic.visible = false;
      layout.fire('forceLayout');
      expect(outline.hidden).toBe(true);

      act(() => tell({ ...activity, topics: [] }));
      expect(screen.queryByTestId('collaboration-outline')).toBeNull();
      unmount();
      expect(listeners()).toBe(0);
    });

    it('shows the text as it is typed, with the name of who types it, and its end', () => {
      const { designer } = createDesigner();
      const { unmount } = show(designer, viewing);
      const typing = { topicId: 7, text: 'Dra' };
      act(() => tell({ ...activity, typing }));
      expect(designer.showTypings).toHaveBeenLastCalledWith([typing]);
      expect(screen.getByTestId('collaboration-outline')).toHaveTextContent('Ana Diaz');

      act(() => tell(activity));
      expect(designer.showTypings).toHaveBeenLastCalledWith([]);

      act(() => tell({ ...activity, typing }));
      unmount();
      expect(designer.showTypings).toHaveBeenLastCalledWith([]);
    });

    it('shows several people at once, each with their colour and name', () => {
      const { designer } = createDesigner();
      const people = [
        person('Ana Diaz', { id: 'ana', editing: true }),
        person('Bruno', { id: 'bruno', editing: true, color: 1 }),
      ];
      show(designer, { ...viewing, people, shared: true });
      const typing = { topicId: 7, text: 'Dra' };
      const other = { topicId: 8, text: 'Oth' };
      act(() => tell({ ...activity, typing }));
      act(() => tell({ cursorId: 'd', personId: 'bruno', topics: [], typing: other }));
      expect(designer.showTypings).toHaveBeenLastCalledWith([typing, other]);
      expect(
        screen.getAllByTestId('collaboration-outline').map(({ textContent }) => textContent),
      ).toEqual(['Ana Diaz', 'Bruno']);

      act(() => tell(activity));
      expect(designer.showTypings).toHaveBeenLastCalledWith([other]);
    });

    it('names who is writing a note or a link, which is not seen, and not who drags', () => {
      const { designer } = createDesigner();
      const lock = { cursorId: 'c', personId: 'ana', name: 'Ana Diaz' };
      let tellLocks: (locks: ParticipantLock[]) => void = () => undefined;
      show(designer, {
        ...viewing,
        subscribeLocks: (listener) => {
          tellLocks = listener;
          return () => undefined;
        },
      });
      act(() => tellLocks([{ ...lock, kind: 'note', topics: [7] }]));
      expect(screen.getByTestId('collaboration-outline')).toHaveTextContent('Ana Diaz');
      act(() => tellLocks([{ ...lock, kind: 'drag', topics: [7] }]));
      expect(screen.queryByTestId('collaboration-outline')).toBeNull();
    });

    it('takes it all off when that person stops editing', () => {
      const { designer } = createDesigner();
      const { update } = show(designer, viewing);
      act(() => tell({ ...activity, typing: { topicId: 7, text: 'Dra' } }));
      update({ ...viewing, people: [person('Ana Diaz', { id: 'ana' })] });
      expect(screen.queryByTestId('collaboration-outline')).toBeNull();
      expect(designer.showTypings).toHaveBeenLastCalledWith([]);
    });

    it('tells nothing of its own', () => {
      const { designer, select } = createDesigner();
      show(designer, viewing);
      select(7);
      jest.runAllTimers();
      expect(viewing.sendActivity).not.toHaveBeenCalled();
    });
  });

  describe('for the editor', () => {
    it('tells what is selected and typed, a few times a second, and its end at once', () => {
      const { designer, select, fire } = createDesigner();
      const sendActivity = jest.fn();
      const { unmount } = show(designer, collaborationOf({ status: 'editing', sendActivity }));
      expect(sendActivity.mock.calls).toEqual([[{ topics: [0], typing: undefined }]]);

      select(7);
      select(7);
      ['D', 'Dr', 'Dra'].forEach((text) => fire('textEdit', { typing: { topicId: 7, text } }));
      jest.advanceTimersByTime(200);
      expect(sendActivity).toHaveBeenCalledTimes(2);
      expect(sendActivity).toHaveBeenLastCalledWith({
        topics: [7],
        typing: { topicId: 7, text: 'Dra' },
      });

      fire('textEdit', { typing: { topicId: 7, text: 'Draf' } });
      fire('textEdit', { typing: undefined });
      expect(sendActivity).toHaveBeenLastCalledWith({ topics: [7], typing: undefined });
      const { length } = sendActivity.mock.calls;
      fire('modelUpdate');
      jest.runAllTimers();
      expect(sendActivity).toHaveBeenCalledTimes(length);

      unmount();
      expect(sendActivity).toHaveBeenLastCalledWith({ topics: [], typing: undefined });
    });
  });
});
