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
import {
  Designer,
  MindplotWebComponent,
  PersistenceManager,
  DesignerModel,
  WidgetBuilder,
} from '@wisemapping/mindplot';
import type {
  DesignerEvents,
  DoneAction,
  FeatureEditEvent,
  PersistenceError,
  RefreshResult,
} from '@wisemapping/mindplot';
import Capability from '../../action/capability';
import { trackEditorInteraction } from '../../../utils/analytics';
import debounce from 'lodash/debounce';

/** Without changes for this long, the autosave saves the map. */
const AUTOSAVE_MS = 15000;

/** The longest a change waits for the autosave, while the user keeps editing. */
const AUTOSAVE_MAX_MS = 30000;

/**
 * The same while other people follow the map: a change is saved as soon as it is done. The short
 * wait puts together the updates of a single action.
 */
const LIVE_SAVE_MS = 50;
const LIVE_SAVE_MAX_MS = 1000;

/** How long to wait to send again a live save that failed. */
const LIVE_RETRY_MS = 5000;

/** Why sending the same save again is no use: its user has to do something first. */
const FINAL_ERRORS: readonly unknown[] = [
  'auth',
  'forbidden',
  'conflict',
] satisfies PersistenceError['errorType'][];

type AutoSave = { designer: Designer; onChange: () => void; cancel: () => void };

class Editor {
  private component: MindplotWebComponent;

  private pendingFlushPromise: Promise<void> | undefined;

  private beforeUnloadHandler: (() => void) | undefined;

  // The debounced autosave and the designer it listens on, released by dispose() ...
  private autoSave: AutoSave | undefined;

  // Whether other people follow the map as it is edited: see setLiveSaving.
  private liveSaving = false;

  // The live save being sent, and whether the map changed again meanwhile.
  private liveSave: 'none' | 'sending' | 'sending-outdated' = 'none';

  private liveRetryTimer: number | undefined;

  // The designer loadMindmap built, disposed by dispose() ...
  private designer: Designer | undefined;

  // Removes the designer handlers added by registerEvents; called by dispose() ...
  private removeDesignerHandlersFn: (() => void) | undefined;

  // Edits still being typed outside the map (a row of the outline), put on it before each save.
  private readonly pendingEdits = new Set<() => void>();

  constructor(component: MindplotWebComponent) {
    this.component = component;
  }

  isMapLoadded(): boolean {
    return this.component.isLoaded();
  }

  /**
   * @param saveHistory true for an explicit save that records a history entry;
   * false for a minor save (autosave, flush), skipped when nothing changed.
   */
  save(saveHistory: boolean): Promise<void> {
    if (!this.component) {
      throw new Error('Designer object has not been initialized.');
    }
    this.commitPendingEdits();
    this.commitMapTextEdit();
    return this.component.save(saveHistory);
  }

  /**
   * Registers an edit still being typed outside the map, such as the text of an outline row:
   * `commit` puts it on the map, and runs before every save (an explicit one, the autosave, and the
   * one as the page or the editor closes), so the save has it. Returns its removal.
   */
  addPendingEdit(commit: () => void): () => void {
    this.pendingEdits.add(commit);
    return () => {
      this.pendingEdits.delete(commit);
    };
  }

  /**
   * The text typed in a topic of the map, kept by an explicit save and by the save as the page or
   * the editor closes. Not by the autosave: it would close the text box under the user's typing.
   */
  private commitMapTextEdit(): void {
    try {
      this.component.getDesigner().commitTextEdit();
    } catch (error) {
      console.error('Failed to apply the text typed before saving:', error);
    }
  }

  private commitPendingEdits(): void {
    [...this.pendingEdits].forEach((commit) => {
      try {
        commit();
      } catch (error) {
        console.error('Failed to apply an edit before saving:', error);
      }
    });
  }

  getDesigner(): Designer {
    if (!this.component) {
      throw new Error('Designer object has not been initialized.');
    }
    return this.component.getDesigner();
  }

  getDesignerModel(): DesignerModel | undefined {
    return this.getDesigner()!.getModel();
  }

  loadMindmap(
    mapId: string,
    persistenceManager: PersistenceManager,
    widgetBuilder: WidgetBuilder,
  ): Promise<void> {
    this.designer = this.component.buildDesigner(persistenceManager, widgetBuilder);
    return this.component.loadMap(mapId);
  }

