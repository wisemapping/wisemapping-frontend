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

type SaveError = Partial<PersistenceError> & {
  /** The server refused what the map has: it would refuse the same map again. */
  isFinal?: boolean;
};

type Failure = { error: SaveError };

/**
 * What is typed in a panel over the map, such as a note. The autosave does not put it on the map,
 * as the user may still discard it, but it is put there as the page goes away.
 */
export type Draft = {
  isChanged: () => boolean;
  /** Puts it on the map. The panel stays open. */
  commit: () => void;
  /** Leaves on the map what there was when the panel opened. */
  discard: () => void;
};

/** What a panel does with its draft. */
export type DraftHandle = {
  /** The user typed in it. */
  changed: () => void;
  remove: () => void;
};

/**
 * - `editing`: what changes is saved.
 * - `paused`: nothing is saved, as the server is about to replace the map. It may go on later.
 * - `abandoned`: nothing is saved any more, and the user can still see what is lost.
 * - `left`: the editor is closed. The page goes on until what is pending is saved.
 */
type Phase = 'editing' | 'paused' | 'abandoned' | 'left';

type AutoSave = { designer: Designer; onChange: () => void; soon: DebouncedFunc<() => void> };

class Editor {
  private component: MindplotWebComponent;

  // The flush being sent, and how many changes there were when it began.
  private pendingFlush: { done: Promise<void>; changes: number } | undefined;

  private changes = 0;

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

  private phase: Phase = 'editing';

  private saveState: SaveState = 'saved';

  private saveProblem: string | undefined;

  private readonly saveStateListeners = new Set<() => void>();

  // The designer loadMindmap built, disposed by dispose() ...
  private designer: Designer | undefined;

  // Removes the designer handlers added by registerEvents; called by dispose() ...
  private removeDesignerHandlersFn: (() => void) | undefined;

  // Edits still being typed outside the map (a row of the outline), put on it before each save.
  private readonly pendingEdits = new Set<() => void>();

