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
import Designer from '../../src/components/Designer';
import MindplotWebComponent from '../../src/components/MindplotWebComponent';
import type PersistenceManager from '../../src/components/PersistenceManager';
import type WidgetBuilder from '../../src/components/WidgetBuilder';
import buildDesigner from '../../src/components/DesignerBuilder';
import type { DesignerOptions } from '../../src/components/DesignerOptionsBuilder';
import LocalStorageManager from '../../src/components/LocalStorageManager';
jest.mock('../../src/components/DesignerBuilder', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

type SaveEvents = { onSuccess: () => void; onError: (error: unknown) => void };

// Evaluates the mode with the Designer's own read-only rule.
const isReadOnly = (options: DesignerOptions): boolean =>
  Designer.prototype.isReadOnly.call({ _options: options });

if (!customElements.get('mindplot-test-component')) {
  customElements.define('mindplot-test-component', MindplotWebComponent);
}

describe('MindplotWebComponent', () => {
  let component: MindplotWebComponent;
  let handlers: Record<string, Array<(payload?: unknown) => void>>;
  let mindmap: { getId: () => string } | null;
  let persistence: Record<'save' | 'discardPendingSaves' | 'getMapVersion', jest.Mock>;
  let dispose: jest.Mock;
  let presentation: { withOriginalState: jest.Mock } | undefined;
  // The numbers of the changes that are not saved yet.
  let pending: number[];

  const fire = (type: string, payload?: unknown): void => {
    (handlers[type] || []).forEach((h) => h(payload));
  };

  const change = (): void => {
    pending.push((pending.at(-1) ?? 0) + 1);
  };

  const editedMap = {
    isUnsaved: () => pending.length > 0,
    getLastNumber: () => pending.at(-1) ?? 0,
    acceptOwn: (last: number) => {
      pending = pending.filter((number) => number > last);
    },
  };

  const build = (mode?: string): DesignerOptions => {
    if (mode) {
      component.setAttribute('mode', mode);
    }
    component.buildDesigner(
      persistence as unknown as PersistenceManager,
      {} as unknown as WidgetBuilder,
    );
    const { calls } = (buildDesigner as jest.Mock).mock;
    return calls[calls.length - 1][0];
  };

  beforeEach(() => {
    handlers = {};
    mindmap = { getId: () => '1' };
    persistence = { save: jest.fn(), discardPendingSaves: jest.fn(), getMapVersion: jest.fn() };
    dispose = jest.fn();
    presentation = undefined;
    pending = [];

    (buildDesigner as jest.Mock).mockReset();
    (buildDesigner as jest.Mock).mockImplementation(() => ({
      addEvent: (type: string, handler: (payload?: unknown) => void) => {
        (handlers[type] = handlers[type] || []).push(handler);
      },
      getMindmap: () => mindmap,
      findMindmap: () => mindmap ?? undefined,
      getMindmapProperties: () => ({}),
      getPresentation: () => presentation,
      getKeyboard: () => undefined,
      getEditedMap: () => editedMap,
      dispose,
    }));

    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    component = document.createElement('mindplot-test-component') as MindplotWebComponent;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('a map that somebody else edits', () => {
    let load: jest.Mock;
    let replaceMap: jest.Mock;

    beforeEach(() => {
      build('edition-viewer');
      fire('loadSuccess');
      load = jest.fn().mockResolvedValue('next');
      Object.assign(persistence, {
        load,
        settle: jest.fn().mockResolvedValue(undefined),
        getMapSequence: () => '7:3',
      });
      replaceMap = jest.fn().mockResolvedValue(undefined);
      Object.assign(component.getDesigner(), { replaceMap });
    });

    it('shows the saved version, and has nothing to save after it', async () => {
      await expect(component.refreshMap('1')).resolves.toEqual({
        result: 'updated',
        sequence: '7:3',
      });

      expect(load).toHaveBeenCalledWith('1');
      expect(replaceMap).toHaveBeenCalledWith('next');
      expect(component.isSaveRequired()).toBe(false);
    });

    it('stays as it is when the saved version can not be downloaded', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      load.mockRejectedValue(new Error('offline'));

      await expect(component.refreshMap('1')).resolves.toEqual({ result: 'unreachable' });
      expect(replaceMap).not.toHaveBeenCalled();
    });

    it('tells when the saved version can not be applied', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      replaceMap.mockRejectedValue(new Error('unexpected'));

      await expect(component.refreshMap('1')).resolves.toMatchObject({ result: 'failed' });
    });

    it('saves nothing once saving is disabled', async () => {
      change();
      component.disableSaving();

      await component.save();
      expect(persistence.save).not.toHaveBeenCalled();
      expect(persistence.discardPendingSaves).toHaveBeenCalled();
    });

    it('gives the version of the map that the server told', () => {
      persistence.getMapVersion.mockReturnValue('v1');
      expect(component.getMapVersion()).toBe('v1');
    });
  });

  describe('save (D4)', () => {
    const startSave = (): { promise: Promise<void>; events: SaveEvents } => {
      const promise = component.save();
      const { calls } = persistence.save.mock;
      return { promise, events: calls[calls.length - 1][2] };
    };

    beforeEach(() => {
      build('edition-owner');
      fire('loadSuccess');
      change();
      expect(component.isSaveRequired()).toBe(true);
    });

    it('clears the dirty flag when nothing changed during the save', async () => {
      const { promise, events } = startSave();
      events.onSuccess();
      await promise;

      expect(component.isSaveRequired()).toBe(false);
    });

    it('keeps the dirty flag when the model changed while the save was in flight', async () => {
      const { promise, events } = startSave();
      change();
      events.onSuccess();
      await promise;

      expect(component.isSaveRequired()).toBe(true);
    });

    it('clears the dirty flag once the save covering the latest change completes', async () => {
      const first = startSave();
      change();
      const second = startSave();

      first.events.onSuccess();
      await first.promise;
      expect(component.isSaveRequired()).toBe(true);

      second.events.onSuccess();
      await second.promise;
      expect(component.isSaveRequired()).toBe(false);
    });

    it('passes the urgent flag of a flush to the persistence manager (B-FIREFORGET)', () => {
      component.save({ urgent: true });
      const { calls } = persistence.save.mock;
      expect(calls[calls.length - 1][3]).toEqual({ urgent: true });
    });

    it('saves the map as the author left it while it is presented', () => {
      const steps: string[] = [];
      presentation = {
        withOriginalState: jest.fn((fn: () => void) => {
          steps.push('original state');
          fn();
          steps.push('slide state');
        }),
      };
      persistence.save.mockImplementation(() => steps.push('serialized'));

      component.save();
      expect(steps).toEqual(['original state', 'serialized', 'slide state']);
    });
  });

  describe('render mode (B-MODE)', () => {
    it('defaults to a read-only mode when no mode attribute is set', () => {
      const options = build();
      expect(isReadOnly(options)).toBe(true);
    });

    it('keeps the mode given by the attribute', () => {
      const options = build('edition-owner');
      expect(options.mode).toBe('edition-owner');
      expect(isReadOnly(options)).toBe(false);
    });
  });

  describe('default persistence (BL5-27)', () => {
    it('falls back to a LocalStorageManager when no persistence is given', () => {
      component.setAttribute('mode', 'edition-owner');
      component.buildDesigner(undefined, {} as unknown as WidgetBuilder);

      const { calls } = (buildDesigner as jest.Mock).mock;
      const options: DesignerOptions = calls[calls.length - 1][0];
      expect(options.persistenceManager).toBeInstanceOf(LocalStorageManager);
    });
  });

  describe('persistence (BL5-36)', () => {
    it('saves through the persistence it was built with', () => {
      build('edition-owner');
      change();

      component.save();

      expect(persistence.save).toHaveBeenCalledTimes(1);
    });

    it('loads through the persistence it was built with', async () => {
      const load = jest.fn().mockResolvedValue({});
      Object.assign(persistence, { load });
      const loadMap = jest.fn();
      (buildDesigner as jest.Mock).mockImplementation(() => ({
        addEvent: jest.fn(),
        getKeyboard: () => undefined,
        loadMap,
      }));
      build('edition-owner');

      await component.loadMap('1');

      expect(load).toHaveBeenCalledWith('1');
      expect(loadMap).toHaveBeenCalled();
    });

    it('still saves the map once the element leaves the page', async () => {
      build('edition-owner');
      document.body.appendChild(component);

      component.remove();
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });

      // Pending changes can still be saved ...
      change();
      component.save();
      expect(persistence.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('disconnect (BL-48)', () => {
    const flushMicrotasks = () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });

    afterEach(() => {
      component.remove();
    });

    it('disposes the designer once the element leaves the page', async () => {
      build('edition-owner');
      document.body.appendChild(component);

      component.remove();
      await flushMicrotasks();

      expect(dispose).toHaveBeenCalledTimes(1);
      // The designer stays reachable, so that pending changes can still be saved ...
      expect(component.getDesigner()).toBeDefined();
    });

    it('keeps the designer when the element is only moved', async () => {
      build('edition-owner');
      const first = document.createElement('div');
      const second = document.createElement('div');
      document.body.append(first, second);
      first.appendChild(component);

      second.appendChild(component);
      await flushMicrotasks();

      expect(dispose).not.toHaveBeenCalled();
      first.remove();
      second.remove();
    });

    it('does nothing when no designer was built', async () => {
      document.body.appendChild(component);
      component.remove();
      await flushMicrotasks();

      expect(dispose).not.toHaveBeenCalled();
    });
  });
});
