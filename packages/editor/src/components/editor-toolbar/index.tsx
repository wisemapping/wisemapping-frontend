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
import Capability from '../../classes/action/capability';
import Model from '../../classes/model/editor';
import Toolbar from '../toolbar';
import { buildEditorPanelConfig, buildOutlinePanelConfig } from './configBuilder';
import { useSelection } from '../../hooks/useSelection';

type EditorToolbarProps = {
  model: Model | undefined;
  capability: Capability;
  /** The map's full set of tools, or the outline's: those for the topic of the row typed. */
  view?: 'map' | 'outline';
};

const EditorToolbar = ({ model, capability, view = 'map' }: EditorToolbarProps): ReactElement => {
  const intl = useIntl();
  const selection = useSelection(model);

  const config = useMemo(() => {
    if (capability.isHidden('edition-toolbar') || !model || !selection.isMapLoaded) {
      return undefined;
    }
    return view === 'outline'
      ? buildOutlinePanelConfig(model, intl, selection)
      : buildEditorPanelConfig(model, intl, selection);
  }, [capability, intl, model, selection, view]);

  return (
    <span>{config ? <Toolbar configurations={config} data-testid="editor-toolbar" /> : <></>}</span>
  );
};
export default EditorToolbar;
