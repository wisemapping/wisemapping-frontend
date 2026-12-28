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
import RESTPersistenceManager from '../../../src/components/RestPersistenceManager';
import type { PersistenceError } from '../../../src/components/PersistenceManager';

type FakeResponse = {
  ok: boolean;
  status: number;
  statusText: string;
  headers: Headers;
  text: () => Promise<string>;
};

const buildResponse = (status: number, body = '', contentType?: string): FakeResponse => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: '',
  headers: new Headers(contentType ? { 'Content-Type': contentType } : {}),
  text: () => Promise.resolve(body),
});

type Deferred = {
  resolve: (response: FakeResponse) => void;
  reject: (error: Error) => void;
};

const flushPromises = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
};

const buildDoc = (text: string): Document =>
  new DOMParser().parseFromString(`<map><topic central="true" text="${text}"/></map>`, 'text/xml');

const buildEvents = () => ({ onSuccess: jest.fn(), onError: jest.fn() });

const sentXml = (call: unknown[]): string => {
  const body = (call[1] as RequestInit).body as Blob;
  return (body as unknown as { __json: string }).__json;
};

describe('RESTPersistenceManager', () => {
  let manager: RESTPersistenceManager;
  let fetchMock: jest.Mock;
  let pending: Deferred[];
  let OriginalBlob: typeof Blob;

  beforeEach(() => {
    jest.useFakeTimers();
    pending = [];
    fetchMock = jest.fn(
      () =>
        new Promise<FakeResponse>((resolve, reject) => {
          pending.push({ resolve, reject });
        }),
    );
    global.fetch = fetchMock;

    // Keep the JSON payload readable from the test.
    OriginalBlob = global.Blob;
    global.Blob = class {
      __json: string;

      size: number;

      constructor(parts: string[]) {
        this.__json = parts.join('');
        this.size = this.__json.length;
      }
    } as unknown as typeof Blob;

    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    manager = new RESTPersistenceManager({
      documentUrl: '/maps/{id}/document',
      revertUrl: '/maps/{id}/revert',
    });
  });

  afterEach(() => {
    global.Blob = OriginalBlob;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('save rate limiting (D3)', () => {
    it('does not drop a save requested while another is in flight', async () => {
      const first = buildEvents();
      const second = buildEvents();

      manager.saveMapXml('1', buildDoc('first'), '{}', false, first);
      manager.saveMapXml('1', buildDoc('second'), '{}', false, second);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      pending[0]!.resolve(buildResponse(200));
      await flushPromises();
      expect(first.onSuccess).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(10000);
      await flushPromises();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(JSON.parse(sentXml(fetchMock.mock.calls[1])).xml).toContain('second');

      pending[1]!.resolve(buildResponse(200));
      await flushPromises();
      expect(second.onSuccess).toHaveBeenCalledTimes(1);
      expect(second.onError).not.toHaveBeenCalled();
    });

    it('coalesces saves queued during an in-flight save into one request with the latest payload', async () => {
      const first = buildEvents();
      const second = buildEvents();
      const third = buildEvents();

      manager.saveMapXml('1', buildDoc('first'), '{}', false, first);
      manager.saveMapXml('1', buildDoc('second'), '{}', true, second);
      manager.saveMapXml('1', buildDoc('third'), '{}', false, third);

      pending[0]!.resolve(buildResponse(200));
      await flushPromises();
      jest.advanceTimersByTime(10000);
      await flushPromises();

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [url] = fetchMock.mock.calls[1];
      // One of the coalesced callers asked for a history entry.
      expect(url).toBe('/maps/1/document?minor=false');
      expect(JSON.parse(sentXml(fetchMock.mock.calls[1])).xml).toContain('third');

      pending[1]!.resolve(buildResponse(200));
      await flushPromises();
      expect(second.onSuccess).toHaveBeenCalledTimes(1);
      expect(third.onSuccess).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(60000);
      await flushPromises();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('keeps at most one write every 10 seconds', async () => {
      manager.saveMapXml('1', buildDoc('first'), '{}', false, buildEvents());
      pending[0]!.resolve(buildResponse(200));
      await flushPromises();

      manager.saveMapXml('1', buildDoc('second'), '{}', false, buildEvents());
      jest.advanceTimersByTime(9999);
      await flushPromises();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(1);
      await flushPromises();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('sends a live save a second after the previous one, even if another was waiting', async () => {
      const save = (text: string, live: boolean) =>
        manager.saveMapXml('1', buildDoc(text), '{}', false, undefined, { live });
      save('first', false);
      pending[0]!.resolve(buildResponse(204));
      await flushPromises();

      save('second', false);
      jest.advanceTimersByTime(500);
      save('third', true);
      jest.advanceTimersByTime(499);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(sentXml(fetchMock.mock.calls[1])).toContain('third');
    });

    it('settles every coalesced caller with the error of the failed save', async () => {
      const first = buildEvents();
      const second = buildEvents();
      const third = buildEvents();
      const errorHandler = jest.fn();
      manager.addErrorHandler(errorHandler);

      manager.saveMapXml('1', buildDoc('first'), '{}', false, first);
      manager.saveMapXml('1', buildDoc('second'), '{}', false, second);
      manager.saveMapXml('1', buildDoc('third'), '{}', false, third);
      pending[0]!.resolve(buildResponse(200));
      await flushPromises();
      jest.advanceTimersByTime(10000);
      await flushPromises();

      pending[1]!.reject(new Error('network down'));
      await flushPromises();
      expect(second.onError).toHaveBeenCalledTimes(1);
      expect(third.onError).toHaveBeenCalledTimes(1);
      expect(second.onError.mock.calls[0][0].errorType).toBe('unexpected');
      expect(errorHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe('versions of the map', () => {
    const withVersion = (response: FakeResponse, version: string): FakeResponse => {
      response.headers.set('X-Map-Version', version);
      return response;
    };
    const sentUrl = (index: number): string => fetchMock.mock.calls[index][0];
    const sentVersion = (index: number): string | undefined =>
      fetchMock.mock.calls[index][1].headers['X-Map-Version'];

    it('sends with each save the version it comes from', async () => {
      const loaded = manager.loadMapDom('1');
      pending[0]!.resolve(withVersion(buildResponse(200, '<map/>'), 'v1'));
      await loaded;
      expect(manager.getMapVersion()).toBe('v1');

      manager.saveMapXml('1', buildDoc('a'), '{}', false);
      expect(sentVersion(1)).toBe('v1');
      // Requested before the answer, and sent with the version of it.
      manager.saveMapXml('1', buildDoc('b'), '{}', false, undefined, { urgent: true });
      pending[1]!.resolve(withVersion(buildResponse(204), 'v2'));
      await flushPromises();
      expect(sentVersion(2)).toBe('v2');
      // The same URL each time, or the browser would ask for permission before every save.
      expect(sentUrl(1)).toBe('/maps/1/document?minor=true');
      expect(sentUrl(2)).toBe(sentUrl(1));
    });

    it('starts from the version of a map that came with the page', () => {
      manager = new RESTPersistenceManager({
        documentUrl: '/d',
        revertUrl: '/r',
        mapVersion: 'v7',
      });
      manager.saveMapXml('1', buildDoc('a'), '{}', false);
      expect(sentVersion(0)).toBe('v7');
    });

    it('sends the last change each save has', async () => {
      const sentAction = (index: number) => fetchMock.mock.calls[index][1].headers['X-Map-Action'];
      manager.saveMapXml('1', buildDoc('a'), '{}', false, undefined, { action: 'c:1' });
      manager.saveMapXml('1', buildDoc('b'), '{}', false, undefined, { action: 'c:2' });
      manager.saveMapXml('1', buildDoc('c'), '{}', false, undefined, {
        action: 'c:3',
        urgent: true,
      });
      pending[0]!.resolve(buildResponse(204));
      await flushPromises();
      expect([sentAction(0), sentAction(1)]).toEqual(['c:1', 'c:3']);
    });

    it('sends none to a server that does not tell them', () => {
      manager.saveMapXml('1', buildDoc('a'), '{}', false);
      expect(sentVersion(0)).toBeUndefined();
    });

    it.each([
      [403, 'forbidden'],
      [409, 'conflict'],
    ])('tells a save refused with %i from an ended session', async (status, errorType) => {
      const events = buildEvents();
      const body = '{"globalErrors":["Because"],"globalSeverity":"WARNING"}';
      manager.saveMapXml('1', buildDoc('a'), '{}', false, events);
      pending[0]!.resolve(buildResponse(status, body, 'application/json'));
      await flushPromises();
      expect(events.onError).toHaveBeenCalledWith({
        severity: 'WARNING',
        errorType,
        message: 'Because',
      });
    });
  });

  it('drops the saves that wait when asked to', async () => {
    manager.saveMapXml('1', buildDoc('sent'), '{}', false);
    pending[0]!.resolve(buildResponse(204));
    await flushPromises();

    const waiting = { ...buildEvents(), onDiscarded: jest.fn() };
    manager.saveMapXml('1', buildDoc('waiting'), '{}', false, waiting);
    manager.discardPendingSaves();
    expect(waiting.onDiscarded).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(60000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('saves soon on request after a live save', async () => {
    manager.saveMapXml('1', buildDoc('live'), '{}', false, undefined, { live: true });
    pending[0]!.resolve(buildResponse(204));
    await flushPromises();
    manager.saveMapXml('1', buildDoc('asked'), '{}', true);
    jest.advanceTimersByTime(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  describe('unload and flush (B-FIREFORGET)', () => {
    const requestInit = (index: number): RequestInit => fetchMock.mock.calls[index][1];

    it('handles the result of discardChanges', async () => {
      const result = manager.discardChanges('1');
      expect(fetchMock.mock.calls[0][0]).toBe('/maps/1/revert');
      pending[0]!.resolve(buildResponse(403));
      await expect(result).resolves.toBeUndefined();
      expect(console.error).toHaveBeenCalled();

      const failed = manager.discardChanges('1');
      pending[1]!.reject(new Error('network down'));
      await expect(failed).resolves.toBeUndefined();
    });

    it('sends an urgent save right after the previous one, without waiting the interval', async () => {
      manager.saveMapXml('1', buildDoc('autosave'), '{}', false, buildEvents());
      pending[0]!.resolve(buildResponse(200));
      await flushPromises();

      const flush = buildEvents();
      manager.saveMapXml('1', buildDoc('flush'), '{}', false, flush, { urgent: true });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(JSON.parse(sentXml(fetchMock.mock.calls[1])).xml).toContain('flush');
      expect(requestInit(1).keepalive).toBe(true);

      pending[1]!.resolve(buildResponse(200));
      await flushPromises();
      expect(flush.onSuccess).toHaveBeenCalledTimes(1);
    });

    it('never overlaps an urgent save with the request in flight', async () => {
      manager.saveMapXml('1', buildDoc('autosave'), '{}', false, buildEvents());
      manager.saveMapXml('1', buildDoc('flush'), '{}', false, buildEvents(), { urgent: true });
      expect(fetchMock).toHaveBeenCalledTimes(1);

      pending[0]!.resolve(buildResponse(200));
      await flushPromises();
      // No 10 second wait once the in flight request is done.
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(JSON.parse(sentXml(fetchMock.mock.calls[1])).xml).toContain('flush');
    });

    it('promotes a save already waiting for the interval when a flush arrives', async () => {
      manager.saveMapXml('1', buildDoc('first'), '{}', false, buildEvents());
      pending[0]!.resolve(buildResponse(200));
      await flushPromises();

      const waiting = buildEvents();
      manager.saveMapXml('1', buildDoc('second'), '{}', false, waiting);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      manager.saveMapXml('1', buildDoc('third'), '{}', false, buildEvents(), { urgent: true });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(JSON.parse(sentXml(fetchMock.mock.calls[1])).xml).toContain('third');
      pending[1]!.resolve(buildResponse(200));
      await flushPromises();
      expect(waiting.onSuccess).toHaveBeenCalledTimes(1);

      // The cancelled interval timer does not send anything else.
      jest.advanceTimersByTime(60000);
      await flushPromises();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not use keepalive for an urgent save above the keepalive body limit', () => {
      manager.saveMapXml('1', buildDoc('x'.repeat(70 * 1024)), '{}', false, buildEvents(), {
        urgent: true,
      });
      expect(requestInit(0).keepalive).toBeFalsy();
    });

    it('does not use keepalive for regular saves', () => {
      manager.saveMapXml('1', buildDoc('x'), '{}', false, buildEvents());
      expect(requestInit(0).keepalive).toBeFalsy();
    });
  });

  describe('server error parsing (D8)', () => {
    const saveAndFail = async (response: FakeResponse): Promise<PersistenceError> => {
      const events = buildEvents();
      manager.saveMapXml('1', buildDoc('x'), '{}', false, events);
      pending[0]!.resolve(response);
      await flushPromises();
      expect(events.onError).toHaveBeenCalledTimes(1);
      return events.onError.mock.calls[0][0];
    };

    it('does not JSON-parse an HTML error page', async () => {
      const error = await saveAndFail(
        buildResponse(502, '<html><body>Bad Gateway</body></html>', 'text/html'),
      );
      expect(error.severity).toBe('FATAL');
      expect(error.errorType).toBe('expected');
    });

    it('reads the message of a JSON server error', async () => {
      const error = await saveAndFail(
        buildResponse(
          400,
          JSON.stringify({ globalSeverity: 'WARNING', globalErrors: ['Map is invalid'] }),
          'application/json; charset=utf-8',
        ),
      );
      expect(error).toEqual({
        severity: 'WARNING',
        errorType: 'expected',
        message: 'Map is invalid',
      });
    });

    it('tolerates a JSON server error without globalErrors', async () => {
      const error = await saveAndFail(
        buildResponse(400, JSON.stringify({ globalSeverity: 'SEVERE' }), 'application/json'),
      );
      expect(error.errorType).toBe('expected');
      expect(error.severity).toBe('SEVERE');
      expect(typeof error.message).toBe('string');
    });
  });

  describe('loadMapDom (D8)', () => {
    it('rejects when the server returns a document that is not well-formed XML', async () => {
      const result = manager.loadMapDom('1');
      pending[0]!.resolve(buildResponse(200, '<html><body>Bad <b>gateway</body></html>'));
      await expect(result).rejects.toThrow(/XML/);
    });

    it('loads a well-formed map', async () => {
      const result = manager.loadMapDom('1');
      pending[0]!.resolve(buildResponse(200, '<map><topic central="true"/></map>'));
      const doc = await result;
      expect(doc.documentElement.nodeName).toBe('map');
    });
  });
});
