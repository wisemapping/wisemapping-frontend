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
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';
import { EDITOR_Z_INDEX } from '../../theme/layout';

/** A finger needs about this much to hit a button. */
const TOUCH_TARGET = 44;

/** Where the bar of a tablet, which has the room, floats clear of the edges. */
const TABLET = '@media (min-width: 600px) and (min-height: 500px)';

/** Holds the bar at the bottom of the page. */
export const TouchDockRoot = styled('div', {
  shouldForwardProp: (prop) => prop !== 'keyboardInset' && prop !== 'raised',
})<{ keyboardInset: number; raised: boolean }>(({ theme, keyboardInset, raised }) => ({
  position: 'fixed',
  left: 0,
  right: 0,
  bottom: keyboardInset,
  // Above the outline, which covers the canvas and what floats on it.
  zIndex: EDITOR_Z_INDEX.formattingToolbar,
  display: 'flex',
  justifyContent: 'center',
  // Beside the bar the fingers reach the map.
  pointerEvents: 'none',
  '& > *': { pointerEvents: 'auto' },
  // A sheet takes the place of the bar, which is wider on a tablet.
  transition: theme.transitions.create('opacity', { duration: theme.transitions.duration.shorter }),
  'body:has([data-testid="bottom-sheet"]) &': { opacity: 0 },
  // The credits of an embedded map are below.
  ...(raised && { bottom: theme.spacing(8) }),
  [TABLET]: {
    paddingLeft: theme.spacing(2),
    paddingRight: theme.spacing(2),
    paddingBottom: theme.spacing(keyboardInset > 0 ? 1 : 2),
  },
}));

export const TouchBarRoot = styled(Paper)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  width: '100%',
  minHeight: 56,
  borderRadius: 0,
  // Past the rounded corners and the home indicator of the phone.
  paddingLeft: 'env(safe-area-inset-left)',
  paddingRight: 'env(safe-area-inset-right)',
  paddingBottom: 'env(safe-area-inset-bottom)',
  backgroundColor: theme.palette.background.paper,
  [TABLET]: {
    width: 'auto',
    maxWidth: '100%',
    borderRadius: Number(theme.shape.borderRadius) * 3,
    paddingBottom: 0,
  },
  '& .MuiIconButton-root': {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
  },
}));

/** The buttons of a bar, in one row that slides sideways when they do not fit. */
export const TouchBarStrip = styled('div')(({ theme }) => ({
  display: 'flex',
  flex: '1 1 auto',
  alignItems: 'center',
  minWidth: 0,
  overflowX: 'auto',
  overscrollBehaviorX: 'contain',
  touchAction: 'pan-x',
  scrollbarWidth: 'none',
  '&::-webkit-scrollbar': { display: 'none' },
  // It fades at its ends: there is more to slide to.
  maskImage:
    'linear-gradient(to right, transparent, #000 12px, #000 calc(100% - 12px), transparent)',
  paddingLeft: theme.spacing(0.5),
  paddingRight: theme.spacing(0.5),
  '& > *': { flex: '0 0 auto' },
}));

/** At an end of a bar, always in sight: what is done the most. */
export const TouchBarEnd = styled('div')(({ theme }) => ({
  flex: '0 0 auto',
  padding: theme.spacing(0, 0.75),
  '& .MuiIconButton-root': {
    backgroundColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
    '&:hover, &:active': { backgroundColor: theme.palette.primary.dark },
  },
}));

export const TouchBarText = styled(Typography)(({ theme }) => ({
  flex: '1 1 auto',
  minWidth: 0,
  padding: theme.spacing(0, 2),
}));

export const TouchBarButton = styled(Button)(({ theme }) => ({
  flex: '0 0 auto',
  minHeight: TOUCH_TARGET,
  margin: theme.spacing(0, 0.75),
}));

/** A panel, from the bottom of the page. The map shows over it. */
export const SheetRoot = styled(Drawer, {
  shouldForwardProp: (prop) => prop !== 'keyboardInset',
})<{ keyboardInset: number }>(({ theme, keyboardInset }) => ({
  zIndex: EDITOR_Z_INDEX.submenu,
  '& .MuiDrawer-paper': {
    bottom: keyboardInset,
    maxWidth: 560,
    maxHeight: `min(70dvh, calc(100dvh - ${keyboardInset}px - ${theme.spacing(2)}))`,
    margin: '0 auto',
    borderTopLeftRadius: Number(theme.shape.borderRadius) * 4,
    borderTopRightRadius: Number(theme.shape.borderRadius) * 4,
    paddingBottom: 'env(safe-area-inset-bottom)',
    overscrollBehavior: 'contain',
    // The panel is a dialog, which shows over the page by itself.
    '&:has(> [data-testid="bottom-sheet"]:empty)': { visibility: 'hidden' },
  },
}));

export const SheetHandle = styled('div')(({ theme }) => ({
  flex: '0 0 auto',
  width: 36,
  height: 4,
  margin: theme.spacing(1, 'auto', 0.5),
  borderRadius: 2,
  backgroundColor: theme.palette.divider,
}));

/** The panel of a toolbar button, made for a popover: here it takes the width of the sheet. */
export const SheetPanel = styled(Box)({
  // So that a panel can tell that it is in a sheet: `@container sheet (...)`.
  container: 'sheet / inline-size',
  display: 'flex',
  justifyContent: 'center',
  minWidth: 0,
  touchAction: 'pan-y',
  // Twice, to win over the panel's own border and shadow whichever style comes first.
  '&& > *': {
    flex: '1 1 auto',
    minWidth: 0,
    width: '100%',
    maxWidth: '100%',
    border: 0,
    boxShadow: 'none',
  },
});
