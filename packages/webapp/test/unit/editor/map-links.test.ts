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
import { buildMapLinks } from '../../../src/classes/map-links';
import type Client from '../../../src/classes/client';
import type { MapInfo } from '../../../src/classes/client';
import queryClient from '../../../src/queryClient';

let mockBaseUrl = 'https://app.example.org';
jest.mock('../../../src/classes/app-config', () => ({
  __esModule: true,
  default: { getUiBaseUrl: () => mockBaseUrl },
}));

const map = (id: number, lastModificationTime: string): MapInfo =>
  ({ id, title: `Map ${id}`, lastModificationTime }) as MapInfo;

const clientWith = (fetchAllMaps: () => Promise<MapInfo[]>): Client =>
  ({ fetchAllMaps }) as unknown as Client;

describe('buildMapLinks', () => {
  afterEach(() => queryClient.clear());

  test('offers the other maps, the last changed first', async () => {
    const client = clientWith(() =>
      Promise.resolve([
        map(1, '2026-01-01T00:00:00Z'),
        map(2, '2026-02-01T00:00:00Z'),
        map(3, '2026-03-01T00:00:00Z'),
      ]),
    );

    await expect(buildMapLinks(2, client).fetchMaps()).resolves.toEqual([
      { id: 3, title: 'Map 3', lastModified: '2026-03-01T00:00:00Z' },
      { id: 1, title: 'Map 1', lastModified: '2026-01-01T00:00:00Z' },
    ]);
  });

  test('fails at once when the maps can not be loaded', async () => {
    const fetchAllMaps = jest.fn(() => Promise.reject({ msg: 'down', status: 500 }));

    await expect(buildMapLinks(1, clientWith(fetchAllMaps)).fetchMaps()).rejects.toEqual({
      msg: 'down',
      status: 500,
    });
    expect(fetchAllMaps).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['', `${window.location.origin}/c/maps/7/edit`],
    ['https://app.example.org/', 'https://app.example.org/c/maps/7/edit'],
  ])('builds an absolute url when the server says its address is "%s"', (baseUrl, url) => {
    mockBaseUrl = baseUrl;
    expect(buildMapLinks(1, clientWith(jest.fn())).urlOf(7)).toBe(url);
    mockBaseUrl = 'https://app.example.org';
  });

  test('opens a map in the editor', () => {
    expect(buildMapLinks(1, clientWith(jest.fn())).urlOf(7)).toBe(
      'https://app.example.org/c/maps/7/edit',
    );
  });
});
