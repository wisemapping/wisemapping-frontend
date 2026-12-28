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
import LocalStorageManager from './LocalStorageManager';
import ThemeFactory from './theme/ThemeFactory';
import type { AcceptedAction, OwnAction } from './remote/EditedMap';

/**
 * How an update of the map with what others changed ended: the map shows it; it could not be
 * downloaded, and the map is as it was; or it could not be applied, and the map has to be loaded
 * again.
 */
export type RefreshResult = 'updated' | 'unreachable' | 'failed';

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

  private _isLoaded: boolean;

  private _savingDisabled: boolean;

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
    this._savingDisabled = false;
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
    this.registerShortcuts();

    this._designer.addEvent('loadSuccess', (): void => {
      this._isLoaded = true;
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
    // Everything is saved by itself: ctrl+s, that many press out of habit, is only kept from the
    // browser, which would offer to save the page ...
    this._designer?.getKeyboard()?.addShortcut(['ctrl+s', 'meta+s'], () => undefined);
  }

  /** Whether something changed here is not saved, as far as this copy of the map knows. */
  isSaveRequired(): boolean {
    return this._designer?.getEditedMap()?.isUnsaved() ?? false;
  }

  /** The version of the map last loaded or saved, when the server tells it. */
  getMapVersion(): string | undefined {
    return this._persistence?.getMapVersion();
  }

  /** Where the map last loaded is in the changes of those who edit it together, if anybody does. */
  getMapSequence(): string | undefined {
    return this._persistence?.getMapSequence();
  }

  /** Resolves once no save is being sent: the ones that wait are dropped, and nothing is lost. */
  settle(): Promise<void> {
    return this.getPersistence().settle();
  }

  loadMap(id: string): Promise<void> {
    this._isLoaded = false;

    return this.getPersistence()
      .load(id)
      .then((mindmap) => this.getDesigner().loadMap(mindmap));
  }

  /**
   * Goes on from the version of the map that the server has now, updating only what differs. The
   * changes made here that it lacks stay on top, and are pending again (see EditedMap.replace).
   */
  async refreshMap(id: string): Promise<{ result: RefreshResult; sequence?: string | undefined }> {
    const persistence = this.getPersistence();
    // One that is being sent may be in the map that is downloaded.
    await persistence.settle();
    let next: Mindmap;
    try {
      next = await persistence.load(id);
    } catch (error) {
      console.warn('The saved version of the map could not be loaded:', error);
      return { result: 'unreachable' };
    }
    const sequence = persistence.getMapSequence();
    const result = await this.show(() => this.getDesigner().replaceMap(next));
    return { result, sequence };
  }

  /** The changes made here that were not accepted yet. */
  getPendingActions(): readonly OwnAction[] {
    return this._designer?.getEditedMap()?.getPending() ?? [];
  }

  /** Applies the changes the server accepted (see Designer.acceptActions). */
  acceptActions(actions: readonly AcceptedAction[]): Promise<RefreshResult> {
    return this.show(() => this.getDesigner().acceptActions(actions));
  }

  /** The map the server has already has the changes of this copy up to that number. */
  includeActions(number: number, seq: number): Promise<RefreshResult> {
    return this.show(() => this.getDesigner().includeActions(number, seq));
  }

  /** Takes back a change that the server refused. */
  refuseAction(number: number): Promise<RefreshResult> {
    return this.show(() => this.getDesigner().refuseAction(number));
  }

  /**
   * The server saved the map by itself.
   * @param seq up to which of the changes it accepted.
   */
  confirmSaved(seq: number, version: string | undefined): void {
    this.getPersistence().setMapVersion(version);
    this._designer?.getEditedMap()?.confirmSaved(seq);
  }

  private async show(show: () => Promise<void>): Promise<RefreshResult> {
    try {
      await show();
      return 'updated';
    } catch (error) {
      console.error('The map could not be updated:', error);
      return 'failed';
    }
  }

  /** Whether a page that closes now loses nothing of what save() was called for. */
  isSafeToLeave(): boolean {
    return this._persistence?.isSafeToLeave() ?? true;
  }

  /** From now on nothing is saved: the map changed elsewhere, and this copy would overwrite it. */
  disableSaving(): void {
    this._savingDisabled = true;
    this._persistence?.discardPendingSaves();
  }

  /**
   * Saves the map from this browser, when something changed. Not while other people edit it: the
   * server saves it then.
   * @param options.urgent a flush (e.g. when leaving the editor): skips the save rate limit.
   */
  save(options?: SaveOptions): Promise<void> {
    if (this._savingDisabled || !this.isSaveRequired()) {
      return Promise.resolve();
    }
    const designer = this.getDesigner();
    const persistenceManager = this.getPersistence();
    return new Promise<void>((resolve, reject) => {
      const send = () => {
        // The map is serialized right here. What changes while it is sent stays pending.
        const lastSaved = designer.getEditedMap()?.getLastNumber() ?? 0;
        persistenceManager.save(
          designer.getMindmap(),
          designer.getMindmapProperties(),
          {
            onSuccess: () => {
              try {
                designer.getEditedMap()?.acceptOwn(lastSaved);
                resolve();
              } catch (error) {
                // It ends in any case: no other save starts before this one does.
                reject(error);
              }
            },
            onDiscarded: resolve,
            onError: reject,
          },
          options,
        );
      };
      // A presentation collapses and zooms the map for its slides: the save writes it as the
      // author left it.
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
