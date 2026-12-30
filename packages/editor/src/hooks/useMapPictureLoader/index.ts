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

import { useEffect, useMemo } from 'react';
import type { PaletteMode } from '@mui/material';
import { createMapPreview, mapIdOnThisServer } from '@wisemapping/mindplot';
import type { MapPictureLoader, WidgetBuilder } from '@wisemapping/mindplot';
import type { FetchLinkedMap } from '../../types/MapLinks';

/** The size of the picture in the box of a link. */
export const MAP_PICTURE_SIZE = { width: 320, height: 160 };

/**
 * Draws the maps that topics link to, for the box of the icon (mindplot's) and the link panel. A map without
 * a picture, whatever the reason, leaves them as they are without one.
 */
export const useMapPictureLoader = (
  widgetBuilder: WidgetBuilder,
  fetchLinkedMap: FetchLinkedMap | undefined,
  mode: PaletteMode,
): MapPictureLoader | undefined => {
  const loader = useMemo<MapPictureLoader | undefined>(() => {
    if (!fetchLinkedMap) {
      return undefined;
    }
    return async (url) => {
      const mapId = mapIdOnThisServer(url);
      if (mapId === undefined) {
        return undefined;
      }
      let xml: string | undefined;
      try {
        xml = await fetchLinkedMap(mapId);
      } catch {
        // Not shared with this person, deleted, or no connection: the link is still there.
        return undefined;
      }
      if (!xml) {
        return undefined;
      }
      const preview = createMapPreview(xml, { size: MAP_PICTURE_SIZE, variant: mode });
      // In an <img>, where nothing that the map says can run or load.
      return preview.status === 'ready'
        ? `data:image/svg+xml,${encodeURIComponent(preview.svg)}`
        : undefined;
    };
  }, [fetchLinkedMap, mode]);

  useEffect(() => {
    if (!loader) {
      return undefined;
    }
    widgetBuilder.setMapPictureLoader(loader);
    return () => widgetBuilder.setMapPictureLoader(undefined);
  }, [widgetBuilder, loader]);

  return loader;
};
