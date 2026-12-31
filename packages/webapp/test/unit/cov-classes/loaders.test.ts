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

import { waitFor } from '@testing-library/react';
import type { LoaderFunctionArgs } from 'react-router';
import ReactGA from 'react-ga4';
import AppConfig from '../../../src/classes/app-config';
import Client, { MapMetadata } from '../../../src/classes/client';
import JwtTokenConfig from '../../../src/classes/jwt-token-config';
import queryClient from '../../../src/queryClient';
import { loader as rootLoader } from '../../../src/loader';
import { loader as editorLoader, PageModeType } from '../../../src/components/editor-page/loader';
import { rememberLogin } from '../../../src/utils/analytics';
import { analyticsLogger, appLogger } from '../../../src/utils/logger';
import { getLoadedMessages } from '../../../src/classes/app-i18n/messages';
import I18nMsg from '@wisemapping/editor/classes/i18n-msg';
import { initAppConfig, resetAppConfig } from './helpers/app-config';
import { flushPromises, installWebCrypto } from './helpers/axios-stub';

jest.mock('react-router', () => jest.requireActual('../cov-ui/router-mock'));

const MAP_ID = 'c0ffee00c0ffee00c0ffee00c0ffee00';

const metadata = (overrides: Partial<MapMetadata> = {}): MapMetadata => ({
  id: MAP_ID,
  title: 'My map',
  creatorFullName: 'Ana',
  jsonProps: '{ "zoom": 1.2 }',
  role: 'editor',
  ...overrides,
});

const fakeClient = (fetchMapMetadata: jest.Mock, fetchAccountInfo = jest.fn()): Client =>
  ({ fetchMapMetadata, fetchAccountInfo }) as unknown as Client;

const runLoader = (
  pageMode: PageModeType,
  id: string | undefined,
  bootstrap = false,
  hid?: string,
  url = `http://localhost/c/maps/${id}/${pageMode}`,
) =>
  editorLoader(
    pageMode,
    bootstrap,
  )({
    params: id === undefined ? {} : hid === undefined ? { id } : { id, hid },
    request: { url },
  } as unknown as LoaderFunctionArgs);

let removeWebCrypto: () => void;
beforeAll(() => {
  removeWebCrypto = installWebCrypto();
  // Real retries back off for seconds; the retry policy itself is tested on its own.
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retry: false } });
});

afterAll(() => {
  removeWebCrypto();
  resetAppConfig();
  JwtTokenConfig.removeToken();
});

