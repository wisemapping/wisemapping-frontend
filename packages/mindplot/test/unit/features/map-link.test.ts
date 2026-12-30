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
import LinkIcon from '../../../src/components/LinkIcon';
import LinkModel from '../../../src/components/model/LinkModel';
import { mapIdOfUrl, mapIdOnThisServer, mapUrlOf } from '../../../src/components/model/mapLink';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const HASH = 'c0ffee00c0ffee00c0ffee00c0ffee00';
const MAP_URL = 'https://app.wisemapping.com/c/maps/42/edit';

describe('mapIdOfUrl', () => {
  it.each([
    [MAP_URL, '42'],
    ['http://localhost:3000/c/maps/7/public', '7'],
    ['https://example.org/wise/c/maps/7/edit/', '7'],
    [`${MAP_URL}?node=12`, '42'],
    [`https://app.wisemapping.com/c/maps/${HASH}/public`, HASH],
  ])('reads the map of %s', (url, id) => {
    expect(mapIdOfUrl(url)).toBe(id);
  });

  it.each([
    'https://www.wisemapping.com',
    'https://app.wisemapping.com/c/maps/',
    'https://app.wisemapping.com/c/maps/abc/edit',
    `https://app.wisemapping.com/c/maps/${HASH}0/edit`,
    `https://app.wisemapping.com/c/maps/${HASH.toUpperCase()}/edit`,
    // A revision, or the try page, is not the map.
    'https://app.wisemapping.com/c/maps/42/3/view',
    'https://app.wisemapping.com/c/maps/42/try',
    'https://example.org/?to=/c/maps/42/edit',
    'mailto:someone@example.org',
    'javascript:/c/maps/42/edit',
    'not a url',
    '',
  ])('%s is no map', (url) => {
    expect(mapIdOfUrl(url)).toBeUndefined();
  });
});

describe('mapIdOnThisServer', () => {
  it('reads the map of a url of this server only', () => {
    expect(mapIdOnThisServer(mapUrlOf('42'))).toBe('42');
    expect(mapIdOnThisServer('https://other.example.org/c/maps/42/edit')).toBeUndefined();
    expect(mapIdOnThisServer('https://example.com')).toBeUndefined();
  });
});

describe('the icon of a link', () => {
  const MAP = [
    '<map name="links" version="tango">',
    '  <topic id="0" central="true" text="Central">',
    '    <topic id="1" text="A" position="200,-50" order="0">',
    '      <link url="https://example.com" urlType="url"/>',
    '    </topic>',
    '  </topic>',
    '</map>',
  ].join('\n');

  // Every image is the same file under jest.
  const { IMAGE_URL, MAP_IMAGE_URL } = LinkIcon;
  beforeAll(() => {
    LinkIcon.IMAGE_URL = 'link.svg';
    LinkIcon.MAP_IMAGE_URL = 'map.svg';
  });
  afterAll(() => {
    LinkIcon.IMAGE_URL = IMAGE_URL;
    LinkIcon.MAP_IMAGE_URL = MAP_IMAGE_URL;
  });

  it('follows the link as it is edited and undone', async () => {
    const { designer, topic } = await buildDesigner(MAP);
    const image = () => {
      const [link] = topic(1).getModel().findFeatureByType('link');
      return new LinkIcon(topic(1), link!, true).getElement();
    };
    // Built last, so it is the one listening to the link.
    const icon = image() as unknown as { getHref(): string };
    expect(icon.getHref()).toBe('link.svg');

    topic(1).setLinkValue(MAP_URL);
    expect(icon.getHref()).toBe('map.svg');

    designer.undo();
    expect((image() as unknown as typeof icon).getHref()).toBe('link.svg');
    designer.redo();
    expect((image() as unknown as typeof icon).getHref()).toBe('map.svg');
  });

  it('of a map of this server is saved by its id, through undo and redo', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const before = save();

    topic(1).setLinkValue(mapUrlOf('42'));
    const after = save();
    expect(after).toContain('<link url="42" urlType="map"/>');
    expect(after).not.toContain('/c/maps/');
    expect(topic(1).getLinkValue()).toBe(mapUrlOf('42'));

    designer.undo();
    expect(save()).toEqual(before);
    designer.redo();
    expect(save()).toEqual(after);

    topic(1).setLinkValue('https://example.org');
    expect(save()).toContain('<link url="https://example.org" urlType="url"/>');
    designer.undo();
    expect(save()).toEqual(after);
  });

  it('of a map known by a hash is saved by its url, which the version before the hashes keeps', () => {
    const url = mapUrlOf(HASH);
    const link = new LinkModel({ url });

    expect(link.getAttributes()).toEqual({ url, urlType: 'url' });
    expect(link.isMapLink()).toBe(true);
  });

  it('by the hash alone opens the map', () => {
    const link = new LinkModel({ url: HASH, urlType: 'map' });

    expect(link.getUrl()).toBe(mapUrlOf(HASH));
    expect(link.getAttributes()).toEqual({ url: HASH, urlType: 'map' });
  });

  it('opens the map of the id it was saved with', async () => {
    const saved = MAP.replace('url="https://example.com" urlType="url"', 'url="42" urlType="map"');
    const { save, topic } = await buildDesigner(saved);

    expect(topic(1).getLinkValue()).toBe(mapUrlOf('42'));
    expect(save()).toContain('<link url="42" urlType="map"/>');
  });

  it.each([
    // The ids of another server are of other maps.
    MAP_URL,
    // The id alone would lose the topic, or the page.
    `${mapUrlOf('42')}?node=3`,
    mapUrlOf('42').replace('edit', 'public'),
  ])('keeps the whole of %s', (url) => {
    expect(new LinkModel({ url }).getAttributes()).toEqual({ url, urlType: 'url' });
  });

  it('does not take for a map what is no id', () => {
    const link = new LinkModel({ url: 'javascript:alert(1)', urlType: 'map' });
    expect(link.getUrl()).toBe('http://javascript:alert(1)');
    expect(link.isMapLink()).toBe(false);
  });

  it('tells a map from a page', () => {
    expect(new LinkModel({ url: MAP_URL }).isMapLink()).toBe(true);
    expect(new LinkModel({ url: 'https://example.com' }).isMapLink()).toBe(false);
  });
});
