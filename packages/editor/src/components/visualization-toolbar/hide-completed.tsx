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
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import type { IntlShape } from 'react-intl';
import type { ButtonAction } from '../../classes/action/action-config';
import type Model from '../../classes/model/editor';
import type { CompletedTopics } from '../../hooks/useCompletedTopics';
import { trackEditorInteraction } from '../../utils/analytics';

/** The button that hides the finished topics. A map with none does not show it. */
export const buildHideCompletedConfig = (
  model: Model,
  intl: IntlShape,
  { any, hidden }: CompletedTopics,
): ButtonAction => {
  const label = hidden
    ? intl.formatMessage({
        id: 'visualization-toolbar.tooltip-show-completed',
        defaultMessage: 'Show Completed Topics',
      })
    : intl.formatMessage({
        id: 'visualization-toolbar.tooltip-hide-completed',
        defaultMessage: 'Hide Completed Topics',
      });
  return {
    icon: hidden ? <VisibilityOutlinedIcon /> : <VisibilityOffOutlinedIcon />,
    tooltip: label,
    ariaLabel: label,
    visible: any || hidden,
    onClick: () => {
      trackEditorInteraction(hidden ? 'show_completed' : 'hide_completed');
      model.getDesigner().setCompletedHidden(!hidden);
    },
  };
};
