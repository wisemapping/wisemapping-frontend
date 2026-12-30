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
import Tooltip from '@mui/material/Tooltip';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import type { MapInfo } from '../../../classes/client';

/** Whether the map is of somebody else, and whether anyone can see it. */
export const MapFlags = ({ map }: { map: MapInfo }): React.ReactElement => {
  const intl = useIntl();
  return (
    <>
      {map.role !== 'owner' && (
        <Tooltip
          arrow={true}
          title={intl.formatMessage({
            id: 'maps.nav-shared',
            defaultMessage: 'Shared with me',
          })}
        >
          <PeopleOutlinedIcon />
        </Tooltip>
      )}
      {map.public && (
        <Tooltip
          arrow={true}
          title={intl.formatMessage({ id: 'maps.nav-public', defaultMessage: 'Public' })}
        >
          <PublicOutlinedIcon />
        </Tooltip>
      )}
    </>
  );
};
