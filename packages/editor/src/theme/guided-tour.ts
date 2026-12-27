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
import type { CSSObject, Theme } from '@mui/material/styles';
import { TOUR_POPOVER_CLASS } from '../components/guided-tour';

/**
 * The look of the guided tour's popover, shared by the editor and the webapp: the paper, text
 * and buttons of the theme in use, light or dark, over driver.js's own stylesheet (which has
 * fixed colours). Global styles, because driver.js adds the popover to the end of the page,
 * outside any component. The webapp imports this module by its path.
 */
export const createGuidedTourStyles = (theme: Theme): CSSObject => {
  const popover = `.driver-popover.${TOUR_POPOVER_CLASS}`;
  const paper = theme.palette.background.paper;
  const radius = theme.shape.borderRadius;
  const button: CSSObject = {
    ...theme.typography.button,
    textTransform: 'none',
    textShadow: 'none',
    border: 'none',
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(0.75, 2),
    cursor: 'pointer',
  };
  return {
    [popover]: {
      fontFamily: theme.typography.fontFamily,
      backgroundColor: paper,
      color: theme.palette.text.primary,
      borderRadius: typeof radius === 'number' ? radius * 2 : radius,
      boxShadow: theme.shadows[8],
      padding: theme.spacing(2.5),
      minWidth: 280,
      maxWidth: 340,
    },
    [`${popover} .driver-popover-title`]: {
      ...theme.typography.subtitle1,
      fontWeight: theme.typography.fontWeightBold,
    },
    [`${popover} .driver-popover-description`]: {
      ...theme.typography.body2,
      color: theme.palette.text.secondary,
      marginTop: theme.spacing(1),
    },
    [`${popover} .driver-popover-close-btn`]: {
      color: theme.palette.text.secondary,
      '&:hover, &:focus-visible': { color: theme.palette.text.primary },
    },
    [`${popover} .driver-popover-footer`]: {
      marginTop: theme.spacing(2.5),
    },
    [`${popover} .driver-popover-progress-text`]: {
      ...theme.typography.caption,
      color: theme.palette.text.secondary,
    },
    [`${popover} .driver-popover-navigation-btns`]: {
      gap: theme.spacing(1),
    },
    [`${popover} .driver-popover-footer-btn`]: {
      ...button,
      backgroundColor: 'transparent',
      color: theme.palette.primary.main,
      '&:hover, &:focus-visible': { backgroundColor: theme.palette.action.hover },
    },
    [`${popover} .driver-popover-next-btn`]: {
      ...button,
      backgroundColor: theme.palette.primary.main,
      color: theme.palette.primary.contrastText,
      '&:hover, &:focus-visible': { backgroundColor: theme.palette.primary.dark },
    },
    // Back on the first step: there is nowhere to go back to.
    [`${popover} .driver-popover-btn-disabled`]: {
      display: 'none',
    },
    // The arrow is a border triangle: only the side that points at the element is coloured.
    [`${popover} .driver-popover-arrow-side-left`]: { borderLeftColor: paper },
    [`${popover} .driver-popover-arrow-side-right`]: { borderRightColor: paper },
    [`${popover} .driver-popover-arrow-side-top`]: { borderTopColor: paper },
    [`${popover} .driver-popover-arrow-side-bottom`]: { borderBottomColor: paper },
  };
};

export default createGuidedTourStyles;
