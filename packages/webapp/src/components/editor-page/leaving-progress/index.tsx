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

import React, { useCallback, useState } from 'react';
import { FormattedMessage } from 'react-intl';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { LeavingBackdrop } from './styled';

/** Leaving usually takes less than this: nothing is shown then. */
export const SLOW_LEAVING_MS = 500;

export const useLeavingProgress = (): {
  isSlow: boolean;
  /** Waits for what has to end before leaving the page. */
  showProgress: (leaving: Promise<void>) => Promise<void>;
} => {
  const [isSlow, setIsSlow] = useState(false);
  const showProgress = useCallback(async (leaving: Promise<void>) => {
    const timer = window.setTimeout(() => setIsSlow(true), SLOW_LEAVING_MS);
    try {
      await leaving;
    } finally {
      window.clearTimeout(timer);
      setIsSlow(false);
    }
  }, []);
  return { isSlow, showProgress };
};

/** Tells that the page is about to be left, and what it waits for. */
const LeavingProgress = ({ open }: { open: boolean }): React.ReactElement => (
  <LeavingBackdrop open={open} role="status">
    {open && (
      <>
        <CircularProgress color="inherit" aria-hidden />
        <Typography>
          <FormattedMessage id="editor.leaving" defaultMessage="Saving your last changes…" />
        </Typography>
      </>
    )}
  </LeavingBackdrop>
);

export default LeavingProgress;
