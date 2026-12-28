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

import { ReactElement, useEffect, useSyncExternalStore } from 'react';
import { useIntl } from 'react-intl';
import CloudDoneOutlinedIcon from '@mui/icons-material/CloudDoneOutlined';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import Tooltip from '@mui/material/Tooltip';
import { $notify } from '@wisemapping/mindplot';
import type Editor from '../../classes/model/editor';
import type { SaveState } from '../../classes/model/editor';
import { SaveStatusAlert, SaveStatusLabel, SaveStatusText } from './styled';

const ICONS: Record<SaveState, ReactElement> = {
  saved: <CloudDoneOutlinedIcon />,
  saving: <SyncOutlinedIcon />,
  failed: <CloudOffOutlinedIcon />,
  stopped: <CloudOffOutlinedIcon />,
};

/** How long the hint stays after a touch, to be read. */
const TOUCH_HINT_MS = 6000;

/** Whether everything done on the map is saved: there is nothing to press for it. */
const SaveStatus = ({ model }: { model: Editor }): ReactElement => {
  const intl = useIntl();
  const state = useSyncExternalStore(model.subscribeSaveState, model.getSaveState);
  const reason = useSyncExternalStore(model.subscribeSaveState, model.getSaveProblem);

  const problem =
    reason === undefined
      ? undefined
      : intl.formatMessage(
          {
            id: 'save-status.refused',
            defaultMessage: 'The map can not be saved: {reason}',
          },
          { reason },
        );
  useEffect(() => {
    if (problem !== undefined) {
      $notify(problem);
    }
  }, [problem]);

  const texts: Record<SaveState, string> = {
    saved: intl.formatMessage({ id: 'save-status.saved', defaultMessage: 'Saved' }),
    saving: intl.formatMessage({ id: 'save-status.saving', defaultMessage: 'Saving…' }),
    failed: intl.formatMessage({
      id: 'save-status.failed',
      defaultMessage: 'Not saved, retrying',
    }),
    stopped: intl.formatMessage({ id: 'save-status.stopped', defaultMessage: 'Not saved' }),
  };
  const failing = state === 'failed' || state === 'stopped';
  const keepOpen = intl.formatMessage({
    id: 'save-status.keep-open',
    defaultMessage: 'Your last changes are only on this page. Keep it open.',
  });
  const hint = failing
    ? [problem, keepOpen].filter(Boolean).join(' ')
    : intl.formatMessage({
        id: 'save-status.automatic',
        defaultMessage: 'Changes are saved automatically',
      });

  return (
    <>
      <Tooltip title={hint} enterTouchDelay={0} leaveTouchDelay={TOUCH_HINT_MS}>
        <SaveStatusLabel
          failing={failing}
          // The keyboard reaches the hint when there is something to know.
          tabIndex={failing ? 0 : undefined}
          data-testid="save-status"
          data-state={state}
        >
          {ICONS[state]}
          <SaveStatusText failing={failing}>{texts[state]}</SaveStatusText>
        </SaveStatusLabel>
      </Tooltip>
      {/* Each change is saved: only a failure is read out. It is always there, as a screen reader
          only reads what changes in an element that it knows. */}
      <SaveStatusAlert role="alert">{failing && `${texts[state]}. ${hint}`}</SaveStatusAlert>
    </>
  );
};

export default SaveStatus;
