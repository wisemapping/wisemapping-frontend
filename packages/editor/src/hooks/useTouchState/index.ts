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

import { useEffect, useState } from 'react';
import type { Designer, TypingEvent } from '@wisemapping/mindplot';

/** What is being done on the map with the fingers, besides having something selected. */
export type TouchState = {
  /** The text of a topic, or of a sticky note, is being typed. */
  typing: boolean;
  /** The next topic pressed gets a relationship. */
  relating: boolean;
  /** A press adds to the selection. */
  multiSelecting: boolean;
};

const IDLE: TouchState = { typing: false, relating: false, multiSelecting: false };

export const useTouchState = (designer: Designer): TouchState => {
  const [state, setState] = useState<TouchState>(IDLE);

  useEffect(() => {
    const change = (next: Partial<TouchState>) =>
      setState((current) =>
        Object.entries(next).every(([key, value]) => current[key as keyof TouchState] === value)
          ? current
          : { ...current, ...next },
      );
    const onTyping = ({ typing, stickyNoteId }: TypingEvent) =>
      change({ typing: typing !== undefined || stickyNoteId !== undefined });
    const onRelating = ({ active }: { active: boolean }) => change({ relating: active });
    const onMultiSelect = ({ active }: { active: boolean }) => change({ multiSelecting: active });
    designer.addEvent('textEdit', onTyping);
    designer.addEvent('relationshipPivot', onRelating);
    designer.addEvent('multiSelect', onMultiSelect);
    return () => {
      designer.removeEvent('textEdit', onTyping);
      designer.removeEvent('relationshipPivot', onRelating);
      designer.removeEvent('multiSelect', onMultiSelect);
    };
  }, [designer]);

  return state;
};

export default useTouchState;
