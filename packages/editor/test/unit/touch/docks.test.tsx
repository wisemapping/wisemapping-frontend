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
import type { ReactElement } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import Capability from '../../../src/classes/action/capability';
import type Editor from '../../../src/classes/model/editor';
import MapDock from '../../../src/components/touch/map-dock';
import OutlineDock from '../../../src/components/touch/outline-dock';
import { trackEditorInteraction, trackRelationshipAction } from '../../../src/utils/analytics';
import { Providers } from '../cov-core/helpers';

jest.mock('@wisemapping/mindplot', () => ({
  isTouchDevice: () => true,
  isMacPlatform: () => false,
  DesignerKeyboard: { isDisabled: () => false, pause: jest.fn(), resume: jest.fn() },
  $notify: jest.fn(),
  StrokeStyle: { SOLID: 'solid', DASHED: 'dashed', DOTTED: 'dotted' },
  LineType: {},
}));

jest.mock('../../../src/utils/analytics', () => ({
  trackEditorPanelAction: jest.fn(),
  trackRelationshipAction: jest.fn(),
  trackEditorInteraction: jest.fn(),
}));

// The panels have their own tests: here, only that one opens in a sheet and can close it.
jest.mock('../../../src/components/action-widget/pane/boundary-editor', () => ({
  __esModule: true,
  default: ({ closeModal }: { closeModal: () => void }) => (
    <button onClick={closeModal}>close boundary</button>
  ),
}));
jest.mock('../../../src/components/action-widget/pane/topic-style-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/sticky-note-style-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/relationship-style-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/topic-font-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/topic-link-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/rich-text-note-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/topic-icon-editor', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/topic-image-picker', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../../src/components/action-widget/pane/canvas-style-editor', () => ({
  __esModule: true,
  default: () => null,
}));

type Listener = (event?: unknown) => void;
type Selected = { topics?: number; relationships?: number; stickyNotes?: number };

/** An editor with a map, and with what is selected in it. */
const createModel = (selected: Selected = {}, { loaded = true } = {}) => {
  const listeners: Record<string, Set<Listener>> = {};
  const state = { topics: 0, relationships: 0, stickyNotes: 0, ...selected };
  const topic = {
    getId: () => 5,
    getPosition: () => ({ x: 0, y: 100 }),
    getSize: () => ({ width: 80, height: 40 }),
  };
  const note = { getBox: () => ({ x: 10, y: 200, width: 50, height: 60 }) };
  const designerModel = {
    getTopics: () => [],
    selectedTopic: () => (state.topics ? topic : undefined),
    filterSelectedTopics: () => Array.from({ length: state.topics }, () => topic),
    filterSelectedRelationships: () => Array.from({ length: state.relationships }, () => ({})),
    filterSelectedStickyNotes: () => Array.from({ length: state.stickyNotes }, () => note),
    countSelectedTopics: () => state.topics,
    countSelectedRelationships: () => state.relationships,
    countSelectedStickyNotes: () => state.stickyNotes,
  };
  const canvas = {
    getZoom: () => 1,
    getScreenManager: () => ({ addEvent: jest.fn(), removeEvent: jest.fn() }),
    worldToClient: (x: number, y: number) => ({ x, y }),
    panBy: jest.fn(),
  };
  const mindmap = { getMaxDepth: () => 3, getCanvasStyle: () => undefined };
  const textEditor = { insertNewLine: jest.fn() };
  const designer = {
    getModel: () => designerModel,
    getWorkSpace: () => canvas,
    getTextEditor: () => textEditor,
    getThemeVariant: () => 'light',
    getMindmap: () => mindmap,
    findMindmap: () => mindmap,
    countCompletedTopics: () => 0,
    isCompletedHidden: () => false,
    addEvent: (type: string, listener: Listener) => {
      (listeners[type] ??= new Set()).add(listener);
    },
    removeEvent: (type: string, listener: Listener) => {
      listeners[type]?.delete(listener);
    },
    addStickyNote: jest.fn(),
    commitTextEdit: jest.fn(),
    startRelationship: jest.fn(),
    cancelRelationship: jest.fn(),
    setMultiSelecting: jest.fn(),
    createChildForSelectedNode: jest.fn(),
    createSiblingForSelectedNode: jest.fn(),
    editSelectedTopic: jest.fn(),
    deleteSelectedEntities: jest.fn(),
    copyToClipboard: jest.fn(() => Promise.resolve()),
    pasteClipboard: jest.fn(() => Promise.resolve()),
    pasteClipboardAsChild: jest.fn(() => Promise.resolve()),
  };
  const model = {
    isMapLoadded: () => loaded,
    getDesigner: () => designer,
    getDesignerModel: () => designerModel,
  } as unknown as Editor;
  const fire = (type: string, event?: unknown) =>
    act(() => listeners[type]?.forEach((listener) => listener(event)));
  const listening = () =>
    Object.values(listeners).reduce((total, listenersOf) => total + listenersOf.size, 0);
  return { model, designer, canvas, textEditor, state, fire, listening };
};

