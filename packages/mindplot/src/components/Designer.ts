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
import { $assert } from './util/assert';
import getCollapsedAncestorIds from './util/topicVisibility';
import type { TopicMove } from './util/topicReorder';
import resolveTopicMove from './util/topicReorder';
import isSelectionEmpty from './util/selectionState';
import { stickyNoteSize } from './stickyNoteLook';
import { placeForStickyNote } from './stickyNotePlace';
import Messages, { $msg } from './Messages';

import EventDispispatcher from './EventDispatcher';
import StandaloneActionDispatcher from './StandaloneActionDispatcher';

import CommandContext from './CommandContext';
import type { BoundaryChange } from './ActionDispatcher';
import ActionDispatcher from './ActionDispatcher';

import DesignerModel from './DesignerModel';
import DesignerKeyboard from './DesignerKeyboard';

import ScreenManager from './ScreenManager';
import Canvas from './Canvas';
import type { ViewportType } from './Canvas';
import Presentation from './presentation/Presentation';
import type { PresentationOptions } from './presentation/Presentation';

import Boundaries from './Boundaries';
import DragConnector from './DragConnector';
import DragManager from './DragManager';
import RelationshipPivot from './RelationshipPivot';
import RemoteChanges from './RemoteChanges';
import Relationship from './Relationship';
import StickyNote from './StickyNote';
import StickyNoteDrag from './StickyNoteDrag';
import TopicWidthDrag, { type TopicEdge } from './TopicWidthDrag';
import { boxOf, type Box } from './EditedText';
import StickyNoteModel from './model/StickyNoteModel';

import TopicEventDispatcher from './TopicEventDispatcher';
import type MultitTextEditor from './MultilineTextEditor';
import TopicFactory from './TopicFactory';

import LayoutEventBus from './layout/LayoutEventBus';
import EventBusDispatcher from './layout/EventBusDispatcher';

import LayoutManager from './layout/LayoutManager';
import { childrenToConnect } from './layout/layoutInput';
import type { LayoutType } from './layout/LayoutType';

import { $notify } from './model/ToolbarNotifier';
import type { StrokeStyle } from './model/RelationshipModel';
import type RelationshipModel from './model/RelationshipModel';
import Mindmap from './model/Mindmap';
import NodeModel from './model/NodeModel';
import type Topic from './Topic';
import type { CanvasStyleType } from './model/CanvasStyleType';
import type { DesignerOptions } from './DesignerOptionsBuilder';
import type DragTopic from './DragTopic';
import type CentralTopic from './CentralTopic';
import type FeatureType from './model/FeatureType';
import { NOT_STARTED, type TaskChange } from './model/TaskModel';
import { progressOfIcon, type TaskProgressCache } from './model/taskProgress';
import type WidgetBuilder from './WidgetBuilder';
import type { TopicShapeType } from './model/INodeModel';
import type { LineType } from './ConnectionLine';
import XMLSerializerFactory from './persistence/XMLSerializerFactory';
import ImageExpoterFactory from './export/ImageExporterFactory';
import type PositionType from './PositionType';
import type ThemeType from './model/ThemeType';
import ThemeFactory from './theme/ThemeFactory';
import type { ThemeVariant } from './theme/Theme';
import type Theme from './theme/Theme';
import type ChangeEvent from './layout/ChangeEvent';
import type { ModelUpdateEvent } from './DesignerUndoManager';
import { normalized, snapshotOf, type RemoteAction } from './remote/RemoteAction';
import EditedMap, { type AcceptedAction, type OwnAction } from './remote/EditedMap';
import { lockOfBranches, lockOfContent, type TopicLock } from './remote/TopicLock';
import HTMLTopicSelected from './HTMLTopicSelected';
import { hasShortcutModifier, isContextMenuPress } from './util/platform';
import isTouchDevice from './util/touchDevice';
import TouchGestures from './TouchGestures';

/**
 * The zoom range, in workspace units per screen pixel, shared by setZoom(), zoomIn() (down to
 * min), zoomOut() and zoomToFit() (up to max).
 */
const ZOOM_RANGE = { min: 0.3, max: 7 } as const;

/** The part of each edge of the canvas covered by the host's chrome, in pixels. */
export type ViewportInsets = { top?: number; right?: number; bottom?: number; left?: number };

export type ZoomToFitOptions = { insets?: ViewportInsets };

/** How fitTopics() frames its topics. */
export type FitTopicsOptions = ZoomToFitOptions & {
  /**
   * The smallest zoom the fit may choose, that is how far it may magnify: 1 (the default) never
   * magnifies, as zoomToFit; 0.5 shows the topics at up to twice their size.
   */
  minZoom?: number;
  /** Glide to the new view instead of jumping to it (Canvas.animateViewport). */
  animate?: boolean;
};

/**
 * What the canvas shows and how it got there, to put back later (captureView, restoreView): the
 * viewport, the zoom of the model, and the fit a container resize repeats, if any.
 */
export type DesignerView = {
  readonly viewport: ViewportType;
  readonly zoom: number;
  readonly lastFit: LastFit | undefined;
};

/** A fit: what it framed, how, and the viewport it went to, to re-fit on a container resize. */
type LastFit = {
  boxes: () => Box[];
  options: FitTopicsOptions;
  zoom: number;
  origin: PositionType;
};

/** The payload of 'featureEdit': open the link or note editor of a topic, or close it. */
export type FeatureEditEvent = { event: 'link' | 'note'; topic: Topic } | { event: 'close' };

/** The topic whose text is being typed, and the text so far. */
export type Typing = { topicId: number; text: string };

export type TypingEvent = {
  typing: Typing | undefined;
  /** The sticky note whose text is being typed instead. */
  stickyNoteId?: number;
};

/** What can be selected on the map. */
type Entity = Topic | Relationship | StickyNote;

/** The events a designer fires to its host (the editor) and their payloads. */
export type DesignerEvents = {
  modelUpdate: ModelUpdateEvent;
  /** What was changed here. */
  actionDone: OwnAction;
  /** A topic is being dragged, over the one it would hang from, or not any more. */
  topicDrag: { drag: { topicId: number; target: number | undefined } | undefined };
  /** The text of a topic is being typed on the map, or not any more. It is not a change yet. */
  textEdit: TypingEvent;
  featureEdit: FeatureEditEvent;
  onfocus: void;
  onblur: void;
  loadSuccess: void;
  /** The finished topics are hidden, or shown again (setCompletedHidden). */
  completedHidden: { hidden: boolean };
  /** The next topic pressed gets a relationship (startRelationship), or not any more. */
  relationshipPivot: { active: boolean };
  /** A press adds to the selection, or not any more (setMultiSelecting). */
  multiSelect: { active: boolean };
};

/** A topic and its children, as a pasted outline describes them. */
export type TopicBranch = { text: string; children: TopicBranch[] };

/** The space kept around a topic being typed on a touch screen, in pixels. */
const TYPING_MARGIN = 12;

/** What the host puts right over the keyboard of a touch screen, in pixels. */
const TYPING_BAR_HEIGHT = 56;

/** How long the second click of a double click may take, in ms. */
const DOUBLE_CLICK_TIME = 300;

class Designer extends EventDispispatcher<DesignerEvents> {
  private _mindmap: Mindmap | undefined;

  private _options: DesignerOptions;

  private _actionDispatcher: StandaloneActionDispatcher;

  private _themeVariant: ThemeVariant;

  private _model: DesignerModel;

  private _canvas: Canvas;

  // The layout events of this designer: its topics, canvas and commands fire them.
  private _layoutEventBus: LayoutEventBus;

  _eventBussDispatcher: EventBusDispatcher;

  private _dragManager!: DragManager;

  private _stickyNoteDrag: StickyNoteDrag;

  private _topicWidthDrag: TopicWidthDrag;

  private _relPivot: RelationshipPivot;

  private _boundaries: Boundaries;

  private readonly _drawBoundaries = (): void => {
    this._boundaries.refresh(this.getModel().getTopics());
  };

  private _cleanScreen!: () => void;

  private _widgetManager: WidgetBuilder;

  // Internal clipboard storage for browsers that don't support clipboard API
  private _internalClipboard: string | undefined;

  private _topicEventDispatcher: TopicEventDispatcher;

  // Set while one change of the selection runs (a click, select-all, a keyboard move): the designer
  // fires its 'onfocus' or 'onblur' event, and pans to the last topic selected, once at the end.
  private _selectionBatch: { changed: boolean; panTo?: Topic } | undefined;

  private _selectionShadows: Map<Topic, HTMLTopicSelected> = new Map();

  // Removes the LayoutEventBus handlers of the selection shadows, set once a map is loaded ...
  private _unsubscribeSelectionShadows: (() => void) | undefined;

  // Abandons the pan that waits for the mouse button to be released (see _panOnRelease) ...
  private _cancelPanOnRelease: (() => void) | undefined;

  private _completedHidden = false;

  private _hideCompletedAfterPresentation = false;

  private _autoPanOnFocusListener: ((nodeModel: NodeModel) => void) | undefined;

  private _wheelListener: ((event: WheelEvent) => void) | undefined;

  // Re-lays out the map once a web font finishes loading (see _registerFontLoadRelayout).
  private _fontLoadListener: (() => void) | undefined;

  private _fontLoadFrame: number | undefined;

  private _keyboard: DesignerKeyboard | undefined;

  private _disposed = false;

  private _touchGestures: TouchGestures | undefined;

  private _multiSelecting = false;

  // The keyboard of a touch screen opened or closed (see _keepTextEditorInView).
  private _keyboardListener: (() => void) | undefined;

  private _viewportInsets: ViewportInsets | (() => ViewportInsets) = {};

  // The presentation running on this designer, if any.
  private _presentation: Presentation | undefined;

  // Follows the map as somebody else edits it, once it is loaded (see applyRemoteChanges).
  private _remoteChanges: RemoteChanges | undefined;

  // The map with the changes made here (see getEditedMap).
  private _editedMap: EditedMap | undefined;

  private _locks: readonly TopicLock[] = [];

  // The last version that arrived during a presentation, applied when it ends.
  private _pendingRemote:
    { next: Mindmap; resolve: () => void; reject: (error: unknown) => void } | undefined;

  // The last fit, while the view is still the one it chose: a container resize repeats it.
  private _lastFit: LastFit | undefined;

  constructor(options: DesignerOptions) {
    super();
    this._layoutEventBus = new LayoutEventBus();
    // Set up i18n location ...
    Messages.init(options.locale ? options.locale : 'en');
    const divElem = options.divContainer;

    this._options = options;
    this._themeVariant = 'light'; // Default theme variant, will be updated by initializeThemeVariant

    // Set full div elem render area.The component must fill container size
    // container is responsible for location and size
    divElem.style.width = '100%';
    divElem.style.height = '100%';

    // Dispatcher manager ...
    const commandContext = new CommandContext(this);
    this._actionDispatcher = new StandaloneActionDispatcher(commandContext);

    const me = this;
    this._actionDispatcher.addEvent('modelUpdate', (event) => {
      me.fireEvent('modelUpdate', event);
    });
    this._actionDispatcher.addEvent('actionDone', (event) => {
      me.fireEvent('actionDone', event);
    });

    ActionDispatcher.setInstance(this._actionDispatcher);
    this._model = new DesignerModel(options);

    // Init Screen manager..
    const screenManager = new ScreenManager(divElem);
    this._canvas = new Canvas(
      screenManager,
      this._model.getZoom(),
      this.isReadOnly(),
      false,
      this._layoutEventBus,
    );

    this._registerAutoPanOnFocus();
    this._canvas.setResizeHandler(() => this._onContainerResize());

    // Init layout manager ...
    this._eventBussDispatcher = new EventBusDispatcher(this._layoutEventBus);

    // They go around the topics, wherever the layout left them. Every change ends with one.
    this._boundaries = new Boundaries(this._canvas);
    this._layoutEventBus.addEvent('laidOut', this._drawBoundaries);

    // Register events
    if (!this.isReadOnly()) {
      // Register mouse events ...
      this._registerMouseEvents();

      // Register keyboard events ...
      this._keyboard = DesignerKeyboard.register(this);

      this._dragManager = this._buildDragManager(this._canvas);
    }
    this._registerWheelEvents();
    this._registerTouchEvents();
    this._registerFontLoadRelayout();

    this._relPivot = new RelationshipPivot(this._canvas, this);
    this._stickyNoteDrag = new StickyNoteDrag(
      this._canvas,
      () => this._cancelPanOnRelease?.(),
      (note, position) => this._actionDispatcher.moveStickyNote(note.getId(), position),
    );
    this._topicWidthDrag = new TopicWidthDrag(this._canvas, (topic, width) =>
      this._actionDispatcher.changeTextWidthToTopic([topic.getId()], width),
    );

    this._topicEventDispatcher = new TopicEventDispatcher(this.isReadOnly());

    this._mindmap = undefined;

    // If not manager was specifed, use the readonly one.
    this._widgetManager = options.widgetManager;
  }

