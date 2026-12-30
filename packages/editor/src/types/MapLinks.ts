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
  id: string;
  title: string;
  /** When it was last changed, as an ISO date. */
  lastModified?: string | undefined;
};

/**
 * The mind maps the user can link a topic to, given by the host application, as it knows them. Without it, a topic links only to web addresses.
 */
export type MapLinks = {
  /** The user's maps, in the order they are offered. */
  fetchMaps: () => Promise<LinkableMap[]>;
};

/**
 * Gives the XML of another map of this server, for the preview of a link to it: whole, or with only what is
 * drawn. Undefined when it has no preview; it rejects when the map can not be read by this person.
 */
export type FetchLinkedMap = (mapId: string) => Promise<string | undefined>;
