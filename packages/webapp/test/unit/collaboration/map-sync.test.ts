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
import type { AcceptedAction, RefreshResult, RemoteAction, Saver } from '@wisemapping/editor';
import {
  CONFLICT_MS,
  GAP_MS,
  MapSync,
  RETRY_MS,
  UNANSWERED_MS,
  type SyncedMap,
} from '../../../src/classes/collaboration/MapSync';
import type { Joined, RoomAction } from '../../../src/classes/collaboration/room';

const EPOCH = 5;

const flushPromises = async () => {
  for (let i = 0; i < 60; i++) {
    await Promise.resolve();
  }
};

const advance = async (ms: number) => {
  jest.advanceTimersByTime(ms);
  await flushPromises();
};

/** A change is its text; the map, the list of them. */
const change = (text: string) => text as unknown as RemoteAction;

/** The server's map: the changes in it, and those already in the database. */
class Server {
  changes: string[] = [];
  epoch: number | undefined;
  version = 'v1';
  /** The changes before the map was live: they have no place in the order. */
  before = 0;

  download(): { changes: string[]; sequence: string | undefined } {
    const seq = this.changes.length - this.before;
    return {
      changes: [...this.changes],
      sequence: this.epoch === undefined ? undefined : `${this.epoch}:${seq}`,
    };
  }

  accept(copy: string, number: number, text: string): RoomAction {
    this.changes.push(text);
    return {
      copy,
      number,
      epoch: this.epoch ?? 0,
      seq: this.changes.length - this.before,
      action: change(text),
    };
  }
}

/** The map of a page: what the server has, as far as it is known here, and what was done on top. */
class Copy implements SyncedMap {
  base: string[] = [];
  pending: { number: number; action: RemoteAction }[] = [];
  loaded = true;
  version: string | undefined = 'v1';
  sequence: string | undefined;
  saver: Saver = 'browser';
  confirmed: [number, string | undefined][] = [];
  results: RefreshResult[] = [];
  private last = 0;
  private listener: (() => void) | undefined;

  readonly retrySave = jest.fn();
  readonly settle = jest.fn(() => Promise.resolve());

  constructor(private readonly server: Server) {}

  get shown(): string[] {
    return [...this.base, ...this.pending.map(({ action }) => action as unknown as string)];
  }

  do(...texts: string[]): void {
    texts.forEach((text) => {
      this.last += 1;
      this.pending.push({ number: this.last, action: change(text) });
      this.listener?.();
    });
  }

  isMapLoadded = () => this.loaded;
  getMapVersion = () => this.version;
  getMapSequence = () => this.sequence;
  getPendingActions = () => [...this.pending];

  readonly refreshMap = jest.fn(async () => {
    const result = this.results.shift() ?? 'updated';
    if (result === 'unreachable') {
      return { result };
    }
    const { changes, sequence } = this.server.download();
    this.base = changes;
    this.version = this.server.version;
    return { result, sequence };
  });

  readonly acceptActions = jest.fn(async (actions: readonly AcceptedAction[]) => {
    actions.forEach(({ number, action }) => {
      this.base.push(action as unknown as string);
      this.pending = this.pending.filter((own) => own.number !== number);
    });
    return this.results.shift() ?? ('updated' as const);
  });

  readonly includeActions = jest.fn(async (upTo: number) => {
    this.pending = this.pending.filter(({ number }) => number > upTo);
    return 'updated' as const;
  });

  readonly refuseAction = jest.fn(async (refused: number) => {
    this.pending = this.pending.filter(({ number }) => number !== refused);
    return 'updated' as const;
  });

  confirmSaved = (seq: number, version: string | undefined) => {
    this.confirmed.push([seq, version]);
  };

  setSaver = (saver: Saver) => {
    this.saver = saver;
  };

  followActions = (listener: () => void) => {
    this.listener = listener;
    return () => {
      this.listener = undefined;
    };
  };
}

