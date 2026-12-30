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

/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useIntl } from 'react-intl';
import Editor from '../../../src/components';
import I18nMsg from '../../../src/classes/i18n-msg';
import Capability from '../../../src/classes/action/capability';
import type Model from '../../../src/classes/model/editor';
import type MapInfo from '../../../src/classes/model/map-info';
import type { EditorConfiguration, EditorOptions } from '../../../src/hooks/useEditor';
import { useDeepLinkFocus } from '../../../src/hooks/useDeepLinkFocus';
import { useCanvasViewportInsets } from '../../../src/hooks/useCanvasViewportInsets';
import type { Collaboration, ParticipantCursor } from '../../../src/types/Collaboration';
import { collaborationOf } from '../collaboration/fixtures';
import { createThemeStorage } from './helpers';

jest.mock('@wisemapping/mindplot', () => ({
  isTouchDevice: () => false,
  WidgetBuilder: class {
    addHander = jest.fn();
  },
  isMacPlatform: () => false,
}));

// The chrome children are covered by their own tests; here they only report
// what the Editor hands them.
jest.mock('../../../src/components/app-bar', () => ({
  __esModule: true,
  default: ({
    onAction,
    participants,
  }: {
    onAction: (a: string) => void;
    participants?: React.ReactElement;
  }) => (
    <>
      <button onClick={() => onAction('share')}>app bar</button>
      {participants}
    </>
  ),
}));
jest.mock('../../../src/components/editor-toolbar', () => ({
  __esModule: true,
  default: ({ view = 'map' }: { view?: string }) => (
    <div>{view === 'outline' ? 'outline toolbar' : 'editor toolbar'}</div>
  ),
}));
jest.mock('../../../src/components/visualization-toolbar', () => ({
  __esModule: true,
  default: function VisualizationToolbar({
    getDeepLink,
  }: {
    getDeepLink?: (id: number) => string;
  }) {
    const intl = useIntl();
    return (
      <div>
        <span>
          {intl.formatMessage({
            id: 'visualization-toolbar.tooltip-zoom-in',
            defaultMessage: 'Zoom In',
          })}
        </span>
        <span>{getDeepLink ? `link ${getDeepLink(3)}` : 'no deep link'}</span>
      </div>
    );
  },
}));
jest.mock('../../../src/components/visualization-toolbar/outline-toolbar', () => ({
  __esModule: true,
  default: () => <div>outline keyboard help</div>,
}));
jest.mock('../../../src/components/outline-editor', () => ({
  __esModule: true,
  default: ({ showHelp }: { showHelp?: boolean }) => (
    <div>{showHelp ? 'outline of the map, with its guide' : 'outline of the map'}</div>
  ),
}));
jest.mock('../../../src/components/touch/map-dock', () => ({
  __esModule: true,
  default: ({ onShowOutline }: { onShowOutline?: () => void }) => (
    <button onClick={onShowOutline}>touch bar of the map</button>
  ),
}));
jest.mock('../../../src/components/touch/outline-dock', () => ({
  __esModule: true,
  default: () => <div>touch bar of the outline</div>,
}));
jest.mock('../../../src/components/editor-tour', () => ({
  __esModule: true,
  default: ({ onEnd }: { onEnd: (end: string) => void }) => (
    <button onClick={() => onEnd('completed')}>editor tour</button>
  ),
}));
jest.mock('../../../src/hooks/useDeepLinkFocus', () => ({ useDeepLinkFocus: jest.fn() }));
jest.mock('../../../src/hooks/useCanvasViewportInsets', () => ({
  useCanvasViewportInsets: jest.fn(),
}));

type Listener = () => void;

