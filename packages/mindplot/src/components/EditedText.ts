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
import type { Text } from '@wisemapping/web2d';
import type Designer from './Designer';
import type { TypingEvent } from './Designer';
import type PositionType from './PositionType';
import type SizeType from './SizeType';
import type StickyNote from './StickyNote';
import type Topic from './Topic';

/** Where something is on the map: its top left corner, and its size. */
export type Box = PositionType & SizeType;

/** What the text editor needs of what it is open on: a topic or a sticky note. */
export type EditedText = {
  readonly topic?: Topic;
  readonly note?: StickyNote;
  getDesigner(): Designer | undefined;
  /** The text it has. Undefined when it has none, whatever is shown then. */
  getText(): string | undefined;
  /** Shows a text while it is typed: it is not a change of the map yet. */
  setText(text: string | undefined): void;
  getTextShape(): Text;
  getBox(): Box;
  /** Changes the map. */
  commit(text: string): void;
  /** Its size changed: the map makes room for it. */
  layOut(): void;
  /** What the designer tells of the text while it is typed. */
  typing(text: string | undefined): TypingEvent;
};

export const boxOf = (topic: Pick<Topic, 'getPosition' | 'getSize'>): Box => {
  const { x, y } = topic.getPosition();
  const { width, height } = topic.getSize();
  return { x: x - width / 2, y: y - height / 2, width, height };
};

export const textOfTopic = (topic: Topic): EditedText => ({
  topic,
  getDesigner: () => topic.getDesigner(),
  // Of the model: getText() falls back to the theme placeholder for empty topics ...
  getText: () => topic.getModel().getText(),
  setText: (text) => topic.setText(text),
  getTextShape: () => topic.getOrBuildTextShape(),
  getBox: () => boxOf(topic),
  commit: (text) => {
    const topicId = topic.getId();
    const actionDispatcher = topic.getActionDispatcher();

    // Safety check: Verify the topic still exists in the designer before updating
    // This prevents errors when the editor is connected to a topic that's being modified/removed
    const { designer } = actionDispatcher.getCommandContext();
    const topicExists = designer
      .getModel()
      .getTopics()
      .some((other) => other.getId() === topicId);
    if (topicExists) {
      actionDispatcher.changeTextToTopic([topicId], text);
    }
  },
  layOut: () => topic.getLayoutEventBus().fireEvent('forceLayout'),
  typing: (text) => ({
    typing: text === undefined ? undefined : { topicId: topic.getId(), text },
  }),
});

export const textOfStickyNote = (note: StickyNote): EditedText => ({
  note,
  getDesigner: () => note.getDesigner(),
  getText: () => note.getModel().getText(),
  setText: (text) => note.setText(text),
  getTextShape: () => note.getTextShape(),
  getBox: () => note.getBox(),
  commit: (text) => {
    const designer = note.getDesigner();
    if (designer.getModel().findStickyNoteById(note.getId())) {
      designer.getActionDispatcher().changeTextToStickyNote(note.getId(), text);
    }
  },
  // It hangs from nothing, and nothing makes room for it.
  layOut: () => undefined,
  // The others get its text once it is on the map.
  typing: (text) => ({
    typing: undefined,
    ...(text !== undefined && { stickyNoteId: note.getId() }),
  }),
});
