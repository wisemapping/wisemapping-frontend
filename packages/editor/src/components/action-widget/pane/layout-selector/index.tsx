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
import Button from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import DialogTitle from '@mui/material/DialogTitle';
import { ReactElement, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import SvgIcon from '@mui/material/SvgIcon';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import type { LayoutType } from '@wisemapping/mindplot';
import NodeProperty from '../../../../classes/model/node-property';
import { trackEditorInteraction } from '../../../../utils/analytics';
import {
  OptionCard,
  OptionCardAction,
  OptionCardContent,
  OptionChooserContent,
  OptionChooserDescription,
  OptionChooserDialog,
  OptionDescription,
  OptionIcon,
  OptionList,
  OptionRow,
  OptionText,
  OptionTitle,
} from '../shared/StyledOptionChooser';

// Custom SVG icon for mindmap layout
const MindmapIcon = (props: SvgIconProps) => (
  <SvgIcon {...props} viewBox="0 0 48 48">
    {/* Central node */}
    <rect x="18" y="20" width="12" height="8" rx="2" fill="currentColor" />

    {/* Left branch */}
    <path d="M 18 24 L 8 24" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="2" y="20" width="6" height="8" rx="1.5" fill="currentColor" />
    <path d="M 18 24 L 8 14" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="2" y="10" width="6" height="8" rx="1.5" fill="currentColor" />
    <path d="M 18 24 L 8 34" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="2" y="30" width="6" height="8" rx="1.5" fill="currentColor" />

    {/* Right branch */}
    <path d="M 30 24 L 40 24" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="40" y="20" width="6" height="8" rx="1.5" fill="currentColor" />
    <path d="M 30 24 L 40 14" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="40" y="10" width="6" height="8" rx="1.5" fill="currentColor" />
    <path d="M 30 24 L 40 34" stroke="currentColor" strokeWidth="1.5" fill="none" />
    <rect x="40" y="30" width="6" height="8" rx="1.5" fill="currentColor" />
  </SvgIcon>
);

// Three rows, the last two indented under the first and joined to it by an elbow line.
const ListLayoutIcon = () => (
  <SvgIcon viewBox="0 0 48 48">
    <rect x="4" y="6" width="26" height="9" rx="2" fill="currentColor" />
    <rect x="20" y="20" width="24" height="9" rx="2" fill="currentColor" />
    <rect x="20" y="34" width="24" height="9" rx="2" fill="currentColor" />
    <path d="M10 15V38.5H20M10 24.5H20" fill="none" stroke="currentColor" strokeWidth="3" />
  </SvgIcon>
);

// An axis with topics over and under it.
const TimelineLayoutIcon = () => (
  <SvgIcon viewBox="0 0 48 48">
    <rect x="2" y="19" width="10" height="10" rx="2" fill="currentColor" />
    <path
      d="M12 24H46M19 24V14M30 24V34M41 24V14"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    />
    <rect x="14" y="5" width="14" height="9" rx="2" fill="currentColor" />
    <rect x="25" y="34" width="14" height="9" rx="2" fill="currentColor" />
    <rect x="34" y="5" width="13" height="9" rx="2" fill="currentColor" />
  </SvgIcon>
);

// The head on the right, and slanted bones on both sides of the spine.
const FishboneLayoutIcon = () => (
  <SvgIcon viewBox="0 0 48 48">
    <rect x="35" y="18" width="12" height="12" rx="2" fill="currentColor" />
    <path
      d="M4 24H35M31 24L23 8M31 24L23 40M17 24L9 8M17 24L9 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    />
    <rect x="16" y="3" width="12" height="7" rx="2" fill="currentColor" />
    <rect x="2" y="3" width="12" height="7" rx="2" fill="currentColor" />
    <rect x="16" y="38" width="12" height="7" rx="2" fill="currentColor" />
    <rect x="2" y="38" width="12" height="7" rx="2" fill="currentColor" />
  </SvgIcon>
);

type LayoutSelectorProps = {
  closeModal: () => void;
  layoutModel: NodeProperty<LayoutType>;
};

const LayoutSelector = ({ closeModal, layoutModel }: LayoutSelectorProps): ReactElement => {
  const [selectedLayout, setSelectedLayout] = useState<LayoutType>(
    layoutModel.getValue() || 'mindmap',
  );
  const intl = useIntl();

  // Keyed by the layout, so the compiler reports a layout without its option.
  const options: Record<LayoutType, { name: string; description: string; icon: ReactElement }> = {
    mindmap: {
      name: intl.formatMessage({ id: 'layout.mindmap.name', defaultMessage: 'Mindmap' }),
      description: intl.formatMessage({
        id: 'layout.mindmap.description',
        defaultMessage:
          'Horizontal layout with balanced branches on both sides. Best for traditional mind mapping and brainstorming.',
      }),
      icon: <MindmapIcon />,
    },
    tree: {
      name: intl.formatMessage({ id: 'layout.tree.name', defaultMessage: 'Tree' }),
      description: intl.formatMessage({
        id: 'layout.tree.description',
        defaultMessage:
          'Vertical hierarchy flowing top-to-bottom. Great for organizational charts and hierarchical structures.',
      }),
      icon: <AccountTreeIcon />,
    },
    list: {
      name: intl.formatMessage({ id: 'layout.list.name', defaultMessage: 'List' }),
      description: intl.formatMessage({
        id: 'layout.list.description',
        defaultMessage:
          'One topic per row, each branch indented under its topic. Best for notes, task lists and long branches.',
      }),
      icon: <ListLayoutIcon />,
    },
    timeline: {
      name: intl.formatMessage({ id: 'layout.timeline.name', defaultMessage: 'Timeline' }),
      description: intl.formatMessage({
        id: 'layout.timeline.description',
        defaultMessage:
          'The main topics along an axis, each with its branch over or under it. Best for plans, roadmaps and history.',
      }),
      icon: <TimelineLayoutIcon />,
    },
    fishbone: {
      name: intl.formatMessage({ id: 'layout.fishbone.name', defaultMessage: 'Fishbone' }),
      description: intl.formatMessage({
        id: 'layout.fishbone.description',
        defaultMessage:
          'The causes on bones that lead to the central topic. Best for finding what is behind a problem (Ishikawa diagram).',
      }),
      icon: <FishboneLayoutIcon />,
    },
  };
  const layouts = (Object.keys(options) as LayoutType[]).map((id) => ({ id, ...options[id] }));

  const handleLayoutSelect = (layout: LayoutType) => {
    setSelectedLayout(layout);
  };

  const handleAccept = () => {
    // An edit as any other: it can be undone, and the autosave saves it.
    if (selectedLayout !== (layoutModel.getValue() || 'mindmap')) {
      layoutModel.setValue(selectedLayout);
      trackEditorInteraction('layout_change', selectedLayout);
    }
    closeModal();
  };

  const handleCancel = () => {
    // Reset to original layout
    setSelectedLayout(layoutModel.getValue());
    closeModal();
  };

  return (
    <OptionChooserDialog open={true} onClose={handleCancel} maxWidth="sm" fullWidth>
      <DialogTitle>
        <FormattedMessage id="layout-selector.title" defaultMessage="Choose Layout" />
      </DialogTitle>
      <OptionChooserContent dividers>
        <OptionChooserDescription variant="body2">
          <FormattedMessage id="layout-selector.description" defaultMessage="Choose layout style" />
        </OptionChooserDescription>
        <OptionList>
          {layouts.map((layoutOption) => (
            <OptionCard key={layoutOption.id} selected={selectedLayout === layoutOption.id}>
              <OptionCardAction
                aria-pressed={selectedLayout === layoutOption.id}
                onClick={() => handleLayoutSelect(layoutOption.id)}
              >
                <OptionCardContent>
                  <OptionRow>
                    <OptionIcon>{layoutOption.icon}</OptionIcon>
                    <OptionText>
                      <OptionTitle variant="subtitle2">{layoutOption.name}</OptionTitle>
                      <OptionDescription variant="body2">
                        {layoutOption.description}
                      </OptionDescription>
                    </OptionText>
                  </OptionRow>
                </OptionCardContent>
              </OptionCardAction>
            </OptionCard>
          ))}
        </OptionList>
      </OptionChooserContent>
      <DialogActions>
        <Button onClick={handleCancel}>
          <FormattedMessage id="layout-selector.cancel" defaultMessage="Cancel" />
        </Button>
        <Button onClick={handleAccept} variant="contained">
          <FormattedMessage id="layout-selector.accept" defaultMessage="Accept" />
        </Button>
      </DialogActions>
    </OptionChooserDialog>
  );
};

export default LayoutSelector;