  /**
   * The text editor of this designer's topics.
   * @internal
   */
  getTextEditor(): MultitTextEditor {
    return this._topicEventDispatcher.getTextEditor();
  }

  /**
   * Closes the text editor of a topic, if one is open, keeping the text typed: a save (the page
   * closing, Save) must have it. Nothing to do on a map with no editor open.
   */
  commitTextEdit(): void {
    const editor = this.getTextEditor();
    if (editor.isActive()) {
      editor.close(true);
    }
  }

  /** The keyboard of this designer, if it is editable: its shortcuts drive this map only. */
  getKeyboard(): DesignerKeyboard | undefined {
    return this._keyboard;
  }

  /** The layout events of this designer. No other designer fires or listens to them. */
  getLayoutEventBus(): LayoutEventBus {
    return this._layoutEventBus;
  }

  getContainer(): HTMLDivElement {
    return this._canvas.getScreenManager().getContainer();
  }

  /**
   * A web font that finishes loading changes the size of the text drawn with the fallback font
   * until then. web2d drops its cached text measurements on the same 'loadingdone' event, so the
   * topics are redrawn (measured again) and the map laid out, once per frame however many fonts
   * load in it. The frame also runs after every listener of the event, web2d's included.
   */
  private _registerFontLoadRelayout(): void {
    const { fonts } = document as { fonts?: Pick<FontFaceSet, 'addEventListener'> };
    if (!fonts?.addEventListener) {
      return;
    }
    this._fontLoadListener = () => {
      if (this._fontLoadFrame !== undefined) {
        return;
      }
      this._fontLoadFrame = requestAnimationFrame(() => {
        this._fontLoadFrame = undefined;
        if (this._mindmap && !this._disposed) {
          this.redrawAllTopics();
          this.getModel()
            .getStickyNotes()
            .forEach((note) => note.redraw());
          this._layoutEventBus.fireEvent('forceLayout');
        }
      });
    };
    fonts.addEventListener('loadingdone', this._fontLoadListener);
  }

  private _registerWheelEvents(): void {
    this._wheelListener = (event: WheelEvent) => {
      // Avoid managing wheel events if mindplot kb shortcuts are disabled.
      if (DesignerKeyboard.isDisabled()) return;

      const isZoomGesture = event.ctrlKey || event.metaKey || event.altKey;

      if (isZoomGesture) {
        if (event.deltaY === 0) return;

        // Scale the zoom step by the wheel magnitude so trackpad gestures feel
        // continuous instead of stepped. exp(-deltaY * k) maps deltaY<0 (scroll
        // up) to zoom-in and deltaY>0 (scroll down) to zoom-out symmetrically.
        // Clamp magnitude so a single mouse-wheel notch (deltaY≈100) doesn't
        // overshoot while keeping trackpad gestures (deltaY≈1–30) smooth.
        const clamped = Math.max(-50, Math.min(50, event.deltaY));
        const factor = Math.exp(-clamped * 0.01);
        if (factor > 1) {
          this.zoomIn(factor);
        } else {
          this.zoomOut(1 / factor);
        }
      } else {
        // No modifier: a two-finger trackpad swipe (or a plain wheel) pans the
        // canvas instead of zooming it.
        if (event.deltaX === 0 && event.deltaY === 0) return;
        this.panBy(event.deltaX, event.deltaY);
      }
      event.preventDefault();
    };
    this.getContainer().addEventListener('wheel', this._wheelListener, { passive: false });
  }

  getActionDispatcher(): StandaloneActionDispatcher {
    return this._actionDispatcher;
  }

  private _registerTouchEvents(): void {
    this._touchGestures = new TouchGestures(this, this._canvas);
    if (isTouchDevice() && window.visualViewport) {
      this._keyboardListener = () => this._keepTextEditorInView();
      window.visualViewport.addEventListener('resize', this._keyboardListener);
    }
  }

  /**
   * Moves the map so that the topic or note being typed is in what the keyboard of a touch screen leaves
   * to see. The page keeps its size when the keyboard opens: the topic can be under it.
   */
  private _keepTextEditorInView(): void {
    const edited = this.getTextEditor().getActive();
    const viewport = window.visualViewport;
    if (!edited || !viewport) {
      return;
    }
    const { x, y, width, height } = edited.getBox();
    const canvas = this._canvas;
    const start = canvas.worldToClient(x, y);
    const end = canvas.worldToClient(x + width, y + height);
    // How far to go along one axis: the end in view, and then the start, if both do not fit.
    const shift = (from: number, to: number, low: number, high: number): number => {
      const past = Math.max(to - high, 0);
      return from - past < low ? from - low : past;
    };
    const top = viewport.offsetTop + (this.getViewportInsets().top ?? 0);
    const dx = shift(
      start.x,
      end.x,
      viewport.offsetLeft + TYPING_MARGIN,
      viewport.offsetLeft + viewport.width - TYPING_MARGIN,
    );
    const dy = shift(
      start.y,
      end.y,
      top + TYPING_MARGIN,
      // The host has its typing buttons there.
      viewport.offsetTop + viewport.height - TYPING_BAR_HEIGHT - TYPING_MARGIN,
    );
    if (dx !== 0 || dy !== 0) {
      canvas.shiftBy(dx, dy);
      this.getTextEditor().followTopic();
    }
  }

  private _registerMouseEvents() {
    const workspace = this._canvas;
    const screenManager = workspace.getScreenManager();
    const me = this;
    // Initialize workspace event listeners.
    screenManager.addEvent('update', () => {
      // Topic must be set to his original state. All editors must be closed.
      me.closeNodeEditors();

      // Clean some selected nodes on event ..
      if (me._cleanScreen) me._cleanScreen();
    });

    // Deselect on a click on the background, unless the shortcut modifier is held, as on a topic:
    // a Ctrl or Cmd click that misses a topic must not lose the selection being built ...
    screenManager.addEvent('click', (event: Event) => {
      // ScreenManager always dispatches 'click' as a synthetic MouseEvent, with the press' modifiers.
      me.onObjectFocusEvent(undefined, event as MouseEvent);
    });

    // Create nodes on double click...
    screenManager.addEvent('dblclick', (event: Event) => {
      if (workspace.isWorkspaceEventsEnabled()) {
        const originalEvent = event;
        const mousePos = screenManager.getWorkspaceMousePosition(originalEvent as MouseEvent);
        const centralTopic: CentralTopic = me.getModel().getCentralTopic();

        const model = me._createChildModel(centralTopic, mousePos);
        this._actionDispatcher.addTopics([model], [centralTopic.getId()]);
      }
    });
  }

  getWidgetManager(): WidgetBuilder {
    return this._widgetManager;
  }

  private _buildDragManager(workspace: Canvas): DragManager {
    const designerModel = this.getModel();
    const dragConnector = new DragConnector(designerModel, this._canvas);
    const dragManager = new DragManager(workspace, this._eventBussDispatcher);

    // Enable all mouse events. Read the topics on each drag: the list changes as topics come and go.
    dragManager.addEvent('startdragging', () => {
      this._cancelPanOnRelease?.();
      designerModel.getTopics().forEach((topic) => topic.setMouseEventsEnabled(false));
    });
    dragManager.setGuard((topic) => !this.isBranchLocked(topic.getId()));

    dragManager.addEvent('dragging', (event: MouseEvent, dragTopic: DragTopic) => {
      // The node is being drag. Is the connection still valid ? Held, the shortcut modifier (Cmd
      // on a Mac, Ctrl elsewhere, as the help shows) drags it disconnected ...
      dragConnector.checkConnection(dragTopic, hasShortcutModifier(event));

      if (!dragTopic.isVisible() && dragTopic.isConnected()) {
        dragTopic.setVisibility(true);
      }
      this.fireEvent('topicDrag', {
        drag: {
          topicId: dragTopic.getDraggedTopic().getId(),
          target: dragTopic.getConnectedToTopic()?.getId(),
        },
      });
    });

    // Also fired when the drag is cancelled (Escape, window blur): the topic must then stay put.
    dragManager.addEvent('enddragging', (_event: MouseEvent, dragTopic: DragTopic) => {
      designerModel.getTopics().forEach((topic) => topic.setMouseEventsEnabled(true));
      if (!dragTopic.isCancelled()) {
        dragTopic.applyChanges(workspace);
      }
      this.fireEvent('topicDrag', { drag: undefined });
    });

    return dragManager;
  }

  private _buildNodeGraph(model: NodeModel, readOnly: boolean): Topic {
    // Create node graph ...
    const orientation = this._eventBussDispatcher.getLayoutManager().getOrientation();
    const topic = TopicFactory.create(
      model,
      { readOnly, topicEventDispatcher: this._topicEventDispatcher, designer: this },
      this._themeVariant,
      orientation,
    );
    this.getModel().addTopic(topic);
    const me = this;
    // Add Topic events ...
    if (!readOnly) {
      // A click on the topic selects it through selectOnClick, called by the topic's own mousedown
      // handler: a listener here would run after that handler, as a second change.

      // Register node listeners (the drag manager skips the central topic) ...
      this._dragManager.add(topic);
    }

    // Connect Topic ...
    const isConnected = model.isConnected();
    if (isConnected) {
      // Improve this ...
      const targetTopicModel = model.getParent();

      // Find target topic with the same model ...
      const targetTopic = targetTopicModel
        ? this.getModel().findTopicByModel(targetTopicModel)
        : undefined;
      if (targetTopic) {
        model.disconnect();
      } else {
        $assert(targetTopic, 'Could not find a topic to connect');
      }

      if (targetTopic) {
        topic.connectTo(targetTopic, this._canvas);
      }
    }

    // HTMLTopicSelected handles its own hiding via ontblur event
    // Shadow will be kept but hidden - only disposed on topicRemoved
    topic.addEvent('ontblur', () => me._onSelectionChange());

    // HTMLTopicSelected creation is now handled via LayoutEventBus 'topicSelected' event
    // which fires from Topic.setOnFocus() and includes the topic model/ID
    topic.addEvent('ontfocus', () => me._onSelectionChange());

    return topic;
  }

  /**
   * Changes the selection for a mousedown on a topic or a relationship, as one change: the entity
   * is selected, or toggled by a Cmd click on a Mac or a Ctrl click elsewhere (`focus`), and a
   * plain click unselects every other entity. The editor gets one event, with the selection the
   * click leaves. Called by the entity's mousedown handler, so a topic near the edge is panned into
   * view once the button is released: a map that moves under a pressed button takes what was
   * pressed (an icon) from under the pointer, and its click is lost.
   */
  selectOnClick(entity: Entity, focus: boolean, event: MouseEvent): void {
    this._batchSelection(
      () => {
        entity.setOnFocus(focus);
        this.onObjectFocusEvent(entity, event);
      },
      event.button === 0 && !isContextMenuPress(event),
    );
  }

  onObjectFocusEvent(currentObject?: Entity, event?: MouseEvent): void {
    // Close node editors ..
    this.closeNodeEditors();

    // Unselect every other entity, unless the shortcut modifier (Cmd on a Mac, Ctrl elsewhere)
    // is held: the same key the topic toggles its selection on ...
    if (event === undefined || !(hasShortcutModifier(event) || this._multiSelecting)) {
      this._setFocusOfAll(false, currentObject);
    }
  }

  /**
   * While it is on, a press adds a topic or a relationship to the selection, or takes it out, as
   * with the shortcut modifier: for who has no keyboard.
   */
  setMultiSelecting(active: boolean): void {
    if (this._multiSelecting !== active) {
      this._multiSelecting = active;
      this.fireEvent('multiSelect', { active });
    }
  }

  isMultiSelecting(): boolean {
    return this._multiSelecting;
  }

  /** Selects it, and nothing else, as one change. */
  selectOnly(entity: Entity): void {
    this._batchSelection(() => {
      entity.setOnFocus(true);
      this._setFocusOfAll(false, entity);
    });
  }

  /**
   * Adds a sticky note near the middle of what is seen of the map, off the topics, and opens its text to be written.
   */
  addStickyNote(): void {
    if (this.isReadOnly()) {
      return;
    }
    this.commitTextEdit();
    const model = new StickyNoteModel(this._placeForStickyNote());
    this._actionDispatcher.addStickyNote(model);
    const note = this.getModel().findStickyNoteById(model.getId());
    if (note) {
      this.editStickyNote(note);
    }
  }

  private _placeForStickyNote(): PositionType {
    const { left, top, right, bottom } = this.getContainer().getBoundingClientRect();
    const insets = this.getViewportInsets();
    const start = this._canvas.clientToWorld(left + (insets.left ?? 0), top + (insets.top ?? 0));
    const end = this._canvas.clientToWorld(
      right - (insets.right ?? 0),
      bottom - (insets.bottom ?? 0),
    );
    return placeForStickyNote(
      stickyNoteSize({ width: 0, height: 0 }),
      { x: start.x, y: start.y, width: end.x - start.x, height: end.y - start.y },
      this._visibleTopics().map(boxOf),
      this._stickyNoteBoxes(),
    );
  }