const screenIs = (tablet: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: tablet,
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
};

const show = (ui: ReactElement) => render(<Providers>{ui}</Providers>);
const editing = new Capability('edition-owner');
const bar = (name: string) => screen.getByTestId(`touch-${name}-bar`);
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => screenIs(false));
afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe('The bar of the map on a phone', () => {
  it('has the tools of the map when nothing is selected', () => {
    const { model, designer } = createModel();
    const onShowOutline = jest.fn();
    show(<MapDock model={model} capability={editing} onShowOutline={onShowOutline} />);

    expect(bar('map')).toHaveAccessibleName('Map');
    fireEvent.click(screen.getByTestId('touch-outline'));
    expect(onShowOutline).toHaveBeenCalledTimes(1);
    tap(/^Add Sticky Note/i);
    expect(designer.addStickyNote).toHaveBeenCalledTimes(1);
  });

  it('has no button for an outline that can not be shown', () => {
    show(<MapDock model={createModel().model} capability={editing} raised />);
    expect(screen.queryByTestId('touch-outline')).not.toBeInTheDocument();
  });

  it.each([
    ['is only viewed', new Capability('viewonly-public'), true],
    ['is still loading', editing, false],
  ])('has no tools to edit a map that %s', (_name, capability, loaded) => {
    const { model } = createModel({ topics: 1 }, { loaded });
    show(<MapDock model={model} capability={capability} />);
    expect(bar('map')).toBeInTheDocument();
    expect(screen.queryByTestId('touch-delete')).not.toBeInTheDocument();
  });

  it('keeps on a tablet the tools used the most in the app bar', () => {
    screenIs(true);
    const slot = document.body.appendChild(document.createElement('div'));
    const { model } = createModel();
    show(<MapDock model={model} capability={editing} onShowOutline={jest.fn()} topSlot={slot} />);

    expect(within(slot).getByTestId('touch-outline')).toBeInTheDocument();
    expect(within(bar('map')).queryByTestId('touch-outline')).not.toBeInTheDocument();
    slot.remove();
  });
});

describe('The bar of a topic', () => {
  it.each([
    ['touch-add-child', 'add_child', ['createChildForSelectedNode', 'editSelectedTopic']],
    ['touch-add-sibling', 'add_sibling', ['createSiblingForSelectedNode', 'editSelectedTopic']],
    ['touch-edit', 'edit_text', ['editSelectedTopic']],
    ['touch-delete', 'delete', ['deleteSelectedEntities']],
    ['touch-copy', 'copy', ['copyToClipboard']],
  ] as const)('does what %s says', (button, tracked, called) => {
    const { model, designer } = createModel({ topics: 1 });
    show(<MapDock model={model} capability={editing} />);

    fireEvent.click(screen.getByTestId(button));

    called.forEach((method) => expect(designer[method]).toHaveBeenCalledTimes(1));
    expect(trackEditorInteraction).toHaveBeenCalledWith(`touch_${tracked}`);
  });

  it('pastes in the topic selected, or in the map once there is none', () => {
    const { model, designer, state } = createModel({ topics: 1 });
    show(<MapDock model={model} capability={editing} />);

    fireEvent.click(screen.getByTestId('touch-paste'));
    expect(designer.pasteClipboardAsChild).toHaveBeenCalledWith(5);
    expect(designer.pasteClipboard).not.toHaveBeenCalled();

    state.topics = 0;
    fireEvent.click(screen.getByTestId('touch-paste'));
    expect(designer.pasteClipboard).toHaveBeenCalledTimes(1);
  });

  it('starts a relationship, and then only offers to cancel it', () => {
    const { model, designer, fire } = createModel({ topics: 1 });
    show(<MapDock model={model} capability={editing} />);

    tap(/Relationship/);
    expect(designer.startRelationship).toHaveBeenCalledTimes(1);
    expect(trackRelationshipAction).toHaveBeenCalledWith('show_relationship_pivot');

    fire('relationshipPivot', { active: true });
    expect(within(bar('relating')).getByRole('status')).toHaveTextContent(
      'Tap the topic to connect it to',
    );
    tap('Cancel');
    expect(designer.cancelRelationship).toHaveBeenCalledTimes(1);

    fire('relationshipPivot', { active: false });
    expect(bar('topic')).toBeInTheDocument();
  });

  it('selects several, and counts them', () => {
    const { model, designer, state, fire } = createModel({ topics: 1 });
    show(<MapDock model={model} capability={editing} />);

    fireEvent.click(screen.getByTestId('touch-select-several'));
    expect(designer.setMultiSelecting).toHaveBeenCalledWith(true);

    state.topics = 0;
    fire('onblur');
    fire('multiSelect', { active: true });
    expect(within(bar('several')).getByRole('status')).toHaveTextContent('Tap the topics');
    expect(screen.queryByTestId('touch-delete')).not.toBeInTheDocument();

    state.topics = 2;
    state.stickyNotes = 1;
    fire('onfocus');
    expect(within(bar('several')).getByRole('status')).toHaveTextContent('3 selected');
    expect(screen.getByTestId('touch-delete')).toBeInTheDocument();
    tap('Done');
    expect(designer.setMultiSelecting).toHaveBeenLastCalledWith(false);
  });
});