const createModel = (loaded = true) => {
  const listeners: Record<string, Listener[]> = {};
  const widgetManager = { addHander: jest.fn() };
  const designer = {
    initializeThemeVariant: jest.fn(),
    setThemeVariant: jest.fn(),
    isReadOnly: () => false,
    getWidgetManager: () => widgetManager,
    addEvent: jest.fn((type: string, l: Listener) => {
      listeners[type] = [...(listeners[type] ?? []), l];
    }),
    removeEvent: jest.fn((type: string, l: Listener) => {
      listeners[type] = (listeners[type] ?? []).filter((x) => x !== l);
    }),
  };
  const model = {
    isMapLoadded: () => loaded,
    getDesigner: () => designer,
  } as unknown as Model;
  return { model, designer, widgetManager, listeners };
};

const mapInfo = (overrides: Partial<Record<keyof MapInfo, unknown>> = {}): MapInfo =>
  ({
    getTitle: () => 'Solar System',
    getCreatorFullName: () => 'Ada',
    ...overrides,
  }) as unknown as MapInfo;

const configOf = (
  model: Model | undefined,
  options: Partial<EditorOptions> = {},
  info: MapInfo = mapInfo(),
): EditorConfiguration => ({
  model,
  mindplotRef: { current: null },
  mapInfo: info,
  capability: new Capability(options.mode ?? 'edition-owner'),
  options: {
    mode: 'edition-owner',
    locale: 'en',
    enableKeyboardEvents: true,
    enableAppBar: true,
    ...options,
  },
});

const renderEditor = (
  config: EditorConfiguration,
  extra: {
    storage?: ReturnType<typeof createThemeStorage>;
    getDeepLink?: (id: number) => string;
    onAction?: jest.Mock;
    showTour?: boolean;
    onTourEnd?: jest.Mock;
    collaboration?: Collaboration;
  } = {},
) => {
  const storage = extra.storage ?? createThemeStorage();
  const onAction = extra.onAction ?? jest.fn();
  const view = render(
    <Editor
      config={config}
      onAction={onAction}
      themeVariantStorage={storage}
      getDeepLink={extra.getDeepLink}
      showTour={extra.showTour}
      onTourEnd={extra.onTourEnd}
      collaboration={extra.collaboration}
    />,
  );
  return { ...view, storage, onAction };
};

afterEach(() => {
  jest.clearAllMocks();
  window.history.pushState({}, '', '/');
});

describe('Editor, with other people on the map', () => {
  const createCanvas = () => {
    const animateViewport = jest.fn();
    const canvas = {
      worldToClient: (x: number, y: number) => ({ x, y }),
      clientToWorld: (x: number, y: number) => ({ x, y }),
      getZoom: () => 1,
      viewportAt: (zoom: number, position: unknown, centre: unknown) => ({
        zoom,
        position,
        centre,
      }),
      animateViewport,
      getScreenManager: () => ({
        addEvent: jest.fn(),
        removeEvent: jest.fn(),
        getContainerWidth: () => 800,
        getContainerHeight: () => 600,
      }),
    };
    return { canvas, animateViewport };
  };

  const show = (more: Partial<Collaboration> = {}, options: Partial<EditorOptions> = {}) => {
    const { model, designer } = createModel();
    const { canvas, animateViewport } = createCanvas();
    Object.assign(designer, {
      getWorkSpace: () => canvas,
      getContainer: () => document.createElement('div'),
      getModel: () => ({ filterSelectedTopics: () => [] }),
      showTypings: jest.fn(),
      setLocks: jest.fn(),
    });
    let moveCursor: (cursor: ParticipantCursor) => void = () => undefined;
    const collaboration = collaborationOf({
      subscribeCursors: (listener) => {
        moveCursor = listener;
        return () => undefined;
      },
      ...more,
    });
    const view = renderEditor(configOf(model, options), { collaboration });
    return {
      ...view,
      animateViewport,
      moveCursor: (c: ParticipantCursor) => moveCursor(c),
    };
  };

  it('shows them, their cursors and who edits, and goes to one on a click', () => {
    const { moveCursor, animateViewport } = show();
    expect(screen.getByTestId('collaboration-notice')).toHaveTextContent('Ana Diaz is editing');
    const ana = screen.getByRole('button', { name: 'Ana Diaz, Editing' });

    // Their pointer is not on the map: there is nowhere to go.
    fireEvent.click(ana);
    expect(animateViewport).not.toHaveBeenCalled();

    act(() => moveCursor({ cursorId: '1', personId: 'ana', position: { x: 5, y: 6 } }));
    expect(screen.getByTestId('collaboration-cursor')).toBeInTheDocument();
    fireEvent.click(ana);
    expect(animateViewport).toHaveBeenCalledWith({
      zoom: 1,
      position: { x: 5, y: 6 },
      centre: { x: 400, y: 300 },
    });
  });

  it('has no cursors over the outline', () => {
    window.history.pushState({}, '', '/?view=outline');
    const { moveCursor } = show();
    act(() => moveCursor({ cursorId: '1', personId: 'ana', position: { x: 5, y: 6 } }));
    expect(screen.getByText('outline of the map')).toBeInTheDocument();
    expect(screen.queryByTestId('collaboration-cursor')).not.toBeInTheDocument();
  });
});

