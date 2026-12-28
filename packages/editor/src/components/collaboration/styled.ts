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

import { keyframes, styled } from '@mui/material/styles';
import Avatar from '@mui/material/Avatar';
import Paper from '@mui/material/Paper';
import { EDITOR_Z_INDEX } from '../../theme/layout';
import { personColor } from '../../theme/people';
import { ANNOUNCEMENT_MS } from './Attendance';

const FADE_MS = 300;

const fadeIn = keyframes({ from: { opacity: 0 } });
const fadeOut = keyframes({ to: { opacity: 0 } });

const ownProp = (...names: string[]) => ({
  shouldForwardProp: (prop: PropertyKey) => !names.includes(String(prop)),
});

/** The initials of a person on their colour, the same in the app bar and on their cursor. */
export const PersonAvatar = styled(
  Avatar,
  ownProp('personColor', 'small'),
)<{ personColor: number; small?: boolean }>(({ theme, personColor: color, small }) => ({
  width: theme.spacing(small ? 3 : 4),
  height: theme.spacing(small ? 3 : 4),
  fontSize: theme.typography.pxToRem(small ? 10 : 13),
  fontWeight: theme.typography.fontWeightMedium,
  color: theme.palette.common.white,
  backgroundColor: personColor(color),
  boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
}));

// ---- The people, in the app bar

/** Not on a phone: the app bar has no room for them there. */
export const PeopleRow = styled('div')(({ theme }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  marginLeft: theme.spacing(1),
  marginRight: theme.spacing(1),
  // Less room for the actions of the bar: the avatars overlap.
  [theme.breakpoints.down('lg')]: { gap: 0, '& > * + *': { marginLeft: theme.spacing(-1) } },
  [theme.breakpoints.down('sm')]: { display: 'none' },
}));

/** Whether the person is there, may be coming back, or has left. */
export type Whereabouts = 'here' | 'away' | 'left';

export const PersonSlot = styled(
  'div',
  ownProp('whereabouts'),
)<{ whereabouts: Whereabouts }>(({ theme, whereabouts }) => ({
  position: 'relative',
  display: 'flex',
  transition: theme.transitions.create('opacity', { duration: FADE_MS }),
  ...(whereabouts === 'here' && { animation: `${fadeIn} ${FADE_MS}ms ease-in` }),
  ...(whereabouts !== 'here' && { '& > button': { opacity: 0.4 } }),
  ...(whereabouts === 'left' && {
    animation: `${fadeOut} ${FADE_MS}ms ease-out ${ANNOUNCEMENT_MS - FADE_MS}ms forwards`,
  }),
}));

export const PersonButton = styled('button')(({ theme }) => ({
  position: 'relative',
  display: 'flex',
  padding: 0,
  border: 0,
  borderRadius: '50%',
  background: 'none',
  cursor: 'pointer',
  '&:focus-visible': {
    outline: `2px solid ${theme.palette.primary.main}`,
    outlineOffset: 2,
  },
}));

export const MoreAvatar = styled(Avatar)(({ theme }) => ({
  width: theme.spacing(4),
  height: theme.spacing(4),
  fontSize: theme.typography.pxToRem(13),
  color: theme.palette.text.primary,
  backgroundColor: theme.palette.action.selected,
}));

/** The pencil on the avatar of whoever is editing. */
export const EditingBadge = styled('span')(({ theme }) => ({
  position: 'absolute',
  right: theme.spacing(-0.5),
  bottom: theme.spacing(-0.5),
  // Over the next avatar, where they overlap.
  zIndex: 1,
  display: 'flex',
  padding: 2,
  borderRadius: '50%',
  color: theme.palette.text.primary,
  backgroundColor: theme.palette.background.paper,
  boxShadow: theme.shadows[1],
  '& svg': { fontSize: theme.typography.pxToRem(11) },
}));

