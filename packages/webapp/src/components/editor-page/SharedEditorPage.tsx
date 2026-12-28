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

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { EditorLoadingSkeleton } from '@wisemapping/editor';
import type { Collaboration } from '@wisemapping/editor';
import type { EditorRenderMode } from '@wisemapping/mindplot';
import { MapSession, type MapCopy } from '../../classes/collaboration/MapSession';
import type { ConnectToRoom } from '../../classes/collaboration/room';
import { connectToRoom } from '../../classes/collaboration/stompRoom';
import type MapInfoImpl from '../../classes/editor-map-info';
import { mapMetadataQueryKey } from '../../classes/middleware';
import queryClient from '../../queryClient';
import { reloadPage } from '../../utils/redirect';
import type { EditorMetadata } from './loader';

/** How a map shared with other people is open on this page. */
export type SharedMap = {
  session: MapSession;
  copy: MapCopy;
  collaboration: Collaboration | undefined;
  /** Kept when the map is opened again: it may have been renamed. */
  mapInfoRef: React.RefObject<MapInfoImpl | undefined>;
};

type SharedEditorPageProps = {
  mapId: string;
  editorMetadata: EditorMetadata;
  connect?: ConnectToRoom;
  children: (editorMetadata: EditorMetadata, shared: SharedMap) => React.ReactElement;
};

/** The role of the user gives the mode of whoever edits; the rest view the map. */
const modeOf = ({ mapMetadata }: EditorMetadata, editing: boolean): EditorRenderMode => {
  if (!editing) {
    return 'edition-viewer';
  }
  return mapMetadata.role === 'owner' ? 'edition-owner' : 'edition-editor';
};

/**
 * Enters the room of the map, then opens it to edit it or to view it. The canvas is built for one
 * or the other, so the editor is mounted again when that changes.
 */
const SharedEditorPage = ({
  mapId,
  editorMetadata,
  connect = connectToRoom,
  children,
}: SharedEditorPageProps): React.ReactElement => {
  const { role, version } = editorMetadata.mapMetadata;
  const [session] = useState(
    () =>
      new MapSession({
        mapId,
        canEdit: role === 'owner' || role === 'editor',
        loadedVersion: version,
        connect,
      }),
  );
  const mapInfoRef = useRef<MapInfoImpl | undefined>(undefined);
  const { copy, collaboration } = useSyncExternalStore(session.subscribe, session.getState);

  useEffect(() => {
    session.start();
    return () => {
      void session.stop();
      // The map changes while it is open: opened again, it is read from the server.
      queryClient.removeQueries({ queryKey: mapMetadataQueryKey(mapId) });
    };
  }, [session, mapId]);

  // The browser may bring the page back as it was when it was left (Back): out of its room, and with
  // the map of that moment.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        reloadPage();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  if (!copy) {
    return <EditorLoadingSkeleton />;
  }

  const { bootstrapXML, ...metadata } = editorMetadata;
  const shownMetadata: EditorMetadata = {
    ...metadata,
    editorMode: modeOf(editorMetadata, copy.editing),
    ...(copy.reusesLoadedMap && bootstrapXML !== undefined && { bootstrapXML }),
  };
  return (
    <React.Fragment key={copy.generation}>
      {children(shownMetadata, { session, copy, collaboration, mapInfoRef })}
    </React.Fragment>
  );
};

export default SharedEditorPage;
