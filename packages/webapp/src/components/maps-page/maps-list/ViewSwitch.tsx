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

import React from 'react';
import { useIntl } from 'react-intl';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import type { MapsView } from './useMapsView';

interface ViewSwitchProps {
  view: MapsView;
  onChange: (view: MapsView) => void;
}

/** How the maps are shown: as a list, or as a picture of each one. */
export const ViewSwitch = ({ view, onChange }: ViewSwitchProps): React.ReactElement => {
  const intl = useIntl();
  const list = intl.formatMessage({ id: 'maps.view-list', defaultMessage: 'List' });
  const grid = intl.formatMessage({ id: 'maps.view-grid', defaultMessage: 'Thumbnails' });

  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={view}
      // Null when the one chosen is pressed again: one is always chosen.
      onChange={(_event, chosen: MapsView | null) => chosen && onChange(chosen)}
      aria-label={intl.formatMessage({ id: 'maps.view-mode', defaultMessage: 'View' })}
    >
      <ToggleButton value="list" aria-label={list}>
        <Tooltip arrow={true} title={list}>
          <ViewListIcon fontSize="small" />
        </Tooltip>
      </ToggleButton>
      <ToggleButton value="grid" aria-label={grid}>
        <Tooltip arrow={true} title={grid}>
          <GridViewIcon fontSize="small" />
        </Tooltip>
      </ToggleButton>
    </ToggleButtonGroup>
  );
};
