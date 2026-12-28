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
import { getMapNodeDeepLink } from '../../../src/utils/map-urls';

let mockBaseUrl = '';
jest.mock('../../../src/classes/app-config', () => ({
  __esModule: true,
  default: { getUiBaseUrl: () => mockBaseUrl },
}));

test.each([
  ['https://app.example.org', 'https://app.example.org/c/maps/7/edit?node=3'],
  ['https://app.example.org/', 'https://app.example.org/c/maps/7/edit?node=3'],
  ['', `${window.location.origin}/c/maps/7/edit?node=3`],
])('links to a topic when the server says its address is "%s"', (baseUrl, url) => {
  mockBaseUrl = baseUrl;
  expect(getMapNodeDeepLink('7', 3)).toBe(url);
});
