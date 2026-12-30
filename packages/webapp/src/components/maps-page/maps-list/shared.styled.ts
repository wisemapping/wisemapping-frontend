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

import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import TableCell from '@mui/material/TableCell';
import { type CSSObject, styled, type Theme } from '@mui/material/styles';

// What the map list and its loading placeholder share: kept apart from styled.ts so that the
// placeholder, which every page's loading screen shows, does not bring the list's styles along.

/** As wide as the page, up to where a line is still easy to follow. */
export const listWidth = (theme: Theme): CSSObject => ({
  maxWidth: 1560,
  margin: theme.spacing(0, 'auto', 2),
  padding: theme.spacing(0, 5),
  [theme.breakpoints.down('md')]: {
    padding: theme.spacing(0, 3),
  },
  [theme.breakpoints.down('sm')]: {
    padding: 0,
  },
});

export const BodyCell = styled(TableCell)(({ theme }) => ({
  fontSize: '0.96rem',
  fontFamily: theme.typography.fontFamily,
  padding: theme.spacing(1, 1.5),
}));
export const CompactCardHeader = styled(CardHeader)(({ theme }) => ({
  padding: theme.spacing(1),
  '& .MuiCardHeader-content': {
    minWidth: 0,
  },
  '& .MuiCardHeader-action': {
    alignSelf: 'center',
    margin: 0,
  },
}));
export const MapCardRoot = styled(Card)(({ theme }) => ({
  margin: theme.spacing(0, 2, 1.25),
  borderRadius: 14,
  border: `1px solid ${theme.palette.divider}`,
  boxShadow: 'none',
  backgroundImage: 'none',
}));
