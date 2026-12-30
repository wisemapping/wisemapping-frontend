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

/** @jest-environment node */
import { webcrypto } from 'node:crypto';
import { buildAppLoginLink, readAppLoginRequest } from '../../../src/utils/app-login';

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const STATE = 'abcdefghijklmnopqrstuv';
const { subtle } = webcrypto;

beforeAll(() => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
});

const askLikeTheApp = async () => {
  const keys = await subtle.generateKey(CURVE, true, ['deriveKey']);
  const key = Buffer.from(await subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  return { keys, search: `?state=${STATE}&key=${key}` };
};

describe('the sign-in of the app', () => {
  test('gives the token to who asked for it, and to nobody else', async () => {
    const { keys, search } = await askLikeTheApp();
    const request = readAppLoginRequest(search);
    const link = new URL(await buildAppLoginLink(request!, 'the.jwt.token'));

    expect(link.protocol).toBe('wisemapping:');
    expect(link.href).not.toContain('jwt');
    expect(link.searchParams.get('state')).toBe(STATE);

    const data = Buffer.from(link.searchParams.get('data')!, 'base64url');
    const read = async (privateKey: webcrypto.CryptoKey): Promise<string> => {
      const secret = await subtle.deriveKey(
        {
          name: 'ECDH',
          public: await subtle.importKey('raw', data.subarray(0, 65), CURVE, false, []),
        },
        privateKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt'],
      );
      const token = await subtle.decrypt(
        { name: 'AES-GCM', iv: data.subarray(65, 77), additionalData: Buffer.from(STATE) },
        secret,
        data.subarray(77),
      );
      return Buffer.from(token).toString();
    };
    await expect(read(keys.privateKey)).resolves.toBe('the.jwt.token');
    await expect(read((await askLikeTheApp()).keys.privateKey)).rejects.toThrow();
  });

  test.each(['', '?state=short&key=x', `?state=${STATE}`, `?state=${STATE}&key=${'!'.repeat(87)}`])(
    'does not take %p for a request',
    (search) => {
      expect(readAppLoginRequest(search)).toBeUndefined();
    },
  );
});
