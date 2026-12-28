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
  INodeModel,
  MindplotWebComponent,
  PersistenceManager,
  DesignerModel,
  WidgetBuilder,
} from '@wisemapping/mindplot';
import type {
  AcceptedAction,
  DesignerEvents,
  FeatureEditEvent,
  OwnAction,
  PersistenceError,
  RefreshResult,
} from '@wisemapping/mindplot';
import Capability from '../../action/capability';
import { trackEditorInteraction } from '../../../utils/analytics';
import debounce from 'lodash/debounce';
import type { DebouncedFunc } from 'lodash';

/** Without changes for this long, the map is saved. */
export const AUTOSAVE_MS = 3000;

/** The longest a change waits to be saved, while the user keeps editing. */
export const AUTOSAVE_MAX_MS = 10000;

/** How long to wait to save again after each failure; the last one repeats. */
export const RETRY_MS: readonly number[] = [2000, 5000, 10000, 30000];

/** With other people, a change not accepted for this long may be lost if the page closes. */
const UNANSWERED_MS = 2000;

/** Why sending the same save again is no use: something has to be done first. */
const FINAL_ERRORS: readonly unknown[] = [
  'auth',
  'forbidden',
  'conflict',
] satisfies PersistenceError['errorType'][];

/**
 * Who saves the map: this browser, or the server, that gets each change while several people edit
 * it. `unreachable`: it is the server, and there is no connection with it now.
 */
export type Saver = 'browser' | 'server' | 'unreachable';

/**
 * Whether everything done on the map is in the database. `failed` is tried again; `stopped` is not,
 * as the user may not save the map any more, or somebody else changed it.
 */
export type SaveState = 'saved' | 'saving' | 'failed' | 'stopped';

type Failure = { errorType: PersistenceError['errorType'] | undefined };

type AutoSave = { designer: Designer; onChange: () => void; soon: DebouncedFunc<() => void> };

class Editor {
  private component: MindplotWebComponent;

  private pendingFlushPromise: Promise<void> | undefined;

  // Removes the handlers of the page being hidden or closed ...
  private removePageHandlersFn: (() => void) | undefined;

  // The debounced autosave and the designer it listens on, released by dispose() ...
  private autoSave: AutoSave | undefined;

  private saver: Saver = 'browser';

  // The save being sent, if there is one.
  private saving = false;

  // Why the last save did not end well, and how many in a row did not.
  private failure: Failure | undefined;

  private failures = 0;

  private retryTimer: number | undefined;

  // Since when the server has not answered to a change.
  private unansweredSince: number | undefined;

  // The changes can not be saved any more: see abandonChanges.
  private abandoned = false;

  private saveState: SaveState = 'saved';

  private readonly saveStateListeners = new Set<() => void>();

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
   * Registers an edit still being typed outside the map, such as the text of an outline row:
   * `commit` puts it on the map, and runs before every save (the autosave, and the one as the page or
   * the editor closes), so the save has it. Returns its removal.
   */
  addPendingEdit(commit: () => void): () => void {
    this.pendingEdits.add(commit);
    return () => {
      this.pendingEdits.delete(commit);
    };
  }

