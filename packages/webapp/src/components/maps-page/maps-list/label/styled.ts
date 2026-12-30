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

import IconButton from '@mui/material/IconButton';
import { styled } from '@mui/material/styles';
import ClearIcon from '@mui/icons-material/Clear';
import LabelTwoTone from '@mui/icons-material/LabelTwoTone';

/** A tag tinted with the colour of the label, which may be any CSS colour. */
export const LabelContainer = styled('div', {
  shouldForwardProp: (prop) => prop !== 'color',
})<{ color: string }>(({ theme, color }) => ({
  display: 'inline-flex',
  flexShrink: 0,
  alignItems: 'center',
  margin: 2,
  padding: theme.spacing(0.25, 0.5, 0.25, 1),
  borderRadius: 999,
  backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
  fontSize: '0.8rem',
  fontFamily: theme.typography.fontFamily,
  whiteSpace: 'nowrap',
  ...theme.applyStyles('dark', {
    boxShadow: `inset 0 0 0 1px ${theme.palette.divider}`,
    backgroundColor: `color-mix(in srgb, ${color} 35%, transparent)`,
  }),
  '& .delete-button': {
    opacity: 0,
    transition: theme.transitions.create('opacity'),
  },
  '&:hover .delete-button, & .delete-button:focus-visible': {
    opacity: 1,
  },
}));

export const LabelText = styled('span')`
  margin-left: 4px;
  margin-right: 0px;
  font-family: 'Figtree', 'Noto Sans JP', 'Helvetica', 'system-ui', 'Arial', 'sans-serif';
`;

type LabelIconProps = {
  /** The big label icon, rather than the small one of the maps list. */
  big?: boolean;
};

const iconSize = ({ big }: LabelIconProps) =>
  big ? { height: '0.9em', width: '0.9em' } : { height: '0.6em', width: '0.6em' };

const notBig = (prop: PropertyKey): boolean => prop !== 'big';

/** The label's tag, in the label's colour. */
export const LabelIcon = styled(LabelTwoTone, { shouldForwardProp: notBig })<LabelIconProps>(
  iconSize,
);

/** Removes the label; shown when the label is hovered. */
export const DeleteLabelButton = styled(IconButton)({
  padding: '0px',
  marginLeft: '2px',
  '&:hover': {
    opacity: 0.8,
  },
}) as typeof IconButton;

export const DeleteLabelIcon = styled(ClearIcon, { shouldForwardProp: notBig })<LabelIconProps>(
  ({ theme, big }) => ({
    ...iconSize(big === undefined ? {} : { big }),
    color: theme.palette.text.secondary,
  }),
);