describe('MapSync', () => {
  let server: Server;
  let copy: Copy;
  let sync: MapSync;
  let sent: Omit<RoomAction, 'seq'>[];
  const sendAction = jest.fn((action: Omit<RoomAction, 'seq'>) => {
    sent.push(action);
    return true;
  });
  const onFailed = jest.fn();
  const onRefused = jest.fn();
  const reconnect = jest.fn();

  const create = ({ editing = true, liveEpoch = undefined as number | undefined } = {}) => {
    sync = new MapSync(
      {
        model: copy,
        mapId: '1',
        copy: 'mine',
        editing,
        sendAction,
        onFailed,
        onRefused,
        reconnect,
      },
      liveEpoch,
    );
  };

  /** Somebody else comes: the server keeps the map from what is saved now. */
  const goLive = async () => {
    server.epoch = EPOCH;
    server.before = server.changes.length;
    sync.live({ epoch: EPOCH, seq: 0, version: server.version });
    await flushPromises();
  };

  /** The server accepts what this copy sent. Returns the answers. */
  const acceptSent = () =>
    sent
      .splice(0)
      .map(({ number, action }) => server.accept('mine', number, action as unknown as string));

  const answer = async () => {
    acceptSent().forEach((action) => sync.addAction(action));
    await flushPromises();
  };

  const other = (text: string) => server.accept('hers', 1, text);

  const joined = (more: Partial<NonNullable<Joined['live']>> | undefined): Joined =>
    ({
      version: server.version,
      live: more && {
        epoch: EPOCH,
        seq: server.changes.length - server.before,
        savedSeq: 0,
        accepted: 0,
        actions: undefined,
        ...more,
      },
    }) as Joined;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    sent = [];
    server = new Server();
    copy = new Copy(server);
  });

  afterEach(() => {
    sync.stop();
    jest.useRealTimers();
  });

  describe('alone', () => {
    it('leaves the saves to the browser, and sends nothing', async () => {
      create();
      copy.do('a');
      await flushPromises();
      expect(copy.saver).toBe('browser');
      expect(sendAction).not.toHaveBeenCalled();
      expect(sync.isLive()).toBe(false);
      await sync.allAccepted();
    });

    it('goes on from the map of somebody else after a cut, with its own changes on top', async () => {
      create();
      copy.do('mine');
      sync.disconnected();
      server.changes.push('hers');
      server.version = 'v2';
      sync.joined(joined(undefined));
      await flushPromises();
      expect(copy.shown).toEqual(['hers', 'mine']);
      expect(copy.saver).toBe('browser');
    });

    it('downloads nothing after a cut in which nobody saved the map', async () => {
      create();
      sync.joined(joined(undefined));
      await flushPromises();
      expect(copy.settle).toHaveBeenCalled();
      expect(copy.refreshMap).not.toHaveBeenCalled();
    });

    it('goes on from the server when a save is refused, and saves again', async () => {
      create();
      copy.do('mine');
      server.changes.push('hers');
      server.version = 'v2';
      sync.saveRefused();
      await flushPromises();
      expect(copy.refreshMap).not.toHaveBeenCalled();
      await advance(CONFLICT_MS[0] ?? 0);
      expect(copy.shown).toEqual(['hers', 'mine']);
      expect(copy.retrySave).toHaveBeenCalledTimes(1);

      // In a row, it waits longer.
      sync.saveRefused();
      await flushPromises();
      await advance(CONFLICT_MS[0] ?? 0);
      expect(copy.retrySave).toHaveBeenCalledTimes(1);
      await advance((CONFLICT_MS[1] ?? 0) - (CONFLICT_MS[0] ?? 0));
      expect(copy.retrySave).toHaveBeenCalledTimes(2);
    });

    it('leaves a refused save to the server when the map turns out to be live', async () => {
      create();
      copy.do('mine');
      sync.saveRefused();
      await goLive();
      await advance(CONFLICT_MS[0] ?? 0);
      expect(copy.retrySave).not.toHaveBeenCalled();
      expect(copy.saver).toBe('server');
      expect(sent).toHaveLength(1);
    });
  });

  describe('viewing the map that somebody edits alone', () => {
    beforeEach(() => create({ editing: false }));

    it('downloads what is saved', async () => {
      server.changes.push('hers');
      server.version = 'v2';
      sync.addSave({ version: 'v2', epoch: 0, seq: 0 });
      await flushPromises();
      sync.addSave({ version: 'v2', epoch: 0, seq: 0 });
      await flushPromises();
      expect(copy.shown).toEqual(['hers']);
      expect(copy.refreshMap).toHaveBeenCalledTimes(1);
    });

    it('tries until the server can be reached', async () => {
      copy.results = ['unreachable', 'unreachable'];
      server.changes.push('hers');
      sync.addSave({ version: undefined, epoch: 0, seq: 0 });
      await flushPromises();
      await advance(RETRY_MS);
      expect(copy.shown).toEqual([]);
      await advance(RETRY_MS * 2);
      expect(copy.shown).toEqual(['hers']);
    });

    it('tells when the canvas can not show the map', async () => {
      copy.results = ['failed'];
      sync.addSave({ version: 'v2', epoch: 0, seq: 0 });
      await flushPromises();
      expect(onFailed).toHaveBeenCalledTimes(1);
    });
  });

  it('does not download the map that this browser has just saved', async () => {
    create();
    sync.addSave({ version: 'v2', epoch: 0, seq: 0 });
    await flushPromises();
    expect(copy.refreshMap).not.toHaveBeenCalled();
  });

  describe('when somebody else comes', () => {
    it('sends what is not saved, without downloading a map that it has', async () => {
      create();
      copy.do('a', 'b');
      await goLive();
      expect(copy.saver).toBe('server');
      expect(copy.refreshMap).not.toHaveBeenCalled();
      expect(sent).toEqual([
        { copy: 'mine', number: 1, epoch: EPOCH, action: 'a' },
        { copy: 'mine', number: 2, epoch: EPOCH, action: 'b' },
      ]);
      await answer();
      expect(copy.pending).toEqual([]);
      expect(sync.getPosition()).toEqual({ epoch: EPOCH, seq: 2 });
    });

    it('downloads the map when what it has is not what the server starts from', async () => {
      create();
      copy.do('mine');
      server.changes.push('hers');
      server.version = 'v2';
      await goLive();
      expect(copy.shown).toEqual(['hers', 'mine']);
      expect(sent).toHaveLength(1);
    });

    it('enters a map that is already live once it has loaded', async () => {
      copy.loaded = false;
      server.changes = ['old'];
      server.before = 1;
      server.epoch = EPOCH;
      create({ editing: false, liveEpoch: EPOCH });
      sync.addAction(other('new'));
      await flushPromises();
      expect(copy.acceptActions).not.toHaveBeenCalled();

      copy.base = ['old'];
      copy.sequence = `${EPOCH}:0`;
      copy.loaded = true;
      sync.loaded();
      await flushPromises();
      expect(copy.shown).toEqual(['old', 'new']);
      expect(copy.refreshMap).not.toHaveBeenCalled();
    });
  });

  describe('with others', () => {
    beforeEach(async () => {
      create();
      await goLive();
    });

    it('plays the changes of everybody in the order of the server', async () => {
      copy.do('mine');
      expect(copy.shown).toEqual(['mine']);
      const hers = other('hers');
      const [mine] = acceptSent();
      sync.addAction(hers);
      await flushPromises();
      expect(copy.shown).toEqual(['hers', 'mine']);
      sync.addAction(mine!);
      await flushPromises();
      expect(copy.base).toEqual(server.changes);
      expect(copy.pending).toEqual([]);
    });

    it('waits for a change that comes late, and plays none twice', async () => {
      const [a, b, c] = ['a', 'b', 'c'].map(other);
      sync.addAction(a!);
      sync.addAction(c!);
      await flushPromises();
      expect(copy.base).toEqual(['a']);
      sync.addAction(b!);
      sync.addAction(b!);
      await flushPromises();
      await advance(GAP_MS);
      expect(copy.base).toEqual(['a', 'b', 'c']);
      expect(copy.refreshMap).not.toHaveBeenCalled();
    });

    it('downloads the map when a change never comes', async () => {
      other('lost');
      sync.addAction(other('b'));
      await flushPromises();
      expect(copy.base).toEqual([]);
      await advance(GAP_MS);
      expect(copy.base).toEqual(['lost', 'b']);
      sync.addAction(other('c'));
      await flushPromises();
      expect(copy.base).toEqual(['lost', 'b', 'c']);
      expect(copy.refreshMap).toHaveBeenCalledTimes(1);
    });

    it('notices by a save that the last change never came', async () => {
      other('lost');
      sync.addSave({ version: 'v2', epoch: EPOCH, seq: 1 });
      await flushPromises();
      expect(copy.confirmed.at(-1)).toEqual([0, 'v2']);
      await advance(GAP_MS);
      expect(copy.base).toEqual(['lost']);
      expect(copy.confirmed.at(-1)).toEqual([1, 'v2']);
    });

    it('knows which of its changes the map downloaded already has', async () => {
      copy.do('mine');
      const [mine] = acceptSent();
      other('lost');
      sync.addAction(mine!);
      sync.addAction(other('later'));
      await flushPromises();
      await advance(GAP_MS);
      expect(copy.shown).toEqual(['mine', 'lost', 'later']);
    });

    it('takes back a change that the server refuses, and goes on with the rest', async () => {
      copy.do('bad', 'good');
      sent.shift();
      sync.rejected(1, 'locked');
      sync.rejected(1, 'locked');
      await flushPromises();
      expect(copy.shown).toEqual(['good']);
      expect(onRefused.mock.calls).toEqual([['change']]);
      await answer();
      expect(copy.base).toEqual(['good']);
    });

    it('takes back one that is too large to be sent', async () => {
      sendAction.mockReturnValueOnce(false);
      copy.do('huge', 'small');
      await flushPromises();
      expect(copy.shown).toEqual(['small']);
      expect(onRefused).toHaveBeenCalledWith('size');
    });

    it('sends many changes little by little, and all of them', async () => {
      const texts = Array.from({ length: 180 }, (_, i) => `c${i}`);
      copy.do(...texts);
      expect(sent).toHaveLength(50);
      for (let i = 0; i < 8; i++) {
        await answer();
        expect(sent.length).toBeLessThanOrEqual(50);
        await advance(250);
      }
      expect(server.changes).toEqual(texts);
      expect(copy.base).toEqual(texts);
      expect(copy.pending).toEqual([]);
    });

    it('waits for the server to have everything before the page is left', async () => {
      copy.do('mine');
      const accepted = jest.fn();
      void sync.allAccepted().then(accepted);
      await advance(100);
      expect(accepted).not.toHaveBeenCalled();
      await answer();
      await advance(100);
      expect(accepted).toHaveBeenCalled();
    });

    it('tells when a change breaks the canvas', async () => {
      copy.results = ['failed'];
      sync.addAction(other('a'));
      await flushPromises();
      expect(onFailed).toHaveBeenCalledTimes(1);
    });

    it('does nothing more once it is stopped', async () => {
      sync.stop();
      copy.do('a');
      sync.addAction(other('b'));
      await flushPromises();
      expect(sent).toEqual([]);
      expect(copy.base).toEqual([]);
    });
  });

  describe('a cut while live', () => {
    beforeEach(async () => {
      create();
      await goLive();
      copy.do('sent', 'lost');
      sync.disconnected();
      copy.do('offline');
    });

    it('sends nothing meanwhile, and says that it is not saved', () => {
      expect(sent).toHaveLength(2);
      expect(copy.saver).toBe('unreachable');
    });

    it('sends again what did not arrive, and only that', async () => {
      const [first] = sent;
      sent = [];
      const accepted = server.accept('mine', first!.number, 'sent');
      const hers = other('hers');
      sync.joined(joined({ accepted: 1, actions: [accepted, hers] }));
      await flushPromises();
      expect(copy.saver).toBe('server');
      expect(copy.shown).toEqual(['sent', 'hers', 'lost', 'offline']);
      expect(sent.map(({ number }) => number)).toEqual([2, 3]);
      await answer();
      expect(copy.base).toEqual(server.changes);
      expect(copy.pending).toEqual([]);
      expect(copy.refreshMap).not.toHaveBeenCalled();
    });

    it('does the same when it missed too much to be told, from the map downloaded', async () => {
      sent = [];
      server.accept('mine', 1, 'sent');
      other('hers');
      sync.joined(joined({ accepted: 1 }));
      await flushPromises();
      expect(copy.shown).toEqual(['sent', 'hers', 'lost', 'offline']);
      await answer();
      expect(copy.base).toEqual(['sent', 'hers', 'lost', 'offline']);
    });

    it('starts from the map in the database after the server started again', async () => {
      sent = [];
      server.changes = ['saved'];
      server.before = 1;
      server.epoch = EPOCH + 1;
      server.version = 'v9';
      sync.joined(joined({ epoch: EPOCH + 1, seq: 0 }));
      await flushPromises();
      expect(copy.shown).toEqual(['saved', 'sent', 'lost', 'offline']);
      expect(sent.map(({ epoch }) => epoch)).toEqual([6, 6, 6]);
    });

    it('saves the map itself when nobody else is there any more', async () => {
      server.changes = ['hers'];
      server.epoch = undefined;
      sync.joined(joined(undefined));
      await flushPromises();
      expect(copy.shown).toEqual(['hers', 'sent', 'lost', 'offline']);
      expect(copy.saver).toBe('browser');
      expect(sync.isLive()).toBe(false);
    });

    it('saves the map itself when it is not let in', () => {
      sync.closed();
      expect(copy.saver).toBe('browser');
      expect(copy.pending).toHaveLength(3);
    });
  });

  describe('when the others leave', () => {
    beforeEach(async () => {
      create();
      await goLive();
    });

    it('goes on saving from this browser, without downloading what it has', async () => {
      sync.addAction(other('hers'));
      sync.liveEnded({ epoch: EPOCH, seq: 1, version: 'v2' });
      copy.do('mine');
      await flushPromises();
      expect(copy.refreshMap).not.toHaveBeenCalled();
      expect(copy.confirmed.at(-1)).toEqual([1, 'v2']);
      expect(copy.saver).toBe('browser');
      expect(sync.getPosition()).toBeUndefined();
      expect(copy.shown).toEqual(['hers', 'mine']);
      expect(sent).toEqual([]);
    });

    it('downloads the map when it lacks some change', async () => {
      other('lost');
      server.epoch = undefined;
      sync.liveEnded({ epoch: EPOCH, seq: 1, version: 'v2' });
      await flushPromises();
      expect(copy.base).toEqual(['lost']);
      expect(copy.saver).toBe('browser');
    });

    it('ignores the end of an order that is over', async () => {
      sync.liveEnded({ epoch: EPOCH - 1, seq: 0, version: 'v0' });
      await flushPromises();
      expect(sync.isLive()).toBe(true);
      expect(copy.saver).toBe('server');
    });

    it('starts another order when somebody comes back', async () => {
      sync.liveEnded({ epoch: EPOCH, seq: 0, version: 'v1' });
      await flushPromises();
      copy.do('mine');
      server.epoch = 8;
      sync.live({ epoch: 8, seq: 0, version: 'v1' });
      await flushPromises();
      expect(sent).toEqual([{ copy: 'mine', number: 1, epoch: 8, action: 'mine' }]);
      await answer();
      expect(copy.base).toEqual(['mine']);
      expect(copy.refreshMap).not.toHaveBeenCalled();
    });
  });

  describe('a change without an answer', () => {
    beforeEach(async () => {
      create();
      await goLive();
      copy.do('a');
      await flushPromises();
    });

    it('opens the connection again, and is sent once back', async () => {
      expect(sent).toHaveLength(1);
      await advance(UNANSWERED_MS - 1);
      expect(reconnect).not.toHaveBeenCalled();
      await advance(1);
      expect(reconnect).toHaveBeenCalledTimes(1);

      sync.disconnected();
      sent = [];
      sync.joined(joined({ actions: [] }));
      await flushPromises();
      expect(sent).toHaveLength(1);
      // Longer each time: it may be the server that is slow.
      await advance(UNANSWERED_MS);
      expect(reconnect).toHaveBeenCalledTimes(1);
      await advance(UNANSWERED_MS);
      expect(reconnect).toHaveBeenCalledTimes(2);
    });

    it('is not waited for once there is one', async () => {
      await advance(UNANSWERED_MS - 1000);
      await answer();
      copy.do('b');
      await advance(UNANSWERED_MS - 1000);
      expect(reconnect).not.toHaveBeenCalled();
      await answer();
      await advance(UNANSWERED_MS * 10);
      expect(reconnect).not.toHaveBeenCalled();
      expect(copy.pending).toEqual([]);
    });

    it.each(['disconnected', 'closed', 'stop'] as const)(
      'is not waited for after %s',
      async (what) => {
        sync[what]();
        await advance(UNANSWERED_MS * 10);
        expect(reconnect).not.toHaveBeenCalled();
      },
    );
  });

  it('tells why a change was taken back', async () => {
    create();
    await goLive();
    copy.do('a', 'b', 'c');
    await flushPromises();
    sync.rejected(1, 'locked');
    sync.rejected(2, 'content');
    sync.rejected(3, 'permission');
    await flushPromises();
    expect(onRefused.mock.calls).toEqual([['change'], ['content'], ['permission']]);
  });

  it('tells that nothing is saved while the map can not be downloaded, and waits longer each time', async () => {
    create();
    await goLive();
    copy.refreshMap.mockClear();
    copy.results = ['unreachable', 'unreachable'];
    sync.addSave({ version: 'v9', epoch: EPOCH, seq: 4 });
    await flushPromises();
    await advance(GAP_MS);
    expect(copy.saver).toBe('unreachable');
    await advance(RETRY_MS);
    expect(copy.refreshMap).toHaveBeenCalledTimes(2);
    await advance(RETRY_MS);
    expect(copy.refreshMap).toHaveBeenCalledTimes(2);
    await advance(RETRY_MS);
    expect(copy.refreshMap).toHaveBeenCalledTimes(3);
    expect(copy.saver).toBe('server');
  });
});
