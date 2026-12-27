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
import type { RefCallback, RefObject } from 'react';
import { useCallback, useRef } from 'react';
import type { PopoverActions } from '@mui/material/Popover';

/**
 * MUI places a popover once, as it opens: one whose content grows afterwards (another tab of the
 * link panel) could leave the window. This places it again whenever its content changes size.
 */
export const usePopoverFollowsSize = (): {
  /** The Popover's `action`. */
  actionRef: RefObject<PopoverActions | null>;
  /** The `ref` of the element that wraps its content. */
  contentRef: RefCallback<HTMLDivElement>;
} => {
  const actionRef = useRef<PopoverActions>(null);
  const contentRef = useCallback((content: HTMLDivElement) => {
    // jsdom has none.
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => actionRef.current?.updatePosition());
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return { actionRef, contentRef };
};
