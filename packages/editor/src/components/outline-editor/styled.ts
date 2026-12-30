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
import InputBase from '@mui/material/InputBase';
import Paper from '@mui/material/Paper';
import { styled } from '@mui/material/styles';
import { floatingSurface } from '../../theme/surface';

/** The outline: the whole page below the app bar, over the map, which stays loaded under it. */
export const OutlinePage = styled('main')(({ theme }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: theme.zIndex.appBar - 1,
  overflowY: 'auto',
  backgroundColor: theme.palette.background.default,
  paddingTop: theme.spacing(10),
  paddingBottom: theme.spacing(12),
}));

export const OutlineColumn = styled('div')(({ theme }) => ({
  maxWidth: 860,
  margin: '0 auto',
  paddingLeft: theme.spacing(3),
  paddingRight: theme.spacing(3),
}));

/** A row, indented by its level: the central topic is the page's heading. */
export const RowRoot = styled('div', {
  shouldForwardProp: (prop) => prop !== 'level',
})<{ level: number }>(({ theme, level }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'flex-start',
  gap: theme.spacing(0.5),
  // The title stands apart from the topics below it.
  marginBottom: level === 1 ? theme.spacing(2.5) : 0,
  paddingLeft: theme.spacing(Math.max(0, level - 2) * 3.5),
  borderRadius: theme.shape.borderRadius,
  '&:focus-within': {
    backgroundColor: theme.palette.action.hover,
  },
}));

/** In the margin at the left of the row, on the pages wide enough to have one. */
export const RowKeyHints = styled('div')(({ theme }) => ({
  display: 'none',
  [theme.breakpoints.up('lg')]: {
    display: 'flex',
  },
  position: 'absolute',
  top: theme.spacing(0.5),
  right: '100%',
  width: 'max-content',
  maxWidth: 184,
  marginRight: theme.spacing(1.5),
  flexDirection: 'column',
  gap: theme.spacing(1),
  pointerEvents: 'none',
  color: theme.palette.text.secondary,
  ...theme.typography.caption,
}));

export const RowToggle = styled(IconButton)(({ theme }) => ({
  width: 28,
  height: 28,
  marginTop: 2,
  color: theme.palette.text.secondary,
}));

/** Where the toggle would be on a row with no children, to keep the bullets aligned. */
export const RowToggleSpace = styled('span')({
  display: 'inline-block',
  flex: '0 0 28px',
});

export const RowBullet = styled('span')(({ theme }) => ({
  flex: '0 0 auto',
  width: 6,
  height: 6,
  marginTop: 13,
  marginRight: theme.spacing(0.75),
  borderRadius: '50%',
  backgroundColor: theme.palette.text.primary,
}));

/** The bullet of a collapsed row: a ring around it says there is more inside. */
export const RowBulletCollapsed = styled(RowBullet)(({ theme }) => ({
  boxShadow: `0 0 0 4px ${theme.palette.action.selected}`,
}));

export const RowDecorations = styled(Box)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.25),
  marginTop: 5,
  '& img': {
    width: 18,
    height: 18,
  },
}));

/** The priority of a task, or the day it is due: red when that day is over. */
export const RowTaskLabel = styled('span', {
  shouldForwardProp: (prop) => prop !== 'overdue',
})<{ overdue?: boolean }>(({ theme, overdue }) => ({
  ...theme.typography.caption,
  padding: theme.spacing(0, 0.5),
  borderRadius: theme.shape.borderRadius,
  // Solid, as on the map.
  backgroundColor: overdue ? theme.palette.error.main : theme.palette.text.primary,
  color: overdue ? theme.palette.error.contrastText : theme.palette.background.paper,
  whiteSpace: 'nowrap',
}));

export const RowText = styled(InputBase, {
  shouldForwardProp: (prop) => !['heading', 'bold', 'italic', 'done'].includes(String(prop)),
})<{ heading: boolean; bold: boolean; italic: boolean; done: boolean }>(
  ({ theme, heading, bold, italic, done }) => ({
    flex: 1,
    padding: theme.spacing(0.25, 0.5),
    ...(heading ? theme.typography.h5 : theme.typography.body1),
    fontWeight: heading || bold ? 600 : undefined,
    fontStyle: italic ? 'italic' : undefined,
    lineHeight: 1.6,
    '& textarea': {
      padding: 0,
      // On the field itself: a decoration does not reach into a textarea.
      textDecoration: done ? 'line-through' : undefined,
    },
  }),
);

export const RowMarkers = styled(Box)(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(0.5),
  marginTop: 5,
  color: theme.palette.text.secondary,
  '& svg': {
    fontSize: 18,
  },
}));

/** Mind Map | Outline, at the bottom left of the page, as in MindMeister. */
export const ViewSwitchRoot = styled(Paper)(({ theme }) => ({
  position: 'fixed',
  left: theme.spacing(2),
  bottom: theme.spacing(2),
  zIndex: theme.zIndex.appBar,
  ...floatingSurface(theme),
  padding: 3,
  // The choice of the map list between its two views, which is made the same way.
  '& .MuiToggleButtonGroup-root': { gap: 2 },
  '& .MuiToggleButton-root': {
    gap: theme.spacing(0.75),
    margin: 0,
    padding: theme.spacing(0.625, 1.5),
    border: 0,
    borderRadius: 9,
    color: theme.palette.text.secondary,
    textTransform: 'none',
    '&.Mui-selected, &.Mui-selected:hover': {
      color: theme.palette.text.primary,
      backgroundColor: theme.palette.action.selected,
      '& .MuiSvgIcon-root': { color: theme.palette.primary.main },
    },
  },
}));

/** The guide above the outline on the try page: what the outline is, and its keys. */
export const OutlineHelpRoot = styled(Paper)(({ theme }) => ({
  position: 'relative',
  marginBottom: theme.spacing(3),
  padding: theme.spacing(2, 6, 2, 2.5),
}));

export const OutlineHelpClose = styled(IconButton)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  right: theme.spacing(1),
}));

/** The keys, each beside what it does. */
export const OutlineHelpKeys = styled('dl')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'max-content 1fr',
  alignItems: 'center',
  columnGap: theme.spacing(2),
  rowGap: theme.spacing(0.75),
  margin: theme.spacing(1.5, 0, 0),
  '& dd': {
    margin: 0,
    ...theme.typography.body2,
  },
}));

/** Opens the row's note. To add one, it shows on the row pointed at or typed only. */
export const RowNoteButton = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'onDemand',
})<{ onDemand: boolean }>(({ theme, onDemand }) => ({
  width: 28,
  height: 28,
  // Lined up with the other markers, which are smaller.
  margin: '-5px 0',
  color: theme.palette.text.secondary,
  opacity: onDemand ? 0 : 1,
  '[role="treeitem"]:hover &, [role="treeitem"]:focus-within &': {
    opacity: 1,
  },
}));

/** A note on a read-only map. */
export const NoteReader = styled('div')(({ theme }) => ({
  ...theme.typography.body2,
  maxWidth: 480,
  maxHeight: 360,
  overflowY: 'auto',
  overflowWrap: 'anywhere',
  padding: theme.spacing(2),
  outline: 'none',
}));
