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
import { FormattedMessage, useIntl } from 'react-intl';

import Help from '@mui/icons-material/Help';
import PolicyOutlined from '@mui/icons-material/PolicyOutlined';
import PrivacyTipOutlined from '@mui/icons-material/PrivacyTipOutlined';
import FavoriteOutlined from '@mui/icons-material/FavoriteOutlined';
import FeedbackOutlined from '@mui/icons-material/FeedbackOutlined';
import EmojiPeopleOutlined from '@mui/icons-material/EmailOutlined';
import EmailOutlined from '@mui/icons-material/EmailOutlined';
import TourOutlined from '@mui/icons-material/TourOutlined';
import OndemandVideoOutlined from '@mui/icons-material/OndemandVideoOutlined';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import Tooltip from '@mui/material/Tooltip';
import { HelpFab, HelpMenuList } from './styled';

// Recorded with tutorial-video/record.mjs.
const TUTORIAL_VIDEO = {
  en: 'https://youtu.be/AiU1V-KnPW4',
  es: 'https://youtu.be/NllckfH6Wyc',
};

type HelpMenuProps = {
  /** Starts the guided tour again (the maps list's now, the editor's on the next map). */
  onStartTour?: (() => void) | undefined;
};

const HelpMenu = ({ onStartTour }: HelpMenuProps): React.ReactElement => {
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement>();
  const open = Boolean(anchorEl);
  const intl = useIntl();
  const tutorialVideo = intl.locale.startsWith('es') ? TUTORIAL_VIDEO.es : TUTORIAL_VIDEO.en;

  const handleMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(undefined);
  };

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
        {onStartTour && (
          <MenuItem
            onClick={() => {
              handleClose();
              onStartTour();
            }}
          >
            <ListItemIcon>
              <TourOutlined fontSize="small" />
            </ListItemIcon>
            <FormattedMessage id="help.take-tour" defaultMessage="Take the tour" />
          </MenuItem>
        )}

        <MenuItem
          component="a"
          href={tutorialVideo}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleClose}
        >
          <ListItemIcon>
            <OndemandVideoOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="help.video-tutorial" defaultMessage="Video tutorial" />
        </MenuItem>

        <MenuItem
          component="a"
          href="https://www.wisemapping.com/termsofuse.html"
          target="help"
          onClick={handleClose}
        >
          <ListItemIcon>
            <PolicyOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.termsandconditions" defaultMessage="Terms and Conditions" />
        </MenuItem>

        <MenuItem
          component="a"
          href="https://www.wisemapping.com/privacy"
          target="help"
          onClick={handleClose}
        >
          <ListItemIcon>
            <PrivacyTipOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.privacypolicy" defaultMessage="Privacy Policy" />
        </MenuItem>

        <MenuItem
          component="a"
          href="https://www.paypal.com/donate/?hosted_button_id=CF7GJ7T6E4RS4"
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleClose}
        >
          <ListItemIcon>
            <FavoriteOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.donations" defaultMessage="Donate" />
        </MenuItem>

        <MenuItem component="a" href="mailto:team@wisemapping.com" onClick={handleClose}>
          <ListItemIcon>
            <EmailOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.contactus" defaultMessage="Contact Us" />
        </MenuItem>

        <MenuItem component="a" href="mailto:feedback@wisemapping.com" onClick={handleClose}>
          <ListItemIcon>
            <FeedbackOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.feedback" defaultMessage="Feedback" />
        </MenuItem>

        <MenuItem
          component="a"
          href="https://www.wisemapping.com/aboutus.html"
          target="help"
          onClick={handleClose}
        >
          <ListItemIcon>
            <EmojiPeopleOutlined fontSize="small" />
          </ListItemIcon>
          <FormattedMessage id="footer.aboutus" defaultMessage="About Us" />
        </MenuItem>
      </HelpMenuList>
    </>
  );
};

export default HelpMenu;
