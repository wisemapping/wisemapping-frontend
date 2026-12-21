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
import KeyboardOutlined from '@mui/icons-material/KeyboardOutlined';
import type { IntlShape } from 'react-intl';
import type ActionConfig from '../../classes/action/action-config';
import type Capability from '../../classes/action/capability';
import { trackEditorInteraction } from '../../utils/analytics';
import KeyboardShorcutsHelp from '../action-widget/pane/keyboard-shortcut-help';

/** The keyboard button of the bottom toolbar: it opens the keys that work in `view`. */
export const buildKeyboardHelpConfig = (
  capability: Capability,
  intl: IntlShape,
  view: 'map' | 'outline',
): ActionConfig => ({
  icon: <KeyboardOutlined />,
  tooltip: intl.formatMessage({
    id: 'visualization-toolbar.tooltip-keyboard',
    defaultMessage: 'Keyboard Shortcuts',
  }),
  visible: !capability.isHidden('keyboard-shortcuts'),
  onClick: () => trackEditorInteraction('keyboard_shortcuts'),
  options: [
    {
      render: (closeModal) => <KeyboardShorcutsHelp closeModal={closeModal} view={view} />,
    },
  ],
});
