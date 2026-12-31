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
import React from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import ManageSearchOutlined from '@mui/icons-material/ManageSearchOutlined';
import ListItemText from '@mui/material/ListItemText';

import BaseDialog from '../action-dispatcher/base-dialog';
import { trackMindmapListAction } from '../../../utils/analytics';
import { Point, PointIcon, Points } from './styled';

/** The languages the public site has. The others read its page in English, which has no prefix. */
const SITE_LANGUAGES = ['es', 'fr', 'de', 'it', 'ja', 'pt', 'zh'];

/** The page that explains how to connect an AI assistant, in the language of the user. */
export const aiPageUrl = (locale: string): string => {
  const language = locale.split('-')[0] ?? locale;
  const prefix = SITE_LANGUAGES.includes(language) ? `/${language}` : '';
  return `https://www.wisemapping.com${prefix}/mcp`;
};

type AiDialogProps = {
  onClose: () => void;
};

/** What an AI assistant can do with the maps, before going to the page that says how to connect it. */
const AiDialog = ({ onClose }: AiDialogProps): React.ReactElement => {
  const intl = useIntl();

  const handleContinue = () => {
    trackMindmapListAction('ai_mcp_open', 'mindmap_list_ai');
    window.open(aiPageUrl(intl.locale), '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <BaseDialog
      onClose={onClose}
      onSubmit={handleContinue}
      title={intl.formatMessage({
        id: 'maps.ai-dialog.title',
        defaultMessage: 'Work on your maps from your AI assistant',
      })}
      description={intl.formatMessage({
        id: 'maps.ai-dialog.description',
        defaultMessage:
          'Connect Claude, ChatGPT or any assistant that supports MCP, an open standard that lets assistants work with other apps.',
      })}
      submitButton={intl.formatMessage({
        id: 'maps.ai-dialog.continue',
        defaultMessage: 'See how to connect it',
      })}
    >
      <Points>
        <Point disableGutters>
          <PointIcon>
            <AutoAwesomeOutlined />
          </PointIcon>
          <ListItemText>
            <FormattedMessage
              id="maps.ai-dialog.create"
              defaultMessage="Ask for a map in your own words, from an idea, a document or a conversation. It is created in your account, and you carry on in the editor."
            />
          </ListItemText>
        </Point>
        <Point disableGutters>
          <PointIcon>
            <ManageSearchOutlined />
          </PointIcon>
          <ListItemText>
            <FormattedMessage
              id="maps.ai-dialog.update"
              defaultMessage="Your assistant can also find the maps you have, answer questions about them and update them."
            />
          </ListItemText>
        </Point>
        <Point disableGutters>
          <PointIcon>
            <LockOutlined />
          </PointIcon>
          <ListItemText>
            <FormattedMessage
              id="maps.ai-dialog.access"
              defaultMessage="It is up to you: you choose the assistant, and it can use your maps only after you sign in and allow it."
            />
          </ListItemText>
        </Point>
      </Points>
    </BaseDialog>
  );
};

export default AiDialog;
