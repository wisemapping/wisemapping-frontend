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

import ReactGA from 'react-ga4';
import { analyticsLogger as log } from './logger';

/**
 * Tracks mindmap list toolbar actions in Google Analytics
 * @param action - The action being performed
 * @param category - The category of the action (default: 'mindmap_list')
 * @param label - Optional label for additional context
 */
export const trackMindmapListAction = (
  action: string,
  category: string = 'mindmap_list',
  label?: string,
): void => {
  try {
    ReactGA.event({
      category,
      action,
      ...(label !== undefined && { label }),
      nonInteraction: false,
    });
  } catch (error) {
    log.warn('Failed to track mindmap list action:', error);
  }
};

/**
 * Tracks toolbar button clicks in Google Analytics
 * @param action - The action being performed
 * @param label - Optional label for additional context
 */
export const trackToolbarAction = (action: string, label?: string): void => {
  trackMindmapListAction(action, 'toolbar', label);
};

/**
 * Tracks mindmap export events in Google Analytics
 * @param format - The export format (svg, png, pdf, wxml, etc.)
 * @param group - The export group type (image, document, mindmap-tool)
 */
export const trackExport = (format: string, group: string): void => {
  try {
    ReactGA.event({
      category: 'export',
      action: format,
      label: group,
      nonInteraction: false,
    });
  } catch (error) {
    log.warn('Failed to track export action:', error);
  }
};

/**
 * Tracks page views in Google Analytics
 * @param page - The page path (e.g., window.location.pathname)
 * @param title - The page title for analytics
 */
export const trackPageView = (page: string, title: string): void => {
  try {
    ReactGA.send({
      hitType: 'pageview',
      page,
      title,
    });
  } catch (error) {
    log.warn('Failed to track page view:', error);
  }
};

const trackEvent = (name: string, params: Record<string, string>): void => {
  try {
    ReactGA.event(name, params);
  } catch (error) {
    log.warn(`Failed to track ${name}:`, error);
  }
};

export type LoginMethod = 'password' | 'google' | 'facebook' | 'oidc';

/** An account was created. `sign_up` and `login` are the names GA4 recommends for these events. */
export const trackSignUp = (method: LoginMethod): void => trackEvent('sign_up', { method });

/**
 * The first change of a map since it was opened, by who may edit it: what counts as using
 * WiseMapping when the retention is measured. Opening a map does not, as the home page embeds one.
 */
export const trackMapEdited = (): void => trackEvent('map_edited', {});

const LOGIN_KEY = 'wisemapping.analytics-login';
/** Google and Facebook create the account as the person signs in: one this recent is new. */
const NEW_ACCOUNT_MS = 15 * 60 * 1000;

/**
 * Called when a person signs in. The page is left at once, with OAuth through the login page too,
 * so the event could be lost: the page where they end sends it (see reportLogin).
 */
export const rememberLogin = (method: LoginMethod): void => {
  try {
    sessionStorage.setItem(LOGIN_KEY, method);
  } catch {
    // No storage (private mode): this login is not counted.
  }
};

/** Sends the login that was remembered in this tab, if any, once. */
export const reportLogin = (accountCreated: Date | undefined): void => {
  let method: LoginMethod | undefined;
  try {
    method = (sessionStorage.getItem(LOGIN_KEY) as LoginMethod | null) ?? undefined;
    sessionStorage.removeItem(LOGIN_KEY);
  } catch {
    return;
  }
  if (!method) {
    return;
  }
  // The registration page already told the accounts with a password.
  const isNew =
    accountCreated !== undefined && Date.now() - accountCreated.getTime() < NEW_ACCOUNT_MS;
  if (method !== 'password' && isNew) {
    trackSignUp(method);
  }
  trackEvent('login', { method });
};

const hashEmail = async (email: string): Promise<string> => {
  const data = new TextEncoder().encode(email.toLowerCase().trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const setAnalyticsUserId = (userId: string | undefined): void => {
  try {
    ReactGA.set({ userId });
  } catch (error) {
    log.warn('Failed to set analytics user ID:', error);
  }
};

/**
 * Hashes the user's email with SHA-256 and sets it as the GA4 user ID.
 * Sends a pseudonymous identifier — the original email is not recoverable.
 * Pass undefined to clear the user ID (e.g. on logout).
 * Resolves once it is set, so that an event sent after it is of that user.
 */
export const setAnalyticsUserEmail = (email: string | undefined): Promise<void> => {
  if (!email) {
    setAnalyticsUserId(undefined);
    return Promise.resolve();
  }
  return hashEmail(email)
    .then((hash) => setAnalyticsUserId(hash))
    .catch((error) => console.warn('Failed to set analytics user ID:', error));
};

/**
 * Clears the user ID in Google Analytics
 */
export const clearAnalyticsUserId = (): void => {
  setAnalyticsUserId(undefined);
};
