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

import Help from '@mui/icons-material/Help';
import Tooltip from '@mui/material/Tooltip';
import { HelpFab, HelpMenuList } from './styled';
import { useHelpItems } from './useHelpItems';

type HelpMenuProps = {
  /** Starts the guided tour again (the maps list's now, the editor's on the next map). */
  onStartTour?: (() => void) | undefined;
};

const HelpMenu = ({ onStartTour }: HelpMenuProps): React.ReactElement => {
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement>();
  const open = Boolean(anchorEl);
  const intl = useIntl();

  const handleMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(undefined);
  };
  const items = useHelpItems({ onStartTour, onClose: handleClose });

  return (
    <>
      <Tooltip
        arrow={true}
        title={intl.formatMessage({ id: 'help.support', defaultMessage: 'Support' })}
      >
        <HelpFab
          color="primary"
          aria-haspopup="true"
          onClick={handleMenu}
          data-testid="help-button"
        >
          <Help sx={{ fontSize: '18px' }} />
        </HelpFab>
      </Tooltip>
      <HelpMenuList
        id="appbar-profile"
        anchorEl={anchorEl}
        keepMounted
        open={open}
        onClose={handleClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
      >
        {items}
      </HelpMenuList>
    </>
  );
};

export default HelpMenu;
