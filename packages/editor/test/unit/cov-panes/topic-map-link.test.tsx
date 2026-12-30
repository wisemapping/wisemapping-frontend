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
/**
 * @jest-environment jsdom
 */
import { cleanup, fireEvent, screen } from '@testing-library/react';
import TopicLinkEditor from '../../../src/components/action-widget/pane/topic-link-editor';
import { MapLinksContext } from '../../../src/contexts/MapLinksContext';
import { MapPictureContext } from '../../../src/contexts/MapPictureContext';
import type { LinkableMap } from '../../../src/types/MapLinks';
import { property, renderPane } from './helpers';

jest.mock('@wisemapping/mindplot', () => ({
  DesignerKeyboard: { pause: () => undefined, resume: () => undefined },
  mapIdOfUrl: (url: string) => /\/c\/maps\/(\d+)\/edit$/.exec(url)?.[1],
  mapUrlOf: (id: string) => `https://maps.example.org/c/maps/${id}/edit`,
}));

const urlOf = (id: number) => `https://maps.example.org/c/maps/${id}/edit`;
const MAPS: LinkableMap[] = [
  { id: '1', title: 'Product roadmap', lastModified: '2026-03-12T12:00:00Z' },
  { id: '2', title: 'Marketing plan' },
];

const open = (
  link = '',
  fetchMaps: () => Promise<LinkableMap[]> = () => Promise.resolve(MAPS),
  loadPicture?: (url: string) => Promise<string | undefined>,
) => {
  const urlModel = property<string | undefined>(link);
  const closeModal = jest.fn();
  renderPane(
    <MapLinksContext value={{ fetchMaps }}>
      <MapPictureContext value={loadPicture}>
        <TopicLinkEditor closeModal={closeModal} urlModel={urlModel} />
      </MapPictureContext>
    </MapLinksContext>,
  );
  return { urlModel, closeModal };
};

const showMaps = () => fireEvent.click(screen.getByRole('tab', { name: 'Mind map' }));
const search = () => screen.getByRole('textbox', { name: 'Search your mind maps' });

describe('TopicLinkEditor with maps to link to', () => {
  it('opens on the web address, as ever', () => {
    const { urlModel } = open();
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://a.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(urlModel.setValue).toHaveBeenCalledWith('https://a.com');
  });

  it('has no tabs when the host gives no maps', () => {
    renderPane(
      <TopicLinkEditor closeModal={jest.fn()} urlModel={property<string | undefined>('')} />,
    );
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('has no close button in a frame that has its own', () => {
    renderPane(
      <TopicLinkEditor
        closeModal={jest.fn()}
        urlModel={property<string | undefined>('')}
        hideClose
      />,
    );
    expect(screen.queryByTestId('CloseIcon')).toBeNull();
  });

  it('links to the map clicked', async () => {
    const { urlModel, closeModal } = open();
    showMaps();
    fireEvent.click(await screen.findByRole('button', { name: /Marketing plan/ }));
    expect(urlModel.setValue).toHaveBeenCalledWith(urlOf(2));
    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  it('changes a web address into a map', async () => {
    const { urlModel } = open('https://a.com');
    showMaps();
    fireEvent.click(await screen.findByRole('button', { name: /Marketing plan/ }));
    expect(urlModel.setValue).toHaveBeenCalledWith(urlOf(2));
  });

  it('takes the url of a map on a host with no dot', () => {
    const { urlModel } = open();
    const url = 'http://localhost:3000/c/maps/5/edit';
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: url } });
    expect(screen.queryByText('Address is not valid')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(urlModel.setValue).toHaveBeenCalledWith(url);
  });

  it('searches by title, and Enter takes the only match', async () => {
    const { urlModel } = open();
    showMaps();
    await screen.findByText('Marketing plan');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(urlModel.setValue).not.toHaveBeenCalled();

    fireEvent.change(search(), { target: { value: ' ROAD' } });
    expect(screen.queryByText('Marketing plan')).toBeNull();
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(urlModel.setValue).toHaveBeenCalledWith(urlOf(1));
  });

  it('opens on the map the topic links to, and removes it', async () => {
    const { urlModel } = open(urlOf(1));
    const current = await screen.findByRole('button', { name: /Product roadmap/ });
    expect(current.getAttribute('aria-current')).toBe('true');
    expect(
      screen.getByRole('link', { name: /Open the linked mind map/ }).getAttribute('href'),
    ).toBe(urlOf(1));
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(urlModel.setValue).toHaveBeenCalledWith(undefined);
  });

  it('shows a preview of the linked map, that opens it', async () => {
    open(urlOf(1), undefined, () => Promise.resolve('data:image/svg+xml,picture'));
    expect(screen.getByTestId('map-loading')).toBeTruthy();
    const picture = await screen.findByRole('img', { name: 'Preview of the linked mind map' });
    expect(picture.getAttribute('src')).toBe('data:image/svg+xml,picture');
    expect(picture.closest('a')?.getAttribute('href')).toBe(urlOf(1));
    expect(screen.queryByTestId('map-loading')).toBeNull();
  });

  it('has no preview when the linked map has none, nor before there is a link', async () => {
    const loadPicture = jest.fn(() => Promise.resolve(undefined));
    open(urlOf(1), undefined, loadPicture);
    await screen.findByRole('button', { name: /Product roadmap/ });
    expect(screen.queryByTestId('map-loading')).toBeNull();
    expect(screen.queryByRole('img', { name: /Preview/ })).toBeNull();
    cleanup();

    loadPicture.mockClear();
    open('', undefined, loadPicture);
    showMaps();
    await screen.findByText('Marketing plan');
    expect(loadPicture).not.toHaveBeenCalled();
  });

  it('shows the url of a linked map that is not among the user’s', async () => {
    open(urlOf(99));
    await screen.findByText('Marketing plan');
    expect(screen.getByText(urlOf(99))).toBeTruthy();
  });

  it('says when nothing matches', async () => {
    open();
    showMaps();
    await screen.findByText('Marketing plan');
    fireEvent.change(search(), { target: { value: 'zzz' } });
    expect(screen.getByText('No mind map has that in its title.')).toBeTruthy();
  });

  it('says when there are no other maps', async () => {
    open('', () => Promise.resolve([]));
    showMaps();
    expect(await screen.findByText('You have no other mind maps to link to.')).toBeTruthy();
  });

  it('says when the maps can not be loaded', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    open('', () => Promise.reject(new Error('down')));
    showMaps();
    expect((await screen.findByRole('alert')).textContent).toContain('could not be loaded');
    error.mockRestore();
  });

  it('draws the first hundred of many maps, and says so', async () => {
    const many = Array.from({ length: 150 }, (_, id) => ({ id: String(id), title: `Map ${id}` }));
    open('', () => Promise.resolve(many));
    showMaps();
    await screen.findByText('Map 0');
    expect(screen.getAllByRole('listitem')).toHaveLength(100);
    expect(screen.getByText('Showing 100 of 150. Search to find the rest.')).toBeTruthy();
  });
});