beforeEach(async () => {
  queryClient.clear();
  JwtTokenConfig.removeToken();
  jest.spyOn(appLogger, 'warn').mockImplementation(() => undefined);
  jest.spyOn(analyticsLogger, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await initAppConfig();
});

describe('root loader', () => {
  it('initializes the config and does not start analytics without an account', async () => {
    const initialize = jest.spyOn(ReactGA, 'initialize');

    const response = await rootLoader();

    await expect(response.json()).resolves.toBe('Load success');
    expect(initialize).not.toHaveBeenCalled();
  });

  it("loads the user's messages before the first paint", async () => {
    localStorage.setItem('user.locale', 'pt');
    try {
      await rootLoader();
      expect(getLoadedMessages('pt')).toBeDefined();
    } finally {
      localStorage.removeItem('user.locale');
    }
  });

  it('starts analytics with the configured account', async () => {
    await initAppConfig({ analyticsAccount: 'G-XYZ' });
    const initialize = jest.spyOn(ReactGA, 'initialize');
    const getClient = jest.spyOn(AppConfig, 'getClient');

    await rootLoader();

    expect(initialize).toHaveBeenCalledWith([{ trackingId: 'G-XYZ' }]);
    // Nobody is signed in, so the account is not looked up.
    expect(getClient).not.toHaveBeenCalled();
  });

  it('identifies a signed-in user to analytics', async () => {
    await initAppConfig({ analyticsAccount: 'G-XYZ' });
    JwtTokenConfig.storeToken('tok');
    const fetchAccountInfo = jest.fn().mockResolvedValue({ email: 'me@x.y' });
    jest.spyOn(AppConfig, 'getClient').mockReturnValue(fakeClient(jest.fn(), fetchAccountInfo));
    const set = jest.spyOn(ReactGA, 'set');

    await rootLoader();

    // The id is hashed on another thread: it takes longer on a busy computer.
    await waitFor(() =>
      expect(set).toHaveBeenCalledWith({ userId: expect.stringMatching(/^[0-9a-f]{64}$/) }),
    );
    expect(fetchAccountInfo).toHaveBeenCalled();
  });

  it('sends the login from the page after the login page, and as that user', async () => {
    await initAppConfig({ analyticsAccount: 'G-XYZ' });
    JwtTokenConfig.storeToken('tok');
    const fetchAccountInfo = jest.fn().mockResolvedValue({ email: 'me@x.y' });
    jest.spyOn(AppConfig, 'getClient').mockReturnValue(fakeClient(jest.fn(), fetchAccountInfo));
    const set = jest.spyOn(ReactGA, 'set').mockClear();
    const event = jest.spyOn(ReactGA, 'event').mockClear();
    const path = window.location.pathname;
    rememberLogin('google');
    try {
      window.history.replaceState(null, '', '/c/login');
      await rootLoader();
      await waitFor(() => expect(set).toHaveBeenCalledTimes(1));
      await flushPromises();
      expect(event).not.toHaveBeenCalled();

      window.history.replaceState(null, '', '/c/maps/');
      await rootLoader();
      await waitFor(() => expect(event).toHaveBeenCalledWith('login', { method: 'google' }));
      expect(set).toHaveBeenCalledTimes(2);
    } finally {
      window.history.replaceState(null, '', path);
    }
  });

  it('shares the account it fetched with the account query', async () => {
    // The page asked for the account again right after the loader had: two /account requests
    // on every load.
    await initAppConfig({ analyticsAccount: 'G-XYZ' });
    JwtTokenConfig.storeToken('tok');
    const fetchAccountInfo = jest.fn().mockResolvedValue({ email: 'me@x.y' });
    jest.spyOn(AppConfig, 'getClient').mockReturnValue(fakeClient(jest.fn(), fetchAccountInfo));

    await rootLoader();
    await flushPromises();
    await queryClient.fetchQuery({ queryKey: ['account'], queryFn: fetchAccountInfo });

    expect(fetchAccountInfo).toHaveBeenCalledTimes(1);
  });

  it('still loads when the account can not be fetched', async () => {
    await initAppConfig({ analyticsAccount: 'G-XYZ' });
    JwtTokenConfig.storeToken('tok');
    const fetchAccountInfo = jest.fn().mockRejectedValue({ msg: 'down' });
    jest.spyOn(AppConfig, 'getClient').mockReturnValue(fakeClient(jest.fn(), fetchAccountInfo));

    const response = await rootLoader();
    await flushPromises();

    expect(response.status).toBe(200);
    expect(appLogger.warn).toHaveBeenCalledWith('Failed to set analytics user ID on app load:', {
      msg: 'down',
    });
  });
});

describe('editor page loader', () => {
  const stubClient = (fetchMapMetadata: jest.Mock) =>
    jest.spyOn(AppConfig, 'getClient').mockReturnValue(fakeClient(fetchMapMetadata));

  it.each([undefined, 'undefined'])('rejects a missing map id (%s) with a 400', async (id) => {
    stubClient(jest.fn());

    const response = await runLoader('edit', id);

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe('Map ID is required');
  });

  it("loads the editor's messages with the map", async () => {
    stubClient(jest.fn());
    localStorage.setItem('user.locale', 'hi');
    try {
      await runLoader('try', '3');
      expect(I18nMsg.getLoaded('hi')).toBeDefined();
      expect(I18nMsg.getLoaded('hi')).not.toBe(I18nMsg.getLoaded('en'));
    } finally {
      localStorage.removeItem('user.locale');
    }
  });

  it('rejects what can not be a map id with a 400', async () => {
    stubClient(jest.fn());

    const response = await runLoader('edit', 'abc');

    expect(response.status).toBe(400);
    await expect(response.text()).resolves.toBe('Invalid map ID');
  });

  it('serves the showcase map for the try page without calling the backend', async () => {
    const fetchMapMetadata = jest.fn();
    stubClient(fetchMapMetadata);

    const response = await runLoader('try', '3');

    await expect(response.json()).resolves.toMatchObject({
      editorMode: 'showcase',
      zoom: 1.2,
      mapMetadata: { id: '3', title: 'Welcome' },
    });
    expect(fetchMapMetadata).not.toHaveBeenCalled();
  });

  it('opens an editable map with the role-based mode and the saved zoom', async () => {
    const fetchMapMetadata = jest.fn().mockResolvedValue(metadata());
    stubClient(fetchMapMetadata);

    const response = await runLoader('edit', MAP_ID);

    await expect(response.json()).resolves.toEqual({
      editorMode: 'edition-editor',
      mapMetadata: metadata(),
      zoom: 1.2,
    });
    expect(fetchMapMetadata).toHaveBeenCalledWith(MAP_ID, false);
  });

  it('reuses the cached metadata for the same map', async () => {
    const fetchMapMetadata = jest.fn().mockResolvedValue(metadata());
    stubClient(fetchMapMetadata);

    await runLoader('edit', MAP_ID);
    await runLoader('edit', MAP_ID);

    expect(fetchMapMetadata).toHaveBeenCalledTimes(1);
  });

  it('opens a map read-only for a user who is no collaborator', async () => {
    // A public map opened at /edit by someone it is not shared with: the backend says role
    // "none". An editable canvas would save to a read-only store and silently drop every edit.
    stubClient(jest.fn().mockResolvedValue(metadata({ role: 'none' })));

    const response = await runLoader('edit', MAP_ID);

    await expect(response.json()).resolves.toMatchObject({ editorMode: 'viewonly-public' });
  });

  it("opens a revision of somebody else's map through the private history endpoint", async () => {
    // There is no public history endpoint ({id}/{hid}/document/xml-pub does not exist).
    stubClient(jest.fn().mockResolvedValue(metadata({ role: 'none' })));

    const response = await runLoader('view-private', MAP_ID, true, '55');

    await expect(response.json()).resolves.toMatchObject({ editorMode: 'viewonly-private' });
  });

  it('does not bootstrap a history revision with the current map', async () => {
    const fetchMapMetadata = jest.fn().mockResolvedValue(metadata({ xml: '<current/>' }));
    stubClient(fetchMapMetadata);

    const data = await (await runLoader('view-private', MAP_ID, true, '55')).json();

    // The editor then loads revision 55 from its own URL.
    expect(data.bootstrapXML).toBeUndefined();
    expect(fetchMapMetadata).toHaveBeenCalledWith(MAP_ID, false);
  });

  it('opens the private view read-only', async () => {
    stubClient(jest.fn().mockResolvedValue(metadata({ role: 'owner' })));

    const response = await runLoader('view-private', MAP_ID);

    await expect(response.json()).resolves.toMatchObject({ editorMode: 'viewonly-private' });
  });

  it.each([
    ['empty props', ''],
    ['blank props', '   '],
    ['props without zoom', '{"x": 1}'],
    ['a non-numeric zoom', '{"zoom": "big"}'],
    ['invalid JSON', '{zoom'],
    ['a null value', 'null'],
  ])('falls back to the default zoom for %s', async (_name, jsonProps) => {
    stubClient(jest.fn().mockResolvedValue(metadata({ jsonProps })));

    const response = await runLoader('edit', MAP_ID);

    await expect(response.json()).resolves.toMatchObject({ zoom: 0.8 });
  });

  it('passes the map XML along when bootstrapping', async () => {
    const fetchMapMetadata = jest.fn().mockResolvedValue(metadata({ xml: '<map/>' }));
    stubClient(fetchMapMetadata);

    const response = await runLoader('edit', MAP_ID, true);

    await expect(response.json()).resolves.toMatchObject({ bootstrapXML: '<map/>' });
    expect(fetchMapMetadata).toHaveBeenCalledWith(MAP_ID, true);
  });

  it('bootstraps without XML when the server sends none', async () => {
    stubClient(jest.fn().mockResolvedValue(metadata()));

    const data = await (await runLoader('edit', MAP_ID, true)).json();

    expect(data.bootstrapXML).toBeUndefined();
  });

  it('redirects to the login, keeping the current url, on an auth error', async () => {
    window.history.pushState({}, '', '/c/maps/5/edit?zoom=2');
    stubClient(jest.fn().mockRejectedValue({ isAuth: true, status: 403 }));

    const response = await runLoader('edit', MAP_ID);

    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(
      `/c/login?redirect=${encodeURIComponent('/c/maps/5/edit?zoom=2')}`,
    );
    window.history.pushState({}, '', '/');
  });

  it('sends a link with the number a map had to the address it has now', async () => {
    const fetchMapMetadata = jest.fn();
    const fetchLegacyMapId = jest.fn().mockResolvedValue(MAP_ID);
    jest
      .spyOn(AppConfig, 'getClient')
      .mockReturnValue({ fetchMapMetadata, fetchLegacyMapId } as unknown as Client);

    const response = await runLoader(
      'edit',
      '42',
      false,
      undefined,
      'http://localhost/c/maps/42/edit?node=42',
    );

    expect(fetchLegacyMapId).toHaveBeenCalledWith('42');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe(`/c/maps/${MAP_ID}/edit?node=42`);
    expect(fetchMapMetadata).not.toHaveBeenCalled();
  });

  it('asks to sign in when the number is of a map that can not be seen', async () => {
    window.history.pushState({}, '', '/c/maps/42/edit');
    const fetchLegacyMapId = jest.fn().mockRejectedValue({ isAuth: true, status: 403 });
    jest.spyOn(AppConfig, 'getClient').mockReturnValue({ fetchLegacyMapId } as unknown as Client);

    const response = await runLoader('edit', '42');

    expect(response.headers.get('Location')).toBe(
      `/c/login?redirect=${encodeURIComponent('/c/maps/42/edit')}`,
    );
  });

  it('fails when the number can not be looked up', async () => {
    const error = { msg: 'down', status: 500 };
    const fetchLegacyMapId = jest.fn().mockRejectedValue(error);
    jest.spyOn(AppConfig, 'getClient').mockReturnValue({ fetchLegacyMapId } as unknown as Client);

    await expect(runLoader('view-public', '42')).rejects.toBe(error);
  });

  it('rethrows other errors of the private pages', async () => {
    const error = { msg: 'Not found', status: 404 };
    stubClient(jest.fn().mockRejectedValue(error));

    await expect(runLoader('view-private', MAP_ID)).rejects.toEqual(error);
  });

  it('opens a public map read-only with the default zoom', async () => {
    stubClient(jest.fn().mockResolvedValue(metadata({ xml: '<map/>' })));

    const plain = await (await runLoader('view-public', MAP_ID)).json();
    expect(plain).toMatchObject({ editorMode: 'viewonly-public', zoom: 0.8 });
    expect(plain.bootstrapXML).toBeUndefined();

    queryClient.clear();
    const boot = await (await runLoader('view-public', MAP_ID, true)).json();
    expect(boot.bootstrapXML).toBe('<map/>');
  });

  it('answers a removed public map with a 410 response', async () => {
    stubClient(jest.fn().mockRejectedValue({ status: 410, msg: 'Flagged as spam' }));

    const thrown = await runLoader('view-public', MAP_ID).catch((e: unknown) => e);

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(410);
    await expect((thrown as Response).text()).resolves.toBe('Flagged as spam');
  });

  it('uses a default message for a removed public map without one', async () => {
    stubClient(jest.fn().mockRejectedValue({ status: 410 }));

    const thrown = (await runLoader('view-public', MAP_ID).catch((e: unknown) => e)) as Response;

    await expect(thrown.text()).resolves.toBe(
      'The map you are looking for is no longer available.',
    );
  });

  it('rethrows other errors of the public page', async () => {
    const plainError = new Error('boom');
    stubClient(jest.fn().mockRejectedValueOnce({ status: 500 }).mockRejectedValueOnce(plainError));

    await expect(runLoader('view-public', MAP_ID)).rejects.toEqual({ status: 500 });
    queryClient.clear();
    await expect(runLoader('view-public', MAP_ID)).rejects.toBe(plainError);
  });

  it('fails on an unknown page mode', async () => {
    stubClient(jest.fn());

    await expect(runLoader('other' as PageModeType, MAP_ID)).rejects.toThrow('other');
  });
});
