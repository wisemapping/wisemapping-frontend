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
import { PlaceholderDrawing } from './grid.styled';

/** The outline of a map, while its picture is on its way. */
export const PicturePlaceholder = (): React.ReactElement => (
  <PlaceholderDrawing viewBox="0 0 320 160" aria-hidden data-testid="map-picture-loading">
    <path d="M160 80C115 80 120 38 84 38M160 80C115 80 120 122 84 122M160 80C205 80 200 32 236 32M160 80H236M160 80C205 80 200 128 236 128" />
    <rect x="120" y="64" width="80" height="32" rx="10" />
    <rect x="32" y="29" width="54" height="18" rx="9" />
    <rect x="24" y="113" width="62" height="18" rx="9" />
    <rect x="234" y="23" width="60" height="18" rx="9" />
    <rect x="234" y="71" width="48" height="18" rx="9" />
    <rect x="234" y="119" width="64" height="18" rx="9" />
  </PlaceholderDrawing>
);
