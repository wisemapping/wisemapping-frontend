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
import React, { useCallback, use, useEffect, useMemo, useState, Suspense, useRef } from 'react';
import Editor, { useEditor, EditorLoadingSkeleton } from '@wisemapping/editor';
import type { EditorOptions } from '@wisemapping/editor';

import {
  PersistenceManager,
  RESTPersistenceManager,
  LocalStorageManager,
  MockPersistenceManager,
} from '@wisemapping/editor';
import type { PersistenceError, MapInfo } from '@wisemapping/editor';
import { type EditorRenderMode, isTouchDevice } from '@wisemapping/mindplot';
import { createIntl, IntlProvider } from 'react-intl';
import AppI18n, { Locales } from '../../classes/app-i18n';
import { useLocaleMessages } from '../../classes/app-i18n/messages';
import { useFetchAccount } from '../../classes/middleware';
import { trackMapEdited, trackPageView } from '../../utils/analytics';
import { getMapNodeDeepLink } from '../../utils/map-urls';
import { useTheme as useMuiTheme } from '@mui/material/styles';
import { buildMapLinks, fetchLinkedMap } from '../../classes/map-links';
import MapInfoImpl from '../../classes/editor-map-info';
import AppConfig from '../../classes/app-config';
import exampleMap from '../../classes/client/mock-client/example-map.wxml';
import { whenSaved } from '../../classes/when-saved';
import JwtTokenConfig from '../../classes/jwt-token-config';
import { useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { EditorMetadata, PageModeType } from './loader';
import { ClientContext } from '../../classes/provider/client-context';
import { KeyboardContext } from '../../classes/provider/keyboard-context';
import { SEOHead } from '../seo';
import PublicMapSEO from '../seo/PublicMapSEO';
import SessionExpiredDialog from '../common-page/session-expired-dialog';
import type { EditorConfiguration } from '@wisemapping/editor';
import { createThemeVariantStorage } from '../../services/createThemeVariantStorage';
import type { ActionType } from '../maps-page/action-chooser';
import HelpPanel from '../maps-page/help-menu/HelpPanel';
import { isTourPending, markTourDone } from '../../classes/guided-tour';
import LeavingProgress, { useLeavingProgress } from './leaving-progress';
import SharedEditorPage, { type SharedMap } from './SharedEditorPage';
import { buildWelcomeMap } from './welcomeMap';

const buildPersistenceManagerForEditor = (
  mode: EditorRenderMode,
  setSessionExpired: (value: boolean) => void,
  hid: number | undefined,
  mapVersion: string | undefined,
  onSaveRefused: () => void,
  welcomeMap: () => string,
): PersistenceManager => {
  // The try page has its own map: nothing is asked of the API, and nothing is saved.
  if (mode === 'showcase') {
    return new MockPersistenceManager(welcomeMap());
  }
  let result: PersistenceManager;
  if (AppConfig.isRestClient()) {
    const baseUrl = AppConfig.getApiBaseUrl();

    // Read at each save: the user may have signed in again. After signing out, what is still to be
    // saved goes with the last one.
    let lastToken: string | undefined;
    const readToken = () => (lastToken = JwtTokenConfig.retreiveToken() ?? lastToken);
    const token = readToken();
    if (mode === 'edition-owner' || mode === 'edition-editor') {
      // Fetch JWT token ...

      result = new RESTPersistenceManager({
        documentUrl: `${baseUrl}/api/restful/maps/{id}/document`,
        revertUrl: `${baseUrl}/api/restful/maps/{id}/history/latest`,
        jwt: readToken,
        mapVersion,
      });
    } else {
      result = new LocalStorageManager(
        `${baseUrl}/api/restful/maps/{id}/${
          hid ? `${hid}/` : ''
        }document/xml${mode === 'viewonly-public' ? '-pub' : ''}`,
        true,
        token,
      );
    }

    // Add session expiration handler ....
    result.addErrorHandler((error: PersistenceError) => {
      if (error.errorType === 'auth') {
        setSessionExpired(true);
      } else if (error.errorType === 'conflict') {
        onSaveRefused();
      }
    });
  } else {
    result = new MockPersistenceManager(exampleMap);
  }
  return result;
};

export type EditorPropsType = {
  mapId: string;
  hid?: number | undefined;
  pageMode: PageModeType;
  zoom?: number | undefined;
};

const ActionDispatcher = React.lazy(() => import('../maps-page/action-dispatcher'));
const AccountMenu = React.lazy(() => import('../maps-page/account-menu'));

// While the router loads another page (leaving the editor, or another map), only the skeleton is
// shown. Deciding it here, before the editor's own hooks, keeps their order the same on every render.
const EditorPage = (props: EditorPropsType): React.ReactElement => {
  const navigation = useNavigation();
  const editorMetadata = useLoaderData() as EditorMetadata | undefined;
  if (navigation.state === 'loading' || !editorMetadata) {
    return <EditorLoadingSkeleton />;
  }
  // Whoever the map is shared with edits it, or views it, next to the rest. A visitor of a public
  // map does not see them, nor do the pages that only show the map.
  const { editorMode } = editorMetadata;
  if (AppConfig.isRestClient() && !props.hid && editorMode.startsWith('edition-')) {
    return (
      <SharedEditorPage key={props.mapId} mapId={props.mapId} editorMetadata={editorMetadata}>
        {(metadata, shared) => (
          <LoadedEditorPage {...props} editorMetadata={metadata} shared={shared} />
        )}
      </SharedEditorPage>
    );
  }
  return <LoadedEditorPage {...props} editorMetadata={editorMetadata} />;
};

const LoadedEditorPage = ({
  mapId,
  pageMode,
  zoom,
  hid,
  editorMetadata,
  shared,
}: EditorPropsType & {
  editorMetadata: EditorMetadata;
  shared?: SharedMap;
}): React.ReactElement => {
  const [activeDialog, setActiveDialog] = useState<ActionType>();
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const ownMapInfoRef = useRef<MapInfoImpl | undefined>(undefined);
  const mapInfoRef = shared?.mapInfoRef ?? ownMapInfoRef;

  const account = useFetchAccount();
  // The editor's tour, for a new user's first map: undefined until it is finished or closed.
  const [tourOpen, setTourOpen] = useState<boolean>();
  const showTour = pageMode === 'edit' && (tourOpen ?? isTourPending('editor', account));
  const handleTourEnd = useCallback(() => {
    markTourDone('editor');
    setTourOpen(false);
  }, []);
  const userLocale = AppI18n.getUserLocale(account?.locale);
  const intlLocale = useLocaleMessages(userLocale.code);
  const theme = useMuiTheme(); // Get MUI theme object
  const client = use(ClientContext);
  const { hotkeyEnabled } = use(KeyboardContext);

  // Parse query parameters for hideCreatorInfo and theme
  const [searchParams] = useSearchParams();
  const hideCreatorInfoParam = searchParams.get('hideCreatorInfo');
  const themeParam = searchParams.get('theme');

  const getDeepLink = useCallback(
    (nodeId: number): string => getMapNodeDeepLink(mapId, nodeId),
    [mapId],
  );

  // Only someone who can edit the map links its topics.
  const { editorMode } = editorMetadata;
  const canEdit = editorMode === 'edition-owner' || editorMode === 'edition-editor';
  const mapLinks = useMemo(
    () => (canEdit ? buildMapLinks(mapId, client) : undefined),
    [canEdit, mapId, client],
  );

  // If zoom has been define, overwrite the stored value.
  if (zoom) {
    editorMetadata.zoom = zoom;
  }

  useEffect(() => {
    trackPageView(window.location.pathname, 'Map Editor');
  }, []);

  // Prevent pinch-to-zoom on the editor page (Safari/iOS)
  // Using CSS touch-action is the modern standard approach for SPAs
  useEffect(() => {
    // Store original styles to restore on unmount
    const originalBodyTouchAction = document.body.style.touchAction;
    const originalHtmlTouchAction = document.documentElement.style.touchAction;

    // Apply touch-action to prevent pinch zoom
    document.body.style.touchAction = 'none';
    document.documentElement.style.touchAction = 'none';

    // Safari zooms the page into a text field whose letters are small, as those of a topic are when
    // the map is zoomed out, and stays there. And the bars reach the edges of a phone's screen.
    const viewport = isTouchDevice()
      ? document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
      : null;
    const originalViewport = viewport?.content ?? '';
    if (viewport) {
      viewport.content = `${originalViewport}, maximum-scale=1, viewport-fit=cover`;
    }

    // Cleanup: restore original styles when component unmounts
    return () => {
      if (viewport) {
        viewport.content = originalViewport;
      }
      document.body.style.touchAction = originalBodyTouchAction;
      document.documentElement.style.touchAction = originalHtmlTouchAction;
    };
  }, []);

  // Account loads asynchronously and should NOT block editor rendering.
  // AppI18n.getUserLocale() handles undefined account gracefully by falling back to default locale.
  const enableAppBar = pageMode !== 'view-private' && pageMode !== 'view-public';
  const editorOptions: EditorOptions = {
    enableKeyboardEvents: hotkeyEnabled,
    locale: userLocale.code,
    mode: editorMetadata.editorMode,
    enableAppBar: enableAppBar,
    zoom: editorMetadata.zoom,
    hideCreatorInfo: hideCreatorInfoParam === 'true',
    ...((themeParam === 'dark' || themeParam === 'light') && { initialThemeVariant: themeParam }),
    ...(editorMetadata.bootstrapXML !== undefined && { bootstrapXML: editorMetadata.bootstrapXML }),
  };

  const persistence: PersistenceManager = buildPersistenceManagerForEditor(
    editorMetadata.editorMode,
    setSessionExpired,
    hid,
    // Otherwise the version is told with the map, when it is downloaded.
    editorMetadata.bootstrapXML !== undefined ? editorMetadata.mapMetadata.version : undefined,
    () => shared?.session.saveRefused(shared.copy.generation),
    () =>
      buildWelcomeMap(
        createIntl({
          locale: intlLocale.locale,
          defaultLocale: Locales.EN.code,
          messages: intlLocale.messages,
        }),
      ),
  );

  const existingMapInfo = mapInfoRef.current;
  if (!existingMapInfo || existingMapInfo.getId() !== mapId) {
    mapInfoRef.current = new MapInfoImpl(
      mapId,
      client,
      editorMetadata.mapMetadata.title,
      editorMetadata.mapMetadata.creatorFullName,
      editorMetadata.zoom,
      editorMetadata.mapMetadata.starred,
    );
  } else {
    existingMapInfo.updateMetadata({
      zoom: editorMetadata.zoom,
      starred: editorMetadata.mapMetadata.starred,
      creatorFullName: editorMetadata.mapMetadata.creatorFullName,
    });
  }
  const mapInfo: MapInfo = mapInfoRef.current!;

  const editorConfig: EditorConfiguration = useEditor({
    mapInfo,
    options: editorOptions,
    persistenceManager: persistence,
  });

  // The session follows the map through its model, and an opened again map shows what it did.
  const { model } = editorConfig;
  const session = shared?.session;
  const [viewToRestore] = useState(shared?.copy.view);
  useEffect(() => {
    if (!session || !model) {
      return undefined;
    }
    const designer = model.getDesigner();
    const onLoaded = () => {
      if (viewToRestore) {
        designer.restoreView(viewToRestore);
      }
      session.mapLoaded();
    };
    session.setModel(model);
    designer.addEvent('loadSuccess', onLoaded);
    return () => {
      designer.removeEvent('loadSuccess', onLoaded);
      session.setModel(undefined);
    };
  }, [session, model, viewToRestore]);

  // Once for each time the map is opened, however many changes follow.
  useEffect(() => {
    if (!canEdit || !model) {
      return undefined;
    }
    const designer = model.getDesigner();
    const stop = () => designer.removeEvent('actionDone', onEdited);
    const onEdited = () => {
      stop();
      trackMapEdited();
    };
    designer.addEvent('actionDone', onEdited);
    return stop;
  }, [canEdit, model]);

  const { isSlow, showProgress } = useLeavingProgress();
  /**
   * Saves the map, and frees it for the rest. It does not keep the user long, and not at all when
   * there is nothing to save: closing the connection alone can take longer than the progress waits
   * for, which then said it was saving with nothing to save.
   */
  const closeMap = (): Promise<void> => {
    const pending = session ? session.hasUnsentChanges() : (model?.hasUnsavedChanges() ?? false);
    const leaving = session?.close() ?? model?.flushPendingChangesOnce() ?? Promise.resolve();
    return pending ? showProgress(leaving) : Promise.resolve();
  };

  // An opened again map keeps the view of the address (the outline, a slide), which the editor
  // updates on its own.
  const handleAction = async (action: ActionType): Promise<void> => {
    // The list of maps is another page load: the map is saved, and freed for the rest, before it.
    if (action === 'back') {
      await closeMap();
    }
    setActiveDialog(action);
  };

  const opensAgain = (shared?.copy.generation ?? 1) > 1;
  const initialSearchParams = useMemo(
    () => (opensAgain ? new URLSearchParams(window.location.search) : searchParams),
    [opensAgain, searchParams],
  );

  const mapTitle = mapInfo.getTitle();
  useEffect(() => {
    if (mapTitle) {
      document.title = `${mapTitle} | WiseMapping `;
    }
  }, [mapTitle]);

  return (
    <IntlProvider
      locale={intlLocale.locale}
      defaultLocale={Locales.EN.code}
      messages={intlLocale.messages}
    >
      {pageMode === 'view-public' ? (
        <PublicMapSEO
          mapTitle={mapInfo?.getTitle() || 'Mind Map'}
          mapCreator={mapInfo?.getCreatorFullName()}
          mapId={mapId}
        />
      ) : (
        <SEOHead
          title={`${mapInfo?.getTitle() || 'Mind Map'} | WiseMapping`}
          description={`Edit and collaborate on "${mapInfo?.getTitle() || 'Mind Map'}" using WiseMapping's powerful mind mapping editor.`}
          keywords={`mind map, ${mapInfo?.getTitle() || 'mind map'}, editing, collaboration, visual thinking`}
          canonicalUrl={`/c/maps/${mapId}/edit`}
          robots="noindex"
        />
      )}
      <SessionExpiredDialog
        open={sessionExpired}
        // Whoever edits may have changes that are only here.
        {...(canEdit && { onClose: () => setSessionExpired(false) })}
      />
      <LeavingProgress open={isSlow} />
      <Editor
        config={editorConfig}
        onAction={handleAction}
        theme={theme}
        themeVariantStorage={createThemeVariantStorage()}
        initialSearchParams={initialSearchParams}
        collaboration={shared?.collaboration}
        getDeepLink={getDeepLink}
        mapLinks={mapLinks}
        // The try page asks nothing of the API.
        fetchLinkedMap={
          AppConfig.isRestClient() && editorMode !== 'showcase' ? fetchLinkedMap : undefined
        }
        renderHelp={(close) => (
          <IntlProvider locale={intlLocale.locale} messages={intlLocale.messages}>
            <HelpPanel
              onClose={close}
              onStartTour={
                pageMode === 'edit' && !isTouchDevice() ? () => setTourOpen(true) : undefined
              }
            />
          </IntlProvider>
        )}
        showTour={showTour}
        onTourEnd={handleTourEnd}
        accountConfiguration={
          // Prevent load on non-authenticated.
          editorOptions.mode !== 'showcase' ? (
            <Suspense fallback={<></>}>
              <IntlProvider locale={intlLocale.locale} messages={intlLocale.messages}>
                <AccountMenu beforeLogout={closeMap} />
              </IntlProvider>
            </Suspense>
          ) : (
            <></>
          )
        }
      />
      {activeDialog && (
        <Suspense fallback={<></>}>
          <ActionDispatcher
            action={activeDialog}
            onClose={() => setActiveDialog(undefined)}
            mapsId={[mapId]}
            fromEditor
            pageMode={pageMode}
            designer={
              editorConfig.model?.isMapLoadded() ? editorConfig.model.getDesigner() : undefined
            }
            beforeRevert={async () => editorConfig.model?.stopSaving()}
            {...(model && canEdit && { beforePrint: () => whenSaved(model) })}
          />
        </Suspense>
      )}
    </IntlProvider>
  );
};

export default EditorPage;
