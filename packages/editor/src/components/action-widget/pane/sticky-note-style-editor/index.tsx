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
import type { ReactElement } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import { FormattedMessage } from 'react-intl';
import type NodeProperty from '../../../../classes/model/node-property';
import ColorPicker from '../color-picker';
import {
  PaneCard,
  PaneCenteredRow,
  PaneCloseButton,
  PaneSection,
  PaneSectionTitle,
} from '../shared/StyledPane';

type StickyNoteStyleEditorProps = {
  closeModal: () => void;
  colorModel: NodeProperty<string | undefined>;
};

/** How the selected sticky notes look: their colour. */
const StickyNoteStyleEditor = ({
  closeModal,
  colorModel,
}: StickyNoteStyleEditorProps): ReactElement => (
  <PaneCard>
    <PaneCloseButton onClick={closeModal}>
      <CloseIcon />
    </PaneCloseButton>
    <PaneSection>
      <PaneSectionTitle variant="subtitle2" gutterBottom>
        <FormattedMessage
          id="editor-panel.tooltip-sticky-note-color"
          defaultMessage="Sticky Note Color"
        />
      </PaneSectionTitle>
      <PaneCenteredRow>
        <ColorPicker closeModal={() => {}} colorModel={colorModel} />
      </PaneCenteredRow>
    </PaneSection>
  </PaneCard>
);

export default StickyNoteStyleEditor;
