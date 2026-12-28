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
import type Designer from './Designer';
import buildDesigner from './DesignerBuilder';
import DesignerOptionsBuilder from './DesignerOptionsBuilder';
import type EditorRenderMode from './EditorRenderMode';
import type { SaveOptions } from './PersistenceManager';
import type PersistenceManager from './PersistenceManager';
import type Mindmap from './model/Mindmap';
import type WidgetBuilder from './WidgetBuilder';
import mindplotStyles from './styles/mindplot-styles';
import { $notify } from './model/ToolbarNotifier';
import { $msg } from './Messages';
import LocalStorageManager from './LocalStorageManager';
import ThemeFactory from './theme/ThemeFactory';
import { playActions, RemoteActionError, type RemoteAction } from './remote/RemoteAction';

/**
 * How refreshMap() ended: the map shows the saved version; the version could not be downloaded, and
 * the map is as it was; or it could not be applied, and the map has to be loaded again. `behind` is
 * for changes that are not saved yet and could not be shown: the next saved version has them.
 */
export type RefreshResult = 'updated' | 'behind' | 'unreachable' | 'failed';

/** A change done to the map, to be told to whoever follows it before it is saved. */
export type DoneAction = {
  /** Identifies this open copy of the map. Its changes are numbered from 1. */
  copy: string;
  number: number;
  action: RemoteAction;
  /** The version of the map last loaded or saved here, and the last change it has. */
  base: string | undefined;
  savedNumber: number;
};

// Without a DOM (a server render or a worker importing mindplot) there is no HTMLElement to
// extend: the class then extends Object, and is never registered or instantiated.
const HTMLElementBase: typeof HTMLElement =
  typeof HTMLElement !== 'undefined' ? HTMLElement : (Object as unknown as typeof HTMLElement);

/**
 * WebComponent implementation for the mindplot designer.
 * This component is registered as mindplot-component in customElements api. (see https://developer.mozilla.org/en-US/docs/Web/API/CustomElementRegistry/define)
 * To use it, import @wisemapping/mindplot (its entry point registers the element) and put a <mindplot-component/> tag in your DOM. To create a Designer on it, call its buildDesigner method. Maps are loaded through the loadMap method.
 */
class MindplotWebComponent extends HTMLElementBase {
  private _shadowRoot: ShadowRoot;

  private _designer: Designer | undefined;

  // The persistence the designer was built with: each component saves through its own.
  private _persistence: PersistenceManager | undefined;

  private _saveRequired: boolean;

  // Incremented on every model change, so a save can tell whether the model changed
  // after it was serialized.
  private _revision: number;

  private _isLoaded: boolean;

  private _savingDisabled: boolean;

  // Tells the changes of this copy of the map from those of another one, of this user or not.
  private readonly _copy = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

  // The version last loaded or saved, and the revision it was.
  private _base: { version: string | undefined; revision: number } = {
    version: undefined,
    revision: 0,
  };

  private _actionListener: ((action: DoneAction) => void) | undefined;

