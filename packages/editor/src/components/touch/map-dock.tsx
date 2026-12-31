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

import { type MouseEvent, type ReactElement, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import KeyboardReturnIcon from '@mui/icons-material/KeyboardReturn';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { Designer } from '@wisemapping/mindplot';
import type ActionConfig from '../../classes/action/action-config';
import type Capability from '../../classes/action/capability';
import type Model from '../../classes/model/editor';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useSelection } from '../../hooks/useSelection';
import { useTouchState } from '../../hooks/useTouchState';
import { trackRelationshipAction } from '../../utils/analytics';
import { buildPanelConfigs } from '../editor-toolbar/configBuilder';
import { useVisualizationConfig } from '../visualization-toolbar';
import SheetAction from './sheet-action';
import {
  TouchBarButton,
  TouchBarEnd,
  TouchBarRoot,
  TouchBarStrip,
  TouchBarText,
  TouchDockRoot,
} from './styled';
import { buildTopicActions } from './topic-actions';

type MapDockProps = {
  model: Model;
  capability: Capability;
  getDeepLink?: ((nodeId: number) => string) | undefined;
  onPresent?: (() => void) | undefined;
  /** Shows the outline; without it, there is no button for it. */
  onShowOutline?: (() => void) | undefined;
  /** The place in the app bar of a tablet for the tools of the map used the most. */
  topSlot?: HTMLElement | undefined;
  /** Something else is at the bottom of the page. */
  raised?: boolean;
};

/** The tools of the map that a tablet has at the top, by their test id. */
const TOP_TOOLS = ['touch-outline', 'zoom-to-fit-button', 'find-in-map-button', 'present-button'];

/** The space left between the topic a panel is about and the panel, in pixels. */
const SHEET_MARGIN = 24;

/** Moves the map so that the topic or the sticky note selected is not under a sheet whose top is at `top`. */
const keepSelectionAbove = (designer: Designer, top: number): void => {
  const topic = designer.getModel().selectedTopic();
  const note = designer.getModel().filterSelectedStickyNotes()[0]?.getBox();
  // A topic is placed by its centre, and a sticky note by its corner.
  const lowest = topic
    ? { x: topic.getPosition().x, y: topic.getPosition().y + topic.getSize().height / 2 }
    : note && { x: note.x, y: note.y + note.height };
  if (!lowest) {
    return;
  }
  const canvas = designer.getWorkSpace();
  const bottom = canvas.worldToClient(lowest.x, lowest.y).y;
  if (bottom > top - SHEET_MARGIN) {
    canvas.panBy(0, bottom - top + SHEET_MARGIN);
  }
};

// The text being typed keeps the focus, and the keyboard open.
const keepFocus = (event: MouseEvent) => event.preventDefault();

/**
 * The tools of the map on a touch screen, at the bottom, where the thumbs are. What is selected
 * decides them: a topic has those to add others at both ends, always in sight, and its own
 * between them; with nothing selected they are those of the map. There is only one bar: a tablet
 * has the tools of the map used the most in its app bar, whatever is selected.
 */
