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

import type { Designer } from '@wisemapping/mindplot';
import buildNodeProperties from '../../../src/classes/model/node-properties';
import { SwitchValueDirection } from '../../../src/classes/model/value-stepper';

jest.mock('@wisemapping/mindplot', () => ({
  StrokeStyle: { SOLID: 'solid', DASHED: 'dashed', DOTTED: 'dotted' },
}));

type TopicProps = {
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  fontFamily?: string;
  fontColor?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderStyle?: string | undefined;
  connectionColor?: string;
  connectionStyle?: number;
  shapeType?: string;
  textWidth?: number;
  link?: string;
  note?: string;
  emoji?: string;
  galleryIcon?: string;
  boundaryStyle?: string;
  boundaryColor?: string;
  boundaryText?: string;
};

const fakeTopic = (props: TopicProps = {}) => {
  const topic = {
    getFontSize: () => props.fontSize,
    getFontWeight: () => props.fontWeight,
    getFontStyle: () => props.fontStyle,
    getFontFamily: () => props.fontFamily,
    getFontColor: jest.fn(() => props.fontColor),
    getBackgroundColor: jest.fn(() => props.backgroundColor),
    getBorderColor: jest.fn(() => props.borderColor),
    getBorderStyle: () => props.borderStyle,
    getConnectionColor: jest.fn(() => props.connectionColor),
    getLinkValue: () => props.link,
    setLinkValue: jest.fn(),
    getNoteValue: () => props.note,
    setNoteValue: jest.fn(),
    getImageEmojiChar: () => props.emoji,
    getImageGalleryIconName: () => props.galleryIcon,
    getModel: () => ({
      getConnectionStyle: () => props.connectionStyle,
      getShapeType: () => props.shapeType,
      getTextWidth: () => props.textWidth,
      // The topic's own values, as the map sets them (undefined when the theme decides).
      getFontFamily: () => props.fontFamily,
      getFontColor: () => props.fontColor,
      getBoundaryStyle: () => props.boundaryStyle,
      getBoundaryColor: () => props.boundaryColor,
      getBoundaryText: () => props.boundaryText,
    }),
  };
  return topic;
};

type FakeTopic = ReturnType<typeof fakeTopic>;

type RelationshipProps = {
  strokeColor?: string;
  strokeStyle?: string;
  endArrow?: boolean;
  startArrow?: boolean;
};

const fakeRelationship = (props: RelationshipProps) => ({
  getModel: () => ({
    getStrokeColor: () => props.strokeColor,
    getStrokeStyle: () => props.strokeStyle,
    getEndArrow: () => props.endArrow,
    getStartArrow: () => props.startArrow,
  }),
});

const DESIGNER_METHODS = [
  'changeFontWeight',
  'changeFontSize',
  'changeBackgroundColor',
  'changeImageEmojiChar',
  'changeImageGalleryIconName',
  'changeTheme',
  'changeBorderColor',
  'changeBorderStyle',
  'changeFontColor',
  'addIconType',
  'changeFontFamily',
  'changeFontStyle',
  'changeConnectionStyle',
  'changeConnectionColor',
  'changeRelationshipColor',
  'changeRelationshipStrokeStyle',
  'changeRelationshipEndArrow',
  'changeRelationshipStartArrow',
  'changeShapeType',
  'changeTextWidth',
  'changeLayout',
  'changeBoundary',
  'changeStickyNoteColor',
] as const;

type DesignerMethod = (typeof DESIGNER_METHODS)[number];

const setup = (
  options: {
    topics?: FakeTopic[];
    relationship?: ReturnType<typeof fakeRelationship>;
    /** The colours of the selected sticky notes. */
    stickyNotes?: string[];
    variant?: string;
    theme?: string;
    layout?: string;
  } = {},
) => {
  const topics = options.topics ?? [];
  const spies = Object.fromEntries(DESIGNER_METHODS.map((m) => [m, jest.fn()])) as Record<
    DesignerMethod,
    jest.Mock
  >;
  const designer = {
    ...spies,
    getModel: () => ({
      selectedTopic: () => topics[0],
      selectedRelationship: () => options.relationship,
      filterSelectedTopics: () => topics,
      filterSelectedStickyNotes: () =>
        (options.stickyNotes ?? []).map((color) => ({
          getModel: () => ({ getColor: () => color }),
        })),
    }),
    getThemeVariant: () => options.variant ?? 'light',
    getMindmap: () => ({ getTheme: () => options.theme ?? 'prism' }),
    getLayout: () => options.layout ?? 'mindmap',
  } as unknown as Designer;
  return { properties: buildNodeProperties(designer), spies, topics };
};

