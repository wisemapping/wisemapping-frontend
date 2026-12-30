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

import { type ReactElement, useState } from 'react';
import { useIntl } from 'react-intl';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import type { ButtonAction, MenuAction } from '../../classes/action/action-config';
import BottomSheet from './bottom-sheet';
import { panelOf } from './sheet-action';

type MoreMenuProps = {
  actions: (ButtonAction | MenuAction)[];
};

/** The tools of the app bar that do not fit in it on a touch screen, by their names. */
const MoreMenu = ({ actions }: MoreMenuProps): ReactElement | null => {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  // The one whose panel took the place of the list, by its place in it.
  const [panel, setPanel] = useState<number>();
  const shown = panel === undefined ? undefined : actions[panel];
  const close = () => setOpen(false);

  if (actions.every(({ visible }) => visible === false)) {
    return null;
  }
  return (
    <>
      <IconButton
        aria-label={intl.formatMessage({ id: 'touch.more', defaultMessage: 'More' })}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="app-bar-more-button"
        onClick={() => {
          setPanel(undefined);
          setOpen(true);
        }}
      >
        <MoreVertIcon />
      </IconButton>
      <BottomSheet open={open} onClose={close}>
        {shown?.options ? (
          panelOf(shown, close)
        ) : (
          <List role="menu">
            {actions.map((action, index) => {
              const label = action.ariaLabel ?? action.tooltip;
              return (
                action.visible !== false && (
                  <ListItemButton
                    key={label}
                    role="menuitem"
                    disabled={action.disabled?.() ?? false}
                    data-testid={action['data-testid']}
                    onClick={(event) => {
                      if (action.options) {
                        action.onClick?.(event);
                        setPanel(index);
                      } else {
                        close();
                        action.onClick(event);
                      }
                    }}
                  >
                    <ListItemIcon>
                      {typeof action.icon === 'function' ? action.icon() : action.icon}
                    </ListItemIcon>
                    <ListItemText primary={label} />
                  </ListItemButton>
                )
              );
            })}
          </List>
        )}
      </BottomSheet>
    </>
  );
};

export default MoreMenu;
