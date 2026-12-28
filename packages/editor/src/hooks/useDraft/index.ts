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
import { use, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { DraftHandle } from '../../classes/model/editor';
import type NodeProperty from '../../classes/model/node-property';
import { DraftsContext } from '../../contexts/DraftsContext';

/**
 * What is typed in a panel, put on the map if the page goes away or the user clicks outside.
 *
 * @param read the value typed, or undefined when the map can not have it. It is also asked for once
 * the panel is not on the page any more.
 */
export const useDraft = (
  property: NodeProperty<string | undefined>,
  read: () => string | undefined,
): {
  /** To be called as the user types. */
  changed: () => void;
  /** To be called when the user closes the panel without accepting. */
  discard: () => void;
} => {
  const drafts = use(DraftsContext);
  const [opened] = useState(() => property.getValue() ?? '');
  const onMapRef = useRef(opened);
  const isChangedRef = useRef(false);
  const handleRef = useRef<DraftHandle | undefined>(undefined);

  const discard = () => {
    isChangedRef.current = false;
    if (onMapRef.current !== opened) {
      onMapRef.current = opened;
      property.setValue(opened);
    }
  };

  const onDiscard = useEffectEvent(discard);
  const onCommit = useEffectEvent(() => {
    const value = isChangedRef.current ? read() : undefined;
    isChangedRef.current = false;
    if (value !== undefined && value !== onMapRef.current) {
      onMapRef.current = value;
      property.setValue(value);
    }
  });

  useEffect(() => {
    const handle = drafts?.addDraft({
      isChanged: () => isChangedRef.current,
      commit: () => onCommit(),
      discard: () => onDiscard(),
    });
    handleRef.current = handle;
    return () => {
      handleRef.current = undefined;
      handle?.remove();
    };
  }, [drafts]);

  const changed = useCallback(() => {
    isChangedRef.current = true;
    handleRef.current?.changed();
  }, []);

  return { changed, discard };
};
