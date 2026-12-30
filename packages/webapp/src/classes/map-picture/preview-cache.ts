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

/*
 * The simplified XML of the maps whose pictures were drawn. Opening a map leaves the page of the list, and
 * react-query's cache with it: without this one, going back would ask for every map again.
 *
 * In sessionStorage: it is gone with the tab, and signing out clears it, as these are private maps.
 */
const PREFIX = 'mapPreview:';

type MapVersion = { id: string; lastModificationTime: string };

/** The XML, empty for a map that has no preview, or undefined when it is not known for that version. */
export const readPreview = ({ id, lastModificationTime }: MapVersion): string | undefined => {
  try {
    const entry = sessionStorage.getItem(PREFIX + id) ?? undefined;
    const version = `${lastModificationTime}\n`;
    return entry?.startsWith(version) ? entry.slice(version.length) : undefined;
  } catch {
    // The browser blocks site storage.
    return undefined;
  }
};

export const clearPreviews = (): void => {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Blocked: nothing was stored.
  }
};

/** Takes the place of the one of the version before. */
export const writePreview = ({ id, lastModificationTime }: MapVersion, xml: string): void => {
  try {
    sessionStorage.setItem(PREFIX + id, `${lastModificationTime}\n${xml}`);
  } catch {
    // Full, or blocked: room is made for the next ones.
    clearPreviews();
  }
};
