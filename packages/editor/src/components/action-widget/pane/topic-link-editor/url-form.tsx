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
import type { KeyboardEvent, ReactElement } from 'react';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import { mapIdOfUrl } from '@wisemapping/mindplot';
import type NodeProperty from '../../../../classes/model/node-property';
import { useDraft } from '../../../../hooks/useDraft';
import { useTopicWork } from '../../../collaboration/useTopicWork';
import Input from '../../input';
import SaveAndDelete from '../save-and-delete';

type UrlFormProps = {
  urlModel: NodeProperty<string | undefined>;
  closeModal: () => void;
};

const checkURL = (url: string): boolean => {
  const regex =
    // eslint-disable-next-line no-useless-escape
    /[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_\+.~#?&//=]*)/gi;
  // A map can be on a host with no dot, as localhost or a server in the intranet.
  return regex.test(url) || mapIdOfUrl(url) !== undefined;
};

/** Links the topic to the web address typed. */
const UrlForm = ({ urlModel, closeModal }: UrlFormProps): ReactElement => {
  const [url, setUrl] = useState<string>(urlModel.getValue() || '');
  const intl = useIntl();

  const submitHandler = () => {
    if (checkURL(url)) {
      closeModal();
      urlModel.setValue(url);
    }
  };

  const keyDownHandler = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitHandler();
    }
  };

  // Its topic is the one of when it opened.
  const [topicId] = useState(() => urlModel.topicId?.());
  const goOn = useTopicWork('link', topicId, {
    finish: () => (checkURL(url) ? submitHandler() : closeModal()),
    cancel: closeModal,
  });

  const { changed } = useDraft(urlModel, () => (checkURL(url) ? url : undefined));

  const isValidUrl = !url || checkURL(url);

  return (
    <>
      <Input
        autoFocus
        error={!isValidUrl}
        fullWidth
        margin="dense"
        helperText={
          isValidUrl
            ? ''
            : intl.formatMessage({ id: 'link.help_text', defaultMessage: 'Address is not valid' })
        }
        placeholder={intl.formatMessage({
          id: 'link.placeholder',
          defaultMessage: 'https://www.example.com',
        })}
        label="URL"
        value={url}
        onChange={(event) => {
          setUrl(event.target.value);
          goOn();
          changed();
        }}
        variant="outlined"
        size="small"
        type="url"
        onKeyDown={keyDownHandler}
        slotProps={{
          input: {
            endAdornment: (
              <Link href={isValidUrl ? url : ''} target="_blank">
                <IconButton disabled={!isValidUrl}>
                  <OpenInNewOutlinedIcon />
                </IconButton>
              </Link>
            ),
          },
        }}
      />
      <SaveAndDelete model={urlModel} closeModal={closeModal} submitHandler={submitHandler} />
    </>
  );
};

export default UrlForm;
