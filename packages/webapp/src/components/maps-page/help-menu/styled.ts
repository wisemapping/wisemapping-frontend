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

import Menu from '@mui/material/Menu';
import MenuList from '@mui/material/MenuList';
import Fab from '@mui/material/Fab';
import { styled } from '@mui/material/styles';

/** The help links read as secondary text, like the footer they mirror. */
export const HelpMenuList = styled(Menu)(({ theme }) => ({
  '& .MuiMenuItem-root': {
    color: theme.palette.text.secondary,
  },
}));

export const HelpPanelList = styled(MenuList)(({ theme }) => ({
  color: theme.palette.text.secondary,
  // The app bar of the editor spaces out its buttons, and these are inside it.
  '&&& .MuiMenuItem-root': {
    margin: 0,
    padding: theme.spacing(1, 2.5),
  },
}));

/** The small floating help button. */
export const HelpFab = styled(Fab)(({ theme }) => ({
  width: '28px',
  height: '28px',
  minHeight: '28px',
  boxShadow: theme.shadows[3],
  '&:hover': {
    boxShadow: theme.shadows[6],
  },
}));
