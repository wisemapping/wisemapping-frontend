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

import { Fragment, ReactElement, useId } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import { isMacPlatform } from '@wisemapping/mindplot';
import ComboList from '../action-widget/pane/keyboard-shortcut-help/key-cap';
import { SHORTCUT_CATEGORIES } from '../action-widget/pane/keyboard-shortcut-help/shortcuts';
import type { Shortcut } from '../action-widget/pane/keyboard-shortcut-help/shortcuts';
import { OutlineHelpClose, OutlineHelpKeys, OutlineHelpRoot } from './styled';

/**
 * The keys the guide lists: the outline's own, then the one that goes back to the map. Taken
 * from the keyboard shortcut reference, so both say the same, in the same words.
 */
const OUTLINE_KEYS: Shortcut[] = [
  ...(SHORTCUT_CATEGORIES.find((category) => category.key === 'outline')?.shortcuts ?? []),
  ...SHORTCUT_CATEGORIES.flatMap((category) => category.shortcuts).filter(
    (shortcut) => shortcut.message.id === 'shortcut-help-pane.outline-view',
  ),
];

type OutlineHelpProps = {
  onClose: () => void;
};

/** How to use the outline: shown above it on the try page, where people meet it first. */
const OutlineHelp = ({ onClose }: OutlineHelpProps): ReactElement => {
  const intl = useIntl();
  const titleId = useId();
  const isMac = isMacPlatform();
  return (
    <OutlineHelpRoot variant="outlined" role="region" aria-labelledby={titleId}>
      <OutlineHelpClose
        size="small"
        onClick={onClose}
        aria-label={intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}
      >
        <CloseIcon fontSize="small" />
      </OutlineHelpClose>
      <Typography id={titleId} component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
        <FormattedMessage id="outline-help.title" defaultMessage="How to use the outline" />
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
        <FormattedMessage
          id="outline-help.description"
          defaultMessage="The outline is your mind map as a list: the central topic is the title, and each line is a topic, indented under its parent. Click a line and type to change it; the mind map follows every change."
        />
      </Typography>
      <OutlineHelpKeys>
        {OUTLINE_KEYS.map((shortcut) => (
          <Fragment key={shortcut.message.id}>
            <dt>
              <ComboList combos={isMac ? shortcut.mac : shortcut.win} />
            </dt>
            <dd>
              <FormattedMessage {...shortcut.message} />
            </dd>
          </Fragment>
        ))}
      </OutlineHelpKeys>
    </OutlineHelpRoot>
  );
};

export default OutlineHelp;
