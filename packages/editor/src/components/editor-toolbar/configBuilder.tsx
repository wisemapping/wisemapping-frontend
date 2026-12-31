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
import BrushIcon from '@mui/icons-material/Brush';
import FontDownloadOutlinedIcon from '@mui/icons-material/FontDownloadOutlined';
import SettingsEthernetIcon from '@mui/icons-material/SettingsEthernet';
import NoteOutlinedIcon from '@mui/icons-material/NoteOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import SentimentSatisfiedAltIcon from '@mui/icons-material/SentimentSatisfiedAlt';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import TextureIcon from '@mui/icons-material/Texture';
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined';
import FormatColorFillIcon from '@mui/icons-material/FormatColorFill';

import type { ReactElement } from 'react';
import type ActionConfig from '../../classes/action/action-config';
import type { ButtonAction, MenuAction } from '../../classes/action/action-config';
import buildNodeProperties from '../../classes/model/node-properties';
import TopicLinkEditor from '../action-widget/pane/topic-link-editor';
import RichTextNoteEditor from '../action-widget/pane/rich-text-note-editor';
import TaskEditor from '../action-widget/pane/task-editor';
import TopicImagePicker from '../action-widget/pane/topic-image-picker';
import TopicStyleEditor from '../action-widget/pane/topic-style-editor';
import TopicFontEditor from '../action-widget/pane/topic-font-editor';
import RelationshipStyleEditor from '../action-widget/pane/relationship-style-editor';
import BoundaryEditor from '../action-widget/pane/boundary-editor';
import BoundaryIcon from '../icons/BoundaryIcon';
import StickyNoteStyleEditor from '../action-widget/pane/sticky-note-style-editor';
import RelationshipStyleIcon from '../icons/RelationshipStyleIcon';
import TopicIconEditor from '../action-widget/pane/topic-icon-editor';
import Editor from '../../classes/model/editor';
import { IntlShape } from 'react-intl';
import { trackRelationshipAction, trackEditorPanelAction } from '../../utils/analytics';
import CanvasStyleEditor, { CanvasStyle } from '../action-widget/pane/canvas-style-editor';
import { formatTooltip } from '../visualization-toolbar/utils';
import type { SelectionSnapshot } from '../../hooks/useSelection';

/** The button of a panel: what it shows, and when it can not be used. */
type PanelButton = Pick<MenuAction, 'icon' | 'tooltip' | 'disabled'>;

/**
 * A button that opens a panel. It is tracked as it opens, by its button: the panel's render runs
 * again on every render of the toolbar while it is open.
 */
const panel = (
  button: PanelButton,
  tracked: string,
  content: (closeModal: () => void) => ReactElement,
): MenuAction => ({
  ...button,
  onClick: () => trackEditorPanelAction(tracked),
  options: [{ render: content }],
});

type PanelConfigs = Record<
  | 'styleConfiguration'
  | 'fontFormatToolbarConfiguration'
  | 'boundaryConfiguration'
  | 'editIconConfiguration'
  | 'editTopicImageConfiguration'
  | 'editTaskConfiguration'
  | 'editNoteConfiguration'
  | 'editLinkUrlConfiguration'
  | 'relationshipStyleConfiguration'
  | 'stickyNoteStyleConfiguration'
  | 'editCanvasStyleConfiguration',
  MenuAction
> &
  Record<'addRelationConfiguration' | 'addStickyNoteConfiguration', ButtonAction>;

/**
 * `selection` is a snapshot from useSelection rather than something read off
 * the designer here: these `disabled` thunks are evaluated during render, and
 * polling the designer made them correct only when an unrelated re-render
 * happened to occur after the selection changed.
 */
