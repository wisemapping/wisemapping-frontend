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

import '../css/viewmode.css';
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { LocalStorageManager } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import Editor, { useEditor } from '../../../../src';
import type {
  Collaboration,
  EditorOptions,
  ParticipantActivity,
  ParticipantCursor,
} from '../../../../src';
import MapInfoImpl from './MapInfoImpl';
import { createMockThemeVariantStorage } from './MockThemeVariantStorage';

/** The other people on the map, moved by whoever opens the page: from a spec, or its console. */
class PretendRoom {
  private readonly listeners = new Set<() => void>();

  private readonly cursorListeners = new Set<(cursor: ParticipantCursor) => void>();

  private readonly activityListeners = new Set<(activity: ParticipantActivity) => void>();

  claims = 0;

  designer: Designer | undefined;

  state: Collaboration = {
    people: [
      { id: 'ana', name: 'Ana Diaz', color: 0, canEdit: true, editing: true },
      { id: 'bruno', name: 'Bruno Costa', color: 1, canEdit: true, editing: false },
      { id: 'me', name: 'Carla Rossi', color: 2, canEdit: true, editing: false },
    ],
    me: 'me',
    status: 'viewing',
    shared: false,
    seat: 'held',
    editorName: 'Ana Diaz',
    becameEditor: false,
    startEditing: undefined,
    loadLatest: () => undefined,
    sendCursor: () => undefined,
    subscribeCursors: (listener) => {
      this.cursorListeners.add(listener);
      return () => this.cursorListeners.delete(listener);
    },
    sendActivity: () => undefined,
    subscribeActivity: (listener) => {
      this.activityListeners.add(listener);
      return () => this.activityListeners.delete(listener);
    },
    workOn: () => undefined,
    subscribeLocks: () => () => undefined,
    subscribeRefusals: () => () => undefined,
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getState = (): Collaboration => this.state;

  update(change: Partial<Collaboration>): void {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  join(name: string): void {
    const { people } = this.state;
    const person = {
      id: name.toLowerCase(),
      name,
      color: people.length,
      canEdit: true,
      editing: false,
    };
    this.update({ people: [...people, person] });
  }

  /** The editor closes the map. */
  free(): void {
    this.update({
      people: this.state.people.filter(({ editing }) => !editing),
      seat: 'free',
      editorName: undefined,
      startEditing: () => {
        this.claims += 1;
      },
    });
  }

  /** The editor has a topic selected, and may be typing its text. */
  workOn(topicId: number, text?: string): void {
    const typing = text === undefined ? undefined : { topicId, text };
    this.activityListeners.forEach((listener) =>
      listener({ cursorId: 'cursor-ana', personId: 'ana', topics: [topicId], typing }),
    );
  }

  /** Puts the pointer of a person on the centre of a topic. */
  pointAt(personId: string, topicId: number): void {
    const position = this.designer?.getModel().findTopicById(topicId)?.getPosition();
    this.cursorListeners.forEach((listener) =>
      listener({ cursorId: `cursor-${personId}`, personId, position }),
    );
  }
}

const room = new PretendRoom();
Object.assign(window, { room });

const persistence = new LocalStorageManager('/map-render/samples/{id}.wxml', false, undefined);
const options: EditorOptions = {
  mode: 'edition-viewer',
  locale: 'en',
  enableKeyboardEvents: true,
  enableAppBar: true,
};
const mapInfo = new MapInfoImpl('welcome', 'Product roadmap', 'Ana Diaz');
const themeVariantStorage = createMockThemeVariantStorage();

const Playground = () => {
  const collaboration = useSyncExternalStore(room.subscribe, room.getState);
  const editor = useEditor({ mapInfo, options, persistenceManager: persistence });
  room.designer = editor.model?.getDesigner();
  return (
    <Editor
      config={editor}
      onAction={(action) => console.log('action called:', action)}
      themeVariantStorage={themeVariantStorage}
      collaboration={collaboration}
    />
  );
};

createRoot(document.getElementById('root')!).render(<Playground />);
