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
import { use, useId, useState } from 'react';
import { useIntl } from 'react-intl';
import Tab from '@mui/material/Tab';
import CloseIcon from '@mui/icons-material/Close';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import { mapIdOfUrl } from '@wisemapping/mindplot';
import type NodeProperty from '../../../../classes/model/node-property';
import { DraftsContext } from '../../../../contexts/DraftsContext';
import { useMapLinks } from '../../../../contexts/MapLinksContext';
import type { MapLinks } from '../../../../types/MapLinks';
import { StyledEditorsTabs } from '../shared/StyledTabs';
import MapPicker from './map-picker';
import UrlForm from './url-form';
import { LinkPanel, LinkTabsBar, PanelCloseButton } from './styled';

type TopicLinkEditorProps = {
  closeModal: () => void;
  urlModel: NodeProperty<string | undefined>;
  /** The panel is in a frame that has its own close button. */
  hideClose?: boolean;
};

type LinkKind = 'url' | 'map';

/** Links to a web address, or to one of the user's maps: it opens on the kind the topic has. */
const LinkKinds = ({
  mapLinks,
  hideClose = false,
  ...form
}: TopicLinkEditorProps & { mapLinks: MapLinks }): ReactElement => {
  const intl = useIntl();
  const id = useId();
  const [kind, setKind] = useState<LinkKind>(() =>
    mapIdOfUrl(form.urlModel.getValue() ?? '') === undefined ? 'url' : 'map',
  );

  return (
    <>
      <LinkTabsBar besideClose={!hideClose}>
        <StyledEditorsTabs
          value={kind}
          onChange={(_event, value: LinkKind) => setKind(value)}
          variant="fullWidth"
          aria-label={intl.formatMessage({ id: 'link.kinds', defaultMessage: 'What to link to' })}
        >
          <Tab
            value="url"
            id={`${id}-tab-url`}
            aria-controls={`${id}-panel`}
            icon={<LinkOutlinedIcon />}
            iconPosition="start"
            label={intl.formatMessage({ id: 'link.kind-url', defaultMessage: 'Web address' })}
          />
          <Tab
            value="map"
            id={`${id}-tab-map`}
            aria-controls={`${id}-panel`}
            icon={<HubOutlinedIcon />}
            iconPosition="start"
            label={intl.formatMessage({ id: 'link.kind-map', defaultMessage: 'Mind map' })}
          />
        </StyledEditorsTabs>
      </LinkTabsBar>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${kind}`}>
        {kind === 'url' ? <UrlForm {...form} /> : <MapPicker mapLinks={mapLinks} {...form} />}
      </div>
    </>
  );
};

/**
 * The link of a topic, for the toolbar and the topic's own popover.
 */
const TopicLinkEditor = ({
  closeModal,
  urlModel,
  hideClose = false,
}: TopicLinkEditorProps): ReactElement => {
  const mapLinks = useMapLinks();
  const drafts = use(DraftsContext);
  return (
    <LinkPanel>
      {!hideClose && (
        <PanelCloseButton
          onClick={() => {
            drafts?.discardDrafts();
            closeModal();
          }}
        >
          <CloseIcon />
        </PanelCloseButton>
      )}
      {mapLinks ? (
        <LinkKinds
          mapLinks={mapLinks}
          closeModal={closeModal}
          urlModel={urlModel}
          hideClose={hideClose}
        />
      ) : (
        <UrlForm closeModal={closeModal} urlModel={urlModel} />
      )}
    </LinkPanel>
  );
};

export default TopicLinkEditor;