describe('buildNodeProperties font models', () => {
  it('reports the selected topic font weight as a string', () => {
    const { properties } = setup({ topics: [fakeTopic({ fontWeight: 'bold' })] });
    expect(properties.fontWeight.getValue()).toBe('bold');
  });

  it('toggles the font weight through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.fontWeight.switchValue();
    expect(spies.changeFontWeight).toHaveBeenCalledTimes(1);
  });

  it('reports the selected topic font size', () => {
    const { properties } = setup({ topics: [fakeTopic({ fontSize: 15 })] });
    expect(properties.fontSize.getValue()).toBe(15);
  });

  it('falls back to the default size when the topic has none', () => {
    const { properties } = setup({ topics: [fakeTopic()] });
    expect(properties.fontSize.getValue()).toBe(10);
  });

  it('steps the font size up to the next size', () => {
    const { properties, spies } = setup({ topics: [fakeTopic({ fontSize: 8 })] });
    properties.fontSize.switchValue(SwitchValueDirection.up);
    expect(spies.changeFontSize).toHaveBeenCalledWith(10);
  });

  it('steps the font size down to the previous size', () => {
    const { properties, spies } = setup({ topics: [fakeTopic({ fontSize: 10 })] });
    properties.fontSize.switchValue(SwitchValueDirection.down);
    expect(spies.changeFontSize).toHaveBeenCalledWith(8);
  });

  it('keeps the largest size when stepping up past it', () => {
    const { properties, spies } = setup({ topics: [fakeTopic({ fontSize: 15 })] });
    properties.fontSize.switchValue(SwitchValueDirection.up);
    expect(spies.changeFontSize).toHaveBeenCalledWith(15);
  });

  it('re-applies the current size when no direction is given', () => {
    const { properties, spies } = setup({ topics: [fakeTopic({ fontSize: 6 })] });
    properties.fontSize.switchValue();
    expect(spies.changeFontSize).toHaveBeenCalledWith(6);
  });

  it('reports the font family shared by every selected topic', () => {
    const { properties } = setup({
      topics: [fakeTopic({ fontFamily: 'Arial' }), fakeTopic({ fontFamily: 'Arial' })],
    });
    expect(properties.fontFamily.getValue()).toBe('Arial');
  });

  it('reports no font family when the selected topics disagree', () => {
    const { properties } = setup({
      topics: [fakeTopic({ fontFamily: 'Arial' }), fakeTopic({ fontFamily: 'Verdana' })],
    });
    expect(properties.fontFamily.getValue()).toBeUndefined();
  });

  it('reports no font family with nothing selected', () => {
    const { properties } = setup();
    expect(properties.fontFamily.getValue()).toBeUndefined();
  });

  it('changes the font family, and clears it on undefined or an empty choice', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.fontFamily.setValue('Verdana');
    properties.fontFamily.setValue(undefined);
    properties.fontFamily.setValue('');
    expect(spies.changeFontFamily.mock.calls).toEqual([['Verdana'], [undefined], [undefined]]);
  });

  it('reports the font style, normal when nothing is selected', () => {
    expect(
      setup({ topics: [fakeTopic({ fontStyle: 'italic' })] }).properties.fontStyle.getValue(),
    ).toBe('italic');
    expect(setup().properties.fontStyle.getValue()).toBe('normal');
  });

  it('toggles the font style through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.fontStyle.switchValue();
    expect(spies.changeFontStyle).toHaveBeenCalledTimes(1);
  });

  it("reports the topic's own font colour", () => {
    const { properties } = setup({ topics: [fakeTopic({ fontColor: '#ffffff' })] });
    expect(properties.fontColor.getValue()).toBe('#ffffff');
  });

  it('reports no font colour when the theme decides it', () => {
    const { properties } = setup({ topics: [fakeTopic()] });
    expect(properties.fontColor.getValue()).toBeUndefined();
  });

  it('changes the font colour through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.fontColor.setValue('#00ff00');
    expect(spies.changeFontColor).toHaveBeenCalledWith('#00ff00');
  });
});

