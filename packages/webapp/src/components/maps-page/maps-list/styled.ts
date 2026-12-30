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

import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import InputBase from '@mui/material/InputBase';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { alpha, styled } from '@mui/material/styles';
import { BodyCell, CompactCardHeader, listWidth, MapCardRoot } from './shared.styled';
import { tintOf } from './tintOf';

export { BodyCell, CompactCardHeader, MapCardRoot };

/*
 * The map list (table on wide screens, cards on narrow ones) and its loading placeholders.
 * "Narrow" is `theme.breakpoints.down('sm')` throughout: the list picks its view with the same
 * query (see `narrowScreen` in index.tsx).
 */

// ---------------------------------------------------------------- The list and its toolbar

export const ListRoot = styled('div')({
  width: '100%',
});

export const ListPaper = styled(Paper)(({ theme }) => ({
  ...listWidth(theme),
  backgroundColor: 'transparent',
}));

/** The title and the actions, the search, and how the maps are shown. On a phone the search has its own row. */
export const ListToolbar = styled(Toolbar)(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.spacing(1.5, 2),
  '&&': { padding: theme.spacing(3, 0, 2) },
  boxShadow: 'none',
  backgroundColor: theme.palette.background.default,
  // At hand while the maps scroll, below the app bar. A phone has no height for it.
  [theme.breakpoints.up('sm')]: {
    position: 'sticky',
    top: 64,
    zIndex: theme.zIndex.appBar - 1,
  },
  [theme.breakpoints.down('sm')]: {
    '&&': { padding: theme.spacing(2) },
  },
}));

/** What the maps below are. */
export const ListTitle = styled('h1')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1.25),
  margin: 0,
  fontFamily: theme.typography.fontFamily,
  fontSize: '1.5rem',
  fontWeight: 700,
  letterSpacing: '-0.01em',
  color: theme.palette.text.primary,
}));

export const ListTitleText = styled('span')({
  maxWidth: 260,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const ListCount = styled('span')(({ theme }) => ({
  padding: theme.spacing(0.25, 1.25),
  borderRadius: 999,
  backgroundColor: theme.palette.action.selected,
  color: theme.palette.text.secondary,
  fontSize: '0.8rem',
  fontWeight: 600,
  letterSpacing: 0,
}));

/** The bulk actions: on narrow screens the buttons show their icon only. */
export const ToolbarActions = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  flex: '1 0 auto',
  '& .MuiButton-root': {
    [theme.breakpoints.down('sm')]: {
      minWidth: 'auto',
      padding: theme.spacing(0.75, 1),
      '& .MuiButton-startIcon': {
        margin: 0,
      },
    },
  },
  '& .button-text': {
    [theme.breakpoints.down('sm')]: {
      display: 'none',
    },
  },
}));

export const SearchContainer = styled('div')(({ theme }) => ({
  flex: '4 1 180px',
  maxWidth: 340,
  [theme.breakpoints.down('sm')]: {
    order: 1,
    flex: '1 0 100%',
    maxWidth: 'none',
  },
}));