  registerEvents(
    canvasUpdate: (timestamp: number) => void,
    capability: Capability,
    widgetBuilder: WidgetBuilder,
  ): void {
    const component = this.component;
    const designer = component!.getDesigner();

    if (designer) {
      const onNodeBlurHandler = () => {
        if (!designer.getModel().selectedTopic()) {
          canvasUpdate(Date.now());
        }
      };

      const onNodeFocusHandler = () => {
        // Topic selection tracking removed
        canvasUpdate(Date.now());
      };

      const featureEdition = (value: FeatureEditEvent): void => {
        switch (value.event) {
          case 'note': {
            trackEditorInteraction('note_editor_open');
            widgetBuilder.fireEvent('note', value.topic);
            break;
          }
          case 'link': {
            trackEditorInteraction('link_editor_open');
            widgetBuilder.fireEvent('link', value.topic);
            break;
          }
        }
        canvasUpdate(Date.now());
      };

      // Register events ...
      //
      // Deliberately NOT subscribed to the screen manager's 'update': that
      // fires once per mousemove while the canvas is dragged, and routing it
      // here re-rendered the entire editor chrome per frame. The one piece of
      // chrome that needs it -- the zoom percentage -- subscribes directly in
      // visualization-toolbar/zoom-display.tsx, so only that leaf re-renders.
      this.removeDesignerHandlers();
      const removals: (() => void)[] = [];
      // Each handler is checked against the payload of its event.
      const on = <K extends keyof DesignerEvents>(
        type: K,
        handler: (payload: DesignerEvents[K]) => void,
      ): void => {
        designer.addEvent(type, handler);
        removals.push(() => designer.removeEvent(type, handler));
      };
      on('onblur', onNodeBlurHandler);
      on('onfocus', onNodeFocusHandler);
      on('modelUpdate', onNodeFocusHandler);
      on('featureEdit', featureEdition);
      this.removeDesignerHandlersFn = () => removals.forEach((remove) => remove());

      // Is the save action enabled ... ?
      if (!capability.isHidden('save')) {
        // Register unload save ...
        this.removeBeforeUnloadHandler();
        this.beforeUnloadHandler = () => {
          this.flushPendingChangesOnce().catch((error) => {
            console.error('Save failed on beforeunload:', error);
          });
        };
        window.addEventListener('beforeunload', this.beforeUnloadHandler);

        // Debounced autosave triggered by model updates
        // Waits 15 seconds after the last change before saving, but never more than 30 since the
        // first one: somebody who keeps typing is saved too, and whoever views the map sees it.
        this.removeAutoSave();
        const save = debounce(
          () => {
            this.commitPendingEdits();
            component.save(false).catch((error) => {
              console.error('Autosave failed:', error);
            });
          },
          AUTOSAVE_MS,
          { maxWait: AUTOSAVE_MAX_MS },
        );
        const saveLive = debounce(() => this.saveLive(), LIVE_SAVE_MS, {
          maxWait: LIVE_SAVE_MAX_MS,
        });

        // Trigger autosave on model updates
        const onChange = () => (this.liveSaving ? saveLive() : save());
        designer.addEvent('modelUpdate', onChange);
        this.autoSave = {
          designer,
          onChange,
          cancel: () => {
            save.cancel();
            saveLive.cancel();
            window.clearTimeout(this.liveRetryTimer);
          },
        };
        // Somebody came while the map loaded.
        if (this.liveSaving) {
          saveLive();
        }
      }
    }
  }

  /**
   * Saves the pending changes, for an editor about to close or a page about to unload. Never
   * rejects: a failure is logged, so that the caller goes on closing.
   */
  async flushPendingChanges(): Promise<void> {
    // If the map is not loaded, there is nothing to flush
    if (!this.isMapLoadded()) {
      return;
    }

    try {
      this.commitPendingEdits();
      this.commitMapTextEdit();
      await this.component.save(false, { urgent: true });
    } catch (error) {
      console.error('Save failed while leaving editor:', error);
    }
  }

  flushPendingChangesOnce(): Promise<void> {
    if (!this.pendingFlushPromise) {
      this.pendingFlushPromise = this.flushPendingChanges().finally(() => {
        this.pendingFlushPromise = undefined;
      });
    }
    return this.pendingFlushPromise;
  }

