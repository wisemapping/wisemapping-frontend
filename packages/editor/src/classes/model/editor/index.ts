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
import type { DesignerEvents, FeatureEditEvent } from '@wisemapping/mindplot';
import Capability from '../../action/capability';
import { trackEditorInteraction } from '../../../utils/analytics';
import debounce from 'lodash/debounce';

class Editor {
  private component: MindplotWebComponent;

  private pendingFlushPromise: Promise<void> | undefined;

  private beforeUnloadHandler: (() => void) | undefined;

  // The debounced autosave and the designer it listens on, released by dispose() ...
  private autoSave: { designer: Designer; save: (() => void) & { cancel: () => void } } | undefined;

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
          this.flushPendingChangesOnce(true).catch((error) => {
            console.error('Save failed on beforeunload:', error);
          });
        };
        window.addEventListener('beforeunload', this.beforeUnloadHandler);

        // Debounced autosave triggered by model updates
        // Waits 15 seconds after the last change before saving
        this.removeAutoSave();
        const debouncedAutoSave = debounce(() => {
          this.commitPendingEdits();
          component.save(false).catch((error) => {
            console.error('Autosave failed:', error);
          });
        }, 15000);

        // Trigger autosave on model updates
        designer.addEvent('modelUpdate', debouncedAutoSave);
        this.autoSave = { designer, save: debouncedAutoSave };
      }
    }
  }

  /**
   * Saves the pending changes and unlocks the map.
   * @param unloading the page is unloading: the save response would arrive after the page is gone,
   * so the unlock is sent right away instead of after the save.
   */
  async flushPendingChanges(unloading = false): Promise<void> {
    // If the map is not loaded, there is no need to flush or unlock
    if (!this.isMapLoadded()) {
      return;
    }

    let unlocked = false;
    try {
      this.commitPendingEdits();
      this.commitMapTextEdit();
      const saved = this.component.save(false, { urgent: true });
      if (unloading) {
        this.unlockMap();
        unlocked = true;
      }
      await saved;
    } catch (error) {
      console.error('Save failed while leaving editor:', error);
      // We don't rethrow here to ensure unlocking happens (if possible) and cleanup continues
    } finally {
      if (!unlocked) {
        this.unlockMap();
      }
    }
  }

  flushPendingChangesOnce(unloading = false): Promise<void> {
    if (!this.pendingFlushPromise) {
      this.pendingFlushPromise = this.flushPendingChanges(unloading).finally(() => {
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
   * Releases the listeners added by registerEvents and disposes the designer. A pending autosave
   * is dropped, not run: the caller flushes the pending changes before disposing. The designer
   * keeps its map, so a flush still in flight can save and unlock it.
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
      this.autoSave.save.cancel();
      this.autoSave.designer.removeEvent('modelUpdate', this.autoSave.save);
      this.autoSave = undefined;
    }
  }

  private removeBeforeUnloadHandler(): void {
    if (this.beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = undefined;
    }
  }

  private unlockMap(): void {
    try {
      this.component.unlockMap();
    } catch (e) {
      console.warn('Failed to unlock map:', e);
    }
  }
}

export default Editor;
