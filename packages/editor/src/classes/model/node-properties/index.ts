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
import { StrokeStyle } from '@wisemapping/mindplot';
import type {
  Designer,
  LayoutType,
  LineType,
  Relationship,
  ThemeType,
  Topic,
  TopicShapeType,
} from '@wisemapping/mindplot';
import type NodeProperty from '../node-property';
import type { SteppedProperty } from '../node-property';
import { SwitchValueDirection, fontSizes, getNextValue, getPreviousValue } from '../value-stepper';

/**
 * Value reported by the font size while nothing is selected. Toolbar widgets read their
 * properties on every selection change, including the deselected state, so the getters must stay
 * total.
 */
const DEFAULT_FONT_SIZE = 10;

/**
 * The topic as it is on the canvas now: while others edit the map, what they move is drawn again as
 * another object.
 */
export const currentTopic = (topic: Topic): Topic =>
  topic.getDesigner()?.getModel().findTopicById(topic.getId()) ?? topic;

/** The link of a topic: blank text removes it. */
export const linkProperty = (topic: () => Topic | undefined): NodeProperty<string | undefined> => ({
  getValue: () => topic()?.getLinkValue() ?? '',
  setValue: (value) => topic()?.setLinkValue(value?.trim() ? value : undefined),
  topicId: () => topic()?.getId(),
});

/** The note of a topic: undefined when it has none, and blank text removes it. */
export const noteProperty = (topic: () => Topic | undefined): NodeProperty<string | undefined> => ({
  getValue: () => topic()?.getNoteValue() || undefined,
  setValue: (value) => topic()?.setNoteValue(value?.trim() ? value : undefined),
  topicId: () => topic()?.getId(),
});

/** The stroke style a topic's border style names, or undefined when it names none. */
const strokeStyleOf = (style: string | undefined): StrokeStyle | undefined =>
  [StrokeStyle.SOLID, StrokeStyle.DASHED, StrokeStyle.DOTTED].find((stroke) => stroke === style);

/** What the toolbar's panels read and change: see buildNodeProperties. */
export type NodeProperties = {
  fontSize: SteppedProperty<number>;
  fontWeight: SteppedProperty<string>;
  fontStyle: SteppedProperty<string>;
  fontFamily: NodeProperty<string | undefined>;
  fontColor: NodeProperty<string | undefined>;
  fillColor: NodeProperty<string | undefined>;
  borderColor: NodeProperty<string | undefined>;
  borderStyle: NodeProperty<StrokeStyle | undefined>;
  boundaryStyle: NodeProperty<StrokeStyle | undefined>;
  boundaryColor: NodeProperty<string | undefined>;
  boundaryText: NodeProperty<string | undefined>;
  shape: NodeProperty<TopicShapeType | undefined>;
  /** Undefined when all of them are as wide as their text. */
  textWidth: NodeProperty<number | undefined>;
  connectionStyle: NodeProperty<LineType | undefined>;
  connectionColor: NodeProperty<string | undefined>;
  link: NodeProperty<string | undefined>;
  note: NodeProperty<string | undefined>;
  topicIcon: NodeProperty<string | undefined>;
  imageEmoji: NodeProperty<string | undefined>;
  imageGalleryIcon: NodeProperty<string | undefined>;
  relationshipColor: NodeProperty<string | undefined>;
  relationshipStrokeStyle: NodeProperty<StrokeStyle>;
  relationshipStartArrow: NodeProperty<boolean>;
  relationshipEndArrow: NodeProperty<boolean>;
  stickyNoteColor: NodeProperty<string | undefined>;
  theme: NodeProperty<ThemeType>;
  layout: NodeProperty<LayoutType>;
};

/**
 * The properties the toolbar's panels read and change: of the selected topics, of the selected
 * relationship, of the selected sticky notes and of the map. Each one reads the selection when it is asked, so they are built
 * once for the panels of a toolbar, and each keeps its identity while they are open.
 */
