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

import type { PaletteMode } from '@mui/material';
import AppConfig from '../app-config';
import type Client from '../client';
import type { MapInfo } from '../client';
import { fetchPreviewXml } from '../map-links';
import { readPreview, writePreview } from './preview-cache';

/** What identifies the picture of a map: it changes when the map does. */
export type PicturedMap = Pick<MapInfo, 'id' | 'lastModificationTime'>;

/** Drawn at one size: it is an SVG, and what shows it scales it. */
export const MAP_PICTURE_SIZE = { width: 320, height: 160 };

/** A page of maps does not ask the API for all of them at once. */
const MAX_AT_ONCE = 2;
let running = 0;
const waiting: (() => void)[] = [];

/** Runs the work when it is its turn, unless it was given up while it waited. */
const inLine = async <T>(work: () => Promise<T>, signal: AbortSignal): Promise<T> => {
  if (running >= MAX_AT_ONCE) {
    // Whoever ends hands over its place.
    await new Promise<void>((resolve) => {
      waiting.push(resolve);
    });
  } else {
    running += 1;
  }
  try {
    signal.throwIfAborted();
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) {
      next();
    } else {
      running -= 1;
    }
  }
};

/** The picture of a map, as the address of an image. Undefined when it has none: it is too big, or damaged. */
export const drawMapPicture = async (
  xml: string | undefined,
  variant: PaletteMode,
): Promise<string | undefined> => {
  if (!xml) {
    return undefined;
  }
  // By path and on demand: the barrel of mindplot brings the whole editor.
  const { createMapPreview } = await import('@wisemapping/mindplot/components/preview/mapPreview');
  const preview = createMapPreview(xml, { size: MAP_PICTURE_SIZE, variant });
  // For an <img>, where nothing that the map says can run or load.
  return preview.status === 'ready'
    ? `data:image/svg+xml,${encodeURIComponent(preview.svg)}`
    : undefined;
};

/** Known already for this version of the map, or asked for in its turn. */
const xmlOf = async (
  map: PicturedMap,
  client: Client,
  signal: AbortSignal,
): Promise<string | undefined> => {
  if (!AppConfig.isRestClient()) {
    return (await client.fetchMapMetadata(map.id, true)).xml;
  }
  const known = readPreview(map);
  if (known !== undefined) {
    return known;
  }
  const xml = await inLine(() => fetchPreviewXml(map.id, signal), signal);
  writePreview(map, xml);
  return xml;
};

export const loadMapPicture = async (
  map: PicturedMap,
  client: Client,
  variant: PaletteMode,
  signal: AbortSignal,
): Promise<string | undefined> => drawMapPicture(await xmlOf(map, client, signal), variant);

/**
 * Not under `['maps']`, which every change of a map invalidates: only a change of this one gives it another
 * picture.
 */
export const mapPictureKey = (
  { id, lastModificationTime }: PicturedMap,
  variant: PaletteMode,
): string[] => ['mapPicture', id, lastModificationTime, variant];
