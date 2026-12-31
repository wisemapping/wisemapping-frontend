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

import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import type { PersistenceError } from '@wisemapping/editor';

type PersistenceOptions = { jwt: () => string | undefined };

const mockPersistence = {
  options: undefined as PersistenceOptions | undefined,
  fail: undefined as ((error: Partial<PersistenceError>) => void) | undefined,
};
const mockDesigner = { addEvent: jest.fn(), removeEvent: jest.fn() };
const mockModel = {
  getDesigner: () => mockDesigner,
  isMapLoadded: () => false,
  flushPendingChangesOnce: jest.fn(() => Promise.resolve()),
  stopSaving: jest.fn(() => Promise.resolve(() => undefined)),
};
const mockSession = {
  setModel: jest.fn(),
  mapLoaded: jest.fn(),
  saveRefused: jest.fn(),
  close: jest.fn(() => Promise.resolve()),
  hasUnsentChanges: jest.fn(() => true),
};

jest.mock('@wisemapping/editor', () => ({
  __esModule: true,
  default: ({
    onAction,
    accountConfiguration,
  }: {
    onAction: (action: string) => void;
    accountConfiguration: React.ReactElement;
  }) => (
    <div>
      <button onClick={() => onAction('back')}>back</button>
      {accountConfiguration}
    </div>
  ),
  EditorLoadingSkeleton: () => null,
  useEditor: ({ mapInfo, options }: { mapInfo: unknown; options: unknown }) => ({
    model: mockModel,
    mapInfo,
    options,
    mindplotRef: { current: null },
    capability: {},
  }),
  RESTPersistenceManager: class {
    constructor(options: PersistenceOptions) {
      mockPersistence.options = options;
    }

    addErrorHandler(handler: (error: Partial<PersistenceError>) => void): void {
      mockPersistence.fail = handler;
    }
  },
}));
jest.mock('react-router', () => ({
  useNavigation: () => ({ state: 'idle' }),
  useLoaderData: () => ({
    editorMode: 'edition-owner',
    zoom: 1,
    mapMetadata: { title: 'My map', creatorFullName: 'Jane Doe', starred: false },
  }),
  useSearchParams: () => [new URLSearchParams()],
}));
jest.mock('../../../src/components/seo', () => ({ SEOHead: () => null }));
jest.mock('../../../src/components/seo/PublicMapSEO', () => () => null);
jest.mock('../../../src/utils/analytics', () => ({
  trackMapEdited: jest.fn(),
  trackPageView: jest.fn(),
}));
jest.mock('../../../src/classes/app-config', () => ({
  __esModule: true,
  default: { isRestClient: () => true, getApiBaseUrl: () => '' },
}));
jest.mock('../../../src/classes/jwt-token-config', () => ({
  __esModule: true,
  default: { retreiveToken: jest.fn() },
}));
jest.mock('../../../src/components/maps-page/account-menu', () => ({
  __esModule: true,
  default: ({ beforeLogout }: { beforeLogout: () => Promise<void> }) => (
    <button onClick={() => void beforeLogout()}>sign out</button>
  ),
}));
jest.mock('../../../src/components/maps-page/action-dispatcher', () => ({
  __esModule: true,
  default: ({ action }: { action: string }) => <div>{`action ${action}`}</div>,
}));
jest.mock('../../../src/components/editor-page/SharedEditorPage', () => ({
  __esModule: true,
  default: ({
    editorMetadata,
    children,
  }: {
    editorMetadata: unknown;
    children: (metadata: unknown, shared: unknown) => React.ReactElement;
  }) =>
    children(editorMetadata, {
      session: mockSession,
      copy: { generation: 1 },
      mapInfoRef: { current: undefined },
      collaboration: undefined,
    }),
}));

import EditorPage from '../../../src/components/editor-page';
import { SLOW_LEAVING_MS } from '../../../src/components/editor-page/leaving-progress';
import type Client from '../../../src/classes/client';
import JwtTokenConfig from '../../../src/classes/jwt-token-config';
import { trackMapEdited } from '../../../src/utils/analytics';
import { renderWithProviders } from '../helpers/render';

const SAVING = 'Saving your last changes…';

const show = async () => {
  const client = { fetchAccountInfo: () => new Promise(() => undefined) } as unknown as Client;
  renderWithProviders(<EditorPage mapId="1" pageMode="edit" />, { client });
  await screen.findByRole('button', { name: 'sign out' });
};

describe('leaving the editor', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.useRealTimers());

  test.each(['back', 'sign out'])(
    '%s saves the map first, and says so if it takes long',
    async (name) => {
      await show();
      let closed: () => void = () => undefined;
      mockSession.close.mockReturnValueOnce(new Promise((resolve) => (closed = resolve)));
      jest.useFakeTimers();
      fireEvent.click(screen.getByRole('button', { name }));
      expect(mockSession.close).toHaveBeenCalledTimes(1);
      act(() => jest.advanceTimersByTime(SLOW_LEAVING_MS - 1));
      expect(screen.queryByText(SAVING)).toBeNull();
      act(() => jest.advanceTimersByTime(1));
      expect(screen.getByText(SAVING)).toBeTruthy();
      expect(screen.queryByText('action back')).toBeNull();

      await act(async () => closed());
      expect(screen.queryByText(SAVING)).toBeNull();
      jest.useRealTimers();
      if (name === 'back') {
        expect(await screen.findByText('action back')).toBeTruthy();
      }
    },
  );

  test.each(['back', 'sign out'])(
    '%s with nothing to save leaves at once, without saying it saves',
    async (name) => {
      await show();
      mockSession.hasUnsentChanges.mockReturnValueOnce(false);
      // Closing the connection takes long.
      mockSession.close.mockReturnValueOnce(new Promise(() => undefined));
      jest.useFakeTimers();
      fireEvent.click(screen.getByRole('button', { name }));
      expect(mockSession.close).toHaveBeenCalledTimes(1);
      act(() => jest.advanceTimersByTime(SLOW_LEAVING_MS * 4));
      expect(screen.queryByText(SAVING)).toBeNull();
      jest.useRealTimers();
      if (name === 'back') {
        expect(await screen.findByText('action back')).toBeTruthy();
      }
    },
  );

  test('each save goes with the token of now, or the last one after signing out', async () => {
    const token = jest.mocked(JwtTokenConfig.retreiveToken);
    token.mockReturnValue('first');
    await show();
    const read = mockPersistence.options!.jwt;
    expect(read()).toBe('first');
    token.mockReturnValue('second');
    expect(read()).toBe('second');
    token.mockReturnValue(undefined);
    expect(read()).toBe('second');
  });

  test('the notice of an expired session can be closed, to go on with the map', async () => {
    await show();
    act(() => mockPersistence.fail?.({ errorType: 'auth' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await screen.findByRole('button', { name: 'back' });
    // It is told again when the next save fails for the same.
    act(() => mockPersistence.fail?.({ errorType: 'auth' }));
    expect(await screen.findByRole('button', { name: 'Sign in in a new tab' })).toBeTruthy();
  });
});

test('the first change of a map is told to analytics, and only the first', async () => {
  jest.clearAllMocks();
  await show();
  const [, onEdited] = mockDesigner.addEvent.mock.calls.find(([type]) => type === 'actionDone')!;
  expect(trackMapEdited).not.toHaveBeenCalled();

  act(() => onEdited());

  expect(trackMapEdited).toHaveBeenCalledTimes(1);
  expect(mockDesigner.removeEvent).toHaveBeenCalledWith('actionDone', onEdited);
});
