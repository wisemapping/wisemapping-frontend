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
import StarBorderRoundedIcon from '@mui/icons-material/StarBorderRounded';
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded';
import { styled } from '@mui/material/styles';

// `&&`: the theme's IconButton gives its icons `color: inherit` through a descendant selector, which
// a single class would lose to.
const Starred = styled(StarRateRoundedIcon)(({ theme }) => ({
  '&&': { color: theme.palette.primary.main },
}));
const NotStarred = styled(StarBorderRoundedIcon)(({ theme }) => ({
  '&&': { color: theme.palette.text.secondary },
}));

/** The star of a map: filled when it has it. */
export const StarIcon = ({ starred }: { starred: boolean }): React.ReactElement =>
  starred ? <Starred /> : <NotStarred />;