  private readonly drafts = new Set<Draft>();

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
    this.updateSaveState();
    return () => {
      this.pendingEdits.delete(commit);
      this.updateSaveState();
    };
  }

  /** Registers what is typed in a panel, for as long as the panel is open. */
  addDraft(draft: Draft): DraftHandle {
    this.drafts.add(draft);
    return {
      changed: () => this.updateSaveState(),
      remove: () => {
        this.drafts.delete(draft);
        this.updateSaveState();
      },
    };
  }

  /** Keeps what is typed in the panels: the user clicked outside. */
  acceptDrafts(): void {
    Editor.runAll([...this.drafts].map((draft) => draft.commit));
  }

  /** Forgets what is typed in the panels: the user closed them without accepting. */
  discardDrafts(): void {
    Editor.runAll([...this.drafts].map((draft) => draft.discard));
  }

  /**
   * Puts on the map everything that is typed, as the page or the editor goes away.
   * @param closing also closes the text box of the map. Otherwise the user may come back to it.
   */
  private commitTyped(closing: boolean): void {
    this.commitPendingEdits();
    this.acceptDrafts();
    Editor.runAll([
      () => {
        const designer = this.component.getDesigner();
        if (closing) {
          designer.commitTextEdit();
        } else {
          designer.getTextEditor().keepText();
        }
      },
    ]);
  }

  private commitPendingEdits(): void {
    Editor.runAll([...this.pendingEdits]);
  }

  private static runAll(steps: readonly (() => void)[]): void {
    steps.forEach((step) => {
      try {
        step();
      } catch (error) {
        console.error('Failed to apply an edit before saving:', error);
      }
    });
  }

  /** Whether something is typed that is not on the map yet. */
  private isTyping(): boolean {
    return (
      this.phase !== 'left' &&
      (this.pendingEdits.size > 0 ||
        [...this.drafts].some((draft) => draft.isChanged()) ||
        this.component.getDesigner().getTextEditor().hasChanges())
    );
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
    // The map finished loading once the user had left.
    if (this.phase === 'left') {
      return;
    }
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
          this.changes += 1;
          this.unansweredSince ??= Date.now();
          soon();
          this.updateSaveState();
        };
        designer.addEvent('actionDone', onChange);
        this.autoSave = { designer, onChange, soon };
        on('textEdit', () => this.updateSaveState());
      }
    }
  }

  /**
   * Whoever leaves the page loses nothing: what is pending is sent as the page is hidden or closed,
   * and the browser asks before closing when it can not be known to arrive.
   */
  private addPageHandlers(): void {
    this.removePageHandlers();
    // It may be discarded later without any other notice, and a phone may tell nothing else before
    // closing it. The text box and the panels stay open: the user may come back.
    const saveAsHidden = () => {
      if (this.phase === 'editing' || this.phase === 'left') {
        void this.flush(false, 'Save failed on a hidden page:');
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        saveAsHidden();
      } else {
        this.retryNow();
      }
    };
    const onOnline = () => this.retryNow();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (this.phase === 'paused') {
        return;
      }
      const lost = this.saveState === 'failed' || this.saveState === 'stopped';
      const unanswered = this.isUnanswered();
      if (this.phase !== 'abandoned') {
        this.flushPendingChangesOnce().catch((error) => {
          console.error('Save failed on beforeunload:', error);
        });
      }
      if (this.isUnsaved() && (lost || unanswered || !this.component.isSafeToLeave())) {
        event.preventDefault();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', saveAsHidden);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    this.removePageHandlersFn = () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', saveAsHidden);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }

  /** The network is back, or the user is, maybe signed in again: a failed save does not wait more. */
  private retryNow(): void {
    const { failure } = this;
    if (failure && (!this.isFinal(failure) || failure.error.errorType === 'auth')) {
      this.saveNow();
    }
  }

  /** Whether sending the same save again is no use. */
  private isFinal({ error }: Failure): boolean {
    return error.isFinal === true || FINAL_ERRORS.includes(error.errorType);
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
    if (!this.autoSave || this.saver !== 'browser' || this.saving || this.phase === 'paused') {
      return;
    }
    window.clearTimeout(this.retryTimer);
    this.commitPendingEdits();
    this.saving = true;
    this.component
      .save()
      .then(
        () => this.saveEnded(undefined),
        (error: SaveError) => {
          console.error('Autosave failed:', error);
          this.saveEnded({ error });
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
      this.saveEnded({ error: error as SaveError });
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
    if (!this.autoSave || this.phase === 'paused' || !this.isUnsaved()) {
      return;
    }
    if (!this.failure) {
      this.autoSave.soon();
    } else if (!this.isFinal(this.failure)) {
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

  /** Why the server does not take the map, in its words. */
  getSaveProblem = (): string | undefined => this.saveProblem;

  /** Calls the listener when the save state, or its problem, changes. Returns how to stop. */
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
    const error = this.failure?.error;
    let state: SaveState = 'saved';
    let problem: string | undefined;
    if (this.isUnsaved()) {
      const isRefused = error?.isFinal === true || error?.errorType === 'forbidden';
      if (this.phase === 'abandoned' || isRefused || error?.errorType === 'auth') {
        state = 'stopped';
        problem = isRefused ? error?.message : undefined;
      } else {
        state = error || this.saver === 'unreachable' ? 'failed' : 'saving';
      }
    } else if (this.autoSave && this.isMapLoadded() && this.isTyping()) {
      state = 'saving';
    }
    if (state !== this.saveState || problem !== this.saveProblem) {
      this.saveState = state;
      this.saveProblem = problem;
      this.saveStateListeners.forEach((listener) => listener());
    }
    if (this.phase === 'left' && !this.isPageNeeded()) {
      this.stopWatching();
    }
  }

  /** Once the editor is closed: whether this page still has something that only it can save. */
  private isPageNeeded(): boolean {
    if (!this.autoSave || (this.failure && this.isFinal(this.failure))) {
      return false;
    }
    // What the server accepted, it saves.
    return this.saver === 'browser'
      ? this.isUnsaved()
      : this.component.getPendingActions().length > 0;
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
      this.commitTyped(true);
      await this.saveUrgently();
    } catch (error) {
      console.error('Save failed while leaving editor:', error);
    }
  }

  /** The same, shared by those who ask while it is sent, unless something changed since. */
  flushPendingChangesOnce(): Promise<void> {
    return this.flush(true, 'Save failed while leaving editor:');
  }

  private flush(closing: boolean, failed: string): Promise<void> {
    if (!this.isMapLoadded()) {
      return Promise.resolve();
    }
    this.commitTyped(closing);
    if (this.pendingFlush?.changes === this.changes) {
      return this.pendingFlush.done;
    }
    const done = this.saveUrgently()
      .catch((error) => console.error(failed, error))
      .finally(() => {
        if (this.pendingFlush?.done === done) {
          this.pendingFlush = undefined;
        }
      });
    this.pendingFlush = { done, changes: this.changes };
    return done;
  }

  /**
   * Saves the pending changes, then stops saving: no autosave and no save when the page unloads.
   * For a change the server makes to the map next, such as reverting it to an older version
   * before a reload, which a later save of this map would overwrite.
   * @returns how to go on saving, when the server did not change it.
   */
  async stopSaving(): Promise<() => void> {
    if (this.phase === 'editing') {
      this.phase = 'paused';
    }
    this.autoSave?.soon.cancel();
    window.clearTimeout(this.retryTimer);
    await this.flushPendingChangesOnce();
    return () => {
      if (this.phase === 'paused') {
        this.phase = 'editing';
        this.saveAgain();
        this.updateSaveState();
      }
    };
  }

  /** Whether something on the map, or still being typed, is not saved yet. */
  hasUnsavedChanges(): boolean {
    if (!this.isMapLoadded()) {
      return false;
    }
    this.commitTyped(true);
    return this.isUnsaved();
  }

  /** The version of the map last loaded or saved, when the server tells it. */
  getMapVersion(): string | undefined {
    return this.component.getMapVersion();
  }

  /**
   * Stops saving without saving the pending changes: somebody else changed the map meanwhile, and
   * this copy would overwrite theirs. It can still be edited and exported, and the browser asks
   * before closing the page.
   */
  abandonChanges(): void {
    this.removeAutoSave();
    this.component.disableSaving();
    if (this.phase === 'left') {
      this.stopWatching();
    } else {
      this.phase = 'abandoned';
    }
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
   * pending changes before. If nobody else has them to save, this page goes on trying, with the map
   * that the designer keeps: the page is still there, although the editor is not.
   */
  dispose(): void {
    this.removeDesignerHandlers();
    // The element disposes it too once it leaves the page; disposing twice is a no-op.
    this.designer?.dispose();
    this.designer = undefined;
    if (this.phase !== 'editing') {
      this.stopWatching();
    }
    this.phase = 'left';
    this.updateSaveState();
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