  /** Opens the text editor on a sticky note. */
  editStickyNote(note: StickyNote, textOverwrite?: string): void {
    if (!this.isReadOnly()) {
      this._topicEventDispatcher.showOnStickyNote(note, textOverwrite);
      this._keepTextEditorInView();
    }
  }

  /** The same on the one selected, if it is only one. @return whether it was. */
  editSelectedStickyNote(textOverwrite?: string): boolean {
    const [note, another] = this.getModel().filterSelectedStickyNotes();
    if (!note || another) {
      return false;
    }
    this.editStickyNote(note, textOverwrite);
    return true;
  }

  /** @internal A sticky note was pressed: it goes with the pointer. */
  dragStickyNote(note: StickyNote, press: MouseEvent): void {
    this._stickyNoteDrag.start(note, press);
  }

  /** @internal An edge of a topic was pressed: it goes with the pointer. */
  dragTopicWidth(topic: Topic, edge: TopicEdge, press: MouseEvent): void {
    // The text being typed is kept, and wrapped with the rest.
    this.getTextEditor().close(true);
    if (!this.isReadOnly() && !this.isContentLocked(topic.getId())) {
      this._topicWidthDrag.start(topic, edge, press);
    }
  }

  /** The width the selected topics wrap their text at, or undefined to be as wide as it is. */
  changeTextWidth(width: number | undefined): void {
    const topicsIds = this.getModel().filterTopicsIds();
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeTextWidthToTopic(topicsIds, width);
    }
  }

  /** Gives a colour to the sticky notes selected, or the usual one when it is undefined. */
  changeStickyNoteColor(color: string | undefined): void {
    const ids = this.getModel()
      .filterSelectedStickyNotes()
      .map((note) => note.getId());
    if (ids.length > 0) {
      this._actionDispatcher.changeColorToStickyNote(ids, color);
    }
  }

  /** @internal Deletes that sticky note, whatever else is selected. */
  deleteStickyNote(note: StickyNote): void {
    if (this.isReadOnly()) {
      return;
    }
    // What was being typed is kept: undo brings it back.
    this.commitTextEdit();
    this._actionDispatcher.deleteEntities([], [], [note.getId()]);
  }

  /** @internal Puts a sticky note on the canvas and on its map. */
  showStickyNote(model: StickyNoteModel): void {
    this.getMindmap().addStickyNote(model);
    this._drawStickyNote(model);
  }

  private _drawStickyNote(model: StickyNoteModel): void {
    const note = new StickyNote(model, this);
    note.addEvent('ontblur', () => this._onSelectionChange());
    note.addEvent('ontfocus', () => this._onSelectionChange());
    this.getModel().addStickyNote(note);
    this._canvas.append(note);
  }

  /** @internal Takes a sticky note off the canvas and off its map. */
  removeStickyNote(note: StickyNote): void {
    this._stickyNoteDrag.cancel(note);
    note.setOnFocus(false);
    this.getModel().removeStickyNote(note);
    // Once it is not there: what was typed in it changes nothing.
    if (this.getTextEditor().getActiveStickyNote() === note) {
      this.getTextEditor().close(false);
    }
    this._canvas.removeChild(note);
    this.getMindmap().deleteStickyNote(note.getId());
  }

  /**
   * Opens the text editor on the topic or sticky note selected, if it is only one, as a double click
   * does.
   */
  editSelectedTopic(): void {
    const [topic, another] = this.getModel().filterSelectedTopics();
    if (topic && !another && !this.isReadOnly()) {
      this._topicEventDispatcher.show(topic);
      this._keepTextEditorInView();
    } else if (!topic) {
      this.editSelectedStickyNote();
    }
  }

  /** Closes the text editor, saving it: there is one per designer, whatever its topic. */
  closeNodeEditors() {
    this._topicEventDispatcher.close(true);
  }

  /** sets focus to all model entities, i.e. relationships and topics */
  selectAll(): void {
    this._setFocusOfAll(true);
  }

  /** removes focus from all model entities, i.e. relationships and topics */
  deselectAll(): void {
    this._setFocusOfAll(false);
  }

  /**
   * Sets the focus of every entity but `except` in one pass, as one change (see _batchSelection).
   * Each entity still fires its own events, and each topic its 'topicSelected' or
   * 'topicUnselected' on the LayoutEventBus.
   */
  private _setFocusOfAll(focus: boolean, except?: Entity): void {
    this._batchSelection(() => {
      this.getModel()
        .getEntities()
        .forEach((object) => {
          // Selecting all leaves out what is not on the canvas because it is finished.
          const hidden = focus && 'isInHiddenBranch' in object && object.isInHiddenBranch();
          if (object !== except && !hidden) {
            object.setOnFocus(focus);
          }
        });
    });
  }

  /**
   * Runs `change` as one change of the selection: the designer pans to the last topic selected
   * once, at the end, and fires one event if anything was selected or unselected: 'onblur' if the
   * selection became empty, 'onfocus' otherwise. A batch started while another runs joins it.
   * With `panOnRelease`, the pan waits for the mouse button to be released.
   */
  private _batchSelection(change: () => void, panOnRelease = false): void {
    if (this._selectionBatch) {
      change();
      return;
    }
    const batch: { changed: boolean; panTo?: Topic } = { changed: false };
    this._selectionBatch = batch;
    try {
      change();
    } finally {
      this._selectionBatch = undefined;
    }

    if (batch.panTo && panOnRelease) {
      this._panOnRelease(batch.panTo);
    } else if (batch.panTo) {
      this.ensureNodeVisible(batch.panTo);
    }
    if (batch.changed) {
      this._fireSelectionEvent();
    }
  }

  /**
   * Pans to `topic` when the mouse button is released and no second click follows, if it is still
   * selected by then: a map that moves between the two clicks of a double click takes the topic
   * from under the second one. A drag abandons it: the topic is left where the user drops it.
   */
  private _panOnRelease(topic: Topic): void {
    this._cancelPanOnRelease?.();

    let timer: number | undefined;
    const pan = () => {
      this._cancelPanOnRelease?.();
      if (topic.isOnFocus() && this.getModel().getTopics().includes(topic)) {
        this.ensureNodeVisible(topic);
      }
    };
    const onRelease = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(pan, DOUBLE_CLICK_TIME);
    };
    const onPress = (event: Event) => {
      const pressed = event.composedPath();
      if (!pressed.includes(this.getContainer())) {
        // On a toolbar: it does not move with the map, and what it does is to the topic.
        pan();
        return;
      }
      this._cancelPanOnRelease?.();
      if (pressed.includes(topic.get2DElement().getNode())) {
        this._panOnRelease(topic);
      }
    };
    // What comes next, the text editor of a double click or of a key, opens over the topic: it is
    // panned to first.
    const onKeyDown = () => {
      if (timer !== undefined) {
        pan();
      }
    };

    this._cancelPanOnRelease = () => {
      window.clearTimeout(timer);
      window.removeEventListener('mouseup', onRelease);
      window.removeEventListener('mousedown', onPress, true);
      window.removeEventListener('dblclick', pan, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', pan);
      this._cancelPanOnRelease = undefined;
    };
    window.addEventListener('mouseup', onRelease);
    window.addEventListener('mousedown', onPress, true);
    window.addEventListener('dblclick', pan, true);
    window.addEventListener('keydown', onKeyDown, true);
    // The release may never reach the page if the window loses focus ...
    window.addEventListener('blur', pan);
  }

  /**
   * Tells the editor that an entity was selected or unselected, or, while a batch runs, records
   * it: the batch tells the editor once, at its end.
   */
  private _onSelectionChange(): void {
    if (this._selectionBatch) {
      this._selectionBatch.changed = true;
      return;
    }
    this._fireSelectionEvent();
  }

  /**
   * Fires 'onblur' if the selection is empty, 'onfocus' otherwise: the editor reads the selection
   * again on either. A change that leaves something selected, such as a Ctrl or Cmd click that
   * unselects one topic of several, or a click that keeps one topic of several, is an 'onfocus'.
   */
  private _fireSelectionEvent(): void {
    const model = this.getModel();
    const empty = isSelectionEmpty(
      model.countSelectedTopics(),
      model.countSelectedRelationships(),
      model.countSelectedStickyNotes(),
    );
    this.fireEvent(empty ? 'onblur' : 'onfocus');
  }

  setZoom(zoom: number): void {
    if (zoom > ZOOM_RANGE.max || zoom < ZOOM_RANGE.min) {
      $notify($msg('ZOOM_IN_ERROR'));
      return;
    }
    this.getModel().setZoom(zoom);
    this._canvas.setZoom(zoom);
  }

  panBy(deltaX: number, deltaY: number): void {
    this._canvas.panBy(deltaX, deltaY);
  }

  /**
   * Sets the insets `zoomToFit()` uses when it is called without any: the part of each edge of
   * the canvas the host covers with its own chrome (an app bar, floating toolbars). The canvas
   * cannot see that chrome, so the host tells it. A function is measured on every fit, so the
   * insets follow the host's layout without having to be pushed again.
   */
  setViewportInsets(insets: ViewportInsets | (() => ViewportInsets)): void {
    this._viewportInsets = insets;
  }

  /** The part of each edge of the canvas the host covers now. */
  getViewportInsets(): ViewportInsets {
    return typeof this._viewportInsets === 'function'
      ? this._viewportInsets()
      : this._viewportInsets;
  }

  /**
   * Zooms, within the zoom range, so that `position` (in workspace coordinates) is drawn at
   * `screenPoint` (in pixels from the container's top-left corner), as the fingers of a pinch do.
   */
  zoomAt(zoom: number, position: PositionType, screenPoint: PositionType): void {
    const inRange = Math.min(Math.max(zoom, ZOOM_RANGE.min), ZOOM_RANGE.max);
    this.getModel().setZoom(inRange);
    this._canvas.setZoomAt(inRange, position, screenPoint);
  }

  /**
   * Zooms and pans so that the whole map is visible, centred in the part of the canvas that the
   * insets leave uncovered. It never zooms in beyond 1x (a small map is only centred), nor out
   * beyond the zoomOut() limit (a bigger map is centred, and overflows).
   *
   * @param options.insets the covered part of each edge, in pixels. Defaults to the insets set
   * with setViewportInsets(), or none.
   */
  zoomToFit(options?: ZoomToFitOptions): void {
    this._fit(
      () => [
        ...this._visibleTopics().flatMap((topic) => this._boxesOf(topic)),
        ...this._stickyNoteBoxes(),
      ],
      { ...options },
    );
  }

  /**
   * Zooms and pans so that `topics` fill the part of the canvas that the insets leave uncovered,
   * centred in it, with a 10% margin. It zooms in no further than `minZoom` (1, no
   * magnification, by default) and out no further than the zoomOut() limit. A container resize
   * frames the same topics again, as long as the view is still the one the fit chose.
   */
  fitTopics(topics: Topic[], options: FitTopicsOptions = {}): void {
    const framed = [...topics];
    this._fit(() => framed.flatMap((topic) => this._boxesOf(topic)), options);
  }

  /** The topic, and the boundary around its branch if it has one. */
  private _boxesOf(topic: Topic): Box[] {
    const boundary = this._boundaries.boxOf(topic);
    return boundary ? [boxOf(topic), boundary] : [boxOf(topic)];
  }

  private _stickyNoteBoxes(): Box[] {
    return this.getModel()
      .getStickyNotes()
      .map((note) => note.getBox());
  }

  private _visibleTopics(): Topic[] {
    return this.getModel()
      .getTopics()
      .filter((topic) => topic.isVisible());
  }

  private _fit(boxes: () => Box[], options: FitTopicsOptions): void {
    const insets = options.insets ?? this.getViewportInsets();
    const inset = (value: number | undefined): number =>
      Number.isFinite(value) ? Math.max(value as number, 0) : 0;
    const top = inset(insets.top);
    const right = inset(insets.right);
    const bottom = inset(insets.bottom);
    const left = inset(insets.left);

    const screenManager = this._canvas.getScreenManager();
    const containerWidth = screenManager.getContainerWidth();
    const containerHeight = screenManager.getContainerHeight();
    const visibleWidth = Math.max(containerWidth - left - right, 1);
    const visibleHeight = Math.max(containerHeight - top - bottom, 1);

    // Bounding box of what is framed, with a 10% padding on each side. Nothing centres the origin.
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    boxes().forEach(({ x, y, width, height }) => {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + width);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y + height);
    });

    let contentWidth = 0;
    let contentHeight = 0;
    let contentCenter: PositionType = { x: 0, y: 0 };
    if (minX <= maxX && minY <= maxY) {
      contentWidth = (maxX - minX) * 1.2;
      contentHeight = (maxY - minY) * 1.2;
      contentCenter = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    }

    // Workspace units per screen pixel, as everywhere else: above 1 shows more of the map.
    const minZoom = Math.max(options.minZoom ?? 1, ZOOM_RANGE.min);
    const zoom = Math.min(
      Math.max(contentWidth / visibleWidth, contentHeight / visibleHeight, minZoom),
      ZOOM_RANGE.max,
    );

    const viewport = this._canvas.viewportAt(zoom, contentCenter, {
      x: left + visibleWidth / 2,
      y: top + visibleHeight / 2,
    });
    this.getModel().setZoom(zoom);
    if (options.animate) {
      this._canvas.animateViewport(viewport);
    } else {
      this._canvas.setViewport(viewport);
    }
    this._lastFit = { boxes, options, zoom, origin: viewport.origin };
  }

  /**
   * A container resize re-fits the map while the view is still the one zoomToFit left: the user
   * asked to see the whole map clear of the insets, and that still holds at the new size. Once
   * they zoomed or panned (wheel, keyboard, drag, auto-pan to a topic), the view is theirs:
   * re-fitting would throw it away, so the zoom and the point at the centre of the view are kept.
   * Comparing the viewport catches every way it can change without hooking each one.
   */
  private _onContainerResize(): void {
    const fit = this._lastFit;
    // An animated fit still going counts as the view the fit chose: its target is.
    const viewport = this._canvas.getViewportTarget();
    if (
      fit &&
      fit.zoom === viewport.zoom &&
      fit.origin.x === viewport.origin.x &&
      fit.origin.y === viewport.origin.y
    ) {
      // The new size frames the same topics, without a glide: the page is already moving.
      this._fit(fit.boxes, { ...fit.options, animate: false });
    } else {
      this._lastFit = undefined;
      this._canvas.adjustToContainer();
    }
  }

  zoomOut(factor = 1.2) {
    const model = this.getModel();
    const scale = model.getZoom() * factor;
    if (scale <= ZOOM_RANGE.max) {
      model.setZoom(scale);
      this._canvas.setZoom(scale);
    } else {
      $notify($msg('ZOOM_ERROR'));
    }
  }

  zoomIn(factor = 1.2): void {
    const model = this.getModel();
    const scale = model.getZoom() / factor;

    if (scale >= ZOOM_RANGE.min) {
      model.setZoom(scale);
      this._canvas.setZoom(scale);
    } else {
      $notify($msg('ZOOM_ERROR'));
    }
  }

  shrinkSelectedBranch() {
    const nodes = this.getModel().filterSelectedTopics();
    const [topic] = nodes;
    if (!topic || nodes.length !== 1) {
      // If there are more than one node selected,
      $notify($msg('ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE'));
      return;
    }
    // Execute event ...
    if (topic.getType() !== 'CentralTopic') {
      this._actionDispatcher.shrinkBranch([topic.getId()], !topic.areChildrenShrunken());
    }
  }

  collapseAllNodes(): void {
    const allTopics = this.getModel().getTopics();
    const topicIds = allTopics
      .filter((topic) => topic.getType() !== 'CentralTopic')
      .map((topic) => topic.getId());

    if (topicIds.length > 0) {
      this._actionDispatcher.shrinkBranch(topicIds, true);
    }
  }

  expandAllNodes(): void {
    const allTopics = this.getModel().getTopics();
    const topicIds = allTopics
      .filter((topic) => topic.getType() !== 'CentralTopic')
      .map((topic) => topic.getId());

    if (topicIds.length > 0) {
      this._actionDispatcher.shrinkBranch(topicIds, false);
    }
  }

  async copyToClipboard(): Promise<void> {
    const enableImageSupport = false;
    let topics = this.getModel().filterSelectedTopics();

    if (topics.length === 0) {
      return;
    }

    // Exclude central topic ..
    topics = topics.filter((topic) => !topic.isCentralTopic());

    if (topics.length === 0) {
      return;
    }

    // Prepare clipboard data
    const mindmap = new Mindmap();
    const central: NodeModel = new NodeModel('CentralTopic', mindmap);
    mindmap.addBranch(central);

    topics.forEach((topic) => {
      const nodeModel: NodeModel = topic.getModel().deepCopy(mindmap);
      nodeModel.connectTo(central);
    });

    // Create XML string
    const serializer = XMLSerializerFactory.createFromMindmap(mindmap);
    const document = serializer.toXML(mindmap);
    const xmlStr: string = new XMLSerializer().serializeToString(document);

    // Always store in internal clipboard as fallback
    this._internalClipboard = xmlStr;

    // Try to use browser clipboard API
    let useSystemClipboard = false;

    try {
      // Check if clipboard API is available
      if (navigator.clipboard && navigator.clipboard.write) {
        // Try to check permissions if supported (not all browsers support this)
        try {
          // eslint-disable-next-line @typescript-eslint/ban-ts-comment
          // @ts-ignore - Permissions 'clipboard-write' is not defined in all browsers
          const permissions = await navigator.permissions.query({ name: 'clipboard-write' });
          useSystemClipboard = permissions.state === 'granted' || permissions.state === 'prompt';
        } catch {
          // Permission API not supported (e.g., Safari), try to use clipboard anyway
          useSystemClipboard = true;
        }

        if (useSystemClipboard) {
          const blobs: Record<string, Blob> = {};
          const textPlainBlob = new Blob([xmlStr], { type: 'text/plain' });
          blobs[textPlainBlob.type] = textPlainBlob;

          if (enableImageSupport) {
            // Create image blob ...
            const workspace = this.getWorkSpace();
            const svgElement = workspace.getSVGElement();
            const size = { width: window.innerWidth, height: window.innerHeight };

            const imageUrl = ImageExpoterFactory.create(
              'png',
              svgElement,
              size.width,
              size.height,
              false,
            );
            let imgStr = await imageUrl.exportAndEncode();
            imgStr = imgStr.replace('octet/stream', 'image/png');
            const imgBlob = await (await fetch(imgStr)).blob();
            blobs[imgBlob.type] = imgBlob;
          }

          // Finally, add to clipboard ...
          const clipboard = new ClipboardItem(blobs);
          await navigator.clipboard.write([clipboard]);
          console.log('Copy to system clipboard success');
        }
      }
    } catch (e) {
      // Clipboard API failed, fall back to internal clipboard
      console.warn('System clipboard not available, using internal clipboard:', e);
      useSystemClipboard = false;
    }

    if (!useSystemClipboard) {
      console.log('Copy to internal clipboard success (system clipboard not available)');
    }
  }

  /**
   * Reads the system clipboard, falling back to the internal one when the
   * browser denies access or has nothing of interest. Shared by every paste
   * flavour so they all agree on where the text comes from.
   */
  private async _readClipboardText(): Promise<string | undefined> {
    let text: string | undefined;

    // Try to read from system clipboard first
    if (typeof navigator !== 'undefined' && navigator.clipboard?.read) {
      try {
        const type = 'text/plain';
        const clipboardItems = await navigator.clipboard.read();

        // Find the first item with text/plain
        const textItem = clipboardItems.find((item) => item.types.includes(type));
        if (textItem) {
          const blob: Blob = await textItem.getType(type);
          text = await blob.text();
          console.log('Paste from system clipboard success');
        }
      } catch (e) {
        // System clipboard not available or permission denied
        console.warn('System clipboard not available for reading, using internal clipboard:', e);
      }
    }

    // Fall back to internal clipboard if system clipboard is empty or failed
    if (!text && this._internalClipboard) {
      text = this._internalClipboard;
      console.log('Paste from internal clipboard success');
    }

    return text;
  }

  private _parseClipboardMindmap(text: string): Mindmap {
    const dom = new DOMParser().parseFromString(text, 'application/xml');
    const serializer = XMLSerializerFactory.createFromDocument(dom);
    return serializer.loadFromDom(dom, 'application/xml');
  }

  async pasteClipboard(): Promise<void> {
    const text = await this._readClipboardText();

    // If we have no text at all, nothing to paste
    if (!text) {
      console.log('No clipboard data available');
      return;
    }

    // Is a mindmap ?. Try to infer if it's a text or a map...
    if (text.indexOf('</map>') !== -1) {
      const mindmap = this._parseClipboardMindmap(text);

      // Remove reference to the parent mindmap and clean up to support multiple copy of the nodes ...
      const [central] = mindmap.getBranches();
      $assert(central, 'The clipboard map has no central topic');
      let children = central.getChildren();
      children.forEach((c) => c.disconnect());
      // The copies belong to this designer's map, not to the clipboard one ...
      children = children.map((m: NodeModel) => m.deepCopy(this.findMindmap()));

      // Change position to avoid overlap ...
      children.forEach((m) => {
        const pos = m.getPosition() ?? { x: 0, y: 0 };
        m.setPosition(pos.x + Math.random() * 60, pos.y + Math.random() * 30);
      });

      // Finally, add the node ...
      this._actionDispatcher.addTopics(children);
    } else {
      // Text goes into the selected topics: with none, there is nothing to change or undo ...
      const topics = this.getModel().filterSelectedTopics();
      if (topics.length === 0) {
        return;
      }
      this._actionDispatcher.changeTextToTopic(
        topics.map((t) => t.getId()),
        text.trim(),
      );
    }
  }

  /**
   * Adds every model as a direct child of `parentId`, in a single undoable step.
   */
  pasteModelsAsChild(models: NodeModel[], parentId: number): void {
    const parent = this.getModel().findTopicById(parentId);
    if (!parent) {
      console.warn(`pasteModelsAsChild: parent topic ${parentId} not found`);
      return;
    }

    const parentIds = models.map(() => parentId);
    this._actionDispatcher.addTopics(models, parentIds);
  }

  /**
   * Pastes the clipboard's topics as children of `parentId` instead of dropping
   * them loose on the canvas, which is what `pasteClipboard()` does.
   */
  async pasteClipboardAsChild(parentId: number): Promise<void> {
    const parent = this.getModel().findTopicById(parentId);
    if (!parent) {
      $notify($msg('ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }

    const text = await this._readClipboardText();
    if (!text || text.indexOf('</map>') === -1) {
      $notify($msg('CLIPBOARD_IS_EMPTY'));
      return;
    }

    const [central] = this._parseClipboardMindmap(text).getBranches();
    if (!central) {
      $notify($msg('CLIPBOARD_IS_EMPTY'));
      return;
    }

    // A collapsed parent is expanded by AddTopicCommand, in the same undo step as the paste.
    // Collapsed children keep their place in the layout, so predict is not affected.
    //
    // Detach the copied nodes from the clipboard mindmap and let the layout give
    // each one its own order up front, as none is inserted yet: given the same
    // order, each insert would push the previous ones down and reverse them.
    // Under the central topic of a mindmap layout they are spread over both
    // sides, as adding them one by one would; elsewhere they follow each other
    // in clipboard order ...
    const layoutManager = this._eventBussDispatcher.getLayoutManager();
    const predicted = layoutManager.predict(parentId, undefined, undefined);
    const children = central.getChildren();
    const orders = layoutManager.getOrdersForNewChildren(parentId, children.length);
    const clones = children.map((child, index) => {
      child.disconnect();
      const clone = child.deepCopy(this.findMindmap());
      clone.setPosition(predicted.position.x, predicted.position.y);
      clone.setOrder(orders[index]);
      return clone;
    });

    this.pasteModelsAsChild(clones, parentId);
  }

  getModel(): DesignerModel {
    return this._model;
  }

  createChildForSelectedNode(): void {
    const nodes = this.getModel().filterSelectedTopics();
    const [parentTopic] = nodes;
    if (!parentTopic) {
      // If there are more than one node selected,
      $notify($msg('ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }
    if (nodes.length !== 1) {
      // If there are more than one node selected,
      $notify($msg('ONLY_ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }

    // Add new node ...
    const parentTopicId = parentTopic.getId();
    const childModel = this._createChildModel(parentTopic);

    // Execute event ...
    this._actionDispatcher.addTopics([childModel], [parentTopicId]);
  }

  private _createChildModel(topic: Topic, mousePos?: PositionType): NodeModel {
    // Create a new node ...
    const parentModel = topic.getModel();
    const mindmap = parentModel.getMindmap();
    const childModel = mindmap.createNode();

    // A collapsed parent is expanded by AddTopicCommand, in the same undo step as the add.
    // Collapsed children keep their place in the layout, so predict is not affected.

    // Create a new node ...
    const layoutManager = this._eventBussDispatcher.getLayoutManager();
    const result = layoutManager.predict(topic.getId(), undefined, mousePos);
    childModel.setOrder(result.order);

    const { position } = result;
    childModel.setPosition(position.x, position.y);

    return childModel;
  }

  createSiblingForSelectedNode(): void {
    const nodes = this.getModel().filterSelectedTopics();
    const [topic] = nodes;
    if (!topic) {
      // If there are no nodes selected,
      $notify($msg('ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }
    if (nodes.length > 1) {
      // If there are more than one node selected,
      $notify($msg('ONLY_ONE_TOPIC_MUST_BE_SELECTED'));
      return;
    }
    if (!topic.getOutgoingConnectedTopic()) {
      // Central topic and isolated topics ....
      // Central topic doesn't have siblings ...
      this.createChildForSelectedNode();
    } else {
      const parentTopic = topic.getOutgoingConnectedTopic();
      const siblingModel = this._createSiblingModel(topic);

      if (siblingModel && parentTopic) {
        const parentTopicId = parentTopic.getId();
        this._actionDispatcher.addTopics([siblingModel], [parentTopicId]);
      }
    }
  }

  private _createSiblingModel(topic: Topic, before = false): NodeModel | undefined {
    let result: NodeModel | undefined;
    let model: NodeModel;
    const parentTopic = topic.getOutgoingConnectedTopic();

    if (parentTopic !== undefined) {
      // Create a new node ...
      model = topic.getModel();
      const mindmap = model.getMindmap();
      result = mindmap.createNode();

      // Get the current topic's order to insert right after it
      const layoutManager = this._eventBussDispatcher.getLayoutManager();
      const currentOrder = topic.getOrder();
      let newOrder: number;

      if (currentOrder !== undefined && before) {
        // Insert at the current topic's order: the layout's insert shifts it, and the siblings
        // after it, one slot down (two under the balanced sorter, keeping their side).
        newOrder = currentOrder;
      } else if (currentOrder !== undefined) {
        // Insert right after the current topic. The parent's sorter decides what that
        // order is: usually currentOrder + 1, but the central topic's balanced sorter
        // encodes the side in the order parity, so there it is currentOrder + 2.
        // The layout manager's insert method will shift the siblings from there on.
        newOrder = layoutManager.getOrderAfter(parentTopic.getId(), currentOrder);
      } else {
        // If current topic has no order, fall back to layout manager prediction
        // This should not happen in normal cases, but handle it gracefully
        const prediction = layoutManager.predict(parentTopic.getId(), undefined, undefined);
        newOrder = prediction.order;
      }

      // Set the order on the new sibling
      // When the topic is connected, the layout manager's insert method will:
      // 1. Shift the siblings at or after newOrder
      // 2. Set the new sibling's order to newOrder
      result.setOrder(newOrder);

      // Let the layout manager predict the position for insertion
      // The position will be recalculated during layout after connection,
      // but we need an initial position. The layout system will position it
      // correctly based on the order we set.
      // Predict position - the layout system will use the order to position it correctly
      const prediction = layoutManager.predict(parentTopic.getId(), undefined, undefined);
      result.setPosition(prediction.position.x, prediction.position.y);
    }

    return result;
  }

  showRelPivot(event: MouseEvent): void {
    const [topic] = this.getModel().filterSelectedTopics();
    if (!topic) {
      // This could not happen ...
      $notify($msg('RELATIONSHIP_COULD_NOT_BE_CREATED'));
      return;
    }

    // Current mouse position ....
    const screen = this._canvas.getScreenManager();
    const pos = screen.getWorkspaceMousePosition(event);

    // create a connection ...
    this._relPivot.start(topic, pos);
  }

  /**
   * As showRelPivot, with no line that follows the pointer, as a finger has none: the next topic
   * pressed gets the relationship, and the map can be panned to it meanwhile. A press on the
   * background gives it up.
   */
  startRelationship(): void {
    const [topic] = this.getModel().filterSelectedTopics();
    if (topic) {
      this.setMultiSelecting(false);
      this._relPivot.start(topic);
    }
  }

  cancelRelationship(): void {
    this._relPivot.dispose();
  }

  getMindmapProperties(): { zoom: number } {
    const model = this.getModel();
    return { zoom: model.getZoom() };
  }

  loadMap(mindmap: Mindmap): Promise<void> {
    // A late caller (a React effect after unmount) can reach a disposed designer: ignore it.
    if (this._disposed) {
      return Promise.resolve();
    }
    // A presentation tours the map it started on.
    this._presentation?.stop();
    this._completedHidden = false;
    this._mindmap = mindmap;

    // Update background style...
    // applyCanvasStyle reads from model and merges with theme defaults
    this.applyCanvasStyle();

    // Delay render ...
    this._canvas.enableQueueRender(true);

    // Init layout manager ...
    const size = { width: 25, height: 25 };
    const layoutType = mindmap.getLayout();
    const centralModel = mindmap.getCentralTopic();
    $assert(centralModel, 'The map to load has no central topic');
    const layoutManager = new LayoutManager(centralModel.getId(), size, layoutType);

    layoutManager.addEvent('change', (event: ChangeEvent) => {
      const id = event.getId();
      const topic = this.getModel().findTopicById(id);
      if (topic) {
        const position = event.getPosition();
        const order = event.getOrder();
        if (position) {
          topic.setPosition(position);
        }
        // No order means the layout does not order this topic: keep the one it has.
        if (order !== undefined) {
          topic.setOrder(order);
        }
      }
    });

    this._eventBussDispatcher.setLayoutManager(layoutManager);
    this._remoteChanges = new RemoteChanges(this, this._eventBussDispatcher, mindmap);

    // Building node graph. The render queue adds the topics to the canvas, which connects each
    // one to the layout: lay the map out once, when they all are, not once per connection ...
    const branches = mindmap.getBranches();
    const dispatcher = this._eventBussDispatcher;
    dispatcher.beginBatch();

    const nodesGraph: Topic[] = [];
    let centralTopic: Topic;
    try {
      branches.forEach((branch) => {
        const nodeGraph = this.nodeModelToTopic(branch);
        nodesGraph.push(nodeGraph);
      });

      // Place the focus on the Central Topic
      centralTopic = this.getModel().getCentralTopic();
    } catch (e) {
      dispatcher.endBatch();
      throw e;
    }
    this.goToNode(centralTopic);

    const rendered = this._canvas.enableQueueRender(false).finally(() => dispatcher.endBatch());
    return rendered.then(() => {
      // Connect relationships ...
      const relationships = mindmap.getRelationships();
      relationships.forEach((relationship) => {
        try {
          this._relationshipModelToRelationship(relationship);
        } catch (e) {
          // Skip relationships with missing topics (data consistency issue)
          console.error(
            '[Designer] Failed to create relationship - skipping.\n' +
              `  Source topic ID: ${relationship.getFromNode()}\n` +
              `  Target topic ID: ${relationship.getToNode()}\n` +
              `  Available topic IDs: [${this.getModel()
                .getTopics()
                .map((t) => t.getId())
                .join(', ')}]\n` +
              `  Error: ${e}`,
          );
        }
      });

      // Over the topics, which are already there ...
      mindmap.getStickyNotes().forEach((note) => this._drawStickyNote(note));

      // Render nodes ...
      nodesGraph.forEach((topic) => topic.setVisibility(true));

      // Enable workspace drag events ...
      this._canvas.registerEvents();

      // Initialize selection shadows if enabled
      this._unsubscribeSelectionShadows = HTMLTopicSelected.initializeSelectionShadows(this);

      // Finally, sort the map ...
      this._layoutEventBus.fireEvent('forceLayout');
      if (!this.isReadOnly() || this._options.mode === 'edition-viewer') {
        this._editedMap = new EditedMap(normalized(snapshotOf(mindmap)));
      }
      this.fireEvent('loadSuccess');
    });
  }

  /**
   * Updates the map to another version of it, changing only the topics that differ. The view, the
   * selection and what this person collapsed stay. Changes made here that it does not have are
   * lost. During a presentation it waits for its end, and only the last version counts.
   * @return resolves once the version, or a later one, is on the canvas. Rejects if it could not be
   * applied: the map has to be loaded again then.
   */
  applyRemoteChanges(next: Mindmap): Promise<void> {
    if (this._disposed) {
      return Promise.resolve();
    }
    if (this._presentation) {
      return new Promise((resolve, reject) => {
        this._pendingRemote?.resolve();
        this._pendingRemote = { next, resolve, reject };
      });
    }
    try {
      this.showMap(next);
      this._actionDispatcher.actionRunner.fireChangeEvent();
      return Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
  }

  private getRemoteChanges(): RemoteChanges {
    if (!this._remoteChanges) {
      throw new Error('No map is loaded in the designer.');
    }
    return this._remoteChanges;
  }

  /**
   * @internal Puts a version of the map on the canvas.
   * @param own the change done here that leads to it, if it is one.
   */
  showMap(next: Mindmap, own?: RemoteAction): void {
    this.getRemoteChanges().apply(next, own);
  }

  /**
   * Goes on from another version of the map, with the changes made here that it lacks on top (see
   * EditedMap.replace).
   * @return as applyRemoteChanges.
   */
  replaceMap(map: Mindmap): Promise<void> {
    if (this._disposed) {
      return Promise.resolve();
    }
    const next = normalized(map);
    if (this._editedMap) {
      this._editedMap.replace(next);
    } else {
      this._editedMap = new EditedMap(next);
    }
    return this.showEdited();
  }

  /**
   * The map with the changes made here: 'actionDone' tells each one. Somebody who views a map that
   * others edit has it too, to follow them. Undefined for a map nobody edits here.
   */
  getEditedMap(): EditedMap | undefined {
    return this._editedMap;
  }

  /** Applies changes that the API accepted, of others and of this copy, in its order. */
  acceptActions(actions: readonly AcceptedAction[]): Promise<void> {
    const shown = this._editedMap?.getShown();
    this._editedMap?.accept(actions);
    return this._editedMap?.getShown() === shown ? Promise.resolve() : this.showEdited();
  }

  /** What the API accepted already has the changes of this copy up to that number. */
  includeActions(number: number, seq: number): Promise<void> {
    this._editedMap?.include(number, seq);
    return this.showEdited();
  }

  /** Takes back a change made here that the API refused. */
  refuseAction(number: number): Promise<void> {
    this._editedMap?.refuse(number);
    return this.showEdited();
  }

  private showEdited(): Promise<void> {
    if (!this._editedMap || this._disposed) {
      return Promise.resolve();
    }
    // A topic that goes elsewhere is another one on the canvas: the text typed in it is finished.
    const editing = this.getTextEditor().getActiveTopic();
    if (editing) {
      const placeOf = (node: NodeModel | undefined): string =>
        node ? `${node.getId()}/${placeOf(node.getParent())}` : '';
      const next = this._editedMap.getShown().findNodeById(editing.getId());
      if (placeOf(next) !== placeOf(editing.getModel())) {
        this.getTextEditor().close(next !== undefined);
      }
    }
    return this.applyRemoteChanges(this._editedMap.getShown());
  }

  /** What the others are working on: nobody else may change it meanwhile. */
  setLocks(locks: readonly TopicLock[]): void {
    this._locks = locks;
  }

  getLocks(): readonly TopicLock[] {
    return this._locks;
  }

  /** Tells the person who is working on what they were about to change. */
  notifyLock(lock: TopicLock): void {
    $notify($msg('TOPIC_IN_USE').replace('{name}', lock.name));
  }

  /**
   * Whether somebody else is writing in the topic. This person is told so.
   * @internal
   */
  isContentLocked(topicId: number): boolean {
    const lock = lockOfContent(this._locks, [topicId]);
    if (lock) {
      this.notifyLock(lock);
    }
    return lock !== undefined;
  }

  /** Whether somebody else is working on the topic or its branch. This person is told so. */
  isBranchLocked(topicId: number): boolean {
    const lock =
      this._locks.length > 0
        ? lockOfBranches(this._locks, [topicId], this.getMindmap())
        : undefined;
    if (lock) {
      this.notifyLock(lock);
    }
    return lock !== undefined;
  }

  /** Abandons what this person started, as somebody else was first: the text, or the drag. */
  cancelEdition(): void {
    this.getTextEditor().close(false);
    this._dragManager?.cancel();
    this._stickyNoteDrag.cancel();
    this._topicWidthDrag.cancel();
  }

  /**
   * Shows the texts that others are typing, each in its topic, and takes off the rest. The map does
   * not change: what is applied next replaces them. Not during a presentation.
   */
  showTypings(typings: readonly Typing[]): void {
    if (!this._disposed) {
      this._remoteChanges?.showTypings(this._presentation ? [] : typings);
    }
  }

  /**
   * Get the selection shadows map
   */
  getSelectionShadows(): Map<Topic, HTMLTopicSelected> {
    return this._selectionShadows;
  }

  /**
   * Get the screen manager from the canvas
   */
  getScreenManager(): ScreenManager {
    return this._canvas.getScreenManager();
  }

  /** The loaded map. Throws before a map is loaded, and once the designer is disposed. */
  getMindmap(): Mindmap {
    if (!this._mindmap) {
      throw new Error('No map is loaded in the designer.');
    }
    return this._mindmap;
  }

  /** The loaded map, or undefined before a map is loaded (or when it failed to load). */
  findMindmap(): Mindmap | undefined {
    return this._mindmap;
  }

  changeLayout(layout: LayoutType): void {
    this._actionDispatcher.changeLayout(layout);
  }

  /**
   * Apply layout directly (internal use - no undo history)
   * @param layout - Layout type
   * @internal
   */
  applyLayout(layout: LayoutType): void {
    const mindmap = this.getMindmap();
    mindmap.setLayout(layout);

    // Update layout manager
    const layoutManager = this._eventBussDispatcher.getLayoutManager();
    layoutManager.setLayoutType(layout);

    // Update orientation on all topics
    // The DragPivot reads orientation from topics when drawing connections
    const orientation = layoutManager.getOrientation();
    this.getModel()
      .getTopics()
      .forEach((topic) => {
        topic.setOrientation(orientation);
      });

    // Reset this designer's DragPivot to clear any stale connection state (none when read-only)
    this._dragManager?.getDragPivot().reset();

    // Redraw all topics immediately (no queue rendering during editing). Each topic is
    // redrawn once, parents before children: redrawing every topic with its subtree
    // redrew each one once per ancestor.
    this.redrawAllTopics();

    // The topics have moved away from what was in view: start from the central one, as a load does.
    this.centerNode(this.getModel().getCentralTopic());
  }

  /**
   * Redraws every topic once, floating ones included, parents first, with the current theme
   * variant. It lays nothing out.
   * @internal
   */
  redrawAllTopics(): void {
    const variant = this.getThemeVariant();
    this.getModel()
      .getTopics()
      .filter((topic) => !topic.getParent())
      .forEach((root) => Designer.redrawTree(root, variant));
  }

  /**
   * Redraws a topic and its branch, collapsed or not.
   * @internal
   */
  redrawBranch(topic: Topic): void {
    Designer.redrawTree(topic, this.getThemeVariant());
  }

  /**
   * Redraws a topic and then each of its descendants once, parents first, including the
   * children of collapsed topics (a topic redraw does not recurse into those).
   */
  private static redrawTree(topic: Topic, variant: ThemeVariant): void {
    topic.redraw(variant, false);
    topic.getChildren().forEach((child) => Designer.redrawTree(child, variant));
  }

  getLayout(): LayoutType {
    return this.getMindmap().getLayout();
  }

  undo(): void {
    this._actionDispatcher.actionRunner.undo();
  }

  redo(): void {
    this._actionDispatcher.actionRunner.redo();
  }

  isReadOnly(): boolean {
    return (
      this._options.mode === 'viewonly-private' ||
      this._options.mode === 'viewonly-public' ||
      this._options.mode === 'edition-viewer'
    );
  }

  /**
   * Get the current theme variant (light/dark)
   */
  getThemeVariant(): ThemeVariant {
    return this._themeVariant;
  }

  /**
   * Initialize theme variant from editor context
   * This should be called when the Designer is created to sync with editor theme
   */
  initializeThemeVariant(editorThemeMode: 'light' | 'dark'): void {
    if (this._disposed) {
      return;
    }
    const variant = editorThemeMode === 'dark' ? 'dark' : 'light';
    this._themeVariant = variant;

    // If mindmap is already loaded, apply the theme variant immediately
    if (this._mindmap && this.getModel()) {
      this.refreshThemeVariant();
    }
  }

  /**
   * Set the theme variant and refresh the mindmap
   *
   * Integration with editor theme toggle:
   * ```typescript
   * // 1. Initialize theme variant when Designer is created
   * const designer = model.getDesigner();
   * designer.initializeThemeVariant(currentEditorThemeMode);
   *
   * // 2. Update theme variant when user toggles theme
   * const newThemeMode = themeContext.mode; // from useTheme()
   * designer.setThemeVariant(newThemeMode === 'dark' ? 'dark' : 'light');
   * ```
   */
  setThemeVariant(variant: ThemeVariant): void {
    if (this._disposed) {
      return;
    }
    if (this._themeVariant !== variant) {
      this._themeVariant = variant;

      // Check if mindmap is loaded
      if (this._mindmap && this.getModel()) {
        this.refreshThemeVariant();
      }
      // Note: We don't need to store the variant for later application
      // because the editor's useEffect will call this method again
      // when the mindmap is loaded and the designer is ready
    }
  }

  /**
   * Re-renders the canvas and the topics with the current theme variant: the variant is
   * set on every topic first, then each topic is redrawn once and the map is laid out once.
   */
  private refreshThemeVariant(): void {
    if (this._mindmap) {
      // Re-render canvas with new theme variant
      this.applyCanvasStyle();

      // Every tree: the central topic's and the floating topics' ...
      const roots = this.getModel()
        .getTopics()
        .filter((topic) => !topic.getParent());
      if (roots.length > 0) {
        roots.forEach((root) => Designer.setTreeThemeVariant(root, this._themeVariant));
        roots.forEach((root) => Designer.redrawTree(root, this._themeVariant));

        // Force a layout refresh to ensure all changes are applied
        this._layoutEventBus.fireEvent('forceLayout');
      }
    }
  }

  /**
   * Sets the theme variant on a topic and all its descendants.
   */
  private static setTreeThemeVariant(topic: Topic, variant: ThemeVariant): void {
    topic.setThemeVariant(variant);
    topic.getChildren().forEach((child) => Designer.setTreeThemeVariant(child, variant));
  }

  nodeModelToTopic(nodeModel: NodeModel): Topic {
    const children = childrenToConnect(nodeModel.getChildren());

    const result = this._buildNodeGraph(nodeModel, this.isReadOnly());
    result.setVisibility(false);

    // Set the current theme variant on the topic
    result.setThemeVariant(this._themeVariant);

    this._canvas.append(result);
    children.forEach((child) => {
      if (child) {
        this.nodeModelToTopic(child);
      }
    });
    return result;
  }

  changeTheme(id: ThemeType): void {
    this._actionDispatcher.changeTheme(id);
  }

  /**
   * Apply theme directly (internal use - no undo history)
   * @param id - Theme ID
   * @internal
   */
  applyTheme(id: ThemeType): void {
    // Save theme to mindmap for persistence
    const mindmap = this.getMindmap();
    mindmap.setTheme(id);

    // Re-render with new theme (preserves custom canvas style if it exists)
    this.applyCanvasStyle();

    // Every tree: the central topic's and the floating topics'.
    this.redrawAllTopics();
  }

  /**
   * Set canvas style through action dispatcher (undoable)
   * @param style - Canvas style configuration
   */
  setCanvasStyle(style: CanvasStyleType | undefined): void {
    this._actionDispatcher.changeCanvasStyle(style);
  }

  /**
   * Apply canvas style directly (internal use - no undo history)
   * This method always reads from the model and merges with theme defaults for rendering.
   * It does NOT persist to the model - only commands should do that.
   * @internal
   */
  applyCanvasStyle(): void {
    if (this._disposed) {
      return;
    }
    const mindmap = this.getMindmap();
    const customStyle = mindmap.getCanvasStyle();

    // Get theme defaults
    const themeId = mindmap.getTheme();
    const theme = ThemeFactory.createById(themeId, this._themeVariant);
    const themeStyle = this._convertThemeToCanvasStyle(theme);

    // Merge custom style with theme defaults (same pattern as Topic.getBackgroundColor)
    const resolved = {
      backgroundColor: customStyle?.backgroundColor ?? themeStyle.backgroundColor,
      backgroundPattern: customStyle?.backgroundPattern ?? themeStyle.backgroundPattern,
      backgroundGridSize: customStyle?.backgroundGridSize ?? themeStyle.backgroundGridSize,
      backgroundGridColor: customStyle?.backgroundGridColor ?? themeStyle.backgroundGridColor,
    };

    // overflow: clip, as MindplotWebComponent sets it: the canvas never scrolls.
    let cssStyle = `position: relative;
      left: 0;
      width: 100%;
      height: 100%;
      border: 0;
      overflow: clip;
      opacity: 1;
      background-color: ${resolved.backgroundColor};
      -webkit-user-select: none;
      -moz-user-select: none;
      -ms-user-select: none;
      user-select: none;`;

    switch (resolved.backgroundPattern) {
      case 'grid':
        cssStyle += `
          background-image: linear-gradient(${resolved.backgroundGridColor} 1px, transparent 1px),
            linear-gradient(to right, ${resolved.backgroundGridColor} 1px, ${resolved.backgroundColor} 1px);
          background-size: ${resolved.backgroundGridSize}px ${resolved.backgroundGridSize}px;`;
        break;
      case 'dots':
        cssStyle += `
          background-image: radial-gradient(circle, ${resolved.backgroundGridColor} 1px, transparent 1px);
          background-size: ${resolved.backgroundGridSize}px ${resolved.backgroundGridSize}px;`;
        break;
      case 'solid':
      default:
        // Just solid background color, no additional styling needed
        break;
    }

    this._canvas.setBackgroundStyle(cssStyle);
  }

  /**
   * Convert theme canvas style properties to Designer canvas style format
   * @private
   * @param theme - The theme instance
   * @return Canvas style object for Designer
   */
  private _convertThemeToCanvasStyle(theme: Theme): CanvasStyleType {
    const backgroundColor = theme.getCanvasBackgroundColor();
    const gridColor = theme.getCanvasGridColor();
    const showGrid = theme.getCanvasShowGrid();
    const gridPattern = theme.getCanvasGridPattern();

    return {
      backgroundColor,
      backgroundPattern: showGrid && gridColor ? gridPattern : 'solid',
      backgroundGridSize: 20, // Default grid size
      backgroundGridColor: gridColor || '#ebe9e7', // Default grid color
    };
  }

  /**
   * @private
   * @param {mindplot.model.RelationshipModel} model
   * @return {mindplot.Relationship} the relationship created to the model
   * @throws will throw an error if model is null or undefined
   */
  private _relationshipModelToRelationship(model: RelationshipModel): Relationship {
    $assert(model, 'Node model can not be null');

    const result = this._buildRelationshipShape(model);

    const sourceTopic = result.getSourceTopic();
    sourceTopic.addRelationship(result);

    const targetTopic = result.getTargetTopic();
    targetTopic.addRelationship(result);

    result.setVisibility(sourceTopic.isVisible() && targetTopic.isVisible());

    // Relationship.addToWorkspace puts it below the topics and the relationships already there
    this._canvas.append(result);
    return result;
  }

  addRelationship(model: RelationshipModel): Relationship {
    const mindmap = this.getMindmap();

    // Validate topics exist before adding relationship
    const sourceId = model.getFromNode();
    const targetId = model.getToNode();
    const sourceTopic = this.getModel().findTopicById(sourceId);
    const targetTopic = this.getModel().findTopicById(targetId);

    if (!sourceTopic || !targetTopic) {
      const error = new Error(
        'Cannot create relationship - topic not found in designer model.\n' +
          `  Source topic ID: ${sourceId} (${sourceTopic ? 'found' : 'NOT FOUND'})\n` +
          `  Target topic ID: ${targetId} (${targetTopic ? 'found' : 'NOT FOUND'})\n` +
          `  Available topic IDs: [${this.getModel()
            .getTopics()
            .map((t) => t.getId())
            .join(', ')}]`,
      );
      console.error(`[Designer.addRelationship] ${error.message}`);
      throw error;
    }

    mindmap.addRelationship(model);
    const result = this._relationshipModelToRelationship(model);
    // It was put behind everything.
    this._boundaries.moveToBack();
    return result;
  }

  /**
   * deletes the relationship from the linked topics, DesignerModel, Workspace and Mindmap
   * @param {mindplot.Relationship} rel the relationship to delete
   */
  deleteRelationship(rel: Relationship): void {
    const sourceTopic = rel.getSourceTopic();
    sourceTopic.deleteRelationship(rel);

    const targetTopic = rel.getTargetTopic();
    targetTopic.deleteRelationship(rel);

    this.getModel().removeRelationship(rel);

    // Properly remove all relationship components from workspace
    rel.removeFromWorkspace(this._canvas);

    const mindmap = this.getMindmap();
    mindmap.deleteRelationship(rel.getModel());
  }

  private _buildRelationshipShape(model: RelationshipModel): Relationship {
    const dmodel = this.getModel();

    const sourceTopicId = model.getFromNode();
    const sourceTopic = dmodel.findTopicById(sourceTopicId);

    const targetTopicId = model.getToNode();
    const targetTopic = dmodel.findTopicById(targetTopicId);

    // Validate both source and target topics exist
    $assert(
      sourceTopic,
      `sourceTopic could not be found:${sourceTopicId},${dmodel.getTopics().map((e) => e.getId())}`,
    );
    $assert(
      targetTopic,
      `targetTopic could not be found:${targetTopicId},${dmodel.getTopics().map((e) => e.getId())}`,
    );

    // Build relationship line (sourceTopic and targetTopic are guaranteed non-null by asserts above)
    const result = new Relationship(sourceTopic, targetTopic, model);
    result.addEvent('ontblur', () => this._onSelectionChange());
    result.addEvent('ontfocus', () => this._onSelectionChange());

    // Append it to the workspace ...
    dmodel.addRelationship(result);

    return result;
  }

  private _clearFocusRecursively(node: Topic): void {
    if (node.isOnFocus()) {
      node.setOnFocus(false);
    }

    node.getChildren().forEach((child) => this._clearFocusRecursively(child));
  }

  removeTopic(node: Topic): void {
    if (!node.isCentralTopic()) {
      const parent = node.getParent();
      this._removeTopicTree(node);

      // Only the removed topic hands the focus over: its descendants are gone with it.
      if (parent) {
        this.goToNode(parent);
      }
    }
  }

  /**
   * Takes a topic and its branch off the map, leaving the view where it is.
   * @internal
   */
  removeBranch(node: Topic): void {
    this._removeTopicTree(node);
  }

  private _removeTopicTree(node: Topic): void {
    this._clearFocusRecursively(node);
    // Ensure any inline editors bound to this topic or its descendants are closed before removal
    node.closeEditors();
    this._topicWidthDrag.cancel(node);
    node.disconnect(this._canvas);

    // remove children
    let [child] = node.getChildren();
    while (child) {
      this._removeTopicTree(child);
      [child] = node.getChildren();
    }

    this._canvas.removeChild(node);
    this.getModel().removeTopic(node);

    // Delete this node from the model...
    const model = node.getModel();
    model.deleteNode();
  }

  private _resetEdition() {
    const screenManager = this._canvas.getScreenManager();
    screenManager.fireEvent('update');
    screenManager.fireEvent('mouseup');
    this._relPivot.dispose();
  }

  deleteSelectedEntities() {
    // Is there some action in progress ?.
    this._resetEdition();

    const topics = this.getModel().filterSelectedTopics();
    const relation = this.getModel().filterSelectedRelationships();
    const stickyNoteIds = this.getModel()
      .filterSelectedStickyNotes()
      .map((note) => note.getId());
    if (topics.length <= 0 && relation.length <= 0 && stickyNoteIds.length <= 0) {
      // If there are more than one node selected,
      $notify($msg('ENTITIES_COULD_NOT_BE_DELETED'));
      return;
    }
    if (topics.length === 1 && topics[0]?.isCentralTopic() && stickyNoteIds.length === 0) {
      $notify($msg('CENTRAL_TOPIC_CAN_NOT_BE_DELETED'));
      return;
    }

    // If the central topic has been selected, I must filter ir
    const topicIds = topics
      .filter((topic) => !topic.isCentralTopic())
      .map((topic) => topic.getId());

    const relIds = relation.map((rel) => rel.getId());

    // Finally delete the topics ...
    if (topicIds.length > 0 || relIds.length > 0 || stickyNoteIds.length > 0) {
      this._actionDispatcher.deleteEntities(topicIds, relIds, stickyNoteIds);
    }
  }

  changeFontFamily(font: string | undefined) {
    const topicsIds = this.getModel().filterTopicsIds();
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeFontFamilyToTopic(topicsIds, font);
    }
  }

  changeFontStyle(): void {
    const topicsIds = this.getModel().filterTopicsIds();
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeFontStyleToTopic(topicsIds);
    }
  }

  changeFontColor(color: string | undefined): void {
    const topicsIds = this.getModel().filterTopicsIds();

    if (topicsIds.length > 0) {
      this._actionDispatcher.changeFontColorToTopic(topicsIds, color);
    }
  }

  changeBackgroundColor(color: string | undefined): void {
    const validateFunc = (topic: Topic) => topic.getShapeType() !== 'line';
    const validateError = 'Color can not be set to line topics.';

    const topicsIds = this.getModel().filterTopicsIds(validateFunc, validateError);
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeBackgroundColorToTopic(topicsIds, color);
    }
  }

  changeBorderColor(color: string | undefined) {
    const validateFunc = (topic: Topic) => topic.getShapeType() !== 'line';
    const validateError = 'Color can not be set to line topics.';
    const topicsIds = this.getModel().filterTopicsIds(validateFunc, validateError);
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeBorderColorToTopic(topicsIds, color);
    }
  }

  changeBorderStyle(style: string | undefined) {
    const validateFunc = (topic: Topic) => topic.getShapeType() !== 'line';
    const validateError = 'Border style can not be set to line topics.';
    const topicsIds = this.getModel().filterTopicsIds(validateFunc, validateError);
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeBorderStyleToTopic(topicsIds, style);
    }
  }

  /** Changes the boundary around the branch of each selected topic; undefined takes it off. */
  changeBoundary(change: BoundaryChange | undefined): void {
    const topicsIds = this.getModel().filterTopicsIds(
      (topic) => !topic.isCentralTopic(),
      $msg('CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY'),
    );
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeBoundaryToTopic(topicsIds, change);
    }
  }

  changeFontSize(size: number) {
    const topicsIds = this.getModel().filterTopicsIds();
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeFontSizeToTopic(topicsIds, size);
    }
  }

  changeImageEmojiChar(imageEmojiChar: string | undefined): void {
    console.log('Designer.changeImageEmojiChar called with:', imageEmojiChar);
    const topicsIds = this.getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getId());
    console.log('Selected topic IDs for image emoji change:', topicsIds);
    if (topicsIds.length > 0) {
      console.log('Calling changeImageEmojiCharToTopic with:', topicsIds, imageEmojiChar);
      this._actionDispatcher.changeImageEmojiCharToTopic(topicsIds, imageEmojiChar);
    } else {
      console.log('No topics selected for image emoji change');
    }
  }

  changeImageGalleryIconName(imageGalleryIconName: string | undefined): void {
    console.log('Designer.changeImageGalleryIconName called with:', imageGalleryIconName);
    const topicsIds = this.getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getId());
    console.log('Selected topic IDs for image gallery change:', topicsIds);
    if (topicsIds.length > 0) {
      console.log(
        'Calling changeImageGalleryIconNameToTopic with:',
        topicsIds,
        imageGalleryIconName,
      );
      this._actionDispatcher.changeImageGalleryIconNameToTopic(topicsIds, imageGalleryIconName);
    } else {
      console.log('No topics selected for image gallery change');
    }
  }

  changeShapeType(shape: TopicShapeType | undefined): void {
    const validateFunc = (topic: Topic) =>
      !(topic.getType() === 'CentralTopic' && (shape === 'line' || shape === 'none'));

    const validateError = $msg('CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED');
    const topicsIds = this.getModel().filterTopicsIds(validateFunc, validateError);
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeShapeTypeToTopic(topicsIds, shape);
    }
  }

  changeConnectionStyle(type: LineType | undefined): void {
    const topicsIds = this.getModel()
      .filterSelectedTopics()
      .map((t) => t.getId());
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeConnectionStyleToTopic(topicsIds, type);
    }
  }

  changeConnectionColor(value: string | undefined): void {
    const topicsIds = this.getModel()
      .filterSelectedTopics()
      .map((t) => t.getId());
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeConnectionColorToTopic(topicsIds, value);
    }
  }

  changeRelationshipColor(value: string | undefined): void {
    const relationships = this.getModel().filterSelectedRelationships();
    if (relationships.length > 0) {
      this._actionDispatcher.changeRelationshipColor(relationships, value);
    }
  }

  changeRelationshipStrokeStyle(strokeStyle: StrokeStyle): void {
    const relationships = this.getModel().filterSelectedRelationships();
    if (relationships.length > 0) {
      this._actionDispatcher.changeRelationshipStrokeStyle(relationships, strokeStyle);
    }
  }

  changeRelationshipEndArrow(value: boolean): void {
    const relationships = this.getModel().filterSelectedRelationships();
    if (relationships.length > 0) {
      this._actionDispatcher.changeRelationshipEndArrow(relationships, value);
    }
  }

  changeRelationshipStartArrow(value: boolean): void {
    const relationships = this.getModel().filterSelectedRelationships();
    if (relationships.length > 0) {
      this._actionDispatcher.changeRelationshipStartArrow(relationships, value);
    }
  }

  changeFontWeight(): void {
    const topicsIds = this.getModel().filterTopicsIds();
    if (topicsIds.length > 0) {
      this._actionDispatcher.changeFontWeightToTopic(topicsIds);
    }
  }

  /** Whether the tasks are summed up as far as the central topic, or only where there is a task. */
  isTasksToCentral(): boolean {
    return this.getMindmap().isTasksToCentral();
  }

  setTasksToCentral(value: boolean): void {
    if (value !== this.isTasksToCentral()) {
      this._actionDispatcher.changeTasksToCentral(value);
    }
  }

  /**
   * Makes the selected topics tasks, or no longer tasks when they all are. One with tasks under it
   * sums them up for as long as it is a task; when every topic does (isTasksToCentral), it is left
   * alone.
   */
  toggleTask(): void {
    const topics = this._topicsForTask((topic) => !topic.isTaskSumFixed());
    const others = topics.filter((topic) => topic.getTask() === undefined);
    if (others.length > 0) {
      this._changeTask(others, { progress: NOT_STARTED });
    } else {
      this._changeTask(topics, undefined);
    }
  }

  /**
   * Gives a progress (0 to 100) to the selected topics: the ones that are not tasks become one. The
   * topics whose progress is worked out from their subtopics are left alone.
   */
  setTaskProgress(progress: number): void {
    this._changeTask(
      this._topicsForTask((topic) => !topic.isTaskProgressDerived()),
      { progress },
    );
  }

  /** The selected topics that `canChange`. When none of them can, it says why. */
  private _topicsForTask(canChange: (topic: Topic) => boolean): Topic[] {
    const selected = this.getModel().filterSelectedTopics();
    const result = selected.filter(canChange);
    if (selected.length > 0 && result.length === 0) {
      $notify($msg('TASK_PROGRESS_IS_DERIVED'));
    }
    return result;
  }

  private _changeTask(topics: Topic[], change: TaskChange | undefined): void {
    if (topics.length > 0) {
      this._actionDispatcher.changeTaskToTopic(
        topics.map((topic) => topic.getId()),
        change,
      );
    }
  }

  /**
   * Gives a priority or a due date to the selected topics, or clears it when it is undefined. The
   * ones that are not tasks become one, not started.
   */
  changeTask(change: Omit<TaskChange, 'progress'>): void {
    const clears = Object.values(change).every((value) => value === undefined);
    const topics = this.getModel()
      .filterSelectedTopics()
      // Nothing to clear: clearing must not make a topic a task.
      .filter((topic) => !clears || topic.getTask() !== undefined);
    this._changeTask(topics, change);
  }

  /** Brings the progress shown by every topic up to date, after a change of the map. */
  refreshTaskIcons(): void {
    const cache: TaskProgressCache = new Map();
    this.getModel()
      .getTopics()
      .forEach((topic) => topic.refreshTaskIcon(cache));
    this._hideCompleted();
  }

  /** Hides the finished topics if they are to be hidden, and shows the others. */
  private _hideCompleted(): void {
    this.getModel()
      .getTopics()
      .forEach((topic) =>
        topic.setHiddenAsCompleted(this._completedHidden && topic.isTaskCompleted()),
      );
  }

  /** Whether the finished topics are hidden. */
  isCompletedHidden(): boolean {
    return this._completedHidden;
  }

  /**
   * Hides the finished topics with their branches, or shows them again. It is a way to see the map,
   * not a change of it: it is neither saved nor undone.
   */
  setCompletedHidden(hidden: boolean): void {
    if (this._completedHidden === hidden) {
      return;
    }
    this._completedHidden = hidden;
    this._batchSelection(() => this._hideCompleted());
    this._layoutEventBus.fireEvent('forceLayout');
    this.fireEvent('completedHidden', { hidden });
  }

  /** How many topics show as finished. */
  countCompletedTopics(): number {
    return this.getModel()
      .getTopics()
      .filter((topic) => topic.isTaskCompleted()).length;
  }

  /** A hidden topic the user goes to has to be seen: the finished topics are shown again. */
  private _showIfHidden(node: Topic): void {
    if (node.isInHiddenBranch()) {
      this.setCompletedHidden(false);
    }
  }

  addIconType(type: 'image' | 'emoji', iconType: string): void {
    // The icons of the progress of a task are not ones to add: they are its progress.
    const progress = type === 'image' ? progressOfIcon(iconType) : undefined;
    if (progress !== undefined) {
      this.setTaskProgress(progress);
      return;
    }

    const topicsIds = this.getModel().filterTopicsIds();
    const featureType: FeatureType = type === 'emoji' ? 'eicon' : 'icon';

    this._actionDispatcher.addFeatureToTopic(topicsIds, featureType, {
      id: iconType,
    });
  }

  addLink(): void {
    const model = this.getModel();
    const topic = model.selectedTopic();
    if (topic) {
      this.fireEvent('featureEdit', { event: 'link', topic });
      this.closeNodeEditors();
    }
  }

  addNote(): void {
    const model = this.getModel();
    const topic = model.selectedTopic();
    if (topic) {
      this.fireEvent('featureEdit', { event: 'note', topic });
      this.closeNodeEditors();
    }
  }

  /**
   * Focuses the node and brings it into view. By default it pans by the minimum
   * needed to clear the viewport padding (`ensureVisible`), which is what
   * keyboard navigation wants. With `center` it instead parks the node in the
   * middle of the viewport -- used when arriving from a per-node deep link,
   * where there is no previous viewport worth preserving.
   */
  goToNode(node: Topic, center = false): void {
    this._showIfHidden(node);
    this._batchSelection(() => this._selectOnly(node));
    this._panToNode(node, center);
  }

  /** Selects the node and unselects every other entity. */
  private _selectOnly(node: Topic): void {
    node.setOnFocus(true);
    this.onObjectFocusEvent(node);
  }

  private _panToNode(node: Topic, center: boolean): void {
    if (center) {
      this.centerNode(node);
    } else {
      this.ensureNodeVisible(node);
    }
  }

  /**
   * Pans the viewport so the node sits at its centre, without changing focus.
   */
  centerNode(node: Topic): void {
    this._canvas.centerOnPosition(node.getPosition());
  }

  /**
   * Expands every collapsed ancestor of the node, deselects the current
   * selection, then focuses and pans to the node -- the sequence keyboard
   * navigation already relies on (via DesignerKeyboard) to reveal a node
   * hidden inside a collapsed branch.
   *
   * `center` is forwarded to `goToNode`; it defaults to false so the existing
   * keyboard-navigation call sites keep their minimal-pan behaviour.
   */
  revealNode(node: Topic, center = false): void {
    this._showIfHidden(node);
    const collapsedAncestorIds = getCollapsedAncestorIds(node);
    if (collapsedAncestorIds.length > 0) {
      this.getActionDispatcher().shrinkBranch(collapsedAncestorIds, false);
    }
    // One change of the selection, then the pan: as goToNode, once the selection is cleared.
    this._batchSelection(() => {
      this.deselectAll();
      this._selectOnly(node);
    });
    this._panToNode(node, center);
  }

  /**
   * Moves a topic within the tree: 'up'/'down' reorder it among its siblings,
   * 'outdent'/'indent' change which topic it hangs off.
   *
   * Structural rather than spatial, because the layout manager owns position --
   * nudging coordinates would just be laid out away. Returns false when the
   * move is unavailable (already first among siblings, no level to rise to,
   * and so on) so a caller can decide whether that warrants feedback.
   *
   * Goes through dragTopic, which is the same path mouse dragging uses, so the
   * move lands on the undo stack as a single DragTopicCommand.
   */
  moveTopicInTree(topic: Topic, move: TopicMove): boolean {
    if (this.isReadOnly()) {
      return false;
    }

    const target = resolveTopicMove(topic, move);
    if (!target) {
      return false;
    }

    const layoutManager = this._eventBussDispatcher.getLayoutManager();
    const dispatcher = this.getActionDispatcher();

    if (target.kind === 'reorder') {
      dispatcher.dragTopic(topic.getId(), topic.getPosition(), target.order, target.parent);
    } else {
      // Ask the layout where a child of the new parent belongs, rather than
      // inventing a position the sorter would immediately override. An outdented
      // topic goes right after its old parent, on its side.
      const predicted = layoutManager.predict(target.parent.getId(), undefined, undefined);
      const afterOrder = target.after?.getOrder();
      const order =
        afterOrder !== undefined
          ? layoutManager.getOrderAfter(target.parent.getId(), afterOrder)
          : predicted.order;
      dispatcher.dragTopic(topic.getId(), predicted.position, order, target.parent);
    }

    // Indenting under a collapsed sibling would hide the topic the user just
    // moved, so make sure it stays on screen and selected.
    this.revealNode(topic);
    return true;
  }

  // Editing a given topic, rather than the selection: what an outline of the map does. Each
  // call is one undo step, and does nothing on a read-only map.

  /**
   * Adds a child to `parent` where the map adds one (Tab on the map), with `text`, and selects
   * it. A collapsed parent is expanded in the same undo step. Answers the new topic's id, or
   * undefined when the map is read-only.
   */
  addChildTopic(parent: Topic, text?: string): number | undefined {
    if (this.isReadOnly()) {
      return undefined;
    }
    const model = this._createChildModel(parent);
    if (text !== undefined) {
      model.setText(text);
    }
    this._actionDispatcher.addTopics([model], [parent.getId()]);
    return model.getId();
  }

  /**
   * Adds a sibling right after `topic`, or right before it with `before`, with `text`, and
   * selects it. A topic with no parent (the central topic, a floating topic) gets a child
   * instead, as Enter does on the map. Answers the new topic's id, or undefined when the map
   * is read-only.
   */
  addSiblingTopic(
    topic: Topic,
    options: { before?: boolean; text?: string } = {},
  ): number | undefined {
    if (this.isReadOnly()) {
      return undefined;
    }
    const parent = topic.getOutgoingConnectedTopic();
    if (!parent) {
      return this.addChildTopic(topic, options.text);
    }
    const model = this._createSiblingModel(topic, options.before ?? false);
    if (!model) {
      return undefined;
    }
    if (options.text !== undefined) {
      model.setText(options.text);
    }
    this._actionDispatcher.addTopics([model], [parent.getId()]);
    return model.getId();
  }

  /**
   * Adds `branches` (topics with their children, as pasted from an outline) right after
   * `topic`, in their order, as one undo step; a topic with no parent (the central topic)
   * gets them as children. Answers the ids of the topics at the top of each branch, none when
   * the map is read-only.
   */
  addBranchesAfter(topic: Topic, branches: TopicBranch[]): number[] {
    if (this.isReadOnly() || branches.length === 0) {
      return [];
    }
    const parent = topic.getOutgoingConnectedTopic();
    const target = parent ?? topic;
    const layoutManager = this._eventBussDispatcher.getLayoutManager();
    const predicted = layoutManager.predict(target.getId(), undefined, undefined);

    // Each insert shifts the siblings from its order on: increasing orders keep the branches in
    // their pasted order, right after the topic.
    let orders: number[];
    if (parent) {
      let order = topic.getOrder() ?? predicted.order;
      orders = branches.map(() => {
        order = layoutManager.getOrderAfter(parent.getId(), order);
        return order;
      });
    } else {
      orders = layoutManager.getOrdersForNewChildren(topic.getId(), branches.length);
    }

    const mindmap = topic.getModel().getMindmap();
    const build = (branch: TopicBranch, order: number | undefined): NodeModel => {
      const model = mindmap.createNode();
      if (branch.text.trim().length > 0) {
        model.setText(branch.text);
      }
      model.setPosition(predicted.position.x, predicted.position.y);
      model.setOrder(order);
      branch.children.forEach((child, index) => model.append(build(child, index)));
      return model;
    };
    const models = branches.map((branch, index) => build(branch, orders[index]));
    this._actionDispatcher.addTopics(
      models,
      models.map(() => target.getId()),
    );
    return models.map((model) => model.getId());
  }

  /**
   * Sets the text of `topic` (topic text is plain; its font and colour stay); empty or blank
   * text clears it. Answers false, changing nothing, when the map is read-only or the text is
   * the same.
   */
  renameTopic(topic: Topic, text: string): boolean {
    if (this.isReadOnly()) {
      return false;
    }
    const newText = text.trim().length === 0 ? undefined : text;
    if (topic.getModel().getText() === newText) {
      return false;
    }
    this._actionDispatcher.changeTextToTopic([topic.getId()], text);
    return true;
  }

  /**
   * Collapses or expands the branch of `topic`. Answers false, changing nothing, when the map
   * is read-only, the topic is the central one or has no children, or the branch is already
   * so.
   */
  setBranchCollapsed(topic: Topic, collapsed: boolean): boolean {
    if (
      this.isReadOnly() ||
      topic.isCentralTopic() ||
      topic.getChildren().length === 0 ||
      topic.areChildrenShrunken() === collapsed
    ) {
      return false;
    }
    this._actionDispatcher.shrinkBranch([topic.getId()], collapsed);
    return true;
  }

  /**
   * Deletes `topics` with their branches, in one undo step. The central topic is never
   * deleted. Answers false, changing nothing, when the map is read-only or no topic is left
   * to delete.
   */
  deleteTopics(topics: Topic[]): boolean {
    if (this.isReadOnly()) {
      return false;
    }
    const ids = topics.filter((topic) => !topic.isCentralTopic()).map((topic) => topic.getId());
    if (ids.length === 0) {
      return false;
    }
    this._actionDispatcher.deleteEntities(ids, []);
    return true;
  }

  private ensureNodeVisible(node: Topic): void {
    const canvas = this._canvas;
    if (!canvas) {
      return;
    }

    // A topic focused before the layout places it (AddTopicCommand) has its parent's position.
    const position = node.getPosition();
    const size = node.getSize();
    const bounds = {
      left: position.x - size.width / 2,
      right: position.x + size.width / 2,
      top: position.y - size.height / 2,
      bottom: position.y + size.height / 2,
    };

    canvas.ensureVisible(bounds);
  }

  private _registerAutoPanOnFocus(): void {
    this._autoPanOnFocusListener = (nodeModel: NodeModel) => {
      const topic = this.getModel().findTopicByModel(nodeModel);
      if (topic && this._selectionBatch) {
        // Pan once, when the batch ends ...
        this._selectionBatch.panTo = topic;
      } else if (topic) {
        this.ensureNodeVisible(topic);
      }
    };
    this._layoutEventBus.addEvent('topicSelected', this._autoPanOnFocusListener);
  }

  /**
   * Releases what the designer registered outside its own objects: the handlers on its
   * LayoutEventBus (a topic or the host may still hold the bus), the keyboard, a topic drag in
   * progress, the canvas listeners on the window and the container, the canvas SVG, and the
   * ActionDispatcher instance if it still points at this designer.
   *
   * The PersistenceManager instance is kept: MindplotWebComponent saves the map
   * through it after the designer is disposed.
   *
   * The model is left intact, so that the map can still be read and saved (the editor flushes
   * pending changes after the component is removed).
   */
  dispose(): void {
    if (this._disposed) {
      return;
    }
    this._presentation?.stop();
    this._disposed = true;

    // The text editor is appended to the page, outside the canvas ...
    this._topicEventDispatcher.closeFor(this);

    if (this._unsubscribeSelectionShadows) {
      this._unsubscribeSelectionShadows();
      this._unsubscribeSelectionShadows = undefined;
    }
    HTMLTopicSelected.cleanupSelectionShadows(this);

    if (this._autoPanOnFocusListener) {
      this._layoutEventBus.removeEvent('topicSelected', this._autoPanOnFocusListener);
      this._autoPanOnFocusListener = undefined;
    }
    this._cancelPanOnRelease?.();
    this._eventBussDispatcher.dispose();
    this._layoutEventBus.removeEvent('laidOut', this._drawBoundaries);

    if (this._keyboard) {
      this._keyboard.dispose();
      this._keyboard = undefined;
    }

    if (this._wheelListener) {
      this.getContainer().removeEventListener('wheel', this._wheelListener);
      this._wheelListener = undefined;
    }

    this._touchGestures?.dispose();
    this._touchGestures = undefined;
    if (this._keyboardListener) {
      window.visualViewport?.removeEventListener('resize', this._keyboardListener);
      this._keyboardListener = undefined;
    }

    if (this._fontLoadListener) {
      const { fonts } = document as { fonts?: Pick<FontFaceSet, 'removeEventListener'> };
      fonts?.removeEventListener('loadingdone', this._fontLoadListener);
      this._fontLoadListener = undefined;
    }
    if (this._fontLoadFrame !== undefined) {
      cancelAnimationFrame(this._fontLoadFrame);
      this._fontLoadFrame = undefined;
    }

    // Read-only designers have no drag manager ...
    this._dragManager?.cancel();
    this._stickyNoteDrag.cancel();
    this._topicWidthDrag.cancel();
    this._canvas.dispose();

    ActionDispatcher.clearInstance(this._actionDispatcher);
  }

  /** The language of the user, as the host gave it. */
  getLocale(): string {
    return this._options.locale ?? 'en';
  }

  isDisposed(): boolean {
    return this._disposed;
  }

  /**
   * Presents the map, slide by slide (see Presentation), ending the presentation already running,
   * if any. The map must be loaded.
   */
  startPresentation(options?: PresentationOptions): Presentation {
    this._presentation?.stop();
    // Its slides are the whole map: the finished topics are hidden again when it ends.
    this._hideCompletedAfterPresentation = this._completedHidden;
    this.setCompletedHidden(false);
    this._presentation = new Presentation(this, options);
    return this._presentation;
  }

  /** The presentation running, if any. */
  getPresentation(): Presentation | undefined {
    return this._presentation;
  }

  /** Called by a presentation as it ends. */
  presentationEnded(presentation: Presentation): void {
    if (this._presentation === presentation) {
      this._presentation = undefined;
      this.setCompletedHidden(this._hideCompletedAfterPresentation);

      const pending = this._pendingRemote;
      this._pendingRemote = undefined;
      if (pending) {
        this.applyRemoteChanges(pending.next).then(pending.resolve, pending.reject);
      }
    }
  }

  /** What the canvas shows now, to put back with restoreView. */
  captureView(): DesignerView {
    return {
      viewport: this._canvas.getViewportTarget(),
      zoom: this.getModel().getZoom(),
      lastFit: this._lastFit,
    };
  }

  /** Shows a view captureView gave, at once, and repeats its fit on a resize, if it had one. */
  restoreView(view: DesignerView): void {
    this.getModel().setZoom(view.zoom);
    this._canvas.setViewport(view.viewport);
    this._lastFit = view.lastFit;
  }

  getWorkSpace(): Canvas {
    return this._canvas;
  }

  public get cleanScreen(): () => void {
    return this._cleanScreen;
  }

  public set cleanScreen(value: () => void) {
    this._cleanScreen = value;
  }
}

export default Designer;