  /**
   * The text typed in a topic of the map, kept by the save as the page or the editor closes. Not by
   * the autosave: it would close the text box under the user's typing.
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

      if (capability.savesMap()) {
        this.addPageHandlers();
        this.removeAutoSave();
        const soon = debounce(() => this.saveNow(), AUTOSAVE_MS, { maxWait: AUTOSAVE_MAX_MS });
        const onChange = () => {
          this.unansweredSince ??= Date.now();
          soon();
          this.updateSaveState();
        };
        designer.addEvent('actionDone', onChange);
        this.autoSave = { designer, onChange, soon };
      }
    }
  }

  /**
   * Whoever leaves the page loses nothing: what is pending is sent as the page is hidden or closed,
   * and the browser asks before closing when it can not be known to arrive.
   */
  private addPageHandlers(): void {
    this.removePageHandlers();
    const onHidden = () => {
      // It may be discarded later without any other notice. The text box stays open.
      if (document.visibilityState === 'hidden' && this.isMapLoadded()) {
        this.commitPendingEdits();
        this.saveUrgently().catch((error) => console.error('Save failed on a hidden page:', error));
      }
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const failing = this.saveState === 'failed' || this.saveState === 'stopped';
      const unanswered = this.isUnanswered();
      this.flushPendingChangesOnce().catch((error) => {
        console.error('Save failed on beforeunload:', error);
      });
      if (this.isUnsaved() && (failing || unanswered || !this.component.isSafeToLeave())) {
        event.preventDefault();
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('beforeunload', onBeforeUnload);
    this.removePageHandlersFn = () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }

  private isUnanswered(): boolean {
    return (
      this.saver !== 'browser' &&
      this.unansweredSince !== undefined &&
      Date.now() - this.unansweredSince > UNANSWERED_MS
    );
  }

  /**
   * Saves the map from this browser, and goes on until everything is saved: one save at a time, and
   * another one after a failure or for what changed meanwhile.
   */
  private saveNow(): void {
    if (!this.autoSave || this.saver !== 'browser' || this.saving) {
      return;
    }
    window.clearTimeout(this.retryTimer);
    this.commitPendingEdits();
    this.saving = true;
    this.component
      .save()
      .then(
        () => this.saveEnded(undefined),
        (error: Partial<PersistenceError>) => {
          console.error('Autosave failed:', error);
          this.saveEnded({ errorType: error.errorType });
        },
      )
      .finally(() => {
        this.saving = false;
        this.saveAgain();
      });
  }

  /** The save as the page closes does not wait for the one in flight to end. */
  private async saveUrgently(): Promise<void> {
    if (this.saver !== 'browser') {
      return;
    }
    try {
      await this.component.save({ urgent: true });
      this.saveEnded(undefined);
    } catch (error) {
      const { errorType } = error as Partial<PersistenceError>;
      this.saveEnded({ errorType });
      this.saveAgain();
      throw error;
    }
  }

  private saveEnded(result: Failure | undefined): void {
    // Refused as the server began to save the map itself: the changes go to it one by one.
    const failure = this.saver === 'browser' ? result : undefined;
    this.failure = failure;
    this.failures = failure ? this.failures + 1 : 0;
    this.updateSaveState();
  }

  /** What is still not saved: after a failure, or changed while the save was being sent. */
  private saveAgain(): void {
    window.clearTimeout(this.retryTimer);
    if (!this.autoSave || !this.isUnsaved()) {
      return;
    }
    if (!this.failure) {
      this.autoSave.soon();
    } else if (!FINAL_ERRORS.includes(this.failure.errorType)) {
      const wait = RETRY_MS[Math.min(this.failures, RETRY_MS.length) - 1];
      this.retryTimer = window.setTimeout(() => this.saveNow(), wait);
    }
  }

  /** Saves again after a failure that has been solved, such as a conflict. */
  retrySave(): void {
    this.failure = undefined;
    this.saveNow();
    this.updateSaveState();
  }

  /** Who saves the map from now on. What is not saved yet goes with it. */
  setSaver(saver: Saver): void {
    if (this.saver === saver) {
      return;
    }
    this.saver = saver;
    this.failure = undefined;
    this.failures = 0;
    window.clearTimeout(this.retryTimer);
    this.unansweredSince = undefined;
    if (saver === 'browser') {
      this.saveAgain();
    } else {
      this.autoSave?.soon.cancel();
    }
    this.answered();
  }

  getSaveState = (): SaveState => this.saveState;

  /** Calls the listener when the save state changes. Returns how to stop. */
  subscribeSaveState = (listener: () => void): (() => void) => {
    this.saveStateListeners.add(listener);
    return () => {
      this.saveStateListeners.delete(listener);
    };
  };

  /** Without touching what is being typed. */
  private isUnsaved(): boolean {
    return this.isMapLoadded() && this.component.isSaveRequired();
  }

  private updateSaveState(): void {
    let state: SaveState = 'saved';
    if (this.isUnsaved()) {
      const { errorType } = this.failure ?? {};
      if (this.abandoned || errorType === 'auth' || errorType === 'forbidden') {
        state = 'stopped';
      } else {
        state = this.failure || this.saver === 'unreachable' ? 'failed' : 'saving';
      }
    }
    if (state !== this.saveState) {
      this.saveState = state;
      this.saveStateListeners.forEach((listener) => listener());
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
      await this.saveUrgently();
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
    this.removePageHandlers();
  }

  /** Whether something on the map, or still being typed, is not saved yet. */
  hasUnsavedChanges(): boolean {
    if (!this.isMapLoadded()) {
      return false;
    }
    this.commitPendingEdits();
    this.commitMapTextEdit();
    return this.isUnsaved();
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
    this.removePageHandlers();
    this.component.disableSaving();
    this.abandoned = true;
    this.updateSaveState();
  }

  /** Where the map last loaded is in the changes of those who edit it together, if anybody does. */
  getMapSequence(): string | undefined {
    return this.component.getMapSequence();
  }

  /** Resolves once no save is being sent. */
  settle(): Promise<void> {
    return this.component.settle();
  }

  /** The topics added here get ids that nobody else on the map gives (see INodeModel). */
  setIdSlot(slot: number, slots: number): void {
    INodeModel.setIdSlot(slot, slots);
  }

  /** Goes on from the map the server has now (see MindplotWebComponent). */
  refreshMap(mapId: string): Promise<{ result: RefreshResult; sequence?: string | undefined }> {
    return this.component.refreshMap(mapId).finally(() => this.updateSaveState());
  }

  /** The changes made here that the server did not accept yet. */
  getPendingActions(): readonly OwnAction[] {
    return this.component.getPendingActions();
  }

  /** Shows the changes that the server accepted, of others and of this copy. */
  acceptActions(actions: readonly AcceptedAction[]): Promise<RefreshResult> {
    return this.component.acceptActions(actions).finally(() => this.answered());
  }

  /** The map of the server has the changes of this copy up to that number. */
  includeActions(number: number, seq: number): Promise<RefreshResult> {
    return this.component.includeActions(number, seq).finally(() => this.answered());
  }

  /** Takes back a change that the server refused. */
  refuseAction(number: number): Promise<RefreshResult> {
    return this.component.refuseAction(number).finally(() => this.answered());
  }

  /** The server saved the map, with the changes up to that one. */
  confirmSaved(seq: number, version: string | undefined): void {
    this.component.confirmSaved(seq, version);
    this.updateSaveState();
  }

  private answered(): void {
    this.unansweredSince = this.component.getPendingActions().length > 0 ? Date.now() : undefined;
    this.updateSaveState();
  }

  /** Tells each change as it is done. Returns how to stop. */
  followActions(listener: () => void): () => void {
    const designer = this.getDesigner();
    designer.addEvent('actionDone', listener);
    return () => designer.removeEvent('actionDone', listener);
  }

  /**
   * Releases the listeners added by registerEvents and disposes the designer. The caller flushes the
   * pending changes before. If they could not be saved, this browser goes on trying, with the map
   * that the designer keeps: the page is still there, although the editor is not.
   */
  dispose(): void {
    this.removeDesignerHandlers();
    // The element disposes it too once it leaves the page; disposing twice is a no-op.
    this.designer?.dispose();
    this.designer = undefined;
    if (this.saver !== 'browser' || !this.autoSave || !this.isUnsaved()) {
      this.stopWatching();
      return;
    }
    const stop = this.subscribeSaveState(() => {
      if (this.saveState === 'saved' || FINAL_ERRORS.includes(this.failure?.errorType)) {
        stop();
        this.stopWatching();
      }
    });
  }

  private stopWatching(): void {
    this.removePageHandlers();
    this.removeAutoSave();
  }

  private removeDesignerHandlers(): void {
    if (this.removeDesignerHandlersFn) {
      this.removeDesignerHandlersFn();
      this.removeDesignerHandlersFn = undefined;
    }
  }

  private removeAutoSave(): void {
    if (this.autoSave) {
      this.autoSave.soon.cancel();
      window.clearTimeout(this.retryTimer);
      this.autoSave.designer.removeEvent('actionDone', this.autoSave.onChange);
      this.autoSave = undefined;
    }
  }

  private removePageHandlers(): void {
    this.removePageHandlersFn?.();
    this.removePageHandlersFn = undefined;
  }
}

export default Editor;
