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

import { type ReactElement, type ReactNode, useState } from 'react';
import type ActionConfig from '../../classes/action/action-config';
import type { MenuAction } from '../../classes/action/action-config';
import { ToolbarButtonOption } from '../toolbar';
import BottomSheet from './bottom-sheet';

/** The panel of a menu entry, which is a menu of one custom entry. */
export const panelOf = (action: MenuAction, close: () => void): ReactNode =>
  action.options.find((option) => option?.render)?.render?.(close);

type SheetActionProps = {
  action: ActionConfig | undefined;
  onShown?: ((top: number) => void) | undefined;
};

const PanelAction = ({
  action,
  onShown,
}: {
  action: MenuAction;
  onShown: SheetActionProps['onShown'];
}): ReactElement => {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = action.open ?? ownOpen;
  const setOpen = action.onOpenChange ?? setOwnOpen;
  return (
    <>
      <ToolbarButtonOption
        configuration={action}
        expanded={open}
        onClick={(event) => {
          setOpen(true);
          action.onClick?.(event);
        }}
      />
      <BottomSheet open={open} onClose={() => setOpen(false)} onShown={onShown}>
        {open && panelOf(action, () => setOpen(false))}
      </BottomSheet>
    </>
  );
};

/** An entry of a toolbar, as a toolbar draws it, but its panel opens in a sheet. */
const SheetAction = ({ action, onShown }: SheetActionProps): ReactElement | null => {
  // The dividers would take the room of a button.
  if (!action || action.visible === false) {
    return null;
  }
  if (action.render) {
    return <>{action.render(() => undefined)}</>;
  }
  if (action.options) {
    return <PanelAction action={action} onShown={onShown} />;
  }
  return <ToolbarButtonOption configuration={action} />;
};

export default SheetAction;