describe('The bar while a text is typed', () => {
  it.each([
    ['a topic', { topics: 1 }, { typing: 5 }, 'Topic'],
    ['a sticky note', { stickyNotes: 1 }, { stickyNoteId: 1 }, 'Sticky note'],
  ])('ends the text of %s, and adds a line to it, without losing the focus', (...args) => {
    const [, selected, event, label] = args;
    const { model, designer, textEditor, fire } = createModel(selected);
    show(<MapDock model={model} capability={editing} />);

    fire('textEdit', event);
    // Said again, as the text changes: nothing moves.
    fire('textEdit', event);
    expect(bar('typing')).toHaveAccessibleName(label);

    // A press that takes the focus would close the keyboard.
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'New line' }))).toBe(false);
    tap('New line');
    expect(textEditor.insertNewLine).toHaveBeenCalledTimes(1);
    tap('Done');
    expect(designer.commitTextEdit).toHaveBeenCalledTimes(1);

    fire('textEdit', {});
    expect(screen.queryByTestId('touch-typing-bar')).not.toBeInTheDocument();
  });
});

describe('The bar of a relationship and of a sticky note', () => {
  it.each([
    ['relationship', { relationships: 1 }],
    ['sticky-note', { stickyNotes: 1 }],
  ])('deletes the %s', (name, selected) => {
    const { model, designer } = createModel(selected);
    show(<MapDock model={model} capability={editing} />);
    fireEvent.click(within(bar(name)).getByTestId('touch-delete'));
    expect(designer.deleteSelectedEntities).toHaveBeenCalledTimes(1);
  });

  it('no longer listens to the map once it is gone', () => {
    const { model, listening } = createModel();
    const { unmount } = show(<MapDock model={model} capability={editing} />);
    expect(listening()).toBeGreaterThan(0);
    unmount();
    expect(listening()).toBe(0);
  });
});

