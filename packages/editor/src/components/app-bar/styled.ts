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