describe('buildNodeProperties topic colour and border models', () => {
  it('reads the background colour of the selected topic for the variant', () => {
    const topic = fakeTopic({ backgroundColor: '#123456' });
    const { properties } = setup({ topics: [topic], variant: 'dark' });
    expect(properties.fillColor.getValue()).toBe('#123456');
    expect(topic.getBackgroundColor).toHaveBeenCalledWith('dark');
  });

  it('reads a border colour shared by the selection, for the variant', () => {
    const a = fakeTopic({ borderColor: '#aaaaaa' });
    const b = fakeTopic({ borderColor: '#aaaaaa' });
    const { properties } = setup({ topics: [a, b], variant: 'light' });
    expect(properties.borderColor.getValue()).toBe('#aaaaaa');
    expect(a.getBorderColor).toHaveBeenCalledWith('light');
  });

  it('reads no border colour for a mixed selection', () => {
    const { properties } = setup({
      topics: [fakeTopic({ borderColor: '#aaaaaa' }), fakeTopic({ borderColor: '#bbbbbb' })],
    });
    expect(properties.borderColor.getValue()).toBeUndefined();
  });

  it('changes the border colour through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.borderColor.setValue('#cccccc');
    properties.borderColor.setValue(undefined);
    expect(spies.changeBorderColor).toHaveBeenNthCalledWith(1, '#cccccc');
    expect(spies.changeBorderColor).toHaveBeenNthCalledWith(2, undefined);
  });

  it.each([
    ['solid', 'solid'],
    ['dashed', 'dashed'],
    ['dotted', 'dotted'],
    ['wavy', undefined],
    [undefined, undefined],
  ])('maps a %p border style to %p', (style, expected) => {
    const { properties } = setup({ topics: [fakeTopic({ borderStyle: style })] });
    expect(properties.borderStyle.getValue()).toBe(expected);
  });

  it('changes the border style through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.borderStyle.setValue('dotted' as never);
    expect(spies.changeBorderStyle).toHaveBeenCalledWith('dotted');
  });

  it('reports the shared shape, mapping none to no shape', () => {
    expect(
      setup({ topics: [fakeTopic({ shapeType: 'rectangle' })] }).properties.shape.getValue(),
    ).toBe('rectangle');
    expect(
      setup({ topics: [fakeTopic({ shapeType: 'none' })] }).properties.shape.getValue(),
    ).toBeUndefined();
  });

  it('changes the shape through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.shape.setValue('elipse' as never);
    expect(spies.changeShapeType).toHaveBeenCalledWith('elipse');
  });

  it('reports a width when any of the selected topics has one, and takes it away', () => {
    const { properties, spies } = setup({ topics: [fakeTopic(), fakeTopic({ textWidth: 120 })] });
    expect(properties.textWidth.getValue()).toBe(120);
    properties.textWidth.setValue(undefined);
    expect(spies.changeTextWidth).toHaveBeenCalledWith(undefined);
    expect(setup({ topics: [fakeTopic()] }).properties.textWidth.getValue()).toBeUndefined();
  });
});

describe('buildNodeProperties connection models', () => {
  it('reads the connection style set on the topic model', () => {
    const { properties } = setup({ topics: [fakeTopic({ connectionStyle: 3 })] });
    expect(properties.connectionStyle.getValue()).toBe(3);
    expect(setup().properties.connectionStyle.getValue()).toBeUndefined();
  });

  it('changes the connection style through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.connectionStyle.setValue(2 as never);
    expect(spies.changeConnectionStyle).toHaveBeenCalledWith(2);
  });

  it('reads the connection colour for the theme variant', () => {
    const topic = fakeTopic({ connectionColor: '#999999' });
    const { properties } = setup({ topics: [topic], variant: 'dark' });
    expect(properties.connectionColor.getValue()).toBe('#999999');
    expect(topic.getConnectionColor).toHaveBeenCalledWith('dark');
  });

  it('changes the connection colour through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.connectionColor.setValue('#111111');
    expect(spies.changeConnectionColor).toHaveBeenCalledWith('#111111');
  });
});

