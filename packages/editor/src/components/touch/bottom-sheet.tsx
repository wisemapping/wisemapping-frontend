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

import { type ReactElement, type ReactNode, use, useRef } from 'react';
import { DraftsContext } from '../../contexts/DraftsContext';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { SheetHandle, SheetPanel, SheetRoot } from './styled';

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Once it is shown, with the position of its top on the page. */
  onShown?: ((top: number) => void) | undefined;
  children: ReactNode;
};

/**
 * What a touch screen has in place of the popovers of the toolbars. As with them, what is typed
 * in it is kept with a press outside, and discarded with Escape.
 */
const BottomSheet = ({ open, onClose, onShown, children }: BottomSheetProps): ReactElement => {
  const drafts = use(DraftsContext);
  const keyboardInset = useKeyboardInset();
  const paperRef = useRef<HTMLDivElement>(null);
  return (
    <SheetRoot
      anchor="bottom"
      open={open}
      keyboardInset={keyboardInset}
      onClose={(_event, reason) => {
        if (reason === 'backdropClick') {
          drafts?.acceptDrafts();
        } else {
          drafts?.discardDrafts();
        }
        onClose();
      }}
      slotProps={{
        // What the panel changes is seen on the map as it changes.
        backdrop: { invisible: true },
        paper: { ref: paperRef },
        transition: {
          onEntered: () => {
            if (paperRef.current) {
              // Where it stops: it may still be a pixel short of it, and its box on the page moves.
              onShown?.(paperRef.current.offsetTop);
            }
          },
        },
      }}
    >
      <SheetHandle />
      <SheetPanel data-testid="bottom-sheet">{children}</SheetPanel>
    </SheetRoot>
  );
};

export default BottomSheet;
