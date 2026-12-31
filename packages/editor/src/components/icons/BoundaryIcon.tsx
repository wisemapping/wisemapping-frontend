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

import type { ReactElement } from 'react';
import SvgIcon, { type SvgIconProps } from '@mui/material/SvgIcon';

/** A small branch inside a dashed frame, as a boundary is drawn on the map. */
const BoundaryIcon = (props: SvgIconProps): ReactElement => (
  <SvgIcon {...props} viewBox="0 0 24 24">
    <rect
      x="2.5"
      y="3.5"
      width="19"
      height="17"
      rx="3"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeDasharray="3.4 2.2"
    />
    <path
      d="M10,12 H12.5 M15,8.5 H14 Q12.5,8.5 12.5,10 V14 Q12.5,15.5 14,15.5 H15"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <rect x="5.5" y="10" width="5" height="4" rx="1" fill="currentColor" />
    <rect x="14.5" y="7" width="4" height="3" rx="1" fill="currentColor" />
    <rect x="14.5" y="14" width="4" height="3" rx="1" fill="currentColor" />
  </SvgIcon>
);

export default BoundaryIcon;
