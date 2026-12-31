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

import React, { use, useEffect, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import FormContainer from '../layout/form-container';
import AccountAccessLayout from '../layout/AccountAccessLayout';
import AuthProgress from '../layout/auth-progress';
import { Link as RouterLink, useLocation } from 'react-router';
import Typography from '@mui/material/Typography';
import { rememberLogin, trackPageView, setAnalyticsUserEmail } from '../../utils/analytics';
import { Oauth2CallbackResult, ErrorInfo } from '../../classes/client';
import { useNavigate } from 'react-router';
import GlobalError from '../form/global-error';
import { CallbackButton } from './styled';
import { ClientContext } from '../../classes/provider/client-context';
import { logCriticalError } from '../../utils';
import { useTheme } from '../../contexts/ThemeContext';
import JwtTokenConfig from '../../classes/jwt-token-config';
import AppConfig from '../../classes/app-config';
import { leaveTo, safeRedirectPath } from '../../utils/redirect';
import { forgetOAuthFlow, peekOAuthFlow } from '../../utils/oauth-flow';

type OAuthProvider = 'google' | 'facebook' | 'oidc';

const isOAuthProvider = (value: string | null): value is OAuthProvider =>
  value === 'google' || value === 'facebook' || value === 'oidc';

type OAuthCallbackParams =
  | {
      kind: 'token';
      jwtToken: string;
      email: string;
      oauthSync: boolean;
      syncCode?: string;
      provider?: OAuthProvider;
    }
  | { kind: 'code'; code: string };

// Spring Boot OAuth2 sends the JWT itself; the legacy endpoints send a code to exchange.
// 'invalid': a token whose account can not be read, or that is not the account the link names.
const readCallbackParams = (
  searchParams: URLSearchParams,
): OAuthCallbackParams | 'invalid' | undefined => {
  const jwtToken = searchParams.get('jwtToken');
  if (jwtToken) {
    // The account is the token's subject. The email parameter is only a copy that anyone can
    // edit: shown on the confirmation, a forged one would make an attacker's token look like the
    // victim's own sign-in.
    const subject = JwtTokenConfig.getSubject(jwtToken);
    const email = searchParams.get('email');
    if (!subject || (email && email.toLowerCase() !== subject.toLowerCase())) {
      return 'invalid';
    }
    const syncCode = searchParams.get('syncCode');
    // Sent by the backend so that an account link is confirmed for the provider that signed in.
    const provider = searchParams.get('provider');
    return {
      kind: 'token',
      jwtToken,
      email: subject,
      oauthSync: searchParams.get('oauthSync') === 'true',
      ...(syncCode ? { syncCode } : {}),
      ...(isOAuthProvider(provider) ? { provider } : {}),
    };
  }
  const code = searchParams.get('code');
  return code ? { kind: 'code', code } : undefined;
};

// What the browser arrived with. Read once, on arrival, without side effects: the page consumes
// the sign-in mark and scrubs the URL afterwards, in an effect.
type Arrival = { redirect: string } & (
  | { kind: 'cancelled' }
  | { kind: 'provider-error'; error: string; description: string | undefined }
  | { kind: 'missing' }
  | { kind: 'invalid' }
  // trusted: the sign-in was started in this tab (see oauth-flow).
  | { kind: 'params'; params: OAuthCallbackParams; trusted: boolean }
);

const readArrival = (): Arrival => {
  const searchParams = new URLSearchParams(window.location.search);
  const flow = peekOAuthFlow();
  // Where to go once signed in: a path on this site only (see safeRedirectPath).
  const redirect = safeRedirectPath(flow?.redirect ?? searchParams.get('state') ?? undefined);

  // Check if user cancelled the OAuth flow
  const error = searchParams.get('error');
  if (error) {
    // User cancelled or denied access - redirect to login
    if (error === 'access_denied' || searchParams.get('error_reason') === 'user_denied') {
      return { redirect, kind: 'cancelled' };
    }
    // Other OAuth errors - show error message
    return {
      redirect,
      kind: 'provider-error',
      error,
      description: searchParams.get('error_description') ?? undefined,
    };
  }

  const params = readCallbackParams(searchParams);
  if (!params) {
    return { redirect, kind: 'missing' };
  }
  if (params === 'invalid') {
    return { redirect, kind: 'invalid' };
  }
  return { redirect, kind: 'params', params, trusted: flow !== undefined };
};

const SECRET_PARAMS = ['jwtToken', 'email', 'syncCode', 'code', 'oauthSync'];

const scrubCallbackParams = (): void => {
  const url = new URL(window.location.href);
  SECRET_PARAMS.forEach((name) => url.searchParams.delete(name));
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
};

const OAuthCallbackPage = (): React.ReactElement => {
  const intl = useIntl();
  const client = use(ClientContext);
  const location = useLocation();
  const navigate = useNavigate();
  const { initializeThemeFromSystem } = useTheme();

  const [arrival] = useState(readArrival);
  const redirectTarget = arrival.redirect;
  // A callback that did not start from a sign-in in this tab waits until the user confirms it.
  const [confirmed, setConfirmed] = useState(false);
  const accepted = arrival.kind === 'params' && (arrival.trusted || confirmed);
  const unconfirmed = arrival.kind === 'params' && !accepted ? arrival.params : undefined;

  const [requestError, setRequestError] = useState<ErrorInfo>();
  const arrivalError = useMemo((): ErrorInfo | undefined => {
    switch (arrival.kind) {
      case 'provider-error':
        return {
          msg:
            arrival.description ||
            intl.formatMessage(
              { id: 'oauth.error', defaultMessage: 'OAuth error: {error}' },
              { error: arrival.error },
            ),
        };
      case 'missing':
        return {
          msg: intl.formatMessage({
            id: 'oauth.missing-code',
            defaultMessage: 'The sign-in response did not include a code or a token.',
          }),
        };
      case 'invalid':
        return {
          msg: intl.formatMessage({
            id: 'registration.callback.invalid',
            defaultMessage: 'This sign-in link is not valid. Please sign in again.',
          }),
        };
      default:
        return undefined;
    }
  }, [arrival, intl]);
  const error = requestError ?? arrivalError;

  // A token callback carries its own result; a code is exchanged for one (see processCallback).
  const [exchangedResult, setExchangedResult] = useState<Oauth2CallbackResult>();
  const tokenResult = useMemo((): Oauth2CallbackResult | undefined => {
    if (!accepted || arrival.kind !== 'params' || arrival.params.kind !== 'token') {
      return undefined;
    }
    const { email, oauthSync, syncCode } = arrival.params;
    return oauthSync
      ? undefined
      : { email, oauthSync, ...(syncCode !== undefined && { syncCode }) };
  }, [accepted, arrival]);
  const callbackResult = exchangedResult ?? tokenResult;

  // Route through login page so Google Ads vignette fires from a page with ads already loaded.
  const navigateAfterOAuth = (): void => {
    rememberLogin(provider);
    leaveTo(`/c/login?redirect=${encodeURIComponent(redirectTarget)}`);
  };

  // Determine OAuth provider: named by the backend, else based on route path (legacy endpoints)
  const provider: OAuthProvider =
    (arrival.kind === 'params' && arrival.params.kind === 'token'
      ? arrival.params.provider
      : undefined) ?? (location.pathname.includes('facebook') ? 'facebook' : 'google');
  const providerName =
    provider === 'oidc'
      ? AppConfig.getOidcOauth2Label()
      : provider === 'facebook'
        ? 'Facebook'
        : 'Google';

  useEffect(() => {
    document.title = intl.formatMessage({
      id: 'registation.success-title',
      defaultMessage: 'Registation Success | WiseMapping',
    });
  }, [intl]);

  // Once per visit: a language change retitles the page but is not a new page view.
  useEffect(() => {
    trackPageView(window.location.pathname, 'Registration:Success');
  }, []);

  const processCallback = (params: OAuthCallbackParams): void => {
    if (params.kind === 'token') {
      // This is a Spring Boot OAuth2 callback - process directly
      JwtTokenConfig.storeToken(params.jwtToken);
      setAnalyticsUserEmail(params.email);

      if (params.oauthSync) {
        // Initialize theme from system preference if not already set
        initializeThemeFromSystem();
        navigateAfterOAuth();
      }
      // Otherwise the token is the result to confirm (see tokenResult).
      return;
    }

    // Legacy OAuth callback handling (old custom OAuth endpoints)
    const callbackPromise =
      provider === 'facebook'
        ? client.processFacebookCallback(params.code)
        : client.processGoogleCallback(params.code);

    callbackPromise
      .then((result) => {
        if (result.oauthSync) {
          // Initialize theme from system preference if not already set
          initializeThemeFromSystem();
          navigateAfterOAuth();
          return;
        }
        setExchangedResult(result);
      })
      .catch((errorInfo: ErrorInfo) => {
        setRequestError(errorInfo);
        logCriticalError(`Unexpected error on ${provider} OAuth callback`, errorInfo);
      });
  };

  useEffect(() => {
    // The sign-in mark is single-use (see oauth-flow).
    forgetOAuthFlow();
    if (arrival.kind === 'cancelled') {
      navigate('/c/login');
      return;
    }
    if (arrival.kind === 'provider-error') {
      return;
    }
    // The token, code and email must not stay in the address bar, the history or the Referer.
    scrubCallbackParams();
    if (arrival.kind === 'params' && arrival.trusted) {
      processCallback(arrival.params);
    }
    // Once, on arrival: the OAuth code in the URL is single-use, and initializeThemeFromSystem is a
    // new function on every ThemeContext render, so re-running would post the spent code again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmAccountSynching = (): void => {
    const callback = callbackResult;
    if (!callback) {
      throw new Error(`callbackResult can not be null`);
    }

    client
      .confirmAccountSync(callback.email, callback.syncCode, provider)
      .then(() => {
        // Initialize theme from system preference if not already set
        initializeThemeFromSystem();
        navigateAfterOAuth();
      })
      .catch((errorInfo: ErrorInfo) => {
        // A 401 here is no expired session: the backend issued the token a moment ago. It signs in
        // only an active account, and an account registered with a password stays inactive until
        // its email is confirmed, so linking it always fails until then.
        const notActive = errorInfo.status === 401;
        setRequestError(
          notActive
            ? {
                msg: intl.formatMessage(
                  {
                    id: 'registration.callback.sync-not-active',
                    defaultMessage:
                      'Your {provider} account could not be linked because the WiseMapping account with this email is not active yet. If you registered with a password, open the activation link we emailed you, then sign in with {provider} again.',
                  },
                  { provider: providerName },
                ),
              }
            : errorInfo,
        );
        const probableCause = notActive
          ? 'The backend refused the token it had just issued: the account is not activated or is suspended (only enabled accounts are signed in), or the token was signed with another JWT secret.'
          : undefined;

        // Add detailed debug information for troubleshooting. The URL is left out: before it is
        // scrubbed it carries the JWT, and the path is all the log needs. So is the sync code: it
        // is a secret, and whether there was one is all the log needs.
        const debugInfo = {
          errorInfo,
          probableCause,
          context: {
            email: callback.email,
            hasSyncCode: callback.syncCode !== undefined,
            redirectTarget,
            provider,
            path: window.location.pathname,
          },
        };
        logCriticalError(
          `Unexpected error on confirmAccountSynching. Provider: ${provider}, Status: ${errorInfo.status || 'unknown'}, Message: ${errorInfo.msg || 'none'}`,
          debugInfo,
        );
      });
  };

  // if service reports that user doesnt sync accounts yet, we need to show the options
  const needConfirmLinking = !error && callbackResult?.email && !callbackResult?.oauthSync;
  const needConfirmSignIn = !error && unconfirmed !== undefined;

  // While it signs in, the same waiting screen as the login page it goes on to (see AuthProgress).
  if (!error && !needConfirmLinking && !needConfirmSignIn) {
    return <AuthProgress />;
  }

  return (
    <AccountAccessLayout headerType="none">
      <FormContainer>
        <Typography variant="h4" component="h1">
          {needConfirmSignIn ? (
            <FormattedMessage
              id="registration.callback.confirm-signin.title"
              defaultMessage="Continue signing in?"
            />
          ) : needConfirmLinking ? (
            <FormattedMessage id="registration.callback.confirm.title" defaultMessage="Confirm" />
          ) : (
            <FormattedMessage
              id="registration.callback.waiting.title"
              defaultMessage="Finishing..."
            />
          )}
        </Typography>
        <Typography
          sx={{
            marginBottom: '16px',
          }}
        >
          {needConfirmSignIn ? (
            unconfirmed.kind === 'token' ? (
              <FormattedMessage
                id="registration.callback.confirm-signin.account"
                defaultMessage="You are about to sign in to WiseMapping with {provider} as {email}. Continue only if you started this sign-in yourself."
                values={{ provider: providerName, email: unconfirmed.email }}
              />
            ) : (
              <FormattedMessage
                id="registration.callback.confirm-signin.description"
                defaultMessage="You are about to sign in to WiseMapping with {provider}. Continue only if you started this sign-in yourself."
                values={{ provider: providerName }}
              />
            )
          ) : needConfirmLinking ? (
            <FormattedMessage
              id="registration.callback.confirm.description"
              defaultMessage="An account with the same email was previously registered. Do you want to link your {provider} account to that WiseMapping account?"
              values={{ provider: providerName }}
            />
          ) : (
            <FormattedMessage
              id="registration.callback.waiting.description"
              defaultMessage="Please wait while we validate your identity"
            />
          )}
        </Typography>

        {error && (
          <div key="error-state">
            <GlobalError error={error} />
            <CallbackButton
              color="primary"
              size="medium"
              variant="contained"
              component={RouterLink}
              to="/c/login"
              disableElevation={true}
            >
              <FormattedMessage id="registration.callback.back" defaultMessage="Back to login" />
            </CallbackButton>
          </div>
        )}

        {needConfirmSignIn && (
          <div key="confirm-signin">
            <CallbackButton
              color="secondary"
              size="medium"
              variant="contained"
              component={RouterLink}
              to="/c/login"
              disableElevation={true}
            >
              <FormattedMessage id="registration.callback.back" defaultMessage="Back to login" />
            </CallbackButton>
            <CallbackButton
              onClick={() => {
                setConfirmed(true);
                processCallback(unconfirmed);
              }}
              color="primary"
              size="medium"
              variant="contained"
              disableElevation={true}
            >
              <FormattedMessage id="registration.callback.continue" defaultMessage="Continue" />
            </CallbackButton>
          </div>
        )}

        {needConfirmLinking && (
          <div key="confirm-sync">
            <CallbackButton
              color="secondary"
              size="medium"
              variant="contained"
              component={RouterLink}
              to="/c/login"
              disableElevation={true}
            >
              <FormattedMessage id="registration.callback.back" defaultMessage="Back to login" />
            </CallbackButton>
            <CallbackButton
              onClick={() => {
                confirmAccountSynching();
              }}
              color="primary"
              size="medium"
              variant="contained"
              disableElevation={true}
            >
              <FormattedMessage id="registration.callback.sync" defaultMessage="Sync account" />
            </CallbackButton>
          </div>
        )}
      </FormContainer>
    </AccountAccessLayout>
  );
};

export default OAuthCallbackPage;