describe('buildNodeProperties link and note models', () => {
  it('reads the selected topic link', () => {
    const { properties } = setup({ topics: [fakeTopic({ link: 'https://example.com' })] });
    expect(properties.link.getValue()).toBe('https://example.com');
  });

  it('stores a link on the selected topic', () => {
    const topic = fakeTopic();
    const { properties } = setup({ topics: [topic] });
    properties.link.setValue('https://example.com');
    expect(topic.setLinkValue).toHaveBeenCalledWith('https://example.com');
  });

  it.each(['', '   '])('removes the link when %p is entered', (value) => {
    const topic = fakeTopic({ link: 'https://example.com' });
    const { properties } = setup({ topics: [topic] });
    properties.link.setValue(value);
    expect(topic.setLinkValue).toHaveBeenCalledWith(undefined);
  });

  it('does nothing when a link is set with nothing selected', () => {
    const { properties } = setup();
    expect(() => properties.link.setValue('https://example.com')).not.toThrow();
    expect(() => properties.link.setValue('')).not.toThrow();
  });

  it('reads the selected topic note, no note for an empty one', () => {
    expect(setup({ topics: [fakeTopic({ note: 'A note' })] }).properties.note.getValue()).toBe(
      'A note',
    );
    expect(setup({ topics: [fakeTopic({ note: '' })] }).properties.note.getValue()).toBeUndefined();
  });

  it('stores a note, and clears it for blank text', () => {
    const topic = fakeTopic();
    const { properties } = setup({ topics: [topic] });
    properties.note.setValue('Remember this');
    properties.note.setValue('  ');
    properties.note.setValue(undefined);
    expect(topic.setNoteValue.mock.calls).toEqual([['Remember this'], [undefined], [undefined]]);
  });
});

describe('buildNodeProperties image and icon models', () => {
  it('reads the emoji shared by the selection', () => {
    const { properties } = setup({
      topics: [fakeTopic({ emoji: '🙂' }), fakeTopic({ emoji: '🙂' })],
    });
    expect(properties.imageEmoji.getValue()).toBe('🙂');
  });

  it('reads no emoji for a mixed selection', () => {
    const { properties } = setup({
      topics: [fakeTopic({ emoji: '🙂' }), fakeTopic({ emoji: '🎉' })],
    });
    expect(properties.imageEmoji.getValue()).toBeUndefined();
  });

  it('changes the emoji through the designer', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.imageEmoji.setValue('🎉');
    expect(spies.changeImageEmojiChar).toHaveBeenCalledWith('🎉');
  });

  it('reads and changes the gallery icon', () => {
    const { properties, spies } = setup({ topics: [fakeTopic({ galleryIcon: 'star' })] });
    expect(properties.imageGalleryIcon.getValue()).toBe('star');
    properties.imageGalleryIcon.setValue('heart');
    expect(spies.changeImageGalleryIconName).toHaveBeenCalledWith('heart');
  });

  it('never reports a current icon', () => {
    const { properties } = setup({ topics: [fakeTopic()] });
    expect(properties.topicIcon.getValue()).toBeUndefined();
  });

  it('adds the picked icon, split into its type and name', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.topicIcon.setValue('emoji:😀');
    properties.topicIcon.setValue('image:flag_blue');
    expect(spies.addIconType.mock.calls).toEqual([
      ['emoji', '😀'],
      ['image', 'flag_blue'],
    ]);
  });

  it('adds nothing for an empty icon choice', () => {
    const { properties, spies } = setup({ topics: [fakeTopic()] });
    properties.topicIcon.setValue(undefined);
    expect(spies.addIconType).not.toHaveBeenCalled();
  });
});

