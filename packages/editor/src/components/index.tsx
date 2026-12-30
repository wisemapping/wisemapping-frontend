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

import React, { ReactElement, useMemo, useRef, useState } from 'react';

import { IntlProvider } from 'react-intl';
import { Designer } from '@wisemapping/mindplot';

import { useLocaleData } from '../classes/i18n-msg';

import { Theme, ThemeProvider, StyledEngineProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { Notifier } from './warning-dialog/styled';
import WarningDialog from './warning-dialog';
import AppBar from './app-bar';
import { ToolbarActionType } from './toolbar/ToolbarActionType';
import EditorToolbar from './editor-toolbar';
import VisualizationToolbar from './visualization-toolbar';
import { EditorConfiguration } from '../hooks/useEditor';
import CreatorInfoPane from './creator-info-pane';
import { WidgetPopover } from './widgetPopover';
import DefaultWidgetBuilder from '../classes/default-widget-manager';
import { EditorThemeProvider, useTheme } from '../contexts/ThemeContext';
import { createEditorTheme } from '../theme';
import { ThemeVariantStorage } from '../types/ThemeVariantStorage';
import EditorLoadingSkeleton from './editor-loading-skeleton';
import { useDeepLinkFocus } from '../hooks/useDeepLinkFocus';
import { useCanvasViewportInsets } from '../hooks/useCanvasViewportInsets';
import { useNoBrowserSave } from '../hooks/useNoBrowserSave';
import { useOutlineView } from '../hooks/useOutlineView';
import { usePresentation } from '../hooks/usePresentation';
import PresentationControls from './presentation';
import OutlineEditor from './outline-editor';
import ViewSwitch from './outline-editor/view-switch';
import OutlineVisualizationToolbar from './visualization-toolbar/outline-toolbar';
import MapDock from './touch/map-dock';
import OutlineDock from './touch/outline-dock';
import EditorTour from './editor-tour';
import type { TourEnd } from './guided-tour';
import type { Collaboration } from '../types/Collaboration';
import ActivityLayer from './collaboration/ActivityLayer';
import type { FetchLinkedMap, MapLinks } from '../types/MapLinks';
import { DraftsContext } from '../contexts/DraftsContext';
import { MapLinksContext } from '../contexts/MapLinksContext';
import { MapPictureContext } from '../contexts/MapPictureContext';
import { useMapPictureLoader } from '../hooks/useMapPictureLoader';
import CursorLayer from './collaboration/CursorLayer';
import Participants from './collaboration/Participants';
import WorkProvider from './collaboration/WorkProvider';
import RoomNotice from './collaboration/RoomNotice';
import { useRemoteCursors } from './collaboration/useRemoteCursors';

const EMBED_READY_ATTRIBUTE = 'data-wisemapping-embed-loaded';

type EditorProps = {
  theme?: Theme;
  onAction: (action: ToolbarActionType) => void;
  onLoad?: (designer: Designer) => void;
  config: EditorConfiguration;
  accountConfiguration?: React.ReactElement;
  themeVariantStorage: ThemeVariantStorage; // Theme variant storage for persistence (mandatory)
  /**
   * Query parameters of the page hosting the editor. `?node=<id>` reveals and
   * centres that node once the map has loaded. Falls back to
   * `window.location` when not supplied.
   */
  initialSearchParams?: URLSearchParams | undefined;
  /**
   * Builds a shareable URL that deep-links to a single node. Supplied by the
   * host application, which owns routing. When omitted the "copy link to node"
   * affordance is hidden.
   */
  getDeepLink?: ((nodeId: number) => string) | undefined;
  /**
   * Walks the user through the editor once the map has loaded: the host decides when (a new
   * user's first map). Shown only to someone who can edit the map, on the map view of a
   * desktop browser.
   */
  showTour?: boolean | undefined;
  /** What the help of the app bar shows. When omitted, there is no help. */
  renderHelp?: ((close: () => void) => React.ReactElement) | undefined;
  /** Runs once, when the user finishes or closes the tour. */
  onTourEnd?: ((end: TourEnd) => void) | undefined;
  /** The other people who have the map open: their avatars, their cursors and who edits. */
  collaboration?: Collaboration | undefined;
  /** The other maps a topic can link to. When omitted, a topic links only to web addresses. */
  mapLinks?: MapLinks | undefined;
  /**
   * Reads a map that a topic links to, also for whoever only views this one: the box of the link shows a
   * preview of it. Keep the same function between renders. When omitted, there are no previews.
   */
  fetchLinkedMap?: FetchLinkedMap | undefined;
};

const EditorContent = ({
  config,
  onAction,
  accountConfiguration,
  themeVariantStorage,
  initialSearchParams,
  getDeepLink,
  showTour,
  onTourEnd,
  renderHelp,
  collaboration,
  fetchLinkedMap,
}: EditorProps): ReactElement => {
  // We can access editor instance and other configuration from editor props
  const { model, mindplotRef, mapInfo, capability, options } = config;
  const designer = model?.getDesigner();
  const { mode: internalMode } = useTheme();

  // Reveal and centre the node named by `?node=<id>`, if any.
  useDeepLinkFocus(model, initialSearchParams);

  useNoBrowserSave(designer);

  // Zoom to fit keeps the map clear of the app bar and the floating toolbars.
  useCanvasViewportInsets(designer);

  const loaded = Boolean(model?.isMapLoadded());

  // The map as slides (the Present button, `?present=<topic id>`): only the map and the
  // presenter's controls are shown then.
  const presentation = usePresentation(
    model,
    initialSearchParams,
    loaded && !capability.isHidden('presentation'),
  );
  const presenting = presentation.current !== undefined;

  // The mind map or its outline (`?view=outline`, Ctrl/Cmd+O, the switch at the bottom left).
  const outlineAvailable =
    loaded && !presenting && Boolean(options.enableAppBar) && !capability.isHidden('outline-view');
  const [view, setView] = useOutlineView(initialSearchParams, outlineAvailable);

  const tourAvailable =
    Boolean(showTour) &&
    loaded &&
    view === 'map' &&
    !presenting &&
    Boolean(options.enableAppBar) &&
    (capability.mode === 'edition-owner' || capability.mode === 'edition-editor') &&
    !capability.isMobile;

  // Where the app bar of a tablet has the tools of the map (see MapDock).
  const [topSlot, setTopSlot] = useState<HTMLElement | null>(null);

  const cursors = useRemoteCursors(collaboration);

  const locatePerson = (personId: string): void => {
    const position = cursors.whereIs(personId);
    if (!designer || !position || view !== 'map') {
      return;
    }
    const canvas = designer.getWorkSpace();
    const screen = canvas.getScreenManager();
    const centre = { x: screen.getContainerWidth() / 2, y: screen.getContainerHeight() / 2 };
    canvas.animateViewport(canvas.viewportAt(canvas.getZoom(), position, centre));
  };

  // Get the current theme mode from the theme context
  const mode = internalMode;

  // Memoize default widget builder to avoid recreating on every render
  const defaultWidgetBuilderRef = useRef<DefaultWidgetBuilder | undefined>(undefined);
  if (!defaultWidgetBuilderRef.current) {
    defaultWidgetBuilderRef.current = new DefaultWidgetBuilder();
  }

  // Memoize widget builder to avoid recreating on every render
  const widgetBulder = useMemo(
    () => designer?.getWidgetManager() ?? defaultWidgetBuilderRef.current!,
    [designer],
  );

  const loadMapPicture = useMapPictureLoader(widgetBulder, fetchLinkedMap, mode);

  // Memoize theme creation - this is expensive and should only run when mode changes
  const theme = useMemo(() => createEditorTheme(mode), [mode]);

  // Set initial theme variant from query parameter if provided
  React.useEffect(() => {
    if (options.initialThemeVariant) {
      themeVariantStorage.setThemeVariant(options.initialThemeVariant);
    }
  }, [options.initialThemeVariant, themeVariantStorage]);

  // Initialize and sync mindmap theme variant with editor theme
  // Only run once when designer becomes available, then update when mode changes
  React.useEffect(() => {
    if (designer) {
      designer.initializeThemeVariant(mode);
      designer.setThemeVariant(mode === 'dark' ? 'dark' : 'light');
    }
  }, [designer, mode]);

  // Listen for theme variant changes from storage and update designer directly
  // This ensures immediate updates when ThemeVariantStorage changes, bypassing the mode state
  React.useEffect(() => {
    if (!designer) return;

    const unsubscribe = themeVariantStorage.subscribe((variant) => {
      // Update the designer directly when storage changes
      // This is more direct than waiting for the mode state to update
      designer.setThemeVariant(variant);
    });

    return unsubscribe;
  }, [themeVariantStorage, designer]);

  // Memoize embed route check to avoid checking window.location on every render
  const isEmbedRoute = useMemo(
    () => typeof window !== 'undefined' && window.location.pathname.includes('/embed'),
    [],
  );

  // Mark embed DOM element when the map has finished loading
  React.useEffect(() => {
    if (!designer || !isEmbedRoute) {
      return undefined;
    }

    const handleLoadSuccess = () => {
      if (typeof document !== 'undefined') {
        document.body.setAttribute(EMBED_READY_ATTRIBUTE, 'true');
      }
    };

    designer.addEvent('loadSuccess', handleLoadSuccess);

    if (model?.isMapLoadded()) {
      handleLoadSuccess();
    }

    return () => {
      designer.removeEvent('loadSuccess', handleLoadSuccess);
      if (typeof document !== 'undefined') {
        document.body.removeAttribute(EMBED_READY_ATTRIBUTE);
      }
    };
  }, [designer, model, isEmbedRoute]);

  // Initialize locale ...
  const locale = options.locale;
  const intlLocale = useLocaleData(locale);

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <IntlProvider locale={intlLocale.locale} messages={intlLocale.messages}>
          <DraftsContext value={model}>
            <MapPictureContext value={loadMapPicture}>
              <WorkProvider designer={designer} collaboration={collaboration}>
                {options.enableAppBar && !presenting && (
                  <AppBar
                    model={model}
                    mapInfo={mapInfo}
                    capability={capability}
                    onAction={onAction}
                    touchToolsRef={setTopSlot}
                    accountConfig={accountConfiguration}
                    renderHelp={renderHelp}
                    participants={
                      collaboration && (
                        <Participants
                          collaboration={collaboration}
                          cursors={cursors}
                          onLocate={locatePerson}
                        />
                      )
                    }
                  />
                )}

                {!presenting && <WidgetPopover widgetManager={widgetBulder} designer={designer} />}

                {model && loaded && view === 'map' && !presenting && capability.isMobile && (
                  <MapDock
                    model={model}
                    capability={capability}
                    getDeepLink={getDeepLink}
                    onPresent={presentation.start}
                    onShowOutline={outlineAvailable ? () => setView('outline') : undefined}
                    topSlot={topSlot ?? undefined}
                    raised={!options.enableAppBar}
                  />
                )}

                {model && view === 'map' && !presenting && !capability.isMobile && (
                  <div className="no-print">
                    <EditorToolbar model={model} capability={capability} />
                    <VisualizationToolbar
                      model={model}
                      capability={capability}
                      getDeepLink={getDeepLink}
                      onPresent={presentation.start}
                    />
                  </div>
                )}

                {React.createElement('mindplot-component', {
                  ref: mindplotRef,
                  id: 'mindmap-comp',
                  mode: options.mode,
                  locale: locale,
                  zoom: options.zoom,
                })}

                {model && view === 'outline' && (
                  <>
                    <OutlineEditor model={model} showHelp={capability.mode === 'showcase'} />
                    {capability.isMobile ? (
                      <OutlineDock
                        model={model}
                        capability={capability}
                        onShowMap={() => setView('map')}
                      />
                    ) : (
                      <div className="no-print">
                        <EditorToolbar model={model} capability={capability} view="outline" />
                        <OutlineVisualizationToolbar model={model} capability={capability} />
                      </div>
                    )}
                  </>
                )}
                {collaboration && designer && loaded && view === 'map' && !presenting && (
                  <>
                    <ActivityLayer designer={designer} collaboration={collaboration} />
                    <CursorLayer
                      designer={designer}
                      collaboration={collaboration}
                      cursors={cursors}
                    />
                  </>
                )}
                {collaboration && loaded && !presenting && (
                  <RoomNotice collaboration={collaboration} />
                )}
                {outlineAvailable && !capability.isMobile && (
                  <ViewSwitch view={view} onChange={setView} />
                )}
                {presenting && <PresentationControls controls={presentation} />}
                {tourAvailable && designer && (
                  <EditorTour designer={designer} onEnd={(end) => onTourEnd?.(end)} />
                )}

                <Notifier id="headerNotifier" />

                {!options.enableAppBar && !presenting && (
                  <CreatorInfoPane mapInfo={mapInfo} showInfo={!options.hideCreatorInfo} />
                )}

                <WarningDialog capability={capability} />

                {!model?.isMapLoadded() && <EditorLoadingSkeleton />}
              </WorkProvider>
            </MapPictureContext>
          </DraftsContext>
        </IntlProvider>
      </ThemeProvider>
    </StyledEngineProvider>
  );
};

const Editor = (props: EditorProps): ReactElement => {
  return (
    <EditorThemeProvider themeVariantStorage={props.themeVariantStorage}>
      <MapLinksContext value={props.mapLinks}>
        <EditorContent {...props} />
      </MapLinksContext>
    </EditorThemeProvider>
  );
};
export default Editor;