export const buildNodeProperties = (designer: Designer): NodeProperties => {
  const selectedTopic = (): Topic | undefined => designer.getModel().selectedTopic();
  const selectedRelationship = (): Relationship | undefined =>
    designer.getModel().selectedRelationship();
  // The value the selected topics share, or undefined when they differ.
  const shared = <T>(read: (topic: Topic) => T | undefined): T | undefined => {
    const [first, ...others] = designer.getModel().filterSelectedTopics();
    if (first === undefined) {
      return undefined;
    }
    const value = read(first);
    return others.every((topic) => read(topic) === value) ? value : undefined;
  };
  const fontSize = () => selectedTopic()?.getFontSize() ?? DEFAULT_FONT_SIZE;
  const variant = () => designer.getThemeVariant();

  return {
    // --- The font of the selected topics ---

    fontSize: {
      getValue: fontSize,
      switchValue: (direction?: SwitchValueDirection) => {
        if (!selectedTopic()) {
          return;
        }
        let value = fontSize();
        if (direction === SwitchValueDirection.down) {
          value = getPreviousValue(fontSizes, value);
        } else if (direction === SwitchValueDirection.up) {
          value = getNextValue(fontSizes, value);
        }
        designer.changeFontSize(value);
      },
    },
    fontWeight: {
      getValue: () => String(selectedTopic()?.getFontWeight()),
      switchValue: () => designer.changeFontWeight(),
    },
    fontStyle: {
      getValue: () => selectedTopic()?.getFontStyle() ?? 'normal',
      switchValue: () => designer.changeFontStyle(),
    },
    // The topic's own family and colour: undefined when the theme decides, so the font editor can
    // tell a customized topic (and offer Reset to Default) from a themed one. An empty family, the
    // "Default" of its select, clears it too.
    fontFamily: {
      getValue: () => shared((topic) => topic.getModel().getFontFamily()),
      setValue: (value) => designer.changeFontFamily(value || undefined),
    },
    fontColor: {
      getValue: () => shared((topic) => topic.getModel().getFontColor()),
      setValue: (hex) => designer.changeFontColor(hex),
    },

    // --- The style of the selected topics ---

    fillColor: {
      getValue: () => selectedTopic()?.getBackgroundColor(variant()),
      setValue: (color) => designer.changeBackgroundColor(color),
    },
    borderColor: {
      getValue: () => shared((topic) => topic.getBorderColor(variant())),
      setValue: (hex) => designer.changeBorderColor(hex),
    },
    borderStyle: {
      getValue: () => {
        return strokeStyleOf(shared((topic) => topic.getBorderStyle()));
      },
      setValue: (style) => designer.changeBorderStyle(style),
    },
    // Without a style the boundary goes, with its colour and its text. Without a colour it has that of
    // the branch. A colour or a text given to a topic without a boundary adds one.
    boundaryStyle: {
      getValue: () => shared((topic) => topic.getModel().getBoundaryStyle()),
      setValue: (style) => designer.changeBoundary(style && { style }),
    },
    boundaryColor: {
      getValue: () => shared((topic) => topic.getModel().getBoundaryColor()),
      setValue: (color) => designer.changeBoundary({ color }),
    },
    boundaryText: {
      getValue: () => shared((topic) => topic.getModel().getBoundaryText()),
      setValue: (text) => designer.changeBoundary({ text }),
    },
    // The model's own shape and line, not the theme's: 'none' reads as no shape.
    shape: {
      getValue: () => {
        const shape = shared((topic) => topic.getModel().getShapeType());
        return shape === 'none' ? undefined : shape;
      },
      setValue: (value) => designer.changeShapeType(value),
    },
    textWidth: {
      getValue: () =>
        designer
          .getModel()
          .filterSelectedTopics()
          .map((topic) => topic.getModel().getTextWidth())
          .find((width) => width !== undefined),
      setValue: (value) => designer.changeTextWidth(value),
    },
    connectionStyle: {
      getValue: () => selectedTopic()?.getModel().getConnectionStyle(),
      setValue: (value) => designer.changeConnectionStyle(value),
    },
    connectionColor: {
      getValue: () => selectedTopic()?.getConnectionColor(variant()),
      setValue: (value) => designer.changeConnectionColor(value),
    },

    // --- What the selected topics hold ---

    link: linkProperty(selectedTopic),
    note: noteProperty(selectedTopic),
    // Adds an icon, given as `type:id`: it has no value to read.
    topicIcon: {
      getValue: () => undefined,
      setValue: (value) => {
        const [type, id] = value?.split(':') ?? [];
        if (id !== undefined) {
          designer.addIconType(type as 'image' | 'emoji', id);
        }
      },
    },
    imageEmoji: {
      getValue: () => shared((topic) => topic.getImageEmojiChar()),
      setValue: (value) => designer.changeImageEmojiChar(value),
    },
    imageGalleryIcon: {
      getValue: () => shared((topic) => topic.getImageGalleryIconName()),
      setValue: (value) => designer.changeImageGalleryIconName(value),
    },

    // --- The selected relationship ---

    relationshipColor: {
      getValue: () => selectedRelationship()?.getModel().getStrokeColor(),
      setValue: (value) => designer.changeRelationshipColor(value),
    },
    relationshipStrokeStyle: {
      getValue: () => selectedRelationship()?.getModel().getStrokeStyle() ?? StrokeStyle.DASHED,
      setValue: (value) => designer.changeRelationshipStrokeStyle(value),
    },
    relationshipStartArrow: {
      getValue: () => selectedRelationship()?.getModel().getStartArrow() || false,
      setValue: (value) => designer.changeRelationshipStartArrow(value),
    },
    relationshipEndArrow: {
      getValue: () => selectedRelationship()?.getModel().getEndArrow() || false,
      setValue: (value) => designer.changeRelationshipEndArrow(value),
    },

    // --- The selected sticky notes ---

    stickyNoteColor: {
      getValue: () => {
        const [first, ...others] = designer.getModel().filterSelectedStickyNotes();
        const color = first?.getModel().getColor();
        return others.every((note) => note.getModel().getColor() === color) ? color : undefined;
      },
      setValue: (value) => designer.changeStickyNoteColor(value),
    },

    // --- The map ---

    theme: {
      getValue: () => designer.getMindmap().getTheme(),
      setValue: (value) => designer.changeTheme(value),
    },
    layout: {
      getValue: () => designer.getLayout(),
      setValue: (value) => designer.changeLayout(value),
    },
  };
};

export default buildNodeProperties;
