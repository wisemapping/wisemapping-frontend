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
import { useEffect } from 'react';
import { act, render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { $notify } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import { IDLE_MS, WorkKeeper } from '../../../src/components/collaboration/WorkKeeper';
import { useTopicWork } from '../../../src/components/collaboration/useTopicWork';
import WorkProvider from '../../../src/components/collaboration/WorkProvider';
import type { Collaboration, Refusal } from '../../../src/types/Collaboration';
import { collaborationOf } from './fixtures';

jest.mock('@wisemapping/mindplot', () => ({ $notify: jest.fn() }));

const createDesigner = () => {
  const handlers = new Map<string, Set<(payload: unknown) => void>>();
  const designer = {
    addEvent: (type: string, handler: (payload: unknown) => void) =>
      handlers.set(type, (handlers.get(type) ?? new Set()).add(handler)),
    removeEvent: (type: string, handler: (payload: unknown) => void) =>
      handlers.get(type)?.delete(handler),
    commitTextEdit: jest.fn(),
    cancelEdition: jest.fn(),
    isContentLocked: jest.fn(() => false),
    isBranchLocked: jest.fn(() => true),
    setLocks: jest.fn(),
  };
  return {
    designer,
    asDesigner: designer as unknown as Designer,
    fire: (type: string, payload: unknown) => handlers.get(type)?.forEach((h) => h(payload)),
  };
};

const NOTE = { kind: 'note' as const, topics: [7] };

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe('WorkKeeper', () => {
  const create = () => {
    const { designer, asDesigner, fire } = createDesigner();
    const keeper = new WorkKeeper(asDesigner);
    const tell = jest.fn();
    const ends = { finish: jest.fn(), cancel: jest.fn() };
    return { designer, fire, keeper, tell, ends };
  };

  it('tells what the user works on, once, and its end', () => {
    const { keeper, tell, ends } = create();
    keeper.share(tell);
    const progress = keeper.begin(NOTE, ends);
    progress.goOn();
    expect(tell.mock.calls).toEqual([[NOTE]]);
    progress.end();
    progress.end();
    expect(tell.mock.calls).toEqual([[NOTE], [undefined]]);
  });

  it('tells nobody alone, and what goes on when somebody comes', () => {
    const { keeper, tell, ends } = create();
    keeper.begin(NOTE, ends);
    jest.advanceTimersByTime(IDLE_MS);
    expect(ends.finish).not.toHaveBeenCalled();
    keeper.share(tell);
    expect(tell).toHaveBeenCalledWith(NOTE);
  });

  it('finishes what is left without typing, with its text kept', () => {
    const { keeper, tell, ends } = create();
    keeper.share(tell);
    const progress = keeper.begin(NOTE, ends);
    jest.advanceTimersByTime(IDLE_MS - 1);
    progress.goOn();
    jest.advanceTimersByTime(IDLE_MS - 1);
    expect(ends.finish).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(ends.finish).toHaveBeenCalledTimes(1);
    expect(ends.cancel).not.toHaveBeenCalled();
  });

  it('follows the text box and the drags of the map', () => {
    const { designer, fire, keeper, tell } = create();
    keeper.share(tell);
    const stop = keeper.watchMap();
    fire('textEdit', { typing: { topicId: 3, text: 'a' } });
    fire('textEdit', { typing: { topicId: 3, text: 'ab' } });
    fire('textEdit', { typing: undefined });
    fire('topicDrag', { drag: { topicId: 4, target: undefined } });
    fire('topicDrag', { drag: { topicId: 4, target: 5 } });
    expect(tell.mock.calls).toEqual([
      [{ kind: 'text', topics: [3] }],
      [undefined],
      [{ kind: 'drag', topics: [4], target: undefined }],
      [{ kind: 'drag', topics: [4], target: 5 }],
    ]);

    keeper.refused();
    expect(designer.cancelEdition).toHaveBeenCalled();
    expect(designer.isBranchLocked).toHaveBeenCalledWith(4);
    fire('topicDrag', { drag: undefined });
    expect(tell).toHaveBeenLastCalledWith(undefined);

    fire('textEdit', { typing: { topicId: 3, text: 'a' } });
    jest.advanceTimersByTime(IDLE_MS);
    expect(designer.commitTextEdit).toHaveBeenCalled();
    stop();
    expect(tell).toHaveBeenLastCalledWith(undefined);
    keeper.refused();
    expect(designer.cancelEdition).toHaveBeenCalledTimes(1);
  });
});

describe('useTopicWork', () => {
  const finish = jest.fn();
  const cancel = jest.fn();
  let goOn: () => void = () => undefined;
  const Panel = () => {
    const onChange = useTopicWork('note', 7, { finish, cancel });
    useEffect(() => {
      goOn = onChange;
    }, [onChange]);
    return null;
  };
  const show = (designer: Designer, more: Partial<Collaboration>) => {
    const collaboration = collaborationOf({ shared: true, status: 'editing', ...more });
    const view = render(
      <IntlProvider locale="en">
        <WorkProvider designer={designer} collaboration={collaboration}>
          <Panel />
        </WorkProvider>
      </IntlProvider>,
    );
    return { ...view, workOn: collaboration.workOn };
  };

  it('keeps the topic while the panel is open', () => {
    const { workOn, unmount } = show(createDesigner().asDesigner, {});
    expect(workOn).toHaveBeenCalledWith(NOTE);
    unmount();
    expect(finish).not.toHaveBeenCalled();
  });

  it('finishes a panel left open without typing, and not while the user writes', () => {
    show(createDesigner().asDesigner, {});
    jest.advanceTimersByTime(IDLE_MS - 1);
    goOn();
    jest.advanceTimersByTime(IDLE_MS - 1);
    expect(finish).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('closes the panel of a topic that somebody else is writing in', () => {
    const { designer, asDesigner } = createDesigner();
    designer.isContentLocked.mockReturnValue(true);
    const { workOn } = show(asDesigner, {});
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(workOn).not.toHaveBeenCalledWith(NOTE);
  });

  it('closes it when somebody else was first, and tells of a change that was undone', () => {
    const { designer, asDesigner } = createDesigner();
    let refuse: (refusal: Refusal) => void = () => undefined;
    show(asDesigner, {
      subscribeRefusals: (listener) => {
        refuse = listener;
        return () => undefined;
      },
    });
    act(() => refuse('work'));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(designer.isContentLocked).toHaveBeenLastCalledWith(7);

    act(() => refuse('change'));
    expect($notify).toHaveBeenLastCalledWith(expect.stringContaining('somebody else'));
    act(() => refuse('size'));
    expect($notify).toHaveBeenLastCalledWith(expect.stringContaining('too large'));
    act(() => refuse('content'));
    expect($notify).toHaveBeenLastCalledWith(expect.stringContaining('not allowed in a map'));
    act(() => refuse('permission'));
    expect($notify).toHaveBeenLastCalledWith(expect.stringContaining('can not edit this map'));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('gives the map what the others work on, and takes it off', () => {
    const { designer, asDesigner } = createDesigner();
    const lock = { ...NOTE, name: 'Ana', cursorId: 'c', personId: 'ana' };
    const { unmount } = show(asDesigner, {
      subscribeLocks: (listener) => {
        listener([lock]);
        return () => undefined;
      },
    });
    expect(designer.setLocks).toHaveBeenLastCalledWith([lock]);
    unmount();
    expect(designer.setLocks).toHaveBeenLastCalledWith([]);
  });
});
