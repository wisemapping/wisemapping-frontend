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
import ShareLocationOutlinedIcon from '@mui/icons-material/ShareLocationOutlined';
import { $notify } from '@wisemapping/mindplot';
import type { IntlShape } from 'react-intl';
import type ActionConfig from '../../classes/action/action-config';
import type Editor from '../../classes/model/editor';
import { trackEditorInteraction } from '../../utils/analytics';

type CopyNodeLinkContext = {
  /** From the selection snapshot: a link names one topic. */
  selectedTopicCount: number;
  isPublicOrEmbedded: boolean;
};

/**
 * Copies a URL that opens the map on the selected topic: the host builds it (`getDeepLink`), as
 * only the host knows its routes. It changes nothing in the map, so it sits with the view tools,
 * for every role that opens the editor; a public or embedded page hides it, as its link would
 * open the editor.
 */
export const buildCopyNodeLinkConfig = (
  model: Editor,
  intl: IntlShape,
  getDeepLink: ((nodeId: number) => string) | undefined,
  { selectedTopicCount, isPublicOrEmbedded }: CopyNodeLinkContext,
): ActionConfig => {
  const label = intl.formatMessage({
    id: 'visualization-toolbar.tooltip-copy-node-link',
    defaultMessage: 'Copy Link to Node',
  });

  // The topic id comes from the designer's own selection, never from the rendered SVG.
  const singleSelectedTopicId = (): number | undefined => {
    const [selected, ...others] = model.getDesignerModel()?.filterSelectedTopics() ?? [];
    return selected && others.length === 0 ? selected.getId() : undefined;
  };

  const notifyFailure = (error: unknown): void => {
    console.error('Could not copy the node link to the clipboard:', error);
    $notify(
      intl.formatMessage({
        id: 'visualization-toolbar.deeplink-copy-failed',
        defaultMessage: 'Could not copy the link to the clipboard',
      }),
    );
  };

  return {
    icon: <ShareLocationOutlinedIcon />,
    tooltip: label,
    ariaLabel: label,
    'data-testid': 'copy-node-link-button',
    visible: getDeepLink !== undefined && !isPublicOrEmbedded,
    onClick: () => {
      const nodeId = singleSelectedTopicId();
      if (nodeId === undefined || !getDeepLink) {
        return;
      }
      trackEditorInteraction('copy_node_deep_link');

      // navigator.clipboard is undefined outside a secure context.
      if (!navigator.clipboard) {
        notifyFailure(new Error('Clipboard API is not available'));
        return;
      }

      navigator.clipboard.writeText(getDeepLink(nodeId)).then(() => {
        $notify(
          intl.formatMessage({
            id: 'visualization-toolbar.deeplink-copied',
            defaultMessage: 'Link to node copied to clipboard',
          }),
        );
      }, notifyFailure);
    },
    disabled: () => !getDeepLink || selectedTopicCount !== 1,
  };
};
