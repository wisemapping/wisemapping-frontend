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
import { renderHook } from '@testing-library/react';
import type { WidgetBuilder } from '@wisemapping/mindplot';
import { useMapPictureLoader } from '../../../src/hooks/useMapPictureLoader';
import type { FetchLinkedMap } from '../../../src/types/MapLinks';

const MAP = '<map version="tango"><topic central="true" id="1" text="Roadmap"/></map>';
const url = (origin = window.location.origin) => `${origin}/c/maps/42/edit`;

const setMapPictureLoader = jest.fn();
const builder = { setMapPictureLoader } as unknown as WidgetBuilder;
const render = (fetchLinkedMap?: FetchLinkedMap, mode: 'light' | 'dark' = 'light') =>
  renderHook(() => useMapPictureLoader(builder, fetchLinkedMap, mode));

describe('useMapPictureLoader', () => {
  beforeEach(() => setMapPictureLoader.mockClear());

  it('draws the map of the url, in the theme of the editor', async () => {
    const fetchLinkedMap = jest.fn(() => Promise.resolve(MAP));
    const light = await render(fetchLinkedMap).result.current?.(url());
    const dark = await render(fetchLinkedMap, 'dark').result.current?.(url());
    expect(fetchLinkedMap).toHaveBeenCalledWith('42');
    expect(light).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(light!)).toContain('Roadmap');
    expect(dark).not.toBe(light);
  });

  it('does not ask for a map of another server', async () => {
    const fetchLinkedMap = jest.fn(() => Promise.resolve(MAP));
    const load = render(fetchLinkedMap).result.current!;
    await expect(load(url('https://other.example.org'))).resolves.toBeUndefined();
    expect(fetchLinkedMap).not.toHaveBeenCalled();
  });

  it.each<[string, FetchLinkedMap]>([
    ['can not be read', () => Promise.reject(new Error('403'))],
    ['is too big', () => Promise.resolve('')],
    ['is damaged', () => Promise.resolve('<map><topic></map>')],
  ])('has no picture of a map that %s', async (_why, fetchLinkedMap) => {
    await expect(render(fetchLinkedMap).result.current!(url())).resolves.toBeUndefined();
  });

  it('gives it to the canvas while the editor is open', () => {
    const fetchLinkedMap = () => Promise.resolve(MAP);
    const { result, unmount } = render(fetchLinkedMap);
    expect(setMapPictureLoader).toHaveBeenLastCalledWith(result.current);
    unmount();
    expect(setMapPictureLoader).toHaveBeenLastCalledWith(undefined);
  });

  it('gives nothing when the host reads no maps', () => {
    expect(render().result.current).toBeUndefined();
    expect(setMapPictureLoader).not.toHaveBeenCalled();
  });
});
