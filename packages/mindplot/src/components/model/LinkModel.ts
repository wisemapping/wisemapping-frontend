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
import { $assert } from '../util/assert';
import type { FeatureAttributes } from './FeatureModel';
import FeatureModel from './FeatureModel';
import { isMapId, mapIdOfUrl, mapUrlOf, ownMapIdOfUrl } from './mapLink';

/** The `urlType` of a link to a map of this server: its `url` is the id of the map. */
const MAP_TYPE = 'map';

const isMap = (attributes: Record<string, unknown>): boolean =>
  attributes['urlType'] === MAP_TYPE && isMapId(String(attributes['url']));

/**
 * A link to a page, or to a map of this server. The latter can be saved by the id of the map alone
 * (`<link url="4f0c...9a" urlType="map"/>`), and then opens it if the server changes its address:
 * see `ownMapIdOfUrl`.
 */
class LinkModel extends FeatureModel {
  // As the browser reads it: after any space or control character.
  // eslint-disable-next-line no-control-regex
  private static readonly ALLOWED_PROTOCOLS = /^[\u0000-\u0020]*(https?|mailto):/i;

  constructor(attributes: FeatureAttributes) {
    super('link');
    // A missing url is rejected by setUrl, as an empty one.
    if (isMap(attributes)) {
      this.setMapId(String(attributes['url']));
    } else {
      this.setUrl(attributes['url'] ?? '');
    }
  }

  /** The absolute url it opens. */
  getUrl(): string {
    // setAttributes can remove the attribute (an undefined value in an undo snapshot).
    const url: string | undefined = this.getAttribute('url');
    return this.getAttribute('urlType') === MAP_TYPE ? mapUrlOf(url ?? '') : (url ?? '');
  }

  /** Whether it opens another mind map, rather than any other page. */
  isMapLink(): boolean {
    return mapIdOfUrl(this.getUrl()) !== undefined;
  }

  setMapId(id: string): void {
    this.setAttribute('url', id);
    this.setAttribute('urlType', MAP_TYPE);
  }

  setUrl(url: string): void {
    $assert(url, 'url can not be null');

    const mapId = ownMapIdOfUrl(url);
    if (mapId !== undefined) {
      this.setMapId(mapId);
      return;
    }

    const fixedUrl = LinkModel._fixUrl(url);
    this.setAttribute('url', fixedUrl);

    const type = fixedUrl.includes('mailto:') ? 'mail' : 'url';
    this.setAttribute('urlType', type);
  }

  // url format is already checked in LinkEditor.checkUrl
  static _fixUrl(url: string): string {
    // Keep urls whose scheme is allowed. Anything else (no scheme, or a scheme such as
    // javascript:) gets the http:// prefix, so the resulting href can never run script.
    // One that has the prefix stays as it is, valid or not: it is fixed each time it is loaded.
    return LinkModel.ALLOWED_PROTOCOLS.test(url) ? url : `http://${url}`;
  }

  /**
   * @param {String} urlType the url type, either 'mail' or 'url'
   * @throws will throw an error if urlType is null or undefined
   */
  setUrlType(urlType: string) {
    $assert(urlType, 'urlType can not be null');
    this.setAttribute('urlType', urlType);
  }

  override setAttributes(attributes: Record<string, unknown>): void {
    // The id of a map is no url to be fixed: both attributes go together (an undo has them).
    if (isMap(attributes)) {
      this.setMapId(String(attributes['url']));
      const others = { ...attributes };
      delete others['url'];
      delete others['urlType'];
      super.setAttributes(others);
      return;
    }
    super.setAttributes(attributes);
  }

  override applyAttribute(key: string, value: unknown): void {
    if (key === 'url') {
      this.setUrl(value as string);
    } else if (key === 'urlType') {
      this.setUrlType(value as string);
    } else {
      super.applyAttribute(key, value);
    }
  }
}
export default LinkModel;
