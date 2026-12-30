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

import React, { use, useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { FormattedMessage, useIntl } from 'react-intl';
import type { AccountInfo } from '../../classes/client';
import JwtTokenConfig from '../../classes/jwt-token-config';
import { ClientContext } from '../../classes/provider/client-context';
import { buildAppLoginLink, readAppLoginRequest } from '../../utils/app-login';
import { appLogger as log } from '../../utils/logger';
import { leaveTo } from '../../utils/redirect';
import AuthProgress from '../layout/auth-progress';
import AccountAccessLayout from '../layout/AccountAccessLayout';
import FormContainer from '../layout/form-container';

/**
 * Gives the session of the browser to the WiseMapping app that asked for it. Never by itself: any
 * page can open this address, so the user is asked first, and sees with which account.
 */
const AppLoginPage = (): React.ReactElement => {
  const intl = useIntl();
  const client = use(ClientContext);
  const [request] = useState(() => readAppLoginRequest(window.location.search));
  const [account, setAccount] = useState<AccountInfo>();
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = intl.formatMessage({
      id: 'app-login.page-title',
      defaultMessage: 'Sign in to the app | WiseMapping',
    });
  }, [intl]);

  useEffect(() => {
    if (!request) {
      return;
    }
    client.fetchAccountInfo().then(setAccount, () => {
      // The login, with all its providers, and back here.
      const here = `${window.location.pathname}${window.location.search}`;
      leaveTo(`/c/login?redirect=${encodeURIComponent(here)}`);
    });
  }, [client, request]);

  const handleContinue = async (): Promise<void> => {
    const token = JwtTokenConfig.retreiveToken();
    if (!request || !token) {
      setFailed(true);
      return;
    }
    try {
      leaveTo(await buildAppLoginLink(request, token));
      setOpened(true);
    } catch (error) {
      log.error('The link for the app could not be made', error);
      setFailed(true);
    }
  };

  if (request && !account) {
    return <AuthProgress />;
  }

  return (
    <AccountAccessLayout headerType="none" compact>
      <FormContainer>
        <Typography variant="h4" component="h1">
          <FormattedMessage id="app-login.title" defaultMessage="Sign in to the app" />
        </Typography>
        {!request || failed ? (
          <Alert severity="error">
            <FormattedMessage
              id="app-login.invalid"
              defaultMessage="This sign-in is not valid. Please, start it again from the WiseMapping app."
            />
          </Alert>
        ) : (
          <>
            <Typography sx={{ mb: 2 }}>
              <FormattedMessage
                id="app-login.description"
                defaultMessage="The WiseMapping app on this device will be signed in as {email}. Continue only if you started it from the app."
                values={{ email: account?.email }}
              />
            </Typography>
            <Button variant="contained" size="large" onClick={handleContinue}>
              <FormattedMessage id="app-login.continue" defaultMessage="Continue in the app" />
            </Button>
            {opened && (
              <Alert severity="success" sx={{ mt: 2 }}>
                <FormattedMessage
                  id="app-login.done"
                  defaultMessage="You can close this page and go back to the app."
                />
              </Alert>
            )}
          </>
        )}
      </FormContainer>
    </AccountAccessLayout>
  );
};

export default AppLoginPage;
