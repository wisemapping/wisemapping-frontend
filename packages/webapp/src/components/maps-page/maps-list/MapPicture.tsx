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

import React, { memo, use, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '@mui/material/styles';
import type { MapInfo } from '../../../classes/client';
import { loadMapPicture, mapPictureKey, type PicturedMap } from '../../../classes/map-picture';
import { ClientContext } from '../../../classes/provider/client-context';
import { PictureCover, PictureFrame, PictureImage } from './grid.styled';
import { PicturePlaceholder } from './PicturePlaceholder';

/** What is about to be seen is read too, for it to be there when it is. */
const AHEAD = '200px';

/** True from the first time that the element is on the screen, or close to it. */
const useSeen = (): { ref: React.RefObject<HTMLDivElement | null>; seen: boolean } => {
  const ref = useRef<HTMLDivElement>(null);
  // jsdom has no observer.
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) {
          setSeen(true);
        }
      },
      { rootMargin: AHEAD },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return { ref, seen };
};

/** What the map looks like, or its first letter when it has no picture: it is too big, or could not be read. */
const MapPictureComponent = ({
  map,
}: {
  map: PicturedMap & Pick<MapInfo, 'title'>;
}): React.ReactElement => {
  const { mode } = useTheme().palette;
  const client = use(ClientContext);
  const { ref, seen } = useSeen();
  const { data: picture, isPending } = useQuery({
    queryKey: mapPictureKey(map, mode),
    // A query can not give undefined.
    queryFn: async ({ signal }) => (await loadMapPicture(map, client, mode, signal)) ?? null,
    enabled: seen,
    staleTime: Infinity,
    retry: false,
  });
  const [initial = '?'] = [...map.title.trim()];

  return (
    <PictureFrame ref={ref} data-testid="map-picture" aria-busy={isPending}>
      {isPending ? (
        <PicturePlaceholder />
      ) : picture ? (
        <PictureImage src={picture} alt="" />
      ) : (
        <PictureCover seed={map.id}>{initial.toUpperCase()}</PictureCover>
      )}
    </PictureFrame>
  );
};

export const MapPicture = memo(MapPictureComponent);