  private loadMaterialIconsFont(): void {
    // Check if Material Icons font is already loaded
    if (document.querySelector('link[href*="Material+Icons"]')) {
      return;
    }

    // Load Material Icons font
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/icon?family=Material+Icons';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }

  private loadInterFont(): void {
    // Check if Inter font is already loaded
    if (document.querySelector('link[href*="Inter"]')) {
      return;
    }

    // Load Inter font
    const link = document.createElement('link');
    link.href =
      'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }

  constructor() {
    super();
    this._shadowRoot = this.attachShadow({ mode: 'open' });

    // Load fonts
    this.loadMaterialIconsFont();
    this.loadInterFont();

    const mindplotStylesElement = document.createElement('style');
    mindplotStylesElement.innerHTML = mindplotStyles;
    this._shadowRoot.appendChild(mindplotStylesElement);

    const wrapper = document.createElement('div');
    wrapper.setAttribute('class', 'wise-editor');
    wrapper.setAttribute('id', 'mindplot-canvas');

    const theme = ThemeFactory.createById('classic', 'light'); // Default theme for web component - will be updated by theme variant
    const backgroundColor = theme.getCanvasBackgroundColor();
    const opacity = theme.getCanvasOpacity();
    const showGrid = theme.getCanvasShowGrid();
    const gridColor = theme.getCanvasGridColor();
    const gridPattern = theme.getCanvasGridPattern();

    // overflow: clip, not hidden: the canvas pans through the SVG viewBox and never scrolls, but
    // a hidden overflow still scrolls when the browser brings an element into view, and then the
    // whole map shows a few pixels off.
    let style = `position: relative;
      left: 0;
      width: 100%;
      height: 100%;
      border: 0;
      overflow: clip;
      opacity: ${opacity};
      background-color: ${backgroundColor};
      -webkit-user-select: none;
      -moz-user-select: none;
      -ms-user-select: none;
      user-select: none;`;

    // Add grid if enabled
    if (showGrid && gridColor) {
      if (gridPattern === 'dots') {
        style += `
        background-image: radial-gradient(circle, ${gridColor} 1px, transparent 1px);
        background-size: 20px 20px;`;
      } else {
        style += `
        background-image: linear-gradient(${gridColor} 1px, transparent 1px),
          linear-gradient(to right, ${gridColor} 1px, ${backgroundColor} 1px);
        background-size: 20px 20px;`;
      }
    }

    wrapper.setAttribute('style', style);

    this._shadowRoot.appendChild(wrapper);
    this._isLoaded = false;
    this._saveRequired = false;
    this._savingDisabled = false;
    this._revision = 0;
  }

  /**
   * @returns the designer
   */
  getDesigner(): Designer {
    if (!this._designer) {
      throw Error('Designer has not been initialized');
    }
    return this._designer;
  }

  /**
   * Build the designer of the component
   * @param persistence the persistence manager to be used. When undefined, a LocalStorageManager
   * reading `map.xml` (and keeping the changes in the browser local storage) is created.
   * @param widgetManager builds the link and note editors and tooltips. Required: there is no
   * default, WidgetBuilder is abstract.
   */
  buildDesigner(persistence: PersistenceManager | undefined, widgetManager: WidgetBuilder) {
    const editorRenderMode = this.getAttribute('mode') as EditorRenderMode;
    const locale = this.getAttribute('locale');
    const zoom = this.getAttribute('zoom');
    // Selection assistance is enabled by default

    // Clear theme cache to ensure updated configurations are loaded
    ThemeFactory.clearCache();

    const persistenceManager =
      persistence || new LocalStorageManager('map.xml', false, undefined, false);
    const mode: EditorRenderMode = editorRenderMode || 'viewonly-private';

    const mindplodElem = this._shadowRoot.getElementById('mindplot-canvas');
    $assert(mindplodElem, 'Root mindplot element could not be loaded');

    const options = DesignerOptionsBuilder.buildOptions({
      persistenceManager,
      mode,
      widgetManager,
      divContainer: mindplodElem,
      zoom: zoom ? Number.parseFloat(zoom) : 1,
      locale: locale || 'en',
    });

    this._persistence = persistenceManager;
    this._designer = buildDesigner(options);
    this._designer.addEvent('modelUpdate', () => {
      if (this._isLoaded) {
        this._revision += 1;
        this.setSaveRequired(true);
      }
    });

    // The revision was counted by the 'modelUpdate' that comes before.
    this._designer.addEvent('actionDone', ({ action }) => {
      if (this._isLoaded && action) {
        this._actionListener?.({
          copy: this._copy,
          number: this._revision,
          action,
          base: this._base.version,
          savedNumber: this._base.revision,
        });
      }
    });
    this._designer.setActionsFollowed(this._actionListener !== undefined);

    this.registerShortcuts();

    this._designer.addEvent('loadSuccess', (): void => {
      this._isLoaded = true;
      this._base = { version: this.getMapVersion(), revision: this._revision };
      this.setSaveRequired(false);
    });

    return this._designer;
  }

  isLoaded(): boolean {
    return this._isLoaded;
  }

  /**
   * Disposes the designer once the element has left the page. A move (removed and inserted
   * again in the same task) keeps it. The designer and its persistence stay reachable, so that
   * pending changes can still be saved.
   */
  disconnectedCallback(): void {
    queueMicrotask(() => {
      if (!this.isConnected && this._designer) {
        this._designer.dispose();
      }
    });
  }

  private getPersistence(): PersistenceManager {
    if (!this._persistence) {
      throw Error('Designer has not been initialized');
    }
    return this._persistence;
  }

  private registerShortcuts() {
    // The keyboard of this component's designer: ctrl+s saves this map, not another one ...
    const designerKeyboard = this._designer?.getKeyboard();
    if (designerKeyboard) {
      designerKeyboard.addShortcut(['ctrl+s', 'meta+s'], () => {
        this.save(true).catch((error) => {
          console.error('Save failed from keyboard shortcut:', error);
        });
      });
    }
  }

  setSaveRequired(value: boolean) {
    this._saveRequired = value;
  }

  getSaveRequired() {
    return this._saveRequired;
  }

  /** The version of the map last loaded or saved, when the server tells it. */
  getMapVersion(): string | undefined {
    return this._persistence?.getMapVersion();
  }

  loadMap(id: string): Promise<void> {
    this._isLoaded = false;
    this.setSaveRequired(false);

    return this.getPersistence()
      .load(id)
      .then((mindmap) => this.getDesigner().loadMap(mindmap));
  }

  /**
   * Shows the version of the map that is saved now, somebody else's, updating only what differs
   * (see Designer.applyRemoteChanges). There is nothing to save after it.
   * @param laterThan the changes known that this version does not have yet, to show them too.
   */
  async refreshMap(
    id: string,
    laterThan: (version: string | undefined) => readonly unknown[] = () => [],
  ): Promise<RefreshResult> {
    let next: Mindmap;
    try {
      next = await this.getPersistence().load(id);
    } catch (error) {
      console.warn('The saved version of the map could not be loaded:', error);
      return 'unreachable';
    }

    let behind = false;
    try {
      next = playActions(next, laterThan(this.getMapVersion()));
    } catch (error) {
      console.warn('The changes after the saved version could not be shown:', error);
      behind = true;
    }
    const result = await this.showRemote(() => this.getDesigner().applyRemoteChanges(next));
    return behind && result === 'updated' ? 'behind' : result;
  }

  /** Shows changes somebody else has just done, before they are saved. */
  applyRemoteActions(actions: readonly unknown[]): Promise<RefreshResult> {
    return this.showRemote(() => this.getDesigner().applyRemoteActions(actions));
  }

  private async showRemote(show: () => Promise<void>): Promise<RefreshResult> {
    const saveRequired = this.getSaveRequired();
    try {
      await show();
    } catch (error) {
      if (error instanceof RemoteActionError) {
        console.warn('A change could not be shown before it is saved:', error);
        return 'behind';
      }
      console.error('The map could not be updated:', error);
      return 'failed';
    }
    this.setSaveRequired(saveRequired);
    return 'updated';
  }

  /** Tells each change as it is done, or stops telling them. */
  followActions(listener: ((action: DoneAction) => void) | undefined): void {
    this._actionListener = listener;
    this._designer?.setActionsFollowed(listener !== undefined);
  }

  /** From now on nothing is saved: the map changed elsewhere, and this copy would overwrite it. */
  disableSaving(): void {
    this._savingDisabled = true;
    this._persistence?.discardPendingSaves();
  }

  /**
   * @param options.urgent a flush (e.g. when leaving the editor): skips the save rate limit.
   */
  save(saveHistory: boolean, options?: SaveOptions): Promise<void> {
    if (this._savingDisabled || (!saveHistory && !this.getSaveRequired())) {
      return Promise.resolve();
    }
    console.log('Saving...');
    const designer = this.getDesigner();

    // Display save message ..
    if (saveHistory) {
      $notify($msg('SAVING'));
    }

    // Call persistence manager for saving ...
    const persistenceManager = this.getPersistence();
    // The map is serialized synchronously by save(), so this is the revision being sent.
    const savedRevision = this._revision;
    const action = this._actionListener ? `${this._copy}:${savedRevision}` : undefined;
    return new Promise<void>((resolve, reject) => {
      const send = () =>
        persistenceManager.save(
          designer.getMindmap(),
          designer.getMindmapProperties(),
          saveHistory,
          {
            onSuccess: () => {
              if (saveHistory) {
                $notify($msg('SAVE_COMPLETE'));
              }
              this._base = { version: this.getMapVersion(), revision: savedRevision };
              // Changes made while the save was in flight are not included, keep them pending.
              if (this._revision === savedRevision) {
                this.setSaveRequired(false);
              }
              resolve();
            },
            onDiscarded: resolve,
            onError: (error) => {
              // Nobody asked for an autosave, but its user has to know that saving is over.
              const refused = error.errorType === 'conflict' || error.errorType === 'forbidden';
              if (saveHistory || refused) {
                $notify(error.message);
              }
              reject(error);
            },
          },
          { ...options, action },
        );
      // A presentation collapses and zooms the map for its slides: the save, which serializes
      // the map right here, writes it as the author left it.
      const presentation = designer.getPresentation();
      if (presentation) {
        presentation.withOriginalState(send);
      } else {
        send();
      }
    });
  }
}

export default MindplotWebComponent;
