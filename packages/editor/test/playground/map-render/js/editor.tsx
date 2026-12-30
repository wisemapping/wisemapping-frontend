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
import { createRoot } from 'react-dom/client';
import { LocalStorageManager, Designer } from '@wisemapping/mindplot';
import MapInfoImpl from './MapInfoImpl';
import Editor, { EditorOptions, useEditor } from '../../../../src';
import type { FetchLinkedMap, MapLinks } from '../../../../src';
import { createMockThemeVariantStorage } from './MockThemeVariantStorage';

const initialization = (designer: Designer) => {
  designer.addEvent('loadSuccess', () => {
    const elem = document.getElementById('mindmap-comp');
    if (elem) {
      elem.classList.add('ready');
    }
  });
};

const persistence = new LocalStorageManager(
  '/map-render/samples/{id}.wxml',
  false,
  undefined,
  false,
);

const options: EditorOptions = {
  mode: 'edition-owner',
  locale: 'en',
  enableKeyboardEvents: true,
  enableAppBar: true,
  saveOnLoad: false,
};

const mapInfo = new MapInfoImpl('welcome', 'Develop Map Title', 'The Creator');
// `?maps`: a host with other maps to link to.
const mapLinks: MapLinks | undefined = new URLSearchParams(window.location.search).has('maps')
  ? {
      fetchMaps: () =>
        Promise.resolve([
          { id: '11', title: 'Product roadmap', lastModified: '2026-03-12T10:00:00Z' },
          { id: '12', title: 'Marketing plan', lastModified: '2026-02-20T10:00:00Z' },
          { id: '13', title: 'Team onboarding', lastModified: '2026-01-08T10:00:00Z' },
          { id: '14', title: 'Research notes', lastModified: '2025-12-01T10:00:00Z' },
        ]),
    }
  : undefined;

// Any map linked to is one of the samples, but one that can not be read.
const fetchLinkedMap: FetchLinkedMap = async (mapId) => {
  if (mapId === '404') throw new Error('Not found');
  return (await fetch('/map-render/samples/welcome-prism.wxml')).text();
};

const themeVariantStorage = createMockThemeVariantStorage();

const Playground = () => {
  const editor = useEditor({
    mapInfo,
    options,
    persistenceManager: persistence,
  });

  return (
    <Editor
      config={editor}
      onAction={(action) => console.log('action called:', action)}
      onLoad={initialization}
      themeVariantStorage={themeVariantStorage}
      mapLinks={mapLinks}
      fetchLinkedMap={mapLinks && fetchLinkedMap}
    />
  );
};

const container = document.getElementById('root');
const root = createRoot(container!);

root.render(<Playground />);