const MapDock = ({
  model,
  capability,
  getDeepLink,
  onPresent,
  onShowOutline,
  topSlot,
  raised = false,
}: MapDockProps): ReactElement => {
  const intl = useIntl();
  const designer = model.getDesigner();
  const selection = useSelection(model);
  const { typing, relating, multiSelecting } = useTouchState(designer);
  const keyboardInset = useKeyboardInset();
  const isTablet = useMediaQuery('(min-width: 600px) and (min-height: 500px)');
  const slot = isTablet ? topSlot : undefined;
  const canEdit = !capability.isHidden('edition-toolbar') && selection.isMapLoaded;

  const topicActions = useMemo(() => buildTopicActions(designer, intl), [designer, intl]);
  const panels = useMemo(() => buildPanelConfigs(model, intl, selection), [model, intl, selection]);
  const visualization = useVisualizationConfig({ model, capability, getDeepLink, onPresent });
  const mapActions: (ActionConfig | undefined)[] = [
    ...(onShowOutline
      ? [
          {
            icon: <FormatListBulletedIcon />,
            tooltip: intl.formatMessage({ id: 'view-switch.outline', defaultMessage: 'Outline' }),
            'data-testid': 'touch-outline',
            onClick: onShowOutline,
          },
        ]
      : []),
    ...visualization,
    ...(canEdit ? [panels.addStickyNoteConfiguration, panels.editCanvasStyleConfiguration] : []),
  ];

  const isTopTool = (action: ActionConfig | undefined): boolean =>
    action !== undefined &&
    'data-testid' in action &&
    TOP_TOOLS.includes(action['data-testid'] ?? '');

  const relate: ActionConfig = {
    ...panels.addRelationConfiguration,
    onClick: () => {
      trackRelationshipAction('show_relationship_pivot');
      designer.startRelationship();
    },
  };
  const stylePanels = [
    panels.styleConfiguration,
    panels.fontFormatToolbarConfiguration,
    panels.boundaryConfiguration,
    panels.editIconConfiguration,
    panels.editTopicImageConfiguration,
    panels.editTaskConfiguration,
  ];

  const buttons = (actions: (ActionConfig | undefined)[]): ReactElement[] =>
    actions.map((action, index) => (
      <SheetAction
        // eslint-disable-next-line @eslint-react/no-array-index-key -- a list built once, never reordered
        key={index}
        action={action}
        onShown={(top) => keepSelectionAbove(designer, top)}
      />
    ));
  const strip = (actions: (ActionConfig | undefined)[]): ReactElement => (
    <TouchBarStrip>{buttons(actions)}</TouchBarStrip>
  );
  const bar = (name: string, label: string, content: ReactElement): ReactElement => (
    <TouchBarRoot
      key={name}
      elevation={4}
      role="toolbar"
      aria-label={label}
      data-testid={`touch-${name}-bar`}
      data-canvas-inset="bottom"
    >
      {content}
    </TouchBarRoot>
  );

  const topicLabel = intl.formatMessage({ id: 'touch.topic-tools', defaultMessage: 'Topic' });
  const stickyNoteLabel = intl.formatMessage({
    id: 'touch.sticky-note-tools',
    defaultMessage: 'Sticky note',
  });
  const mapLabel = intl.formatMessage({ id: 'touch.map-tools', defaultMessage: 'Map' });
  const done = intl.formatMessage({ id: 'touch.done', defaultMessage: 'Done' });

  const selectionBar = (): ReactElement | undefined => {
    if (!canEdit) {
      return undefined;
    }
    if (typing) {
      return bar(
        'typing',
        selection.stickyNoteCount > 0 ? stickyNoteLabel : topicLabel,
        <>
          <TouchBarButton
            startIcon={<KeyboardReturnIcon />}
            color="inherit"
            onMouseDown={keepFocus}
            onClick={() => designer.getTextEditor().insertNewLine()}
          >
            {intl.formatMessage({ id: 'touch.new-line', defaultMessage: 'New line' })}
          </TouchBarButton>
          <TouchBarText />
          <TouchBarButton
            variant="contained"
            onMouseDown={keepFocus}
            onClick={() => designer.commitTextEdit()}
          >
            {done}
          </TouchBarButton>
        </>,
      );
    }
    if (relating) {
      return bar(
        'relating',
        topicLabel,
        <>
          <TouchBarText variant="body2" role="status">
            {intl.formatMessage({
              id: 'touch.relate-to',
              defaultMessage: 'Tap the topic to connect it to',
            })}
          </TouchBarText>
          <TouchBarButton color="inherit" onClick={() => designer.cancelRelationship()}>
            {intl.formatMessage({ id: 'touch.cancel', defaultMessage: 'Cancel' })}
          </TouchBarButton>
        </>,
      );
    }
    if (multiSelecting) {
      const count = selection.topicCount + selection.relationshipCount + selection.stickyNoteCount;
      return bar(
        'several',
        topicLabel,
        <>
          <TouchBarText variant="body2" role="status" noWrap>
            {count === 0
              ? intl.formatMessage({
                  id: 'touch.tap-to-select',
                  defaultMessage: 'Tap the topics to select',
                })
              : intl.formatMessage(
                  { id: 'touch.selected', defaultMessage: '{count} selected' },
                  { count },
                )}
          </TouchBarText>
          {count > 0 && strip([topicActions.delete, topicActions.copy, ...stylePanels])}
          <TouchBarButton variant="contained" onClick={() => designer.setMultiSelecting(false)}>
            {done}
          </TouchBarButton>
        </>,
      );
    }
    if (selection.topicCount > 0) {
      return bar(
        'topic',
        topicLabel,
        <>
          <TouchBarEnd>
            <SheetAction action={topicActions.addSibling} />
          </TouchBarEnd>
          {strip([
            topicActions.edit,
            topicActions.delete,
            ...stylePanels,
            panels.editNoteConfiguration,
            panels.editLinkUrlConfiguration,
            relate,
            topicActions.copy,
            topicActions.paste,
            topicActions.selectSeveral,
          ])}
          <TouchBarEnd>
            <SheetAction action={topicActions.addChild} />
          </TouchBarEnd>
        </>,
      );
    }
    if (selection.relationshipCount > 0) {
      return bar(
        'relationship',
        intl.formatMessage({
          id: 'editor-panel.tooltip-relationship-style',
          defaultMessage: 'Relationship Style',
        }),
        strip([panels.relationshipStyleConfiguration, topicActions.delete]),
      );
    }
    if (selection.stickyNoteCount > 0) {
      return bar(
        'sticky-note',
        stickyNoteLabel,
        strip([topicActions.edit, panels.stickyNoteStyleConfiguration, topicActions.delete]),
      );
    }
    return undefined;
  };

  return (
    <TouchDockRoot keyboardInset={typing ? keyboardInset : 0} raised={raised} className="no-print">
      {slot && createPortal(buttons(mapActions.filter(isTopTool)), slot)}
      {selectionBar() ??
        bar(
          'map',
          mapLabel,
          strip(slot ? mapActions.filter((action) => !isTopTool(action)) : mapActions),
        )}
    </TouchDockRoot>
  );
};

export default MapDock;
