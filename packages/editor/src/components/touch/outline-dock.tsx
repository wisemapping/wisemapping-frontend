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
import { useIntl } from 'react-intl';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import FormatIndentDecreaseIcon from '@mui/icons-material/FormatIndentDecrease';
import FormatIndentIncreaseIcon from '@mui/icons-material/FormatIndentIncrease';
import type ActionConfig from '../../classes/action/action-config';
import type { ButtonAction } from '../../classes/action/action-config';
import type Capability from '../../classes/action/capability';
import type Model from '../../classes/model/editor';
import { useCompletedTopics } from '../../hooks/useCompletedTopics';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useSelection } from '../../hooks/useSelection';
import { buildOutlinePanelConfig } from '../editor-toolbar/configBuilder';
import { buildHideCompletedConfig } from '../visualization-toolbar/hide-completed';
import SheetAction from './sheet-action';
import { TouchBarEnd, TouchBarRoot, TouchBarStrip, TouchDockRoot } from './styled';
import { buildTopicActions } from './topic-actions';

type OutlineDockProps = {
  model: Model;
  capability: Capability;
  onShowMap: () => void;
};

/** The text of the row the outline is on: the one with the focus, or that of the topic selected. */
const currentField = (model: Model): HTMLTextAreaElement | undefined => {
  const id = model.getDesigner().getModel().selectedTopic()?.getId();
  return (
    document.querySelector<HTMLTextAreaElement>(
      '[data-topic-id] textarea:not([aria-hidden]):focus',
    ) ??
    document.querySelector<HTMLTextAreaElement>(
      `[data-topic-id="${id}"] textarea:not([aria-hidden])`,
    ) ??
    undefined
  );
};

/**
 * The tools of the outline on a touch screen. The keyboard of one has no Tab nor arrows: the
 * buttons that move a row press them for it, so the row does the same as on a desktop.
 */
const OutlineDock = ({ model, capability, onShowMap }: OutlineDockProps): ReactElement => {
  const intl = useIntl();
  const selection = useSelection(model);
  const completed = useCompletedTopics(model);
  const keyboardInset = useKeyboardInset();
  const canEdit = !capability.isHidden('edition-toolbar') && selection.isMapLoaded;
  const designer = model.getDesigner();
  const topicActions = useMemo(() => buildTopicActions(designer, intl), [designer, intl]);

  const press = (init: KeyboardEventInit) => () => {
    const field = currentField(model);
    field?.focus();
    field?.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
    );
  };
  const move = (icon: ReactElement, tooltip: string, init: KeyboardEventInit): ButtonAction => ({
    icon,
    tooltip,
    onClick: press(init),
    disabled: () => selection.topicCount === 0,
  });

  const showMap: ButtonAction = {
    icon: <AccountTreeOutlinedIcon />,
    tooltip: intl.formatMessage({ id: 'view-switch.map', defaultMessage: 'Mind Map' }),
    'data-testid': 'touch-map',
    onClick: onShowMap,
  };
  const actions: (ActionConfig | undefined)[] = canEdit
    ? [
        move(
          <FormatIndentDecreaseIcon />,
          intl.formatMessage({ id: 'touch.outdent', defaultMessage: 'Move a level up' }),
          { key: 'Tab', shiftKey: true },
        ),
        move(
          <FormatIndentIncreaseIcon />,
          intl.formatMessage({ id: 'touch.indent', defaultMessage: 'Move a level down' }),
          { key: 'Tab' },
        ),
        move(
          <ArrowUpwardIcon />,
          intl.formatMessage({ id: 'touch.move-up', defaultMessage: 'Move up' }),
          { key: 'ArrowUp', altKey: true, shiftKey: true },
        ),
        move(
          <ArrowDownwardIcon />,
          intl.formatMessage({ id: 'touch.move-down', defaultMessage: 'Move down' }),
          { key: 'ArrowDown', altKey: true, shiftKey: true },
        ),
        topicActions.delete,
        ...buildOutlinePanelConfig(model, intl, selection),
      ]
    : [];

  return (
    <TouchDockRoot keyboardInset={keyboardInset} raised={false} className="no-print">
      <TouchBarRoot
        elevation={4}
        role="toolbar"
        aria-label={intl.formatMessage({ id: 'view-switch.outline', defaultMessage: 'Outline' })}
        data-testid="touch-outline-bar"
        // The row being typed keeps the focus, and the keyboard open.
        onMouseDown={(event: MouseEvent) => event.preventDefault()}
      >
        <TouchBarStrip>
          {[showMap, ...actions, buildHideCompletedConfig(model, intl, completed)].map(
            (action, index) => (
              // eslint-disable-next-line @eslint-react/no-array-index-key -- a list built once, never reordered
              <SheetAction key={index} action={action} />
            ),
          )}
        </TouchBarStrip>
        {canEdit && (
          <TouchBarEnd>
            <SheetAction
              action={{
                ...topicActions.addSibling,
                tooltip: intl.formatMessage({
                  id: 'touch.add-topic',
                  defaultMessage: 'Add topic',
                }),
                onClick: () => {
                  // At its end: Enter at the start of a text adds the topic before it.
                  const field = currentField(model);
                  field?.setSelectionRange(field.value.length, field.value.length);
                  press({ key: 'Enter' })();
                },
              }}
            />
          </TouchBarEnd>
        )}
      </TouchBarRoot>
    </TouchDockRoot>
  );
};

export default OutlineDock;
