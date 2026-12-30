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

import type { IntlShape } from 'react-intl';
import AddIcon from '@mui/icons-material/Add';
import ChecklistIcon from '@mui/icons-material/Checklist';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import type { Designer } from '@wisemapping/mindplot';
import type { ButtonAction } from '../../classes/action/action-config';
import { trackEditorInteraction } from '../../utils/analytics';

type TopicActionName =
  'addChild' | 'addSibling' | 'edit' | 'delete' | 'copy' | 'paste' | 'selectSeveral';

/**
 * What the keys and the mouse do to a topic on a desktop, as buttons: a touch screen has no Tab,
 * Enter, Delete, Ctrl+C or Ctrl+click.
 */
export const buildTopicActions = (
  designer: Designer,
  intl: IntlShape,
): Record<TopicActionName, ButtonAction> => {
  const tracked = (name: string, action: () => void) => () => {
    trackEditorInteraction(`touch_${name}`);
    action();
  };
  return {
    addChild: {
      icon: <AddIcon />,
      tooltip: intl.formatMessage({ id: 'touch.add-child', defaultMessage: 'Add subtopic' }),
      'data-testid': 'touch-add-child',
      onClick: tracked('add_child', () => {
        designer.createChildForSelectedNode();
        // In the same tap: the keyboard only opens by itself as the answer to one.
        designer.editSelectedTopic();
      }),
    },
    addSibling: {
      icon: <PlaylistAddIcon />,
      tooltip: intl.formatMessage({
        id: 'touch.add-sibling',
        defaultMessage: 'Add topic at the same level',
      }),
      'data-testid': 'touch-add-sibling',
      onClick: tracked('add_sibling', () => {
        designer.createSiblingForSelectedNode();
        designer.editSelectedTopic();
      }),
    },
    edit: {
      icon: <EditOutlinedIcon />,
      tooltip: intl.formatMessage({ id: 'touch.edit-text', defaultMessage: 'Edit text' }),
      'data-testid': 'touch-edit',
      onClick: tracked('edit_text', () => designer.editSelectedTopic()),
    },
    delete: {
      icon: <DeleteOutlinedIcon />,
      tooltip: intl.formatMessage({ id: 'action.delete', defaultMessage: 'Delete' }),
      'data-testid': 'touch-delete',
      onClick: tracked('delete', () => designer.deleteSelectedEntities()),
    },
    copy: {
      icon: <ContentCopyIcon />,
      tooltip: intl.formatMessage({ id: 'touch.copy', defaultMessage: 'Copy' }),
      'data-testid': 'touch-copy',
      onClick: tracked('copy', () => void designer.copyToClipboard()),
    },
    paste: {
      icon: <ContentPasteIcon />,
      tooltip: intl.formatMessage({ id: 'touch.paste', defaultMessage: 'Paste as subtopic' }),
      'data-testid': 'touch-paste',
      onClick: tracked('paste', () => {
        const topic = designer.getModel().selectedTopic();
        void (topic ? designer.pasteClipboardAsChild(topic.getId()) : designer.pasteClipboard());
      }),
    },
    selectSeveral: {
      icon: <ChecklistIcon />,
      tooltip: intl.formatMessage({
        id: 'touch.select-several',
        defaultMessage: 'Select several topics',
      }),
      'data-testid': 'touch-select-several',
      onClick: tracked('select_several', () => designer.setMultiSelecting(true)),
    },
  };
};
