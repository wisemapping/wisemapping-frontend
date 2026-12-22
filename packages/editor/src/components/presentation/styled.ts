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
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { EDITOR_Z_INDEX } from '../../theme/layout';

/**
 * Covers the canvas while presenting: a click goes to the next slide, and nothing reaches the
 * map, so the talk can not drag, select or edit a topic by accident.
 */
export const PresentationOverlay = styled('div')({
  position: 'fixed',
  inset: 0,
  zIndex: EDITOR_Z_INDEX.canvasChrome,
  cursor: 'pointer',
});

/** The presenter's controls, at the bottom centre: faint until the pointer or focus is on them. */
export const PresentationBar = styled(Paper)(({ theme }) => ({
  position: 'fixed',
  bottom: theme.spacing(2),
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: EDITOR_Z_INDEX.formattingToolbar,
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  padding: theme.spacing(0.5, 1),
  borderRadius: theme.spacing(3),
  opacity: 0.5,
  transition: theme.transitions.create('opacity', {
    duration: theme.transitions.duration.shorter,
  }),
  '&:hover, &:focus-within': {
    opacity: 1,
  },
}));

export const PresentationCounter = styled(Typography)(({ theme }) => ({
  minWidth: theme.spacing(7),
  textAlign: 'center',
  fontVariantNumeric: 'tabular-nums',
  color: theme.palette.text.secondary,
}));