describe('buildNodeProperties relationship models', () => {
  it('reads the selected relationship colour and changes it', () => {
    const { properties, spies } = setup({
      relationship: fakeRelationship({ strokeColor: '#ff0000' }),
    });
    expect(properties.relationshipColor.getValue()).toBe('#ff0000');
    properties.relationshipColor.setValue('#00ff00');
    expect(spies.changeRelationshipColor).toHaveBeenCalledWith('#00ff00');
  });

  it('reads no relationship colour with nothing selected', () => {
    expect(setup().properties.relationshipColor.getValue()).toBeUndefined();
  });

  it('reads the relationship stroke style, dashed by default', () => {
    expect(
      setup({
        relationship: fakeRelationship({ strokeStyle: 'dotted' }),
      }).properties.relationshipStrokeStyle.getValue(),
    ).toBe('dotted');
    expect(setup().properties.relationshipStrokeStyle.getValue()).toBe('dashed');
  });

  it('changes the relationship stroke style', () => {
    const { properties, spies } = setup({ relationship: fakeRelationship({}) });
    properties.relationshipStrokeStyle.setValue('solid' as never);
    expect(spies.changeRelationshipStrokeStyle).toHaveBeenCalledWith('solid');
  });

  it('reads the arrows, false when unset or nothing is selected', () => {
    const withArrows = setup({
      relationship: fakeRelationship({ endArrow: true, startArrow: true }),
    }).properties;
    expect(withArrows.relationshipEndArrow.getValue()).toBe(true);
    expect(withArrows.relationshipStartArrow.getValue()).toBe(true);

    const withoutArrows = setup({ relationship: fakeRelationship({}) }).properties;
    expect(withoutArrows.relationshipEndArrow.getValue()).toBe(false);
    expect(withoutArrows.relationshipStartArrow.getValue()).toBe(false);

    const empty = setup().properties;
    expect(empty.relationshipEndArrow.getValue()).toBe(false);
    expect(empty.relationshipStartArrow.getValue()).toBe(false);
  });

  it('changes each arrow through the designer', () => {
    const { properties, spies } = setup({ relationship: fakeRelationship({}) });
    properties.relationshipEndArrow.setValue(true);
    properties.relationshipStartArrow.setValue(false);
    expect(spies.changeRelationshipEndArrow).toHaveBeenCalledWith(true);
    expect(spies.changeRelationshipStartArrow).toHaveBeenCalledWith(false);
  });
});

describe('buildNodeProperties boundary models', () => {
  const release = { boundaryStyle: 'dashed', boundaryColor: '#cc0000', boundaryText: 'Release' };

  it('reads the boundary of the selected topics where they agree', () => {
    const { properties } = setup({
      topics: [fakeTopic(release), fakeTopic({ ...release, boundaryText: 'Later' })],
    });
    expect(properties.boundaryStyle.getValue()).toBe('dashed');
    expect(properties.boundaryColor.getValue()).toBe('#cc0000');
    expect(properties.boundaryText.getValue()).toBeUndefined();
  });

  it('changes one thing of the boundary at a time, and takes it off without a style', () => {
    const { properties, spies } = setup({ topics: [fakeTopic(release)] });
    properties.boundaryStyle.setValue('dotted' as never);
    expect(spies.changeBoundary).toHaveBeenLastCalledWith({ style: 'dotted' });
    properties.boundaryColor.setValue(undefined);
    expect(spies.changeBoundary).toHaveBeenLastCalledWith({ color: undefined });
    properties.boundaryText.setValue('Next');
    expect(spies.changeBoundary).toHaveBeenLastCalledWith({ text: 'Next' });
    properties.boundaryStyle.setValue(undefined);
    expect(spies.changeBoundary).toHaveBeenLastCalledWith(undefined);
  });
});

describe('buildNodeProperties sticky note model', () => {
  it.each([
    ['none', [], undefined],
    ['one', ['yellow'], 'yellow'],
    ['several of a colour', ['pink', 'pink'], 'pink'],
    ['several colours', ['pink', 'yellow'], undefined],
  ])('reads the colour of %s', (_name, stickyNotes, color) => {
    expect(setup({ stickyNotes }).properties.stickyNoteColor.getValue()).toBe(color);
  });

  it('changes the colour through the designer', () => {
    const { properties, spies } = setup({ stickyNotes: ['pink'] });
    properties.stickyNoteColor.setValue('green');
    expect(spies.changeStickyNoteColor).toHaveBeenCalledWith('green');
  });
});

describe('buildNodeProperties map-scoped models', () => {
  it('reads the map theme and changes it', () => {
    const { properties, spies } = setup({ theme: 'classic' });
    expect(properties.theme.getValue()).toBe('classic');
    properties.theme.setValue('prism' as never);
    expect(spies.changeTheme).toHaveBeenCalledWith('prism');
  });

  it.each([
    ['tree', 'mindmap'],
    ['mindmap', 'list'],
    ['list', 'timeline'],
    ['timeline', 'fishbone'],
    ['fishbone', 'tree'],
  ] as const)('reads the layout (%s) and changes it (to %s)', (from, to) => {
    const { properties, spies } = setup({ layout: from });
    expect(properties.layout.getValue()).toBe(from);
    properties.layout.setValue(to);
    expect(spies.changeLayout).toHaveBeenCalledWith(to);
  });
});
