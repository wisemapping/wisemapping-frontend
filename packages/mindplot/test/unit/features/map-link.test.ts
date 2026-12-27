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
import { mapIdOfUrl } from '../../../src/components/model/mapLink';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const MAP_URL = 'https://app.wisemapping.com/c/maps/42/edit';

describe('mapIdOfUrl', () => {
  it.each([
    [MAP_URL, 42],
    ['http://localhost:3000/c/maps/7/public', 7],
    ['https://example.org/wise/c/maps/7/edit/', 7],
    [`${MAP_URL}?node=12`, 42],
  ])('reads the map of %s', (url, id) => {
    expect(mapIdOfUrl(url)).toBe(id);
  });

  it.each([
    'https://www.wisemapping.com',
    'https://app.wisemapping.com/c/maps/',
    'https://app.wisemapping.com/c/maps/abc/edit',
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
    const { designer, save, topic } = await buildDesigner(MAP);
    const image = () => {
      const [link] = topic(1).getModel().findFeatureByType('link');
      return new LinkIcon(topic(1), link!, true).getElement();
    };
    // Built last, so it is the one listening to the link.
    const icon = image() as unknown as { getHref(): string };
    expect(icon.getHref()).toBe('link.svg');

    topic(1).setLinkValue(MAP_URL);
    expect(icon.getHref()).toBe('map.svg');
    // The file does not change: a link to a map is a url, as any other.
    expect(save()).toContain(`<link url="${MAP_URL}" urlType="url"/>`);

    designer.undo();
    expect(icon.getHref()).toBe('link.svg');
    designer.redo();
    expect(icon.getHref()).toBe('map.svg');
  });

  it('tells a map from a page', () => {
    expect(new LinkModel({ url: MAP_URL }).isMapLink()).toBe(true);
    expect(new LinkModel({ url: 'https://example.com' }).isMapLink()).toBe(false);
  });
});
