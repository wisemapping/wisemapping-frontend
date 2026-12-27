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
import { ReactElement, useMemo } from 'react';
import { useIntl } from 'react-intl';
import type Capability from '../../classes/action/capability';
import type Model from '../../classes/model/editor';
import { useCompletedTopics } from '../../hooks/useCompletedTopics';
import { EDITOR_LAYOUT, EDITOR_Z_INDEX } from '../../theme/layout';
import Toolbar from '../toolbar';
import { buildHideCompletedConfig } from './hide-completed';
import { buildKeyboardHelpConfig } from './keyboard-help';

type OutlineVisualizationToolbarProps = {
  model: Model;
  capability: Capability;
};

/**
 * The bottom toolbar in the outline, where the map has its own: hiding the finished topics, and the
 * keyboard help, on the outline's keys. Zoom, find and the rest act on the canvas, which the outline covers.
 */
const OutlineVisualizationToolbar = ({
  model,
  capability,
}: OutlineVisualizationToolbarProps): ReactElement | null => {
  const intl = useIntl();
  const completed = useCompletedTopics(model);
  const config = useMemo(
    () => [
      buildHideCompletedConfig(model, intl, completed),
      buildKeyboardHelpConfig(capability, intl, 'outline'),
    ],
    [model, capability, intl, completed],
  );
  // No bar without a button: a read-only or locked map has no keyboard help.
  if (capability.isHidden('keyboard-shortcuts') && !completed.any && !completed.hidden) {
    return null;
  }
  return (
    <Toolbar
      configurations={config}
      position={{
        position: {
          right: EDITOR_LAYOUT.zoomToolbar.right,
          top: EDITOR_LAYOUT.zoomToolbar.top,
        },
        vertical: false,
        // Above the outline, which covers the canvas and the chrome that floats on it.
        zIndex: EDITOR_Z_INDEX.formattingToolbar,
      }}
    />
  );
};

export default OutlineVisualizationToolbar;
