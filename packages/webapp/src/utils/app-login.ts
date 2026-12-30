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
 * Signing in to the WiseMapping app (wisemapping-mobile) with the browser. Google and Facebook refuse
 * to sign in inside of an app, so it opens this site, which gives it the session back with a link
 * that opens it. Any other app could take that link: the token goes encrypted for the key that came
 * in the request, which only the app that asked can read.
 */

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const PUBLIC_KEY = /^[\w-]{87}$/;
const STATE = /^[\w-]{22}$/;

export type AppLoginRequest = { state: string; key: string };

const toBase64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromBase64Url = (text: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

/** What the app asks for in the address, or undefined when it is not such a request. */
export const readAppLoginRequest = (search: string): AppLoginRequest | undefined => {
  const params = new URLSearchParams(search);
  const state = params.get('state') ?? '';
  const key = params.get('key') ?? '';
  return STATE.test(state) && PUBLIC_KEY.test(key) ? { state, key } : undefined;
};

/** The link that opens the app with the session. */
export const buildAppLoginLink = async (
  { state, key }: AppLoginRequest,
  token: string,
): Promise<string> => {
  const theirKey = await crypto.subtle.importKey('raw', fromBase64Url(key), CURVE, false, []);
  const ownKeys = await crypto.subtle.generateKey(CURVE, false, ['deriveKey']);
  const secret = await crypto.subtle.deriveKey(
    { name: 'ECDH', public: theirKey },
    ownKeys.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoder = new TextEncoder();
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(state) },
    secret,
    encoder.encode(token),
  );
  const publicKey = await crypto.subtle.exportKey('raw', ownKeys.publicKey);
  const data = new Uint8Array([...new Uint8Array(publicKey), ...iv, ...new Uint8Array(encrypted)]);
  return `wisemapping://signin?${new URLSearchParams({ state, data: toBase64Url(data) })}`;
};
