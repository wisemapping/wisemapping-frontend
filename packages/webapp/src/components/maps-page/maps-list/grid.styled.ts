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

import Card from '@mui/material/Card';
import Link from '@mui/material/Link';
import { alpha, keyframes, styled } from '@mui/material/styles';
import { tintOf } from './tintOf';

/** The maps as thumbnails: as many in a row as fit, one on a phone. */
export const MapsGrid = styled('ul')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(250px, 100%), 1fr))',
  gap: theme.spacing(3),
  margin: 0,
  // Room for a card that rises, below the toolbar that stays.
  padding: theme.spacing(1, 0, 0),
  listStyle: 'none',
  [theme.breakpoints.down('sm')]: {
    gap: theme.spacing(2),
    padding: theme.spacing(0, 2),
  },
}));

export const Thumbnail = styled(Card, {
  shouldForwardProp: (prop) => prop !== 'selected',
})<{ selected?: boolean }>(({ theme, selected }) => ({
  position: 'relative',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 14,
  backgroundImage: 'none',
  border: `1px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
  boxShadow: selected ? `0 0 0 2px ${theme.palette.primary.main}` : theme.shadows[0],
  transition: theme.transitions.create(['box-shadow', 'transform'], {
    duration: theme.transitions.duration.shorter,
  }),
  '@media (hover: hover)': {
    '&:hover': {
      transform: 'translateY(-3px)',
      ...(!selected && { boxShadow: theme.shadows[6] }),
    },
  },
  '@media (prefers-reduced-motion: reduce)': {
    transition: 'none',
    '&:hover': { transform: 'none' },
  },
}));

/** Over the picture, when it is of use: with the pointer or the focus on the card, or when it is selected. */
export const ThumbnailSelect = styled('div', {
  shouldForwardProp: (prop) => prop !== 'shown',
})<{ shown: boolean }>(({ theme, shown }) => ({
  position: 'absolute',
  zIndex: 1,
  top: theme.spacing(1),
  left: theme.spacing(1),
  borderRadius: 8,
  backgroundColor: theme.palette.background.paper,
  boxShadow: theme.shadows[1],
  opacity: shown ? 1 : 0,
  'li:hover &, &:focus-within': {
    opacity: 1,
  },
  // A finger does not hover.
  '@media (hover: none)': {
    opacity: 1,
  },
}));

export const PictureLink = styled(Link)({
  display: 'block',
});

export const PictureFrame = styled('div')(({ theme }) => ({
  // The one of MAP_PICTURE_SIZE.
  aspectRatio: '2 / 1',
  display: 'grid',
  placeItems: 'center',
  overflow: 'hidden',
  fontSize: '3rem',
  borderBottom: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.action.hover,
}));

/** In place of the picture of a map that has none: always the same colour for the same map. */
export const PictureCover = styled('div', {
  shouldForwardProp: (prop) => prop !== 'seed',
})<{ seed: string }>(({ theme, seed }) => ({
  display: 'grid',
  placeItems: 'center',
  width: '100%',
  height: '100%',
  background: `linear-gradient(135deg, ${alpha(tintOf(theme, seed), 0.65)}, ${tintOf(theme, seed)})`,
  color: theme.palette.avatar.text,
  fontWeight: 700,
  userSelect: 'none',
}));

/** The picture beside the name of the map, in the list. */
export const SmallPicture = styled('div')(({ theme }) => ({
  flexShrink: 0,
  width: 88,
  overflow: 'hidden',
  borderRadius: 8,
  border: `1px solid ${theme.palette.divider}`,
  '&& > *': {
    borderBottom: 0,
    fontSize: '1.25rem',
  },
}));

export const PictureImage = styled('img')({
  display: 'block',
  width: '100%',
  height: '100%',
});

export const ThumbnailDetails = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  padding: theme.spacing(1.5, 0.75, 1.25, 2),
  '& button': {
    zIndex: 1,
  },
}));

export const ThumbnailText = styled('div')({
  flex: 1,
  minWidth: 0,
});

export const ThumbnailTitle = styled(Link)(({ theme }) => ({
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  fontSize: '1rem',
  fontWeight: 600,
  // The whole card opens the map; what does something else is above it.
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
  },
  fontFamily: theme.typography.fontFamily,
}));

export const ThumbnailFacts = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  marginTop: theme.spacing(0.25),
  color: theme.palette.text.secondary,
  // Their tooltips need the pointer.
  '& > *': {
    position: 'relative',
    zIndex: 1,
  },
  '& .MuiSvgIcon-root': {
    fontSize: '0.9rem',
  },
}));

export const ThumbnailLabels = styled('div')(({ theme }) => ({
  display: 'flex',
  overflow: 'hidden',
  gap: theme.spacing(0.75),
  marginTop: 'auto',
  padding: theme.spacing(0, 2, 1.75),
  '& > *': {
    position: 'relative',
    zIndex: 1,
  },
}));

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.55; }
`;

export const PlaceholderDrawing = styled('svg')(({ theme }) => ({
  display: 'block',
  width: '100%',
  height: '100%',
  animation: `${pulse} 1.6s ease-in-out infinite`,
  '& path': {
    fill: 'none',
    stroke: theme.palette.grey[300],
    ...theme.applyStyles('dark', { stroke: theme.palette.grey[700] }),
    strokeWidth: 3,
  },
  // Opaque under its colour: the lines end behind the topics.
  '& rect': {
    fill: theme.palette.grey[400],
    ...theme.applyStyles('dark', { fill: theme.palette.grey[600] }),
  },
  '@media (prefers-reduced-motion: reduce)': {
    animation: 'none',
  },
}));

/** Shown with the pointer or the focus on the card; always when it says something, or for a finger. */
export const QuietAction = styled('span', {
  shouldForwardProp: (prop) => prop !== 'shown',
})<{ shown?: boolean }>(({ shown }) => ({
  opacity: shown ? 1 : 0,
  'li:hover &, &:focus-within': {
    opacity: 1,
  },
  '@media (hover: none)': {
    opacity: 1,
  },
}));