export const buildPanelConfigs = (
  model: Editor,
  intl: IntlShape,
  selection: SelectionSnapshot,
): PanelConfigs => {
  const properties = buildNodeProperties(model.getDesigner());
  const noTopicSelected = () => selection.topicCount === 0;
  const noRelationshipSelected = () => selection.relationshipCount === 0;
  const noStickyNoteSelected = () => selection.stickyNoteCount === 0;

  const styleConfiguration = panel(
    {
      icon: <BrushIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-unified-styling',
        defaultMessage: 'Style Topic & Connections',
      }),
      disabled: noTopicSelected,
    },
    'open_topic_style_editor',
    (closeModal) => (
      <TopicStyleEditor
        closeModal={closeModal}
        shapeModel={properties.shape}
        textWidthModel={properties.textWidth}
        fillColorModel={properties.fillColor}
        borderColorModel={properties.borderColor}
        borderStyleModel={properties.borderStyle}
        connectionStyleModel={properties.connectionStyle}
        connectionColorModel={properties.connectionColor}
      />
    ),
  );

  const relationshipStyleConfiguration = panel(
    {
      icon: <RelationshipStyleIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-relationship-style',
        defaultMessage: 'Relationship Style',
      }),
      disabled: noRelationshipSelected,
    },
    'open_relationship_style_editor',
    (closeModal) => (
      <RelationshipStyleEditor
        closeModal={closeModal}
        strokeStyleModel={properties.relationshipStrokeStyle}
        startArrowModel={properties.relationshipStartArrow}
        endArrowModel={properties.relationshipEndArrow}
        colorModel={properties.relationshipColor}
      />
    ),
  );

  const fontFormatToolbarConfiguration = panel(
    {
      icon: <FontDownloadOutlinedIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-topic-font-style',
        defaultMessage: 'Font Style',
      }),
      disabled: noTopicSelected,
    },
    'open_font_style_editor',
    (closeModal) => (
      <TopicFontEditor
        closeModal={closeModal}
        fontFamilyModel={properties.fontFamily}
        fontSizeModel={properties.fontSize}
        fontWeightModel={properties.fontWeight}
        fontStyleModel={properties.fontStyle}
        fontColorModel={properties.fontColor}
        // @todo: This does not seem correct.
        model={model}
      />
    ),
  );

  const boundaryConfiguration = panel(
    {
      icon: <BoundaryIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-boundary',
        defaultMessage: 'Boundary',
      }),
      disabled: noTopicSelected,
    },
    'open_boundary_editor',
    (closeModal) => (
      <BoundaryEditor
        closeModal={closeModal}
        styleModel={properties.boundaryStyle}
        colorModel={properties.boundaryColor}
        textModel={properties.boundaryText}
      />
    ),
  );

  const addRelationConfiguration: ButtonAction = {
    icon: <SettingsEthernetIcon />,
    tooltip: intl.formatMessage({
      id: 'editor-panel.tooltip-add-relationship',
      defaultMessage: 'Add Relationship',
    }),
    onClick: (e) => {
      trackRelationshipAction('show_relationship_pivot');
      model.getDesigner().showRelPivot(e.nativeEvent);
    },
    disabled: noTopicSelected,
  };

  // Free on the map, so it needs nothing selected.
  const addStickyNoteConfiguration: ButtonAction = {
    icon: <StickyNote2OutlinedIcon />,
    tooltip: intl.formatMessage({
      id: 'editor-panel.tooltip-add-sticky-note',
      defaultMessage: 'Add Sticky Note',
    }),
    'data-testid': 'add-sticky-note',
    onClick: () => {
      trackEditorPanelAction('add_sticky_note');
      model.getDesigner().addStickyNote();
    },
  };

  const stickyNoteStyleConfiguration = panel(
    {
      icon: <FormatColorFillIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-sticky-note-color',
        defaultMessage: 'Sticky Note Color',
      }),
      disabled: noStickyNoteSelected,
    },
    'open_sticky_note_style_editor',
    (closeModal) => (
      <StickyNoteStyleEditor closeModal={closeModal} colorModel={properties.stickyNoteColor} />
    ),
  );

  const editLinkUrlConfiguration = panel(
    {
      icon: <LinkOutlinedIcon />,
      tooltip: formatTooltip(
        intl.formatMessage({ id: 'editor-panel.tooltip-add-link', defaultMessage: 'Add Link' }),
        'L',
      ),
      disabled: noTopicSelected,
    },
    'open_link_editor',
    (closeModal) => <TopicLinkEditor closeModal={closeModal} urlModel={properties.link} />,
  );

  const editCanvasStyleConfiguration = panel(
    {
      icon: <TextureIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-canvas-style',
        defaultMessage: 'Background',
      }),
    },
    'open_canvas_style_editor',
    (closeModal) => (
      <CanvasStyleEditor
        closeModal={closeModal}
        initialStyle={model.getDesigner().findMindmap()?.getCanvasStyle() as Partial<CanvasStyle>}
        onStyleChange={(style: Partial<CanvasStyle>) => {
          model.getDesigner().setCanvasStyle(style);
        }}
      />
    ),
  );

  const editTaskConfiguration = panel(
    {
      icon: <TaskAltIcon />,
      tooltip: formatTooltip(
        intl.formatMessage({ id: 'editor-panel.tooltip-task', defaultMessage: 'Task' }),
        'Shift+9',
      ),
      disabled: noTopicSelected,
    },
    'open_task_editor',
    (closeModal) => <TaskEditor designer={model.getDesigner()} closeModal={closeModal} />,
  );

  const editNoteConfiguration = panel(
    {
      icon: <NoteOutlinedIcon />,
      tooltip: formatTooltip(
        intl.formatMessage({ id: 'editor-panel.tooltip-add-note', defaultMessage: 'Add Note' }),
        'K',
      ),
      disabled: noTopicSelected,
    },
    'open_note_editor',
    (closeModal) => <RichTextNoteEditor closeModal={closeModal} noteModel={properties.note} />,
  );

  const editIconConfiguration = panel(
    {
      icon: <SentimentSatisfiedAltIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-add-icon',
        defaultMessage: 'Add Icon',
      }),
      disabled: noTopicSelected,
    },
    'open_icon_editor',
    (closeModal) => <TopicIconEditor closeModal={closeModal} iconModel={properties.topicIcon} />,
  );

  const editTopicImageConfiguration = panel(
    {
      icon: <ImageOutlinedIcon />,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-add-topic-image',
        defaultMessage: 'Add Topic Image',
      }),
      disabled: noTopicSelected,
    },
    'open_topic_image_editor',
    (closeModal) => (
      <TopicImagePicker
        triggerClose={closeModal}
        emojiModel={properties.imageEmoji}
        iconsGalleryModel={properties.imageGalleryIcon}
      />
    ),
  );

  return {
    styleConfiguration,
    fontFormatToolbarConfiguration,
    boundaryConfiguration,
    editIconConfiguration,
    editTopicImageConfiguration,
    editTaskConfiguration,
    editNoteConfiguration,
    editLinkUrlConfiguration,
    addRelationConfiguration,
    relationshipStyleConfiguration,
    addStickyNoteConfiguration,
    stickyNoteStyleConfiguration,
    editCanvasStyleConfiguration,
  };
};

