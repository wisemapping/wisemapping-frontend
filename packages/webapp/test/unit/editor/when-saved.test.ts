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
import type { EditorConfiguration } from '@wisemapping/editor';
import { SAVED_TIMEOUT_MS, whenSaved } from '../../../src/classes/when-saved';

type Model = NonNullable<EditorConfiguration['model']>;

const create = (initial: ReturnType<Model['getSaveState']>) => {
  let state = initial;
  const listeners = new Set<() => void>();
  const model = {
    flushPendingChangesOnce: jest.fn(() => Promise.resolve()),
    getSaveState: () => state,
    subscribeSaveState: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  const ended = jest.fn();
  const done = whenSaved(model).then(ended);
  return {
    model,
    ended,
    done,
    listeners,
    become: (next: typeof state) => {
      state = next;
      listeners.forEach((listener) => listener());
    },
  };
};

describe('whenSaved', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('does not wait for a map that is saved', async () => {
    const { model, done, listeners } = create('saved');
    await done;
    expect(model.flushPendingChangesOnce).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('waits until it is, whoever saves it', async () => {
    const { ended, done, become, listeners } = create('saving');
    become('failed');
    await Promise.resolve();
    expect(ended).not.toHaveBeenCalled();
    become('saved');
    await done;
    expect(listeners.size).toBe(0);
  });

  it('does not wait for ever', async () => {
    const { done, listeners } = create('failed');
    jest.advanceTimersByTime(SAVED_TIMEOUT_MS);
    await done;
    expect(listeners.size).toBe(0);
  });
});
