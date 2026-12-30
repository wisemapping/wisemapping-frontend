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
import type Client from '../../../src/classes/client';
import { drawMapPicture, loadMapPicture, mapPictureKey } from '../../../src/classes/map-picture';
import { clearPreviews } from '../../../src/classes/map-picture/preview-cache';

const mapOf = (topics: number): string =>
  `<map version="tango"><topic central="true" id="1" text="Trip">${Array.from(
    { length: topics },
    (_, i) => `<topic id="${i + 2}" text="T${i}" position="200,${i}" order="${i}"/>`,
  ).join('')}</topic></map>`;

const signal = new AbortController().signal;
const originalFetch = globalThis.fetch;
const client = {} as Client;
const map = (id: string, lastModificationTime = '2026-01-01') => ({ id, lastModificationTime });

/** An API that takes a moment to answer, and the requests it had open at most. */
const slowApi = (respond: () => { ok: boolean; status: number; text: () => Promise<string> }) => {
  let open = 0;
  const api = { most: 0, fetch: jest.fn() };
  api.fetch.mockImplementation(async () => {
    open += 1;
    api.most = Math.max(api.most, open);
    await new Promise((resolve) => {
      setTimeout(resolve, 2);
    });
    open -= 1;
    return respond();
  });
  globalThis.fetch = api.fetch as unknown as typeof fetch;
  return api;
};
const answer = (body: string) => () => ({
  ok: true,
  status: 200,
  text: () => Promise.resolve(body),
});

beforeEach(() => {
  sessionStorage.clear();
  jest.spyOn(AppConfig, 'isRestClient').mockReturnValue(true);
  jest.spyOn(AppConfig, 'getApiBaseUrl').mockReturnValue('https://api.example.org');
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe('drawMapPicture', () => {
  test('draws the map, in the colours of the mode', async () => {
    const light = await drawMapPicture(mapOf(3), 'light');
    expect(light).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(light!)).toContain('Trip');
    expect(await drawMapPicture(mapOf(3), 'dark')).not.toBe(light);
  });

  test.each([
    ['is too big', mapOf(500)],
    ['is damaged', '<map'],
    ['the API sends empty', ''],
    ['has no document', undefined],
  ])('has none for a map that %s', async (_why, xml) => {
    await expect(drawMapPicture(xml, 'light')).resolves.toBeUndefined();
  });
});

describe('loadMapPicture', () => {
  test('asks for the simplified maps, two at a time', async () => {
    const api = slowApi(answer(mapOf(1)));
    const ids = Array.from({ length: 12 }, (_, i) => String(i));
    const pictures = await Promise.all(
      ids.map((id) => loadMapPicture(map(id), client, 'light', signal)),
    );

    expect(pictures.every(Boolean)).toBe(true);
    expect(api.fetch).toHaveBeenCalledTimes(12);
    expect(api.most).toBe(2);
    expect(api.fetch.mock.calls[0][0]).toBe(
      'https://api.example.org/api/restful/maps/0/document/preview',
    );
  });

  test('the ones that fail leave their place to the next', async () => {
    slowApi(() => ({ ok: false, status: 500, text: () => Promise.resolve('') }));
    const ids = Array.from({ length: 9 }, (_, i) => String(i));
    const failed = await Promise.allSettled(
      ids.map((id) => loadMapPicture(map(id), client, 'light', signal)),
    );
    expect(failed.every(({ status }) => status === 'rejected')).toBe(true);

    slowApi(answer(mapOf(1)));
    await expect(loadMapPicture(map('1'), client, 'light', signal)).resolves.toBeDefined();
  });

  test('does not ask for one that went out of the page while it waited', async () => {
    const api = slowApi(answer(mapOf(1)));
    const gone = new AbortController();
    const first = ['1', '2'].map((id) => loadMapPicture(map(id), client, 'light', signal));
    const waiting = loadMapPicture(map('5'), client, 'light', gone.signal);
    const refused = expect(waiting).rejects.toBeDefined();
    gone.abort();
    await Promise.all(first);
    await refused;
    expect(api.fetch).toHaveBeenCalledTimes(2);
  });

  test('asks for a map once, until it changes or the user signs out', async () => {
    const api = slowApi(answer(mapOf(1)));
    const load = (version: string) => loadMapPicture(map('1', version), client, 'light', signal);
    const picture = await load('v1');
    await expect(load('v1')).resolves.toBe(picture);
    expect(api.fetch).toHaveBeenCalledTimes(1);

    await load('v2');
    expect(api.fetch).toHaveBeenCalledTimes(2);

    sessionStorage.setItem('other', 'kept');
    clearPreviews();
    await load('v2');
    expect(api.fetch).toHaveBeenCalledTimes(3);
    expect(sessionStorage.getItem('other')).toBe('kept');
  });

  test('remembers that a map has no picture, but not that it could not be read', async () => {
    const empty = slowApi(answer(''));
    await loadMapPicture(map('1'), client, 'light', signal);
    await expect(loadMapPicture(map('1'), client, 'light', signal)).resolves.toBeUndefined();
    expect(empty.fetch).toHaveBeenCalledTimes(1);

    slowApi(() => ({ ok: false, status: 500, text: () => Promise.resolve('') }));
    await expect(loadMapPicture(map('2'), client, 'light', signal)).rejects.toThrow('500');
    slowApi(answer(mapOf(1)));
    await expect(loadMapPicture(map('2'), client, 'light', signal)).resolves.toBeDefined();
  });

  test('still draws when the storage is full', async () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    slowApi(answer(mapOf(1)));
    await expect(loadMapPicture(map('1'), client, 'light', signal)).resolves.toBeDefined();
  });
});

test('a map has another picture only when it changes, or the mode does', () => {
  const key = mapPictureKey(map('1'), 'light');
  expect(mapPictureKey(map('1'), 'light')).toEqual(key);
  expect(mapPictureKey(map('1'), 'dark')).not.toEqual(key);
  expect(mapPictureKey(map('1', '2'), 'light')).not.toEqual(key);
});
