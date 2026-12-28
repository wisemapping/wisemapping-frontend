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

// A map page of the app: the deployment it is on is not checked, so links made before a change of
// domain, or to another WiseMapping server, are still links to a map.
const MAP_PATH = /\/c\/maps\/(\d+)\/(?:edit|public|embed|print)\/?$/;

/** The id of the mind map a url opens, or undefined when it is any other url. */
export const mapIdOfUrl = (url: string): number | undefined => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return undefined;
  }
  const id = MAP_PATH.exec(parsed.pathname)?.[1];
  return id === undefined ? undefined : Number(id);
};

/** The address the app is served from: where the maps are, as only this server knows their ids. */
const appOrigin = (): string => {
  const origin = globalThis.location?.origin;
  // A page with no address (about:blank, a file) has the origin 'null'.
  return !origin || origin === 'null' ? 'https://app.wisemapping.com' : origin;
};

/** The url that opens a map of this server. */
export const mapUrlOf = (id: number): string => `${appOrigin()}/c/maps/${id}/edit`;

/**
 * The id of the map of this server a url opens, when the id says all of it: not the url of a map
 * on another server, whose ids are others, nor one that also names a topic or another page.
 */
export const ownMapIdOfUrl = (url: string): number | undefined => {
  const id = mapIdOfUrl(url);
  return id !== undefined && url === mapUrlOf(id) ? id : undefined;
};
