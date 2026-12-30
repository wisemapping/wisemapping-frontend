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
import { styled } from '@mui/material/styles';
import { MAP_PICTURE_SIZE } from '../../../classes/map-picture';

/** The maps as thumbnails: as many in a row as fit, one on a phone. */
export const MapsGrid = styled('ul')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, 100%), 1fr))',
  gap: theme.spacing(2),
  margin: 0,
  padding: 0,
  listStyle: 'none',
  [theme.breakpoints.down('sm')]: {
    padding: theme.spacing(0, 2),
  },
}));

export const Thumbnail = styled(Card, {
  shouldForwardProp: (prop) => prop !== 'selected',
})<{ selected?: boolean }>(({ theme, selected }) => ({
  position: 'relative',
  height: '100%',
  boxShadow: 'none',
  border: `1px solid ${selected ? theme.palette.primary.main : theme.palette.divider}`,
  '&:hover': {
    borderColor: theme.palette.primary.main,
  },
}));

/** Over the picture, when it is of use: with the pointer or the focus on the card, or when it is selected. */
export const ThumbnailSelect = styled('div', {
  shouldForwardProp: (prop) => prop !== 'shown',
})<{ shown: boolean }>(({ theme, shown }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  left: theme.spacing(1),
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.palette.background.paper,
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
  aspectRatio: `${MAP_PICTURE_SIZE.width} / ${MAP_PICTURE_SIZE.height}`,
  display: 'grid',
  placeItems: 'center',
  overflow: 'hidden',
  borderBottom: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.action.hover,
  color: theme.palette.text.secondary,
  fontSize: '2.75rem',
  fontWeight: 700,
  userSelect: 'none',
}));

export const PictureImage = styled('img')({
  display: 'block',
  width: '100%',
  height: '100%',
});

export const ThumbnailDetails = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  padding: theme.spacing(1, 0.5, 1, 1.5),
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
  fontSize: '0.96rem',
  fontFamily: theme.typography.fontFamily,
}));

export const ThumbnailFacts = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  color: theme.palette.text.secondary,
  '& .MuiSvgIcon-root': {
    fontSize: '0.9rem',
  },
}));

export const ThumbnailLabels = styled('div')(({ theme }) => ({
  overflow: 'hidden',
  padding: theme.spacing(0, 1.5, 1),
}));
