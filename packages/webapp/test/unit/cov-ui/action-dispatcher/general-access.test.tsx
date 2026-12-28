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

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import ShareDialog from '../../../../src/components/maps-page/action-dispatcher/share-dialog';
import Client, { MapMetadata } from '../../../../src/classes/client';
import { renderWithProviders } from '../../helpers/render';
import { initAppConfig } from '../helpers';

const LINK = 'http://localhost/c/maps/12/public';

const setup = (isPublic = false) => {
  // The server's side: what is asked for again after a change is what was saved.
  let saved = isPublic;
  const updateMapToPublic = jest.fn<Promise<void>, [string, boolean]>((_id, value) => {
    saved = value;
    return Promise.resolve();
  });
  const fetchMapMetadata = jest.fn(() =>
    Promise.resolve({ id: '12', title: 'A map', public: saved, role: 'owner' } as MapMetadata),
  );
  const onClose = jest.fn();
  renderWithProviders(<ShareDialog mapId="12" onClose={onClose} />, {
    client: {
      updateMapToPublic,
      fetchMapMetadata,
      fetchMapPermissions: () => Promise.resolve([]),
    } as unknown as Client,
  });
  return { updateMapToPublic, fetchMapMetadata, onClose };
};

const selector = (): HTMLElement => screen.getByRole('combobox', { name: /General access/ });

const loaded = (): Promise<void> =>
  waitFor(() => expect(selector().getAttribute('aria-disabled')).toBeNull());

const choose = (option: string): void => {
  fireEvent.mouseDown(selector());
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

describe('General access of the share dialog', () => {
  const writeText = jest.fn<Promise<void>, [string]>();

  beforeAll(async () => {
    await initAppConfig();
  });

  beforeEach(() => {
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  });

  test('a restricted map has no link to give', async () => {
    setup(false);
    await loaded();

    expect(selector().textContent).toBe('Restricted');
    expect(screen.getByText('Only the people with access can open the map.')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  test('it can not be changed until the map is known', () => {
    setup(true);

    expect(selector().getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  test('opening it to anyone with the link saves at once and gives the link', async () => {
    const { updateMapToPublic, onClose } = setup(false);
    await loaded();

    choose('Anyone with the link');

    expect(await screen.findByDisplayValue(LINK)).toBeTruthy();
    expect(updateMapToPublic).toHaveBeenCalledWith('12', true);
    expect(selector().textContent).toBe('Anyone with the link');
    // The dialog stays open so the link can be copied.
    expect(onClose).not.toHaveBeenCalled();
  });

  test('restricting it again takes the link away', async () => {
    const { updateMapToPublic } = setup(true);
    await screen.findByDisplayValue(LINK);

    choose('Restricted');

    await waitFor(() => expect(updateMapToPublic).toHaveBeenCalledWith('12', false));
    await waitFor(() => expect(screen.queryByDisplayValue(LINK)).toBeNull());
    await loaded();
    expect(selector().textContent).toBe('Restricted');
  });

  test('a refused change says why and goes back to what the map had', async () => {
    const { updateMapToPublic } = setup(false);
    updateMapToPublic.mockRejectedValue({ msg: 'Map can not be shared' });
    await loaded();

    choose('Anyone with the link');

    expect(await screen.findByText('Map can not be shared')).toBeTruthy();
    await loaded();
    expect(selector().textContent).toBe('Restricted');
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  test('clicking the link copies it', async () => {
    setup(true);

    fireEvent.click(await screen.findByDisplayValue(LINK));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK));
    expect(await screen.findByText('Copied to clipboard!')).toBeTruthy();
  });

  test('the embed tab copies an iframe pointing at the embed page', async () => {
    setup(true);

    fireEvent.click(await screen.findByRole('tab', { name: 'Embed' }));
    const code = (
      await screen.findByText('Click the code below to copy it to your clipboard:')
    ).parentElement!.querySelector('textarea:not([aria-hidden])') as HTMLTextAreaElement;
    expect(code.value).toContain('src="http://localhost/c/maps/12/embed?zoom=1.0"');
    // So that the map can be presented in full screen from the page it is embedded in.
    expect(code.value).toMatch(/<iframe[^>]*\sallowfullscreen>/);

    fireEvent.click(code);

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(code.value));
  });

  test('copies with the copy command where there is no clipboard API (plain HTTP)', async () => {
    // navigator.clipboard is undefined outside a secure context, as in self-hosted http:// installs.
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const execCommand = jest.fn(() => true);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    setup(true);

    fireEvent.click(await screen.findByDisplayValue(LINK));

    await waitFor(() => expect(execCommand).toHaveBeenCalledWith('copy'));
    expect(await screen.findByText('Copied to clipboard!')).toBeTruthy();
    // The temporary textarea is removed again.
    expect(document.body.querySelectorAll('body > textarea')).toHaveLength(0);
  });

  test('does not claim a copy that failed', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const execCommand = jest.fn(() => false);
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    setup(true);

    fireEvent.click(await screen.findByDisplayValue(LINK));

    await waitFor(() => expect(execCommand).toHaveBeenCalledWith('copy'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('Copied to clipboard!')).toBeNull();
  });
});
