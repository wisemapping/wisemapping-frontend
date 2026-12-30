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

// Recorded with tutorial-video/record.mjs.
const TUTORIAL_VIDEO = {
  en: 'https://youtu.be/AiU1V-KnPW4',
  es: 'https://youtu.be/NllckfH6Wyc',
};

export type HelpItemsOptions = {
  /** Starts the guided tour of the page again. Without it, the tour is not offered. */
  onStartTour?: (() => void) | undefined;
  onClose: () => void;
};

/** The entries of the help, for a menu: its keyboard needs them to be its own children. */
export const useHelpItems = ({ onStartTour, onClose }: HelpItemsOptions): React.ReactNode[] => {
  const intl = useIntl();
  const tutorialVideo = intl.locale.startsWith('es') ? TUTORIAL_VIDEO.es : TUTORIAL_VIDEO.en;

  return [
    onStartTour && (
      <MenuItem
        key="tour"
        onClick={() => {
          onClose();
          onStartTour();
        }}
      >
        <ListItemIcon>
          <TourOutlined fontSize="small" />
        </ListItemIcon>
        <FormattedMessage id="help.take-tour" defaultMessage="Take the tour" />
      </MenuItem>
    ),
    <MenuItem
      key="video"
      component="a"
      href={tutorialVideo}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClose}
    >
      <ListItemIcon>
        <OndemandVideoOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="help.video-tutorial" defaultMessage="Video tutorial" />
    </MenuItem>,
    <MenuItem
      key="terms"
      component="a"
      href="https://www.wisemapping.com/termsofuse.html"
      target="help"
      onClick={onClose}
    >
      <ListItemIcon>
        <PolicyOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.termsandconditions" defaultMessage="Terms and Conditions" />
    </MenuItem>,
    <MenuItem
      key="privacy"
      component="a"
      href="https://www.wisemapping.com/privacy"
      target="help"
      onClick={onClose}
    >
      <ListItemIcon>
        <PrivacyTipOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.privacypolicy" defaultMessage="Privacy Policy" />
    </MenuItem>,
    <MenuItem
      key="donate"
      component="a"
      href="https://www.paypal.com/donate/?hosted_button_id=CF7GJ7T6E4RS4"
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClose}
    >
      <ListItemIcon>
        <FavoriteOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.donations" defaultMessage="Donate" />
    </MenuItem>,
    <MenuItem key="contact" component="a" href="mailto:team@wisemapping.com" onClick={onClose}>
      <ListItemIcon>
        <EmailOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.contactus" defaultMessage="Contact Us" />
    </MenuItem>,
    <MenuItem key="feedback" component="a" href="mailto:feedback@wisemapping.com" onClick={onClose}>
      <ListItemIcon>
        <FeedbackOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.feedback" defaultMessage="Feedback" />
    </MenuItem>,
    <MenuItem
      key="about"
      component="a"
      href="https://www.wisemapping.com/aboutus.html"
      target="help"
      onClick={onClose}
    >
      <ListItemIcon>
        <EmojiPeopleOutlined fontSize="small" />
      </ListItemIcon>
      <FormattedMessage id="footer.aboutus" defaultMessage="About Us" />
    </MenuItem>,
  ];
};
