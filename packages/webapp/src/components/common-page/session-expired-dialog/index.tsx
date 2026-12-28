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
import React from 'react';
import { FormattedMessage } from 'react-intl';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import Alert from '@mui/material/Alert';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import AlertTitle from '@mui/material/AlertTitle';
import { leaveTo } from '../../../utils/redirect';

type SessionExpiredDialogProps = {
  open: boolean;
  /**
   * Given by a page with changes that are not saved: the user signs in in another tab, and the page
   * stays. Otherwise the login takes its place.
   */
  onClose?: () => void;
};

const SessionExpiredDialog = ({ open, onClose }: SessionExpiredDialogProps): React.ReactElement => {
  // Back to this page once signed in again (the login page only follows same-site paths).
  const signInHere = () => {
    const here = `${window.location.pathname}${window.location.search}`;
    leaveTo(`/c/login?redirect=${encodeURIComponent(here)}`);
  };

  const signInElsewhere = () => {
    window.open('/c/login', '_blank', 'noopener');
    onClose?.();
  };

  return (
    <div>
      <Dialog open={open} onClose={onClose ?? signInHere} maxWidth="sm" fullWidth={true}>
        <DialogTitle>
          <FormattedMessage id="expired.title" defaultMessage="Your session has expired" />
        </DialogTitle>

        <DialogContent>
          <Alert severity="error">
            <AlertTitle>
              {onClose ? (
                <FormattedMessage
                  id="expired.unsaved"
                  defaultMessage="Your last changes are only on this page: keep it open. Sign in in another tab and come back here, and they will be saved."
                />
              ) : (
                <FormattedMessage
                  id="expired.description"
                  defaultMessage="Your current session has expired. Please, sign in and try again."
                />
              )}
            </AlertTitle>
          </Alert>
        </DialogContent>

        <DialogActions>
          {onClose && (
            <Button type="button" size="medium" onClick={onClose}>
              <FormattedMessage id="common.close" defaultMessage="Close" />
            </Button>
          )}
          <Button
            type="button"
            color="primary"
            size="medium"
            onClick={onClose ? signInElsewhere : signInHere}
          >
            {onClose ? (
              <FormattedMessage id="expired.new-tab" defaultMessage="Sign in in a new tab" />
            ) : (
              <FormattedMessage id="login.signin" defaultMessage="Sign In" />
            )}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};
export default SessionExpiredDialog;