describe('A panel opened from the bar', () => {
  /** Where the sheet stops, once it is up. */
  const sheetTopAt = (top: number) =>
    jest
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ top, left: 0, width: 300, height: 300 } as DOMRect);

  // A topic goes from 80 to 120, and a sticky note from 200 to 260. The sheet leaves 24 px.
  it.each([
    ['a topic under it', { topics: 1 }, 'Boundary', 100, 44],
    ['a topic just over it', { topics: 1 }, 'Boundary', 140, 4],
    ['a sticky note under it', { stickyNotes: 1 }, /Sticky Note/i, 250, 34],
  ])('moves the map up for %s', async (_name, selected, button, top, moved) => {
    const { model, canvas } = createModel(selected);
    show(<MapDock model={model} capability={editing} />);
    sheetTopAt(top);
    tap(button);
    await waitFor(() => expect(canvas.panBy).toHaveBeenCalledWith(0, moved));
  });

  it.each([
    ['the topic is over it', { topics: 1 }, 'Boundary'],
    ['nothing is selected', {}, /Background/],
  ])('leaves the map where it is when %s', async (_name, selected, button) => {
    const { model, canvas } = createModel(selected);
    show(<MapDock model={model} capability={editing} />);
    const measured = sheetTopAt(400);
    tap(button);
    await screen.findByTestId('bottom-sheet');
    await waitFor(() =>
      expect(
        measured.mock.contexts.some((element) =>
          (element as unknown as HTMLElement).classList.contains('MuiDrawer-paper'),
        ),
      ).toBe(true),
    );
    // Longer than it takes to open.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(canvas.panBy).not.toHaveBeenCalled();
  });

  it('is closed by the panel, and by Escape', async () => {
    const { model } = createModel({ topics: 1 });
    show(<MapDock model={model} capability={editing} />);
    const gone = () =>
      waitFor(() => expect(screen.queryByTestId('bottom-sheet')).not.toBeInTheDocument());

    tap('Boundary');
    fireEvent.click(await screen.findByText('close boundary'));
    await gone();

    tap('Boundary');
    fireEvent.keyDown(await screen.findByTestId('bottom-sheet'), { key: 'Escape' });
    await gone();
  });
});

describe('The bar of the outline', () => {
  /** A row of the outline, as its text field is found. */
  const row = (id: number, text: string) => {
    const element = document.body.appendChild(document.createElement('div'));
    element.setAttribute('data-topic-id', String(id));
    const field = element.appendChild(document.createElement('textarea'));
    field.value = text;
    const pressed = jest.fn();
    field.addEventListener('keydown', ({ key, shiftKey, altKey }) =>
      pressed({ key, shiftKey, altKey }),
    );
    return { element, field, pressed };
  };
  const rows: HTMLElement[] = [];
  const addRow = (id: number, text: string) => {
    const added = row(id, text);
    rows.push(added.element);
    return added;
  };
  afterEach(() => rows.splice(0).forEach((element) => element.remove()));

  const showOutline = (model: Editor, capability = editing) => {
    const onShowMap = jest.fn();
    show(<OutlineDock model={model} capability={capability} onShowMap={onShowMap} />);
    return onShowMap;
  };

  it.each([
    ['Move a level up', { key: 'Tab', shiftKey: true, altKey: false }],
    ['Move a level down', { key: 'Tab', shiftKey: false, altKey: false }],
    ['Move up', { key: 'ArrowUp', shiftKey: true, altKey: true }],
    ['Move down', { key: 'ArrowDown', shiftKey: true, altKey: true }],
  ])('%s presses its key in the row of the topic selected', (name, keys) => {
    const { field, pressed } = addRow(5, 'Mine');
    showOutline(createModel({ topics: 1 }).model);
    tap(name);
    expect(pressed).toHaveBeenCalledWith(keys);
    expect(field).toHaveFocus();
  });

  it('prefers the row being typed to that of the topic selected', () => {
    const selected = addRow(5, 'Selected');
    const typed = addRow(8, 'Typed');
    typed.field.focus();
    showOutline(createModel({ topics: 1 }).model);
    tap('Move down');
    expect(typed.pressed).toHaveBeenCalledTimes(1);
    expect(selected.pressed).not.toHaveBeenCalled();
  });

  it('adds a topic after the text, wherever the cursor is', () => {
    const { field, pressed } = addRow(5, 'Mine');
    field.setSelectionRange(0, 0);
    showOutline(createModel({ topics: 1 }).model);
    tap('Add topic');
    expect(field.selectionStart).toBe(4);
    expect(pressed).toHaveBeenCalledWith({ key: 'Enter', shiftKey: false, altKey: false });
  });

  it('does nothing without a row', () => {
    showOutline(createModel().model);
    expect(screen.getByRole('button', { name: 'Move up' })).toBeDisabled();
    expect(() => tap('Add topic')).not.toThrow();
  });

  it('goes back to the map, and keeps the keyboard open', () => {
    const onShowMap = showOutline(createModel({ topics: 1 }).model);
    expect(fireEvent.mouseDown(bar('outline'))).toBe(false);
    fireEvent.click(screen.getByTestId('touch-map'));
    expect(onShowMap).toHaveBeenCalledTimes(1);
  });

  it('only goes back to the map when the map is only viewed', () => {
    showOutline(createModel({ topics: 1 }).model, new Capability('viewonly-public'));
    expect(screen.getAllByRole('button')).toEqual([screen.getByTestId('touch-map')]);
  });
});
