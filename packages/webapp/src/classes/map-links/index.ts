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
import type { MapLinks } from '@wisemapping/editor';
import type Client from '../client';
import queryClient from '../../queryClient';
import { getMapUrl } from '../../utils/map-urls';

/** The maps, the user's own and shared, a topic of the map `mapId` can link to: the last changed first. */
export const buildMapLinks = (mapId: number, client: Client): MapLinks => ({
  fetchMaps: async () => {
    const maps = await queryClient.fetchQuery({
      queryKey: ['maps'],
      queryFn: () => client.fetchAllMaps(),
      // A map just created in another tab is offered too, without a request each time it opens.
      staleTime: 30_000,
      // The panel says so at once, instead of loading for the seconds the retries take.
      retry: false,
    });
    return maps
      .filter(({ id }) => id !== mapId)
      .sort((a, b) => Date.parse(b.lastModificationTime) - Date.parse(a.lastModificationTime))
      .map(({ id, title, lastModificationTime }) => ({
        id,
        title,
        lastModified: lastModificationTime,
      }));
  },
  urlOf: getMapUrl,
});