/** "Carla joined", under their avatar. */
export const AnnouncementLabel = styled(Paper)(({ theme }) => ({
  position: 'absolute',
  top: `calc(100% + ${theme.spacing(1.25)})`,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: theme.zIndex.tooltip,
  padding: theme.spacing(0.5, 1.25),
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
  ...theme.typography.body2,
  animation: `${fadeIn} ${FADE_MS}ms ease-in, ${fadeOut} ${FADE_MS}ms ease-out ${
    ANNOUNCEMENT_MS - FADE_MS
  }ms forwards`,
}));

/** Read by a screen reader, not shown. */
export const ScreenReaderText = styled('div')({
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
});

// ---- The cursors, on the map

/** Over the canvas and under the toolbars. A click goes through it to the map. */
export const CursorArea = styled('div')({
  position: 'fixed',
  inset: 0,
  overflow: 'hidden',
  pointerEvents: 'none',
  zIndex: EDITOR_Z_INDEX.remoteCursors,
});

/**
 * A cursor, moved to its place with a transform. `data-gliding` while it goes to a new position
 * of the map, not while the map itself moves under it; `data-moving` shows the name.
 */
export const CursorMarker = styled(
  'div',
  ownProp('personColor'),
)<{ personColor: number }>(({ theme, personColor: color }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  display: 'flex',
  alignItems: 'flex-start',
  color: personColor(color),
  animation: `${fadeIn} ${FADE_MS}ms ease-in`,
  willChange: 'transform',
  '&[data-gliding="true"]': { transition: 'transform 120ms linear' },
  '@media (prefers-reduced-motion: reduce)': {
    '&[data-gliding="true"]': { transition: 'none' },
  },
  '& > svg': { filter: `drop-shadow(${theme.spacing(0, 0.125, 0.125)} ${theme.palette.divider})` },
  '&[data-highlighted="true"] .MuiAvatar-root': {
    outline: '3px solid currentColor',
    outlineOffset: 3,
  },
  '&[data-moving="true"] [data-cursor-name], &[data-highlighted="true"] [data-cursor-name]': {
    opacity: 1,
  },
}));

/** The avatar and the name, clear of the tip of the pointer. */
export const CursorTag = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  marginTop: theme.spacing(1.75),
  marginLeft: theme.spacing(-0.5),
}));

export const CursorName = styled(
  'span',
  ownProp('personColor'),
)<{ personColor: number }>(({ theme, personColor: color }) => ({
  padding: theme.spacing(0.25, 1),
  borderRadius: theme.shape.borderRadius,
  ...theme.typography.caption,
  color: theme.palette.common.white,
  backgroundColor: personColor(color),
  whiteSpace: 'nowrap',
  opacity: 0,
  transition: theme.transitions.create('opacity', { duration: FADE_MS }),
}));

// ---- Who edits, over the map

export const Notice = styled(Paper)(({ theme }) => ({
  position: 'fixed',
  top: theme.spacing(10),
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: EDITOR_Z_INDEX.canvasChrome,
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1.5),
  // Centred from the middle of the page, it would otherwise wrap at half its width.
  width: 'max-content',
  maxWidth: `calc(100vw - ${theme.spacing(4)})`,
  padding: theme.spacing(0.75, 2),
  ...theme.typography.body2,
}));

// ---- What the editor is doing, on the map

/** Around a topic, moved to its place as a cursor is. */
export const TopicOutline = styled(
  'div',
  ownProp('personColor'),
)<{ personColor: number }>(({ theme, personColor: color }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  borderRadius: theme.shape.borderRadius,
  outline: `2px solid ${personColor(color)}`,
  outlineOffset: 3,
}));

/** The name of whoever is typing, over the corner of the topic. */
export const ActivityName = styled(CursorName)(({ theme }) => ({
  position: 'absolute',
  left: theme.spacing(-0.5),
  bottom: `calc(100% + ${theme.spacing(0.625)})`,
  opacity: 1,
}));
