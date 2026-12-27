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
import Editor from '../../../src/classes/model/editor';

jest.mock('@wisemapping/mindplot', () => ({}));

/** An editor whose saves end when the test says so. */
const createEditor = () => {
  const listeners = new Set<() => void>();
  const designer = {
    addEvent: (type: string, listener: () => void) =>
      type === 'modelUpdate' && listeners.add(listener),
    removeEvent: (_: string, listener: () => void) => listeners.delete(listener),
    getModel: () => ({ selectedTopic: () => undefined }),
    commitTextEdit: jest.fn(),
  };
  const saves: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const component = {
    save: jest.fn(() => new Promise<void>((resolve, reject) => saves.push({ resolve, reject }))),
    isLoaded: jest.fn(() => true),
    getDesigner: () => designer,
    getSaveRequired: jest.fn(() => true),
    disableSaving: jest.fn(),
  };
  const editor = new Editor(component as unknown as MindplotWebComponent);
  editor.registerEvents(
    jest.fn(),
    { isHidden: () => false } as unknown as Capability,
    {} as WidgetBuilder,
  );
  const change = () => listeners.forEach((listener) => listener());
  const finish = async (error?: Error) => {
    const save = saves.shift();
    if (error) {
      save?.reject(error);
    } else {
      save?.resolve();
    }
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  };
  return { editor, component, change, finish };
};

describe('saving while other people are on the map', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('saves what is pending when somebody comes, then each change as it is done', async () => {
    const { editor, component, change, finish } = createEditor();
    editor.setLiveSaving(true);
    expect(component.save).toHaveBeenCalledTimes(1);
    expect(component.save).toHaveBeenCalledWith(false, { live: true });
    await finish();

    change();
    jest.advanceTimersByTime(50);
    expect(component.save).toHaveBeenCalledTimes(2);
  });

  it('puts together the changes done while a save is sent, in a single one after it', async () => {
    const { editor, component, change, finish } = createEditor();
    editor.setLiveSaving(true);
    for (let i = 0; i < 20; i++) {
      change();
      jest.advanceTimersByTime(300);
    }
    expect(component.save).toHaveBeenCalledTimes(1);

    await finish();
    expect(component.save).toHaveBeenCalledTimes(2);
    await finish();
    jest.advanceTimersByTime(60000);
    expect(component.save).toHaveBeenCalledTimes(2);
  });

  it('sends again a save that fails, without waiting for another change', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { editor, component, change, finish } = createEditor();
    editor.setLiveSaving(true);
    change();
    jest.advanceTimersByTime(300);
    await finish(new Error('offline'));
    expect(component.save).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(5000);
    expect(component.save).toHaveBeenCalledTimes(2);

    // A change meanwhile is sent at once, in place of the retry.
    await finish(new Error('offline'));
    change();
    jest.advanceTimersByTime(50);
    expect(component.save).toHaveBeenCalledTimes(3);
    await finish();
    jest.advanceTimersByTime(60000);
    expect(component.save).toHaveBeenCalledTimes(3);
  });

  it.each(['auth', 'forbidden', 'conflict'])(
    'does not insist on a save refused for good (%s)',
    async (errorType) => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const { editor, component, finish } = createEditor();
      editor.setLiveSaving(true);
      await finish(Object.assign(new Error('refused'), { errorType }));
      jest.advanceTimersByTime(60000);
      expect(component.save).toHaveBeenCalledTimes(1);
    },
  );

  it('goes back to the usual autosave once alone', async () => {
    const { editor, component, change, finish } = createEditor();
    editor.setLiveSaving(true);
    await finish();
    editor.setLiveSaving(false);

    change();
    jest.advanceTimersByTime(14999);
    expect(component.save).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    expect(component.save).toHaveBeenLastCalledWith(false);
  });

  it('knows whether something is not saved, what is being typed included', () => {
    const { editor, component } = createEditor();
    const commit = jest.fn();
    editor.addPendingEdit(commit);
    expect(editor.hasUnsavedChanges()).toBe(true);
    expect(commit).toHaveBeenCalled();
    component.getSaveRequired.mockReturnValue(false);
    expect(editor.hasUnsavedChanges()).toBe(false);

    component.isLoaded.mockReturnValue(false);
    component.getSaveRequired.mockReturnValue(true);
    expect(editor.hasUnsavedChanges()).toBe(false);
  });

  it('waits for the map to load before saving it', () => {
    const component = { save: jest.fn() };
    new Editor(component as unknown as MindplotWebComponent).setLiveSaving(true);
    expect(component.save).not.toHaveBeenCalled();
  });

  it('gives what the component knows of its saves and versions', async () => {
    const component = {
      getMapVersion: () => 'v5',
      refreshMap: jest.fn().mockResolvedValue('updated'),
    };
    const editor = new Editor(component as unknown as MindplotWebComponent);
    expect(editor.getMapVersion()).toBe('v5');
    await expect(editor.refreshMap('7')).resolves.toBe('updated');
    const laterThan = () => [];
    await editor.refreshMap('7', laterThan);
    expect(component.refreshMap).toHaveBeenLastCalledWith('7', laterThan);
  });

  it('saves nothing more once its changes are abandoned', async () => {
    const { editor, component, change, finish } = createEditor();
    editor.setLiveSaving(true);
    change();
    jest.advanceTimersByTime(300);
    editor.abandonChanges();
    await finish();
    change();
    jest.advanceTimersByTime(60000);

    expect(component.save).toHaveBeenCalledTimes(1);
    expect(component.disableSaving).toHaveBeenCalled();
  });
});
