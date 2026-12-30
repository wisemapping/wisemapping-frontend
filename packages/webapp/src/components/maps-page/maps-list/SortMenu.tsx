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

import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import ListItemIcon from '@mui/material/ListItemIcon';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SortIcon from '@mui/icons-material/Sort';
import type { MapInfo } from '../../../classes/client';
import type { Order } from './model';
import { SortButton } from './styled';

type SortField = Extract<keyof MapInfo, 'lastModificationTime' | 'title' | 'createdBy'>;

/** The order that is expected of each one: the last changes first, and the names from the A. */
const FIRST_ORDER: Record<SortField, Order> = {
  lastModificationTime: 'desc',
  title: 'asc',
  createdBy: 'asc',
};

interface SortMenuProps {
  order: Order;
  orderBy: keyof MapInfo;
  onSort: (property: SortField, order: Order) => void;
}

/** The order of the maps, where there are no columns to click. The one in use is reversed. */
export const SortMenu = ({ order, orderBy, onSort }: SortMenuProps): React.ReactElement => {
  const intl = useIntl();
  const [anchor, setAnchor] = useState<HTMLElement>();
  const fields: { id: SortField; label: string }[] = [
    {
      id: 'lastModificationTime',
      label: intl.formatMessage({ id: 'map.last-update', defaultMessage: 'Last Update' }),
    },
    { id: 'title', label: intl.formatMessage({ id: 'map.name', defaultMessage: 'Name' }) },
    {
      id: 'createdBy',
      label: intl.formatMessage({ id: 'map.creator', defaultMessage: 'Creator' }),
    },
  ];
  const Arrow = order === 'asc' ? ArrowUpwardIcon : ArrowDownwardIcon;

  return (
    <>
      <SortButton
        size="small"
        color="inherit"
        aria-haspopup="menu"
        aria-expanded={anchor !== undefined}
        aria-label={intl.formatMessage({ id: 'maps.sort-by', defaultMessage: 'Sort by' })}
        startIcon={<SortIcon />}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <span className="button-text">{fields.find(({ id }) => id === orderBy)?.label}</span>
      </SortButton>
      <Menu open={anchor !== undefined} anchorEl={anchor} onClose={() => setAnchor(undefined)}>
        {fields.map(({ id, label }) => {
          const current = id === orderBy;
          return (
            <MenuItem
              key={id}
              selected={current}
              onClick={() => {
                onSort(id, current ? (order === 'asc' ? 'desc' : 'asc') : FIRST_ORDER[id]);
                setAnchor(undefined);
              }}
            >
              <ListItemIcon>{current && <Arrow fontSize="small" />}</ListItemIcon>
              {label}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
};