describe('Editor', () => {
  it('shows the app bar, the toolbars and the canvas for a loaded map', () => {
    const { model } = createModel();
    const { container, onAction } = renderEditor(configOf(model, { zoom: 1.5 }), {
      getDeepLink: (id) => `https://example.com/node/${id}`,
    });

    fireEvent.click(screen.getByRole('button', { name: 'app bar' }));
    expect(onAction).toHaveBeenCalledWith('share');
    expect(screen.getByText('editor toolbar')).toBeInTheDocument();
    // The link to a topic is copied from the bottom toolbar: it changes nothing in the map.
    expect(screen.getByText('Zoom In')).toBeInTheDocument();
    expect(screen.getByText('link https://example.com/node/3')).toBeInTheDocument();

    const canvas = container.ownerDocument.querySelector('mindplot-component')!;
    expect(canvas).toHaveAttribute('id', 'mindmap-comp');
    expect(canvas).toHaveAttribute('mode', 'edition-owner');
    expect(canvas).toHaveAttribute('locale', 'en');
    expect(canvas).toHaveAttribute('zoom', '1.5');
    expect(document.querySelector('.MuiSkeleton-root')).not.toBeInTheDocument();
  });

  it('shows a loading skeleton and no toolbars until there is an editor', () => {
    renderEditor(configOf(undefined));

    expect(document.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
    expect(screen.queryByText(/editor toolbar/)).not.toBeInTheDocument();
    expect(screen.queryByText('Zoom In')).not.toBeInTheDocument();
  });

  it('keeps the skeleton while the map is still loading', () => {
    const { model } = createModel(false);
    renderEditor(configOf(model));
    expect(document.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
  });

  it('shows the creator pane instead of the app bar when the app bar is off', () => {
    const { model } = createModel();
    const { container } = renderEditor(configOf(model, { enableAppBar: false }));

    expect(screen.queryByRole('button', { name: 'app bar' })).not.toBeInTheDocument();
    expect(container).toHaveTextContent('Description: Solar System');
  });

  it('hides the creator details when asked to', () => {
    const { model } = createModel();
    const { container } = renderEditor(
      configOf(model, { enableAppBar: false, hideCreatorInfo: true }),
    );
    expect(container).not.toHaveTextContent('Solar System');
  });

  it('renders the chrome in the requested language once its messages load', async () => {
    const { model } = createModel();
    renderEditor(configOf(model, { locale: 'es' }));
    expect(await screen.findByText('Acercar')).toBeInTheDocument();
  });

  it('renders a preloaded language from the first paint', async () => {
    await I18nMsg.load('es');
    const { model } = createModel();
    renderEditor(configOf(model, { locale: 'es' }));
    expect(screen.getByText('Acercar')).toBeInTheDocument();
  });

  it('starts the designer in the stored theme variant and follows later changes', () => {
    const { model, designer } = createModel();
    const storage = createThemeStorage('dark');
    renderEditor(configOf(model), { storage });

    expect(designer.initializeThemeVariant).toHaveBeenCalledWith('dark');
    expect(designer.setThemeVariant).toHaveBeenCalledWith('dark');

    storage.emit('light');

    expect(designer.setThemeVariant).toHaveBeenLastCalledWith('light');
  });

  it('applies the theme variant requested by the host', () => {
    const { model } = createModel();
    const storage = createThemeStorage('light');
    renderEditor(configOf(model, { initialThemeVariant: 'dark' }), { storage });
    expect(storage.setThemeVariant).toHaveBeenCalledWith('dark');
  });

  it('hands the designer widget manager to the popover, and the designer to the hooks', () => {
    const { model, designer, widgetManager } = createModel();
    const search = new URLSearchParams('node=4');
    render(
      <Editor
        config={configOf(model)}
        onAction={jest.fn()}
        themeVariantStorage={createThemeStorage()}
        initialSearchParams={search}
      />,
    );

    expect(widgetManager.addHander).toHaveBeenCalled();
    expect(useDeepLinkFocus).toHaveBeenCalledWith(model, search);
    expect(useCanvasViewportInsets).toHaveBeenCalledWith(designer);
  });

  it("offers the outline of a loaded map, with its own toolbar in place of the map's", () => {
    const { model } = createModel();
    renderEditor(configOf(model));
    expect(screen.queryByText('outline of the map')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Outline' }));
    expect(screen.getByText('outline of the map')).toBeInTheDocument();
    expect(screen.getByText('outline toolbar')).toBeInTheDocument();
    expect(screen.getByText('outline keyboard help')).toBeInTheDocument();
    expect(screen.queryByText('editor toolbar')).toBeNull();
    expect(screen.queryByText('Zoom In')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Mind Map' }));
    expect(screen.queryByText('outline of the map')).toBeNull();
    expect(screen.queryByText('outline toolbar')).toBeNull();
    expect(screen.getByText('editor toolbar')).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });

  it('opens on the outline with ?view=outline', () => {
    const { model } = createModel();
    render(
      <Editor
        config={configOf(model)}
        onAction={jest.fn()}
        themeVariantStorage={createThemeStorage()}
        initialSearchParams={new URLSearchParams('view=outline')}
      />,
    );
    expect(screen.getByText('outline of the map')).toBeInTheDocument();
  });

  it.each([
    ['while the map loads', false, {}],
    ['without the app bar', true, { enableAppBar: false }],
  ])('offers no outline %s', (_name, loaded, options) => {
    const { model } = createModel(loaded);
    renderEditor(configOf(model, options));
    expect(screen.queryByRole('button', { name: 'Outline' })).toBeNull();
  });

  it('offers the outline in the showcase (the try page), opening with its guide', () => {
    const { model } = createModel();
    renderEditor(configOf(model, { mode: 'showcase' }));
    fireEvent.click(screen.getByRole('button', { name: 'Outline' }));
    expect(screen.getByText('outline of the map, with its guide')).toBeInTheDocument();
  });

  it('does not touch the body outside an embed', () => {
    const { model, designer } = createModel();
    renderEditor(configOf(model));
    expect(designer.addEvent).not.toHaveBeenCalledWith('loadSuccess', expect.anything());
    expect(document.body).not.toHaveAttribute('data-wisemapping-embed-loaded');
  });

  it('marks an embedded page once its map has loaded, and clears the mark on unmount', () => {
    window.history.pushState({}, '', '/c/maps/1/embed');
    const { model, listeners } = createModel(true);
    const { unmount } = renderEditor(configOf(model, { mode: 'viewonly-public' }));

    expect(document.body).toHaveAttribute('data-wisemapping-embed-loaded', 'true');
    expect(listeners['loadSuccess']).toHaveLength(1);

    unmount();

    expect(document.body).not.toHaveAttribute('data-wisemapping-embed-loaded');
    expect(listeners['loadSuccess']).toHaveLength(0);
  });

  it('marks an embedded page when the designer reports the load', () => {
    window.history.pushState({}, '', '/c/maps/1/embed');
    const { model, listeners } = createModel(false);
    const { unmount } = renderEditor(configOf(model, { mode: 'viewonly-public' }));
    expect(document.body).not.toHaveAttribute('data-wisemapping-embed-loaded');

    act(() => listeners['loadSuccess']?.forEach((l) => l()));

    expect(document.body).toHaveAttribute('data-wisemapping-embed-loaded', 'true');
    unmount();
  });
});

describe('Editor tour', () => {
  it('walks the owner of a loaded map through the editor, and reports its end', () => {
    const { model } = createModel();
    const onTourEnd = jest.fn();
    renderEditor(configOf(model), { showTour: true, onTourEnd });

    fireEvent.click(screen.getByRole('button', { name: 'editor tour' }));

    expect(onTourEnd).toHaveBeenCalledWith('completed');
  });

  it('shows it to an editor of the map too, and copes with a host that does not listen', () => {
    const { model } = createModel();
    renderEditor(configOf(model, { mode: 'edition-editor' }), { showTour: true });

    fireEvent.click(screen.getByRole('button', { name: 'editor tour' }));

    expect(screen.getByRole('button', { name: 'editor tour' })).toBeInTheDocument();
  });

  it('is not shown unless the host asks for it', () => {
    const { model } = createModel();
    renderEditor(configOf(model));

    expect(screen.queryByRole('button', { name: 'editor tour' })).not.toBeInTheDocument();
  });

  it.each([
    ['the map is still loading', createModel(false).model, {}],
    ['the app bar is off (an embedded map)', createModel().model, { enableAppBar: false }],
    ['the map is only viewed', createModel().model, { mode: 'viewonly-private' as const }],
    ['the map is the showcase', createModel().model, { mode: 'showcase' as const }],
  ])('is not shown when %s', (_case, model, options) => {
    renderEditor(configOf(model, options), { showTour: true });

    expect(screen.queryByRole('button', { name: 'editor tour' })).not.toBeInTheDocument();
  });

  it('is not shown on a phone', () => {
    const { model } = createModel();
    const config = configOf(model);
    Object.defineProperty(config.capability, 'isMobile', { value: true });
    renderEditor(config, { showTour: true });

    expect(screen.queryByRole('button', { name: 'editor tour' })).not.toBeInTheDocument();
  });

  it('is not shown on the outline', () => {
    window.history.pushState({}, '', '/?view=outline');
    const { model } = createModel();
    renderEditor(configOf(model), { showTour: true });

    expect(screen.getByText('outline of the map')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'editor tour' })).not.toBeInTheDocument();
  });
});

describe('Editor on a phone or a tablet', () => {
  it('has the touch bar of the view instead of the desktop toolbars', () => {
    const { model } = createModel();
    const config = configOf(model);
    Object.defineProperty(config.capability, 'isMobile', { value: true });
    renderEditor(config);

    expect(screen.queryByText('editor toolbar')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'touch bar of the map' }));

    expect(screen.getByText('outline of the map')).toBeInTheDocument();
    expect(screen.getByText('touch bar of the outline')).toBeInTheDocument();
    expect(screen.queryByText('touch bar of the map')).not.toBeInTheDocument();
  });

  it('has only the toolbars of the mouse on a desktop', () => {
    renderEditor(configOf(createModel().model));

    expect(screen.getByText('editor toolbar')).toBeInTheDocument();
    expect(screen.queryByText('touch bar of the map')).not.toBeInTheDocument();
  });
});