  /**
   * Saves the pending changes, then stops saving: no autosave and no save when the page unloads.
   * For a change the server makes to the map next, such as reverting it to an older version
   * before a reload, which a later save of this map would overwrite.
   */
  async stopSaving(): Promise<void> {
    this.removeAutoSave();
    await this.flushPendingChangesOnce();
    this.removeBeforeUnloadHandler();
  }

  /**
   * Whether other people have the map open: each change is then saved as soon as it is done, for
   * them to see it, starting with what is not saved yet.
   */
  setLiveSaving(live: boolean): void {
    if (this.liveSaving === live) {
      return;
    }
    this.liveSaving = live;
    if (live) {
      this.saveLive();
    }
  }

  /**
   * One save at a time. Those asked for while it is sent are dropped, and a single one follows with
   * the map as it is then: a slow connection falls behind by one save, not by a queue of them.
   */
  private saveLive(): void {
    // Not loaded yet, stopped, or a map that is not saved at all.
    if (!this.autoSave) {
      return;
    }
    if (this.liveSave !== 'none') {
      this.liveSave = 'sending-outdated';
      return;
    }
    this.liveSave = 'sending';
    window.clearTimeout(this.liveRetryTimer);
    this.commitPendingEdits();
    this.component
      .save(false, { live: true })
      .then(
        () => true,
        (error: Partial<PersistenceError>) => {
          console.error('Autosave failed:', error);
          if (this.autoSave && !FINAL_ERRORS.includes(error.errorType)) {
            this.liveRetryTimer = window.setTimeout(() => this.saveLive(), LIVE_RETRY_MS);
          }
          return false;
        },
      )
      .then((saved) => {
        const outdated = this.liveSave === 'sending-outdated';
        this.liveSave = 'none';
        // After one that failed, its retry sends the changes too.
        if (outdated && saved) {
          this.saveLive();
        }
      });
  }

  /** Whether something on the map, or still being typed, is not saved yet. */
  hasUnsavedChanges(): boolean {
    if (!this.isMapLoadded()) {
      return false;
    }
    this.commitPendingEdits();
    this.commitMapTextEdit();
    return this.component.getSaveRequired();
  }

  /** The version of the map last loaded or saved, when the server tells it. */
  getMapVersion(): string | undefined {
    return this.component.getMapVersion();
  }

  /**
   * Stops saving without saving the pending changes: somebody else changed the map meanwhile, and
   * this copy would overwrite theirs. It can still be edited and exported.
   */
  abandonChanges(): void {
    this.removeAutoSave();
    this.removeBeforeUnloadHandler();
    this.component.disableSaving();
  }

  /** Shows the version of the map saved by somebody else (see MindplotWebComponent). */
  refreshMap(
    mapId: string,
    laterThan?: (version: string | undefined) => readonly unknown[],
  ): Promise<RefreshResult> {
    return this.component.refreshMap(mapId, laterThan);
  }

  /** Shows changes of somebody else before they are saved (see MindplotWebComponent). */
  applyRemoteActions(actions: readonly unknown[]): Promise<RefreshResult> {
    return this.component.applyRemoteActions(actions);
  }

  /** Tells each change as it is done, or stops telling them (see MindplotWebComponent). */
  followActions(listener: ((action: DoneAction) => void) | undefined): void {
    this.component.followActions(listener);
  }

  /**
   * Releases the listeners added by registerEvents and disposes the designer. A pending autosave
   * is dropped, not run: the caller flushes the pending changes before disposing. The designer
   * keeps its map, so a flush still in flight can save it.
   */
  dispose(): void {
    this.removeBeforeUnloadHandler();
    this.removeAutoSave();
    this.removeDesignerHandlers();
    // The element disposes it too once it leaves the page; disposing twice is a no-op.
    this.designer?.dispose();
    this.designer = undefined;
  }

  private removeDesignerHandlers(): void {
    if (this.removeDesignerHandlersFn) {
      this.removeDesignerHandlersFn();
      this.removeDesignerHandlersFn = undefined;
    }
  }

  private removeAutoSave(): void {
    if (this.autoSave) {
      this.autoSave.cancel();
      this.autoSave.designer.removeEvent('modelUpdate', this.autoSave.onChange);
      this.autoSave = undefined;
    }
  }

  private removeBeforeUnloadHandler(): void {
    if (this.beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = undefined;
    }
  }
}

export default Editor;
