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
import type { FetchLinkedMap, MapLinks } from '@wisemapping/editor';
import type Client from '../client';
import queryClient from '../../queryClient';
import AppConfig from '../app-config';
import JwtTokenConfig from '../jwt-token-config';

/** The maps, the user's own and shared, a topic of the map `mapId` can link to: the last changed first. */
export const buildMapLinks = (mapId: string, client: Client): MapLinks => ({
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
});

/** A map, with only what its preview draws: the notes and the deep topics are not sent. */
export const fetchLinkedMap: FetchLinkedMap = (mapId) =>
  queryClient.fetchQuery({
    queryKey: ['linkedMap', mapId],
    queryFn: async () => {
      const token = JwtTokenConfig.retreiveToken();
      const response = await fetch(
        `${AppConfig.getApiBaseUrl()}/api/restful/maps/${mapId}/document/preview`,
        {
          headers: {
            Accept: 'application/xml',
            ...(token && { Authorization: `Bearer ${token}` }),
          },
        },
      );
      if (!response.ok) {
        throw new Error(`The linked map could not be read: ${response.status}`);
      }
      // Empty when the map is too big to preview (204).
      return response.text();
    },
    // The pointer goes over the same icon again and again.
    staleTime: 60_000,
    retry: false,
  });
