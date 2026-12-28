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
import type { MindplotWebComponent, WidgetBuilder } from '@wisemapping/mindplot';
import type Capability from '../../../src/classes/action/capability';
import { INodeModel } from '@wisemapping/mindplot';
import Editor, { AUTOSAVE_MAX_MS, AUTOSAVE_MS, RETRY_MS } from '../../../src/classes/model/editor';

jest.mock('@wisemapping/mindplot', () => ({ INodeModel: { setIdSlot: jest.fn() } }));
jest.mock('../../../src/utils/analytics', () => ({ trackEditorInteraction: jest.fn() }));

const URGENT = { urgent: true };

const flushPromises = async () => {
  for (let i = 0; i < 15; i++) {
    await Promise.resolve();
  }
};

/** An editor of a map that knows what of it is not saved, whose saves end when the test says so. */
const create = ({ saves = true } = {}) => {
  const handlers = new Map<string, Set<() => void>>();
  const fire = (type: string) => handlers.get(type)?.forEach((handler) => handler());
  const map = { done: 0, saved: 0, safeToLeave: true, pending: 0 };
  const sent: { upTo: number; resolve: () => void; reject: (error: object) => void }[] = [];
  const textEditor = { hasChanges: jest.fn(() => false), keepText: jest.fn() };
  const designer = {
    addEvent: (type: string, handler: () => void) =>
      handlers.set(type, (handlers.get(type) ?? new Set()).add(handler)),
    removeEvent: (type: string, handler: () => void) => handlers.get(type)?.delete(handler),
    getModel: () => ({ selectedTopic: () => undefined }),
    commitTextEdit: jest.fn(),
    getTextEditor: () => textEditor,
    dispose: jest.fn(),
  };
  const component = {
    isLoaded: jest.fn(() => true),
    getDesigner: () => designer,
    buildDesigner: () => designer,
    loadMap: () => Promise.resolve(),
    isSaveRequired: () => map.done > map.saved,
    isSafeToLeave: () => map.safeToLeave,
    getPendingActions: () => Array.from({ length: map.pending }),
    getMapVersion: () => 'v1',
    getMapSequence: () => '5:3',
    settle: jest.fn(() => Promise.resolve()),
    refreshMap: jest.fn(async () => {
      map.saved = map.done;
      return { result: 'updated', sequence: '5:4' };
    }),
    acceptActions: jest.fn(() => Promise.resolve('updated')),
    includeActions: jest.fn(() => Promise.resolve('updated')),
    refuseAction: jest.fn(() => Promise.resolve('failed')),
    confirmSaved: jest.fn(() => {
      map.saved = map.done;
    }),
    disableSaving: jest.fn(),
    save: jest.fn<Promise<void>, [object?]>(() => {
      if (map.done === map.saved) {
        return Promise.resolve();
      }
      const upTo = map.done;
      return new Promise((resolve, reject) => {
        sent.push({
          upTo,
          resolve: () => {
            map.saved = Math.max(map.saved, upTo);
            resolve();
          },
          reject,
        });
      });
    }),
  };
  const editor = new Editor(component as unknown as MindplotWebComponent);
  const register = () =>
    editor.registerEvents(
      jest.fn(),
      { savesMap: () => saves } as unknown as Capability,
      {} as WidgetBuilder,
    );
  register();
  return {
    editor,
    component,
    designer,
    textEditor,
    fire,
    map,
    register,
    /** A change done on the map. */
    change: () => {
      map.done += 1;
      fire('actionDone');
    },
    end: async (error?: string | object) => {
      const save = sent.shift();
      if (!save) {
        throw new Error('Nothing is being saved');
      }
      if (error) {
        save.reject(typeof error === 'string' ? { errorType: error } : error);
      } else {
        save.resolve();
      }
      await flushPromises();
    },
  };
};

/** Closes the page. Returns whether the browser asks first. */
const closePage = (): boolean => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

const showAs = (state: DocumentVisibilityState) => {
  const spy = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
  spy.mockRestore();
};

const hidePage = () => showAs('hidden');

/** The server does not take what the map has. */
const REFUSED = { errorType: 'unexpected', isFinal: true, message: 'The note is too long.' };

