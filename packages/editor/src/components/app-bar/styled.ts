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

import Toolbar from '@mui/material/Toolbar';
import { styled } from '@mui/material/styles';

export const SaveStatusLabel = styled('div', {
  shouldForwardProp: (prop) => prop !== 'failing',
})<{ failing: boolean }>(({ theme, failing }) => ({
  display: 'flex',
  // Where the bar is full, the title gives way first.
  flexShrink: 0,
  alignItems: 'center',
  gap: theme.spacing(0.5),
  // The longest of the usual texts fits: the rest of the bar does not move at each change.
  minWidth: theme.spacing(10),
  marginRight: theme.spacing(1),
  whiteSpace: 'nowrap',
  ...theme.typography.caption,
  color: failing ? theme.palette.error.main : theme.palette.text.secondary,
  '& svg': { fontSize: theme.typography.pxToRem(16) },
  // Only the icon, where there is no room and nothing is wrong.
  [theme.breakpoints.down('lg')]: { minWidth: 0 },
}));

const onlyRead = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
} as const;

export const SaveStatusText = styled('span', {
  shouldForwardProp: (prop) => prop !== 'failing',
})<{ failing: boolean }>(({ theme, failing }) => ({
  // A failure is always told in words.
  ...(!failing && { [theme.breakpoints.down('lg')]: onlyRead }),
}));

/** For screen readers. */
export const SaveStatusAlert = styled('span')(onlyRead);

/** The bar of a phone or a tablet: every button is as big as a finger needs, and all of them fit. */
export const TouchMaterialToolbar = styled(Toolbar)(({ theme }) => ({
  paddingLeft: `max(${theme.spacing(0.5)}, env(safe-area-inset-left))`,
  paddingRight: `max(${theme.spacing(0.5)}, env(safe-area-inset-right))`,
  '& .MuiIconButton-root': {
    width: 44,
    height: 44,
  },
  '& .MuiButton-root': {
    flexShrink: 0,
    margin: theme.spacing(0, 1),
    whiteSpace: 'nowrap',
  },
}));

/** The bar of the desktop: closer together where the window is narrow, so that all of it fits. */
export const DesktopToolbar = styled(Toolbar)(({ theme }) => ({
  '& .MuiIconButton-root': { margin: theme.spacing(0, 0.5) },
  '& .MuiButton-root': { flexShrink: 0, margin: theme.spacing(0, 1.5), whiteSpace: 'nowrap' },
  '& .MuiDivider-root': { margin: theme.spacing(2.5, 1) },
  [theme.breakpoints.down('lg')]: {
    paddingLeft: theme.spacing(1),
    paddingRight: theme.spacing(1),
    '& .MuiIconButton-root': { margin: 0 },
    '& .MuiButton-root': { margin: theme.spacing(0, 1) },
    '& .MuiDivider-root': { margin: theme.spacing(2.5, 0.5) },
  },
  // The name of the map says more than the logo.
  [theme.breakpoints.down('md')]: { '& img': { display: 'none' } },
}));

/** As wide as the title, so that what follows is beside it; where the bar is full, it is cut. */
export const DesktopTitle = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  flex: '0 1 auto',
  minWidth: theme.spacing(8),
  maxWidth: 320,
  margin: theme.spacing(0, 0.5, 0, 2),
  '& .MuiTextField-root': { minWidth: 0 },
  '& input': { fieldSizing: 'content', minWidth: 0, maxWidth: '100%', textOverflow: 'ellipsis' },
  [theme.breakpoints.down('lg')]: { marginLeft: theme.spacing(1) },
}));

/** It takes the room the buttons leave, and cuts a longer title. */
export const TouchTitle = styled('div')({
  flex: '1 1 0',
  minWidth: 0,
  '& .MuiTextField-root': { width: '100%' },
  '& input': { textOverflow: 'ellipsis' },
});

/** The tools of the map, which put themselves here where there is room (see MapDock). */
export const TouchTools = styled('div')({ display: 'flex', flexShrink: 0 });
