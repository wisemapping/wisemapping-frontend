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
import AppConfig from '../../../src/classes/app-config';
import JwtTokenConfig from '../../../src/classes/jwt-token-config';
import { buildMapLinks, fetchLinkedMap } from '../../../src/classes/map-links';
import type Client from '../../../src/classes/client';
import type { MapInfo } from '../../../src/classes/client';
import queryClient from '../../../src/queryClient';

const map = (id: string, lastModificationTime: string): MapInfo =>
  ({ id, title: `Map ${id}`, lastModificationTime }) as MapInfo;

const clientWith = (fetchAllMaps: () => Promise<MapInfo[]>): Client =>
  ({ fetchAllMaps }) as unknown as Client;

describe('buildMapLinks', () => {
  afterEach(() => queryClient.clear());

  test('offers the other maps, the last changed first', async () => {
    const client = clientWith(() =>
      Promise.resolve([
        map('1', '2026-01-01T00:00:00Z'),
        map('2', '2026-02-01T00:00:00Z'),
        map('3', '2026-03-01T00:00:00Z'),
      ]),
    );

    await expect(buildMapLinks('2', client).fetchMaps()).resolves.toEqual([
      { id: '3', title: 'Map 3', lastModified: '2026-03-01T00:00:00Z' },
      { id: '1', title: 'Map 1', lastModified: '2026-01-01T00:00:00Z' },
    ]);
  });

  test('fails at once when the maps can not be loaded', async () => {
    const fetchAllMaps = jest.fn(() => Promise.reject({ msg: 'down', status: 500 }));

    await expect(buildMapLinks('1', clientWith(fetchAllMaps)).fetchMaps()).rejects.toEqual({
      msg: 'down',
      status: 500,
    });
    expect(fetchAllMaps).toHaveBeenCalledTimes(1);
  });
});

describe('fetchLinkedMap', () => {
  const originalFetch = globalThis.fetch;
  const answer = (status: number, body = '') => {
    const fetchMock = jest.fn(() =>
      Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(body) }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };

  beforeEach(() => {
    jest.spyOn(AppConfig, 'getApiBaseUrl').mockReturnValue('https://api.example.org');
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
    queryClient.clear();
  });

  test('asks for the simplified map, once', async () => {
    jest.spyOn(JwtTokenConfig, 'retreiveToken').mockReturnValue('a-token');
    const fetchMock = answer(200, '<map/>');

    await expect(fetchLinkedMap('42')).resolves.toBe('<map/>');
    await expect(fetchLinkedMap('42')).resolves.toBe('<map/>');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.org/api/restful/maps/42/document/preview',
      { headers: { Accept: 'application/xml', Authorization: 'Bearer a-token' } },
    );
  });

  test('sends no token for a visitor', async () => {
    jest.spyOn(JwtTokenConfig, 'retreiveToken').mockReturnValue(undefined);
    const fetchMock = answer(204);

    await expect(fetchLinkedMap('42')).resolves.toBe('');
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), {
      headers: { Accept: 'application/xml' },
    });
  });

  test('fails for a map that is not shared with the user', async () => {
    answer(403);
    await expect(fetchLinkedMap('42')).rejects.toThrow('403');
  });
});
