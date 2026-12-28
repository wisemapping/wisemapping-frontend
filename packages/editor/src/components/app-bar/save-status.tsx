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

import { ReactElement, useSyncExternalStore } from 'react';
import { useIntl } from 'react-intl';
import CloudDoneOutlinedIcon from '@mui/icons-material/CloudDoneOutlined';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import Tooltip from '@mui/material/Tooltip';
import type Editor from '../../classes/model/editor';
import type { SaveState } from '../../classes/model/editor';
import { SaveStatusLabel, SaveStatusText } from './styled';

const ICONS: Record<SaveState, ReactElement> = {
  saved: <CloudDoneOutlinedIcon />,
  saving: <SyncOutlinedIcon />,
  failed: <CloudOffOutlinedIcon />,
  stopped: <CloudOffOutlinedIcon />,
};

/** Whether everything done on the map is saved: there is nothing to press for it. */
const SaveStatus = ({ model }: { model: Editor }): ReactElement => {
  const intl = useIntl();
  const state = useSyncExternalStore(model.subscribeSaveState, model.getSaveState);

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
  const hint = failing
    ? intl.formatMessage({
        id: 'save-status.keep-open',
        defaultMessage: 'Your last changes are only on this page. Keep it open.',
      })
    : intl.formatMessage({
        id: 'save-status.automatic',
        defaultMessage: 'Changes are saved automatically',
      });

  return (
    <Tooltip title={hint}>
      <SaveStatusLabel failing={failing} data-testid="save-status" data-state={state}>
        {ICONS[state]}
        {/* Each change is saved: only a failure is read out. */}
        <SaveStatusText role={failing ? 'alert' : undefined}>{texts[state]}</SaveStatusText>
      </SaveStatusLabel>
    </Tooltip>
  );
};

export default SaveStatus;
