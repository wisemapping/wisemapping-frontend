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

const mockDialogs: unknown[] = [];
jest.mock('../../../src/components/maps-page/action-dispatcher', () => ({
  __esModule: true,
  default: ({ action, mapsId }: { action?: string; mapsId: string[] }) => {
    if (action) mockDialogs.push([action, mapsId]);
    return null;
  },
}));
const mockLoad = jest.fn();
jest.mock('../../../src/classes/map-picture', () => ({
  ...jest.requireActual('../../../src/classes/map-picture'),
  loadMapPicture: (...args: unknown[]) => mockLoad(...args),
}));

import type { MapInfo } from '../../../src/classes/client';
import { MapsList } from '../../../src/components/maps-page/maps-list';
import { renderWithWrapper } from '../cov-pages/providers';

const maps: MapInfo[] = Array.from({ length: 14 }, (_, i) => ({
  id: String(i + 1),
  title: `Map ${i + 1}`,
  starred: false,
  labels: i === 0 ? [{ id: 7, title: 'Work', color: '#ff0000' }] : [],
  createdBy: 'ana@example.org',
  creationTime: '2026-01-01T00:00:00Z',
  lastModificationBy: 'ana@example.org',
  // The first one is the last changed.
  lastModificationTime: `2026-01-${String(28 - i).padStart(2, '0')}T00:00:00Z`,
  description: '',
  public: false,
  role: 'owner',
}));

const renderList = async () => {
  const client = {
    fetchAllMaps: jest.fn().mockResolvedValue(maps),
    updateStarred: jest.fn().mockResolvedValue(undefined),
    deleteLabelFromMap: jest.fn().mockResolvedValue(undefined),
  };
  const result = renderWithWrapper(<MapsList filter={{ type: 'all' }} />, { client });
  await screen.findByText('Map 1');
  return { client, ...result };
};
const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const card = (title: string): HTMLElement => screen.getByText(title).closest('li')!;

beforeEach(() => {
  localStorage.clear();
  mockDialogs.length = 0;
  mockLoad.mockReset().mockResolvedValue('data:image/svg+xml,picture');
});

describe('MapsList as thumbnails', () => {
  test('shows at first a picture of each map of the page, that opens it', async () => {
    await renderList();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByTestId('map-picture')).toHaveLength(12);
    await waitFor(() =>
      expect(card('Map 1').querySelector('img')?.getAttribute('src')).toBe(
        'data:image/svg+xml,picture',
      ),
    );
    expect(within(card('Map 1')).getByRole('link', { name: 'Map 1' }).getAttribute('href')).toBe(
      '/c/maps/1/edit',
    );
  });

  test('remembers the list, with a small picture in each row', async () => {
    const { unmount } = await renderList();
    choose('List');
    expect(screen.getAllByRole('row')).toHaveLength(11);
    unmount();
    await renderList();
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getAllByTestId('map-picture')).toHaveLength(10);

    choose('Thumbnails');
    expect(screen.getAllByTestId('map-picture')).toHaveLength(12);
  });

  test('shows the outline of a map until its picture arrives', async () => {
    mockLoad.mockReturnValue(new Promise(() => undefined));
    await renderList();
    expect(within(card('Map 1')).getByTestId('map-picture-loading')).toBeTruthy();
    expect(card('Map 1').querySelector('img')).toBeNull();
  });

  test('sorts by what is chosen, and reverses it when it is chosen again', async () => {
    await renderList();
    const sortBy = (name: string): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Sort by' }));
      fireEvent.click(screen.getByRole('menuitem', { name }));
    };
    const first = (): string | null | undefined =>
      screen.getAllByRole('listitem')[0]?.querySelector('a[title]')?.textContent;
    sortBy('Name');
    const smallest = first();
    sortBy('Name');
    expect(first()).not.toBe(smallest);
  });

  test('selects every map once one is selected', async () => {
    await renderList();
    expect(screen.queryByRole('checkbox', { name: 'Select all' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Map 1' }));
    expect(screen.getByTestId('maps-selected').textContent).toBe('1');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(Number(screen.getByTestId('maps-selected').textContent)).toBeGreaterThan(12);
  });

  test('shows the first letter of a map without a picture', async () => {
    mockLoad.mockResolvedValue(undefined);
    await renderList();
    await waitFor(() =>
      expect(within(card('Map 1')).getByTestId('map-picture').textContent).toBe('M'),
    );
  });

  test('selects maps for the actions of the toolbar', async () => {
    await renderList();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Map 1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Map 3' }));
    choose('Delete selected');
    expect(mockDialogs).toContainEqual(['delete', ['1', '3']]);
  });

  test('stars a map, and takes a label off it', async () => {
    const { client } = await renderList();
    fireEvent.click(within(card('Map 2')).getByRole('button', { name: 'Starred' }));
    await waitFor(() => expect(client.updateStarred).toHaveBeenCalledWith('2', true));
    fireEvent.click(within(card('Map 1')).getByLabelText('Delete tag'));
    await waitFor(() => expect(client.deleteLabelFromMap).toHaveBeenCalledWith(7, '1'));
  });
});
