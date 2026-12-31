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
import { type KeyboardEvent, type ReactElement, useState } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import NotInterestedOutlined from '@mui/icons-material/NotInterestedOutlined';
import type { StrokeStyle } from '@wisemapping/mindplot';
import { FormattedMessage, useIntl } from 'react-intl';
import type NodeProperty from '../../../../classes/model/node-property';
import Input from '../../input';
import ColorPicker from '../color-picker';
import {
  PaneCard,
  PaneCenteredRow,
  PaneCloseButton,
  PaneSection,
  PaneSectionTitle,
} from '../shared/StyledPane';
import IconCollection from '../topic-style-editor/IconCollection';
import { lineStyles } from '../topic-style-editor/lineStyles';

/** It is one line on the frame: a longer one would be cut anyway. */
const MAX_TEXT_LENGTH = 100;

const boundaryStyles = [
  {
    type: undefined,
    icon: <NotInterestedOutlined />,
    label: <FormattedMessage id="icon-collection.boundary.none" defaultMessage="None" />,
    tooltip: (
      <FormattedMessage
        id="icon-collection.boundary.none-tooltip"
        defaultMessage="None - No boundary around the branch"
      />
    ),
  },
  ...lineStyles,
];

/** The text of the boundary. It changes the map once it is finished, for one step of the undo. */
const TextField = ({ model }: { model: NodeProperty<string | undefined> }): ReactElement => {
  const intl = useIntl();
  const saved = model.getValue() ?? '';
  const [draft, setDraft] = useState<string>();

  const save = () => {
    if (draft !== undefined && draft.trim() !== saved) {
      model.setValue(draft.trim() || undefined);
    }
    setDraft(undefined);
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    // Escape also closes the panel, with the field in it.
    if ((event.key === 'Enter' && !event.nativeEvent.isComposing) || event.key === 'Escape') {
      save();
    }
  };

  return (
    <Input
      size="small"
      fullWidth
      value={draft ?? saved}
      placeholder={intl.formatMessage({
        id: 'boundary-editor.text-placeholder',
        defaultMessage: 'Name this group',
      })}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={handleKeyDown}
      slotProps={{
        htmlInput: {
          maxLength: MAX_TEXT_LENGTH,
          'aria-label': intl.formatMessage({
            id: 'boundary-editor.text',
            defaultMessage: 'Boundary Text',
          }),
        },
      }}
    />
  );
};

type BoundaryEditorProps = {
  closeModal: () => void;
  styleModel: NodeProperty<StrokeStyle | undefined>;
  colorModel: NodeProperty<string | undefined>;
  textModel: NodeProperty<string | undefined>;
};

/** The frame around a topic and its branch. A text or a colour alone also adds it. */
const BoundaryEditor = ({
  closeModal,
  styleModel,
  colorModel,
  textModel,
}: BoundaryEditorProps): ReactElement => (
  <PaneCard>
    <PaneCloseButton onClick={closeModal}>
      <CloseIcon />
    </PaneCloseButton>

    <PaneSection>
      <PaneSectionTitle variant="subtitle2" gutterBottom>
        <FormattedMessage id="boundary-editor.style" defaultMessage="Boundary Style" />
      </PaneSectionTitle>
      <PaneCenteredRow>
        <IconCollection
          styles={boundaryStyles}
          selectedValue={styleModel.getValue()}
          onSelect={(style) => styleModel.setValue(style as StrokeStyle | undefined)}
        />
      </PaneCenteredRow>
    </PaneSection>

    <PaneSection>
      <PaneSectionTitle variant="subtitle2" gutterBottom>
        <FormattedMessage id="boundary-editor.text" defaultMessage="Boundary Text" />
      </PaneSectionTitle>
      <TextField model={textModel} />
    </PaneSection>

    <PaneSection>
      <PaneSectionTitle variant="subtitle2" gutterBottom>
        <FormattedMessage id="boundary-editor.color" defaultMessage="Boundary Color" />
      </PaneSectionTitle>
      <PaneCenteredRow>
        <ColorPicker closeModal={() => {}} colorModel={colorModel} />
      </PaneCenteredRow>
    </PaneSection>
  </PaneCard>
);

export default BoundaryEditor;
