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
import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import Skeleton from '@mui/material/Skeleton';
import type { MapPictureLoader } from '@wisemapping/mindplot';
import { MAP_PICTURE_SIZE } from '../../../../hooks/useMapPictureLoader';
import { MapPicture } from './styled';

type LinkedMapPictureProps = {
  url: string;
  loadPicture: MapPictureLoader;
};

/** What the linked map looks like, before going to it: a click opens it. Nothing when it has no picture. */
const LinkedMapPicture = ({ url, loadPicture }: LinkedMapPictureProps): ReactElement | null => {
  const intl = useIntl();
  const [loaded, setLoaded] = useState<{ src: string | undefined }>();

  useEffect(() => {
    let closed = false;
    void loadPicture(url).then((src) => {
      if (!closed) {
        setLoaded({ src });
      }
    });
    return () => {
      closed = true;
    };
  }, [url, loadPicture]);

  if (!loaded) {
    return (
      <Skeleton
        variant="rounded"
        height={MAP_PICTURE_SIZE.height}
        sx={{ mb: 1 }}
        data-testid="map-loading"
      />
    );
  }
  if (loaded.src === undefined) {
    return null;
  }
  return (
    <MapPicture href={url} target="_blank" rel="noopener noreferrer">
      <img
        src={loaded.src}
        alt={intl.formatMessage({
          id: 'link.map-preview',
          defaultMessage: 'Preview of the linked mind map',
        })}
      />
    </MapPicture>
  );
};

export default LinkedMapPicture;
