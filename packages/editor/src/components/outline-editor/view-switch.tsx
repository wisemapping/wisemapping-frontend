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

import { ReactElement } from 'react';
import { useIntl } from 'react-intl';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import type { EditorView } from '../../hooks/useOutlineView';
import { ViewSwitchRoot } from './styled';

type ViewSwitchProps = {
  view: EditorView;
  onChange: (view: EditorView) => void;
};

/** Mind Map | Outline: the two ways to see and edit the map (Ctrl/Cmd+O switches too). */
const ViewSwitch = ({ view, onChange }: ViewSwitchProps): ReactElement => {
  const intl = useIntl();
  return (
    <ViewSwitchRoot elevation={3} className="no-print">
      <ToggleButtonGroup
        exclusive
        size="small"
        value={view}
        onChange={(_event, value: EditorView | null) => {
          if (value !== null) {
            onChange(value);
          }
        }}
        aria-label={intl.formatMessage({ id: 'view-switch.label', defaultMessage: 'View' })}
      >
        <ToggleButton value="map">
          <AccountTreeOutlinedIcon fontSize="small" />
          {intl.formatMessage({ id: 'view-switch.map', defaultMessage: 'Mind Map' })}
        </ToggleButton>
        <ToggleButton value="outline">
          <FormatListBulletedIcon fontSize="small" />
          {intl.formatMessage({ id: 'view-switch.outline', defaultMessage: 'Outline' })}
        </ToggleButton>
      </ToggleButtonGroup>
    </ViewSwitchRoot>
  );
};

export default ViewSwitch;
