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

import { Designer, StrokeStyle } from '@wisemapping/mindplot';
import type { Topic } from '@wisemapping/mindplot';
import buildNodeProperties, {
  linkProperty,
  noteProperty,
} from '../../../src/classes/model/node-properties';

/**
 * Toolbar widgets read their property models on every selection change, the
 * deselected state included: `color-picker` reads `colorModel.getValue()` while
 * rendering, and `topic-font-editor` re-reads its models from an `onblur`
 * listener. The getters therefore have to stay total when nothing is selected
 * rather than throwing from inside a render or an event dispatch.
 */
const emptySelectionDesigner = (): { designer: Designer; changeBackgroundColor: jest.Mock } => {
  const changeBackgroundColor = jest.fn();
  const designer = {
    getModel: () => ({
      selectedTopic: () => undefined,
      selectedRelationship: () => undefined,
      filterSelectedTopics: () => [],
    }),
    getThemeVariant: () => 'light',
    changeBackgroundColor,
    changeFontSize: jest.fn(),
  } as unknown as Designer;
  return { designer, changeBackgroundColor };
};

describe('buildNodeProperties with an empty selection', () => {
  it('reports a font size instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.fontSize.getValue()).not.toThrow();
    expect(properties.fontSize.getValue()).toEqual(10);
  });

  it('does not dispatch a font size change when nothing is selected', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    properties.fontSize.switchValue();

    expect(designer.changeFontSize).not.toHaveBeenCalled();
  });

  it('reports no background colour instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.fillColor.getValue()).not.toThrow();
    expect(properties.fillColor.getValue()).toBeUndefined();
  });

  it('keeps the background colour setter wired to the designer', () => {
    const { designer, changeBackgroundColor } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    properties.fillColor.setValue('#ff0000');

    expect(changeBackgroundColor).toHaveBeenCalledWith('#ff0000');
  });

  it('reports an empty link instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.link.getValue()).not.toThrow();
    expect(properties.link.getValue()).toEqual('');
    expect(() => properties.link.setValue('https://example.com')).not.toThrow();
  });

  it('reports no note instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.note.getValue()).not.toThrow();
    expect(properties.note.getValue()).toBeUndefined();
    expect(() => properties.note.setValue('a note')).not.toThrow();
  });

  it('reports a font style instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.fontStyle.getValue()).not.toThrow();
    expect(properties.fontStyle.getValue()).toEqual('normal');
  });

  it('falls back to the relationship model defaults instead of throwing', () => {
    const { designer } = emptySelectionDesigner();
    const properties = buildNodeProperties(designer);

    expect(() => properties.relationshipStrokeStyle.getValue()).not.toThrow();
    expect(properties.relationshipStrokeStyle.getValue()).toEqual(StrokeStyle.DASHED);
  });
});

describe('linkProperty and noteProperty', () => {
  const topicWith = () => {
    const setLinkValue = jest.fn();
    const setNoteValue = jest.fn();
    const topic = { setLinkValue, setNoteValue } as unknown as Topic;
    return { topic, setLinkValue, setNoteValue };
  };

  it.each([
    ['a link', 'https://example.com', 'https://example.com'],
    ['blank text', '  ', undefined],
    ['nothing (Delete)', undefined, undefined],
  ])('given %s, sets the link to %p', (_case, value, expected) => {
    const { topic, setLinkValue } = topicWith();
    linkProperty(() => topic).setValue(value);
    expect(setLinkValue).toHaveBeenCalledWith(expected);
  });

  it.each([
    ['a note', 'text', 'text'],
    ['blank text', '  ', undefined],
    ['nothing (Delete)', undefined, undefined],
  ])('given %s, sets the note to %p', (_case, value, expected) => {
    const { topic, setNoteValue } = topicWith();
    noteProperty(() => topic).setValue(value);
    expect(setNoteValue).toHaveBeenCalledWith(expected);
  });
});