export function buildEditorPanelConfig(
  model: Editor,
  intl: IntlShape,
  selection: SelectionSnapshot,
): (ActionConfig | undefined)[] {
  const configs = buildPanelConfigs(model, intl, selection);
  // In groups: how a topic looks, what it holds, what is free on the canvas (the
  // relationships and the sticky notes), and the map.
  return [
    configs.styleConfiguration,
    configs.fontFormatToolbarConfiguration,
    configs.boundaryConfiguration,
    undefined,
    configs.editIconConfiguration,
    configs.editTopicImageConfiguration,
    configs.editTaskConfiguration,
    configs.editNoteConfiguration,
    configs.editLinkUrlConfiguration,
    undefined,
    configs.addRelationConfiguration,
    configs.relationshipStyleConfiguration,
    configs.addStickyNoteConfiguration,
    configs.stickyNoteStyleConfiguration,
    undefined,
    configs.editCanvasStyleConfiguration,
  ];
}

/**
 * The outline's toolbar: the tools for the topic of the row being typed (its style, font, icons,
 * image, task, note and link). Boundaries, relationships, sticky notes and the background are left out: a list
 * does not show them, and a relationship is drawn between topics on the canvas.
 */
export function buildOutlinePanelConfig(
  model: Editor,
  intl: IntlShape,
  selection: SelectionSnapshot,
): ActionConfig[] {
  const configs = buildPanelConfigs(model, intl, selection);
  return [
    configs.styleConfiguration,
    configs.fontFormatToolbarConfiguration,
    configs.editIconConfiguration,
    configs.editTopicImageConfiguration,
    // The task and the link go without their keys: those are the map's, paused in the outline.
    {
      ...configs.editTaskConfiguration,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-task',
        defaultMessage: 'Task',
      }),
    },
    configs.editNoteConfiguration,
    {
      ...configs.editLinkUrlConfiguration,
      tooltip: intl.formatMessage({
        id: 'editor-panel.tooltip-add-link',
        defaultMessage: 'Add Link',
      }),
    },
  ];
}
