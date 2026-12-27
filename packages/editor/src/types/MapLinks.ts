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

/** A mind map a topic can link to. */
export type LinkableMap = {
  id: number;
  title: string;
  /** When it was last changed, as an ISO date. */
  lastModified?: string | undefined;
};

/**
 * The mind maps the user can link a topic to, given by the host application: it knows the user's
 * maps and its own routes. Without it, a topic links only to web addresses.
 */
export type MapLinks = {
  /** The user's maps, in the order they are offered. */
  fetchMaps: () => Promise<LinkableMap[]>;
  /** The absolute url that opens a map. */
  urlOf: (mapId: number) => string;
};