export const SearchInput = styled(InputBase)(({ theme }) => ({
  width: '100%',
  height: 40,
  padding: theme.spacing(0, 1.5),
  gap: theme.spacing(1),
  color: theme.palette.text.primary,
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: 10,
  transition: theme.transitions.create(['border-color', 'box-shadow'], {
    duration: theme.transitions.duration.shorter,
  }),
  '& .MuiSvgIcon-root': {
    color: theme.palette.text.secondary,
  },
  '&.Mui-focused': {
    borderColor: theme.palette.primary.main,
    boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.2)}`,
  },
}));

export const ToolbarEnd = styled('div')({
  flex: '1 0 auto',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: '12px',
});

/** On a tablet and on a phone only its icon fits. */
export const SortButton = styled(Button)(({ theme }) => ({
  minWidth: 'auto',
  padding: theme.spacing(0.75, 1.25),
  color: theme.palette.text.secondary,
  fontSize: '0.875rem',
  [theme.breakpoints.down('lg')]: {
    '& .button-text': { display: 'none' },
    '& .MuiButton-startIcon': { margin: 0 },
  },
}));

/** Typed as ToggleButtonGroup: styled() would drop the type of what it chooses. */
export const SwitchGroup = styled(ToggleButtonGroup)(({ theme }) => ({
  padding: 3,
  gap: 2,
  borderRadius: 10,
  backgroundColor: theme.palette.action.hover,
  '& .MuiToggleButton-root': {
    border: 0,
    margin: 0,
    padding: theme.spacing(0.75, 1.25),
    borderRadius: 8,
    color: theme.palette.text.secondary,
    '&.Mui-selected, &.Mui-selected:hover': {
      color: theme.palette.primary.main,
      backgroundColor: theme.palette.background.paper,
      boxShadow: theme.shadows[1],
    },
  },
})) as typeof ToggleButtonGroup;

export const PaginationDesktop = styled('div')({
  display: 'block',
  backgroundColor: 'transparent',
});

/** Below the cards, where the toolbar has no room for it. */
export const PaginationMobile = styled('div')(({ theme }) => ({
  display: 'flex',
  justifyContent: 'center',
  marginTop: theme.spacing(2),
  marginLeft: theme.spacing(2),
  marginRight: theme.spacing(2),
  backgroundColor: 'transparent',
}));

/** Typed as TablePagination: styled() would drop its `component` prop (rendered as a div here). */
export const ListPagination = styled(TablePagination)(({ theme }) => ({
  width: 'auto',
  display: 'inline-flex',
  backgroundColor: 'transparent',
  color: theme.palette.text.secondary,
  padding: 0,
  margin: 0,
  '& .MuiTablePagination-toolbar': {
    minHeight: '40px',
    padding: 0,
    minWidth: 'auto',
    backgroundColor: 'transparent',
  },
  '& .MuiTablePagination-spacer': {
    display: 'none',
  },
  '& .MuiTablePagination-selectLabel': {
    margin: 0,
  },
  '& .MuiTablePagination-displayedRows': {
    margin: 0,
  },
})) as typeof TablePagination;

export const ListTableContainer = styled(TableContainer)(({ theme }) => ({
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: 14,
  overflow: 'hidden',
  [theme.breakpoints.down('sm')]: {
    border: 'none',
    borderRadius: 0,
    backgroundColor: 'transparent',
  },
}));

// ---------------------------------------------------------------- The table (wide screens)

export const ListTable = styled(Table)(({ theme }) => ({
  minWidth: 750,
  backgroundColor: theme.palette.background.paper,
  '& tbody tr': {
    background: 'transparent',
    borderBottom: `1px solid ${theme.palette.divider}`,
    '&:last-of-type td': {
      borderBottom: 0,
    },
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
    '&.Mui-selected, &.Mui-selected:hover': {
      backgroundColor: alpha(theme.palette.primary.main, 0.12),
    },
  },
}));

export const HeaderCell = styled(TableCell)(({ theme }) => ({
  background: theme.palette.background.paper,
  fontWeight: 600,
  color: theme.palette.text.secondary,
  borderBottom: `1px solid ${theme.palette.divider}`,
  borderTop: 0,
  borderLeft: 0,
  borderRight: 0,
  fontSize: '0.85rem',
  fontFamily: theme.typography.fontFamily,
  padding: theme.spacing(1.25, 1.5),
}));

export const NameCell = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1.5),
  '& > .MuiSvgIcon-root': {
    fontSize: '1.1rem',
    color: theme.palette.text.secondary,
  },
}));

export const CreatorCell = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  maxWidth: 180,
}));

export const CreatorAvatar = styled(Avatar, {
  shouldForwardProp: (prop) => prop !== 'seed',
})<{ seed: string }>(({ theme, seed }) => ({
  width: 26,
  height: 26,
  fontSize: '0.8rem',
  fontWeight: 600,
  color: theme.palette.avatar.text,
  backgroundColor: tintOf(theme, seed),
}));

export const LabelsBodyCell = styled(BodyCell)({
  maxWidth: '300px',
  overflow: 'hidden',
  textAlign: 'right',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
});

/** Read by screen readers only. */
export const VisuallyHidden = styled('span')({
  border: 0,
  clip: 'rect(0 0 0 0)',
  height: 1,
  margin: -1,
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  top: 20,
  width: 1,
});

/** The row and "select all" checkboxes: greyed until they are checked. */
export const SelectCheckbox = styled(Checkbox)(({ theme }) => ({
  color: theme.palette.action.disabled,
  '&.Mui-checked, &.MuiCheckbox-indeterminate': {
    color: theme.palette.primary.main,
  },
}));

export const TitleLink = styled(Link)(({ theme }) => ({
  fontSize: '0.96rem',
  fontWeight: 600,
  fontFamily: theme.typography.fontFamily,
}));

export const CellText = styled(Typography)(({ theme }) => ({
  fontSize: '0.96rem',
  fontFamily: theme.typography.fontFamily,
}));

// ---------------------------------------------------------------- The cards (narrow screens)

export const CardTitle = styled(Typography)(({ theme }) => ({
  fontSize: '0.875rem',
  fontFamily: theme.typography.fontFamily,
  fontWeight: 600,
  color: theme.palette.text.primary,
}));

// ---------------------------------------------------------------- Loading placeholders

/** A placeholder block, a shade over the background in either mode. */