describe('saving the map', () => {
  let current: ReturnType<typeof create>;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    current = create();
  });

  afterEach(() => {
    current.editor.dispose();
    current.editor.abandonChanges();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('from this browser', () => {
    it('saves a moment after the last change, and says so', async () => {
      const { editor, component, change, end } = current;
      const listener = jest.fn();
      editor.subscribeSaveState(listener);
      expect(editor.getSaveState()).toBe('saved');

      change();
      expect(editor.getSaveState()).toBe('saving');
      jest.advanceTimersByTime(AUTOSAVE_MS - 1);
      expect(component.save).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(component.save).toHaveBeenCalledTimes(1);
      expect(editor.getSaveState()).toBe('saving');

      await end();
      expect(editor.getSaveState()).toBe('saved');
      expect(listener).toHaveBeenCalledTimes(2);
      jest.runAllTimers();
      expect(component.save).toHaveBeenCalledTimes(1);
    });

    it('does not wait for ever while the changes never pause', () => {
      const { component, change } = current;
      for (let waited = 0; waited < AUTOSAVE_MAX_MS; waited += 1000) {
        expect(component.save).not.toHaveBeenCalled();
        change();
        jest.advanceTimersByTime(1000);
      }
      expect(component.save).toHaveBeenCalledTimes(1);
    });

    it('sends one save at a time, and another for what changed meanwhile', async () => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(1);

      await end();
      expect(editor.getSaveState()).toBe('saving');
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(2);
      await end();
      expect(editor.getSaveState()).toBe('saved');
    });

    it('tries again until it works, less often each time', async () => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      const last = RETRY_MS[RETRY_MS.length - 1] ?? 0;
      let tries = 1;
      for (const wait of [...RETRY_MS, last, last]) {
        await end('unexpected');
        expect(editor.getSaveState()).toBe('failed');
        jest.advanceTimersByTime(wait - 1);
        expect(component.save).toHaveBeenCalledTimes(tries);
        jest.advanceTimersByTime(1);
        tries += 1;
        expect(component.save).toHaveBeenCalledTimes(tries);
      }
      await end();
      expect(editor.getSaveState()).toBe('saved');
    });

    it.each(['auth', 'forbidden'])('stops when it is no use: %s', async (errorType) => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      await end(errorType);
      expect(editor.getSaveState()).toBe('stopped');
      jest.runAllTimers();
      expect(component.save).toHaveBeenCalledTimes(1);
      expect(closePage()).toBe(true);
    });

    it('waits for a conflict to be solved, and then saves at once', async () => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      await end('conflict');
      expect(editor.getSaveState()).toBe('failed');
      jest.runAllTimers();
      expect(component.save).toHaveBeenCalledTimes(1);

      editor.retrySave();
      expect(component.save).toHaveBeenCalledTimes(2);
      await end();
      expect(editor.getSaveState()).toBe('saved');
    });

    it('saves nothing of a map that is only shown', () => {
      const shown = create({ saves: false });
      shown.change();
      jest.runAllTimers();
      closePage();
      hidePage();
      expect(shown.component.save).not.toHaveBeenCalled();
    });

    it('says that nothing more is saved of a copy that was given up', () => {
      const { editor, component, change } = current;
      change();
      editor.abandonChanges();
      expect(editor.getSaveState()).toBe('stopped');
      expect(component.disableSaving).toHaveBeenCalled();
      jest.runAllTimers();
      hidePage();
      // The user can still see what is lost.
      expect(closePage()).toBe(true);
      expect(component.save).not.toHaveBeenCalled();
    });

    it('tells why a map is refused, and tries again only once it changes', async () => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      await end(REFUSED);
      expect(editor.getSaveState()).toBe('stopped');
      expect(editor.getSaveProblem()).toBe('The note is too long.');
      jest.runAllTimers();
      window.dispatchEvent(new Event('online'));
      showAs('visible');
      expect(component.save).toHaveBeenCalledTimes(1);

      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(2);
      await end();
      expect(editor.getSaveState()).toBe('saved');
      expect(editor.getSaveProblem()).toBeUndefined();
    });

    it.each([
      ['the network is back', 'unexpected', () => window.dispatchEvent(new Event('online'))],
      ['the user is back', 'unexpected', () => showAs('visible')],
      ['the user signed in in another tab', 'auth', () => showAs('visible')],
    ])('saves at once when %s', async (_when, errorType, happen) => {
      const { editor, component, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      await end(errorType);
      happen();
      expect(component.save).toHaveBeenCalledTimes(2);
      await end();
      expect(editor.getSaveState()).toBe('saved');
    });

    it('is not saved while something is being typed', () => {
      const { editor, textEditor, fire } = current;
      textEditor.hasChanges.mockReturnValue(true);
      fire('textEdit');
      expect(editor.getSaveState()).toBe('saving');
      textEditor.hasChanges.mockReturnValue(false);
      fire('textEdit');
      expect(editor.getSaveState()).toBe('saved');

      const remove = editor.addPendingEdit(jest.fn());
      expect(editor.getSaveState()).toBe('saving');
      remove();
      expect(editor.getSaveState()).toBe('saved');
    });
  });

  describe('what is typed in a panel', () => {
    const open = () => {
      const { editor, change } = current;
      let isChanged = false;
      const draft = {
        isChanged: () => isChanged,
        commit: jest.fn(() => {
          if (isChanged) {
            isChanged = false;
            change();
          }
        }),
        discard: jest.fn(() => {
          isChanged = false;
        }),
      };
      const handle = editor.addDraft(draft);
      return {
        draft,
        handle,
        type: () => {
          isChanged = true;
          handle.changed();
        },
      };
    };

    it('is not saved, and the autosave leaves it alone', () => {
      const { editor, component, change } = current;
      const { draft, handle, type } = open();
      expect(editor.getSaveState()).toBe('saved');
      type();
      expect(editor.getSaveState()).toBe('saving');
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(1);
      expect(draft.commit).not.toHaveBeenCalled();
      handle.remove();
      editor.acceptDrafts();
      expect(draft.commit).not.toHaveBeenCalled();
    });

    it.each([
      ['hidden', hidePage],
      ['gone', () => window.dispatchEvent(new Event('pagehide'))],
      ['closed', closePage],
    ])('is saved as the page is %s', (_how, leave) => {
      const { component } = current;
      open().type();
      leave();
      expect(component.save).toHaveBeenCalledWith(URGENT);
    });

    it('is forgotten when the user says so', () => {
      const { editor, component } = current;
      const { draft, type } = open();
      type();
      editor.discardDrafts();
      expect(draft.discard).toHaveBeenCalledTimes(1);
      hidePage();
      expect(component.isSaveRequired()).toBe(false);
    });
  });

  describe('while the server does it', () => {
    it('sends no save, and is saved once the server says so', () => {
      const { editor, component, map, change } = current;
      change();
      editor.setSaver('server');
      change();
      jest.runAllTimers();
      expect(component.save).not.toHaveBeenCalled();
      expect(editor.getSaveState()).toBe('saving');

      editor.confirmSaved(2, 'v2');
      expect(component.confirmSaved).toHaveBeenCalledWith(2, 'v2');
      expect(editor.getSaveState()).toBe('saved');
      expect(map.saved).toBe(2);
    });

    it('goes back to this browser with what is not saved', () => {
      const { editor, component, change } = current;
      editor.setSaver('server');
      change();
      editor.setSaver('unreachable');
      expect(editor.getSaveState()).toBe('failed');
      editor.setSaver('browser');
      expect(editor.getSaveState()).toBe('saving');
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(1);
    });

    it('does not take for a failure the save refused as the server began', async () => {
      const { editor, change, end } = current;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      editor.setSaver('server');
      await end('conflict');
      expect(editor.getSaveState()).toBe('saving');
    });

    it('asks before closing only when the server does not answer', async () => {
      const { editor, map, change } = current;
      editor.setSaver('server');
      map.pending = 1;
      change();
      expect(closePage()).toBe(false);
      jest.advanceTimersByTime(2001);
      expect(closePage()).toBe(true);

      map.pending = 0;
      await editor.acceptActions([]);
      expect(closePage()).toBe(false);
      editor.setSaver('unreachable');
      expect(closePage()).toBe(true);
    });
  });

  describe('in step with the server', () => {
    it('tells where its map is, and gives ids that nobody else gives', async () => {
      const { editor, component } = current;
      expect(editor.getMapVersion()).toBe('v1');
      expect(editor.getMapSequence()).toBe('5:3');
      await editor.settle();
      expect(component.settle).toHaveBeenCalled();
      editor.setIdSlot(3, 64);
      expect(INodeModel.setIdSlot).toHaveBeenCalledWith(3, 64);
    });

    it('tells each change until it is not followed any more', () => {
      const { editor, change } = current;
      const listener = jest.fn();
      const stop = editor.followActions(listener);
      change();
      stop();
      change();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('shows as saved a map refreshed with nothing pending', async () => {
      const { editor, change } = current;
      change();
      expect(editor.getSaveState()).toBe('saving');
      expect(await editor.refreshMap('1')).toEqual({ result: 'updated', sequence: '5:4' });
      expect(editor.getSaveState()).toBe('saved');
    });

    it('takes any answer about its changes as a sign that the server is there', async () => {
      const { editor, map, change } = current;
      editor.setSaver('server');
      map.pending = 1;
      expect(editor.getPendingActions()).toHaveLength(1);
      const answers = [
        async () => expect(await editor.includeActions(1, 4)).toBe('updated'),
        async () => expect(await editor.refuseAction(2)).toBe('failed'),
      ];
      for (const answer of answers) {
        change();
        jest.advanceTimersByTime(2001);
        expect(closePage()).toBe(true);
        await answer();
        expect(closePage()).toBe(false);
      }
    });

    it('counts what is still being typed as not saved', () => {
      const { editor, component, change } = current;
      expect(editor.hasUnsavedChanges()).toBe(false);
      editor.addPendingEdit(change);
      expect(editor.hasUnsavedChanges()).toBe(true);
      component.isLoaded.mockReturnValue(false);
      expect(editor.hasUnsavedChanges()).toBe(false);
    });
  });

  describe('as the page goes away', () => {
    it('saves at once, and asks nothing when the save outlives the page', () => {
      const { component, designer, change } = current;
      change();
      expect(closePage()).toBe(false);
      expect(designer.commitTextEdit).toHaveBeenCalled();
      expect(component.save).toHaveBeenCalledWith(URGENT);
    });

    it('asks when the save may be lost, or is failing', async () => {
      const { map, change, end } = current;
      change();
      map.safeToLeave = false;
      expect(closePage()).toBe(true);
      await end();
      expect(closePage()).toBe(false);

      map.safeToLeave = true;
      change();
      jest.advanceTimersByTime(AUTOSAVE_MS);
      await end('unexpected');
      expect(closePage()).toBe(true);
    });

    it('saves as the page is hidden, without closing what is being typed', () => {
      const { component, designer, textEditor, change } = current;
      change();
      hidePage();
      expect(textEditor.keepText).toHaveBeenCalled();
      expect(component.save).toHaveBeenCalledWith(URGENT);
      expect(designer.commitTextEdit).not.toHaveBeenCalled();
    });

    it('logs a save that fails as the page is hidden, and tries again', async () => {
      const { editor, component, change, end } = current;
      change();
      hidePage();
      await end('unexpected');
      expect(console.error).toHaveBeenCalledWith(
        'Save failed on a hidden page:',
        expect.anything(),
      );
      expect(editor.getSaveState()).toBe('failed');
      jest.advanceTimersByTime(RETRY_MS[0] ?? 0);
      expect(component.save).toHaveBeenCalledTimes(2);
    });

    it('puts on the map first what is typed outside it', async () => {
      const { editor, component, change } = current;
      const order: string[] = [];
      component.save.mockImplementation(async () => void order.push('save'));
      const remove = editor.addPendingEdit(() => {
        order.push('commit');
        change();
      });
      closePage();
      expect(order).toEqual(['commit', 'save']);
      await flushPromises();

      remove();
      editor.addPendingEdit(() => {
        throw new Error('gone');
      });
      closePage();
      expect(order).toEqual(['commit', 'save', 'save']);
    });

    it('ends a flush only once it is saved, and never rejects', async () => {
      const { editor, change, end } = current;
      change();
      const flushed = jest.fn();
      void editor.flushPendingChangesOnce().then(flushed);
      void editor.flushPendingChangesOnce();
      await flushPromises();
      expect(flushed).not.toHaveBeenCalled();
      await end('unexpected');
      expect(flushed).toHaveBeenCalled();
    });

    it('sends what changed after the flush that is being sent', async () => {
      const { editor, component, change, end } = current;
      change();
      void editor.flushPendingChangesOnce();
      change();
      const flushed = jest.fn();
      void editor.flushPendingChangesOnce().then(flushed);
      expect(component.save).toHaveBeenCalledTimes(2);
      await end();
      expect(flushed).not.toHaveBeenCalled();
      await end();
      expect(flushed).toHaveBeenCalled();
    });

    it('listens once, although the events are registered again', () => {
      const { component, register, change } = current;
      register();
      change();
      closePage();
      expect(component.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('once the editor is closed', () => {
    it('saves nothing more when there is nothing pending', async () => {
      const { editor, component, designer } = current;
      await editor.loadMindmap('1', {} as never, {} as WidgetBuilder);
      editor.dispose();
      editor.dispose();
      expect(designer.dispose).toHaveBeenCalledTimes(1);
      jest.runAllTimers();
      closePage();
      expect(component.save).not.toHaveBeenCalled();
    });

    it('goes on until the last changes are saved', async () => {
      const { editor, component, change, end } = current;
      change();
      void editor.flushPendingChangesOnce();
      editor.dispose();
      await end('unexpected');
      expect(closePage()).toBe(true);
      await end();
      expect(editor.getSaveState()).toBe('saved');
      const { length } = component.save.mock.calls;
      expect(closePage()).toBe(false);
      jest.runAllTimers();
      expect(component.save).toHaveBeenCalledTimes(length);
    });

    it('listens to nothing of a map that loads once the user left', () => {
      const { editor, component, register, change } = current;
      editor.dispose();
      register();
      change();
      jest.runAllTimers();
      hidePage();
      expect(closePage()).toBe(false);
      expect(component.save).not.toHaveBeenCalled();
    });

    it.each(['forbidden', 'auth', 'conflict', REFUSED])(
      'does not ask on every other page about what can not be saved: %j',
      async (error) => {
        const { editor, component, change, end } = current;
        change();
        void editor.flushPendingChangesOnce();
        editor.dispose();
        await end(error);
        expect(closePage()).toBe(false);
        jest.runAllTimers();
        expect(component.save).toHaveBeenCalledTimes(1);
      },
    );

    it('leaves to the server what it accepted, and asks about the rest', () => {
      const { editor, map, change } = current;
      editor.setSaver('server');
      change();
      editor.dispose();
      jest.advanceTimersByTime(2001);
      expect(closePage()).toBe(false);

      const other = create();
      other.editor.setSaver('server');
      other.map.pending = 1;
      other.change();
      other.editor.dispose();
      jest.advanceTimersByTime(2001);
      expect(closePage()).toBe(true);
      other.editor.abandonChanges();
      expect(closePage()).toBe(false);
      expect(map.pending).toBe(0);
    });

    it('goes on saving when the server did not replace the map', async () => {
      const { editor, component, change } = current;
      const goOn = await editor.stopSaving();
      change();
      jest.advanceTimersByTime(AUTOSAVE_MAX_MS);
      expect(component.save).toHaveBeenCalledTimes(1);
      goOn();
      expect(editor.getSaveState()).toBe('saving');
      jest.advanceTimersByTime(AUTOSAVE_MS);
      expect(component.save).toHaveBeenCalledTimes(2);
    });

    it('saves what is pending before it stops, for the server to replace the map', async () => {
      const { editor, component, change, end } = current;
      change();
      const stopped = editor.stopSaving();
      await end();
      await stopped;
      expect(component.save).toHaveBeenCalledTimes(1);
      change();
      jest.runAllTimers();
      expect(closePage()).toBe(false);
      expect(component.save).toHaveBeenCalledTimes(1);
    });
  });
});
