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

import React, { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import { leaveTo } from '../../../../utils/redirect';
import { Countdown } from './styled';

const SECONDS = 10;
const goToLogin = (): void => leaveTo('/c/login');

/** Says that the account is gone, and leaves for the login page in a few seconds, or when told to. */
const AccountDeletedDialog = (): React.ReactElement => {
  const [seconds, setSeconds] = useState(SECONDS);

  useEffect(() => {
    // From the clock, not by counting ticks: a tab in the background gets fewer of them.
    const end = Date.now() + SECONDS * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) {
        clearInterval(timer);
        goToLogin();
      }
    }, 250);
    return () => clearInterval(timer);
  }, []);

  return (
    <Dialog
      open={true}
      onClose={goToLogin}
      maxWidth="sm"
      fullWidth={true}
      aria-labelledby="account-deleted-title"
    >
      <DialogTitle id="account-deleted-title">
        <FormattedMessage
          id="account.deleted-title"
          defaultMessage="Your account has been deleted"
        />
      </DialogTitle>
      <DialogContent>
        <Alert severity="success">
          <FormattedMessage
            id="account.deleted-description"
            defaultMessage="Your maps and your data have been removed, and you have been signed out."
          />
        </Alert>
        {/* A timer is not read out at every second. */}
        <Countdown role="timer">
          <CircularProgress
            variant="determinate"
            value={(seconds / SECONDS) * 100}
            size={28}
            aria-hidden={true}
          />
          <Typography variant="body2">
            <FormattedMessage
              id="account.deleted-countdown"
              defaultMessage="{seconds, plural, one {Going to the login page in # second} other {Going to the login page in # seconds}}"
              values={{ seconds }}
            />
          </Typography>
        </Countdown>
      </DialogContent>
      <DialogActions>
        <Button type="button" variant="contained" disableElevation={true} onClick={goToLogin}>
          <FormattedMessage id="account.deleted-leave" defaultMessage="Go to login now" />
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AccountDeletedDialog;
