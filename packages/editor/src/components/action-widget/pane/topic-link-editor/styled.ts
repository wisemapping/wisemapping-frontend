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
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import List from '@mui/material/List';
import { styled } from '@mui/material/styles';

export const LinkPanel = styled(Box)(({ theme }) => ({
  position: 'relative',
  minWidth: '320px',
  maxWidth: '380px',
  padding: theme.spacing(1.5, 1.5, 1),
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: '8px',
}));

export const PanelCloseButton = styled(IconButton)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(0.5),
  right: theme.spacing(0.5),
  zIndex: 1,
  width: theme.spacing(3),
  height: theme.spacing(3),
  '& .MuiSvgIcon-root': {
    fontSize: '16px',
  },
}));

/** Leaves room for the close button at its end, when the panel has one. */
export const LinkTabsBar = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'besideClose',
})<{ besideClose: boolean }>(({ theme, besideClose }) => ({
  marginRight: besideClose ? theme.spacing(3) : 0,
  marginBottom: theme.spacing(1),
  '& .MuiTab-icon': {
    fontSize: '1rem',
  },
}));

/** The map the topic links to now. */
export const CurrentMap = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  paddingLeft: theme.spacing(1),
  marginBottom: theme.spacing(0.5),
  color: theme.palette.text.secondary,
}));

/** The preview of that map. */
export const MapPicture = styled(Link)(({ theme }) => ({
  display: 'block',
  marginBottom: theme.spacing(1),
  overflow: 'hidden',
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: '8px',
  '&:hover': {
    borderColor: theme.palette.primary.main,
  },
  '& img': {
    display: 'block',
    width: '100%',
    height: '158px',
    objectFit: 'cover',
  },
}));

/** As tall while the maps load, or few match, as when it is full: the panel does not jump. */
export const MapsArea = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'belowPicture',
})<{ belowPicture: boolean }>(({ theme, belowPicture }) => ({
  // The whole panel has to fit in a small window.
  height: belowPicture ? '140px' : '240px',
  marginTop: theme.spacing(1),
  overflowY: 'auto',
}));

export const MapsMessage = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100%',
  padding: theme.spacing(2),
  textAlign: 'center',
  color: theme.palette.text.secondary,
  fontSize: '0.8rem',
}));

export const MapsList = styled(List)(({ theme }) => ({
  padding: 0,
  '& .MuiListItemButton-root': {
    gap: theme.spacing(1),
    padding: theme.spacing(0.5, 1),
    borderRadius: '6px',
  },
}));
