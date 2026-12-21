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
import type React from 'react';

/** What every entry of a toolbar may say. */
type Entry = {
  /** False hides the entry. */
  visible?: boolean;
};

/** An entry drawn as an icon button. */
type IconEntry = Entry & {
  icon: React.ReactElement | (() => React.ReactElement);
  /** The text of its tooltip. */
  tooltip?: string;
  /** Its aria-label (for accessibility and testing): the tooltip when there is none. */
  ariaLabel?: string;
  disabled?: () => boolean;
  /** For testing purposes, allows selecting specific buttons. */
  'data-testid'?: string;
};

/** A button that does something. */
export type ButtonAction = IconEntry & {
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  /** A toggle: whether it is on. */
  selected?: () => boolean;
  options?: never;
  render?: never;
};

/** A button that opens a menu of entries, or a panel (a menu of one custom entry). */
export type MenuAction = IconEntry & {
  /** An undefined entry inserts a divider. */
  options: (ActionConfig | undefined)[];
  /** Runs as the button opens the menu. */
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  /**
   * Makes the menu controlled by the caller instead of self-managed. Supply both to own the open
   * state -- needed when something outside the toolbar (a keyboard shortcut, say) has to open the
   * panel. Omit both for the default hover/click behaviour.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  selected?: never;
  render?: never;
};

/**
 * An entry the caller draws itself: it is not a button of the toolbar, so it has no icon,
 * tooltip or disabled state of its own.
 */
export type CustomAction = Entry & {
  /** The entry; undefined draws nothing. In a menu, `closeMenu` closes it. */
  render: (closeMenu: () => void) => React.ReactElement | undefined;
  icon?: never;
  tooltip?: never;
  ariaLabel?: never;
  onClick?: never;
  options?: never;
  disabled?: never;
};

/** An entry of a toolbar or of one of its menus. */
type ActionConfig = ButtonAction | MenuAction | CustomAction;

export default ActionConfig;
