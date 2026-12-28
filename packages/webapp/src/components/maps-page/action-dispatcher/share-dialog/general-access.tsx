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

import React, { use } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import CircularProgress from '@mui/material/CircularProgress';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import TabContext from '@mui/lab/TabContext';
import TabList from '@mui/lab/TabList';
import AppConfig from '../../../../classes/app-config';
import { ErrorInfo } from '../../../../classes/client';
import { useFetchMapById } from '../../../../classes/middleware';
import { ClientContext } from '../../../../classes/provider/client-context';
import { copyText } from '../../../../utils/clipboard';
import {
  AccessHelp,
  AccessIcon,
  AccessRow,
  AccessSelect,
  AccessText,
  EmbedCode,
  LinkField,
  LinkHint,
  LinkTab,
  LinkTabPanel,
  LinkTabs,
  SectionTitle,
} from './styled';

type Access = 'restricted' | 'link';
type LinkKind = 'link' | 'embed';

type GeneralAccessProps = {
  mapId: string;
  /** Why the access could not be changed; undefined once a new change starts. */
  onError: (error: ErrorInfo | undefined) => void;
};

/**
 * Who can open the map besides the people it is shared with: nobody, or anyone with the link, who
 * can only view it. The API knows the second as a public map.
 */
const GeneralAccess = ({ mapId, onError }: GeneralAccessProps): React.ReactElement => {
  const intl = useIntl();
  const client = use(ClientContext);
  const queryClient = useQueryClient();
  const { data: map } = useFetchMapById(mapId);
  const [linkKind, setLinkKind] = React.useState<LinkKind>('link');
  const [copied, setCopied] = React.useState<LinkKind>();

  const mutation = useMutation<void, ErrorInfo, Access>({
    mutationFn: (access) => client.updateMapToPublic(mapId, access === 'link'),
    onMutate: () => onError(undefined),
    // Also refreshes the map's metadata, which is cached under ['maps']. Waited for, so that the
    // selector goes from the choice being saved to the saved one with no old value in between.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maps'] }),
    onError: (error) => onError(error),
  });

  const saved: Access = map?.public ? 'link' : 'restricted';
  const access = mutation.isPending ? mutation.variables : saved;

  const copy = (kind: LinkKind, text: string): void => {
    void copyText(text).then((done) => setCopied(done ? kind : undefined));
  };

  const baseUrl = AppConfig.getUiBaseUrl();
  const link = `${baseUrl}/c/maps/${mapId}/public`;
  // allowfullscreen: the embedded map can present in full screen.
  const embedCode = `<iframe 
  style="width:600px;height:400px;border:1px solid #ccc" 
  src="${baseUrl}/c/maps/${mapId}/embed?zoom=1.0" 
  allowfullscreen>
</iframe>`;

  const title = intl.formatMessage({ id: 'share.access-title', defaultMessage: 'General access' });
  const copiedLabel = intl.formatMessage({
    id: 'share.copied',
    defaultMessage: 'Copied to clipboard!',
  });

  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <AccessRow>
        <AccessIcon>
          {mutation.isPending ? (
            <CircularProgress size={20} />
          ) : access === 'link' ? (
            <LinkOutlinedIcon fontSize="small" />
          ) : (
            <LockOutlinedIcon fontSize="small" />
          )}
        </AccessIcon>
        <AccessText>
          <AccessSelect
            select
            size="small"
            value={access}
            onChange={(event) => mutation.mutate(event.target.value as Access)}
            disabled={!map || mutation.isPending}
            slotProps={{ select: { SelectDisplayProps: { 'aria-label': title } } }}
          >
            <MenuItem value="restricted">
              <FormattedMessage id="share.access-restricted" defaultMessage="Restricted" />
            </MenuItem>
            <MenuItem value="link">
              <FormattedMessage id="share.access-link" defaultMessage="Anyone with the link" />
            </MenuItem>
          </AccessSelect>
          <AccessHelp>
            {access === 'link' ? (
              <FormattedMessage
                id="share.access-link-help"
                defaultMessage="Anyone who has the link can view the map, without signing in."
              />
            ) : (
              <FormattedMessage
                id="share.access-restricted-help"
                defaultMessage="Only the people with access can open the map."
              />
            )}
          </AccessHelp>
        </AccessText>
      </AccessRow>

      {saved === 'link' && access === 'link' && (
        <TabContext value={linkKind}>
          <LinkTabs>
            <TabList onChange={(_event, kind: LinkKind) => setLinkKind(kind)}>
              <LinkTab
                label={intl.formatMessage({ id: 'share.link', defaultMessage: 'Link' })}
                value="link"
              />
              <LinkTab
                label={intl.formatMessage({ id: 'share.embed', defaultMessage: 'Embed' })}
                value="embed"
              />
            </TabList>
          </LinkTabs>
          <LinkTabPanel value="link">
            <LinkHint>
              <FormattedMessage
                id="share.link-msg"
                defaultMessage="Click the link below to copy it to your clipboard:"
              />
            </LinkHint>
            <Tooltip
              title={copiedLabel}
              open={copied === 'link'}
              onClose={() => setCopied(undefined)}
              leaveDelay={1500}
              arrow
            >
              <LinkField
                fullWidth
                value={link}
                onClick={() => copy('link', link)}
                size="small"
                slotProps={{ input: { readOnly: true } }}
              />
            </Tooltip>
          </LinkTabPanel>
          <LinkTabPanel value="embed">
            <LinkHint>
              <FormattedMessage
                id="share.embed-msg"
                defaultMessage="Click the code below to copy it to your clipboard:"
              />
            </LinkHint>
            <Tooltip
              title={copiedLabel}
              open={copied === 'embed'}
              onClose={() => setCopied(undefined)}
              leaveDelay={1500}
              arrow
            >
              <EmbedCode
                readOnly={true}
                spellCheck={false}
                minRows={4}
                maxRows={6}
                value={embedCode}
                onClick={() => copy('embed', embedCode)}
              />
            </Tooltip>
          </LinkTabPanel>
        </TabContext>
      )}
    </>
  );
};

export default GeneralAccess;
