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

import React, { memo } from 'react';
import { useIntl } from 'react-intl';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import type { MapInfo } from '../../../classes/client';
import { useDate } from '../../../classes/app-i18n/dates';
import { LabelsCell } from './labels-cell';
import { MapPicture } from './MapPicture';
import type { MapItemHandlers } from './MapRow';
import {
  PictureFrame,
  PictureLink,
  Thumbnail,
  ThumbnailDetails,
  ThumbnailFacts,
  ThumbnailLabels,
  ThumbnailSelect,
  ThumbnailText,
  ThumbnailTitle,
} from './grid.styled';
import { SelectCheckbox, StarIcon } from './styled';

interface MapThumbnailProps extends MapItemHandlers {
  map: MapInfo;
  selected: boolean;
  onToggleSelected: (mapId: string) => void;
  onRemoveLabel: (mapId: string, labelId: number) => void;
}

/** A map as a picture of it, with what a row of the table does. */
const MapThumbnailComponent = ({
  map,
  selected,
  onToggleSelected,
  onStar,
  onOpenMenu,
  onRemoveLabel,
}: MapThumbnailProps): React.ReactElement => {
  const intl = useIntl();
  const date = useDate();
  const href = `/c/maps/${map.id}/edit`;
  const starred = intl.formatMessage({ id: 'maps.tooltip-starred', defaultMessage: 'Starred' });
  const moreActions = intl.formatMessage({
    id: 'map.more-actions',
    defaultMessage: 'More Actions',
  });

  return (
    <li>
      <Thumbnail selected={selected}>
        {/* The same link as the title, which is the one for the keyboard and the screen readers. */}
        <PictureLink href={href} tabIndex={-1} aria-hidden>
          <MapPicture map={map} />
        </PictureLink>
        <ThumbnailSelect shown={selected}>
          <SelectCheckbox
            checked={selected}
            onChange={() => onToggleSelected(map.id)}
            size="small"
            slotProps={{
              input: {
                'aria-label': intl.formatMessage(
                  { id: 'maps.select-map', defaultMessage: 'Select {title}' },
                  { title: map.title },
                ),
              },
            }}
          />
        </ThumbnailSelect>
        <ThumbnailDetails>
          <ThumbnailText>
            <ThumbnailTitle href={href} color="textPrimary" underline="hover" title={map.title}>
              {map.title}
            </ThumbnailTitle>
            <ThumbnailFacts>
              {map.role !== 'owner' && (
                <Tooltip
                  arrow={true}
                  title={intl.formatMessage({
                    id: 'maps.nav-shared',
                    defaultMessage: 'Shared with me',
                  })}
                >
                  <PeopleOutlinedIcon />
                </Tooltip>
              )}
              {map.public && (
                <Tooltip
                  arrow={true}
                  title={intl.formatMessage({ id: 'maps.nav-public', defaultMessage: 'Public' })}
                >
                  <PublicOutlinedIcon />
                </Tooltip>
              )}
              <Tooltip
                arrow={true}
                title={intl.formatMessage(
                  { id: 'maps.modified-by-desc', defaultMessage: 'Modified by {by} on {on}' },
                  { by: map.lastModificationBy, on: date(map.lastModificationTime).format('lll') },
                )}
                placement="bottom-start"
              >
                <Typography variant="caption" noWrap>
                  {date(map.lastModificationTime).fromNow()}
                </Typography>
              </Tooltip>
            </ThumbnailFacts>
          </ThumbnailText>
          <Tooltip arrow={true} title={starred}>
            <IconButton
              size="small"
              aria-label={starred}
              aria-pressed={map.starred}
              onClick={() => onStar(map.id, !map.starred)}
            >
              <StarIcon starred={map.starred} />
            </IconButton>
          </Tooltip>
          <Tooltip arrow={true} title={moreActions}>
            <IconButton
              size="small"
              aria-label={moreActions}
              onClick={(event) => onOpenMenu(map.id, event.currentTarget)}
            >
              <MoreVertIcon color="action" />
            </IconButton>
          </Tooltip>
        </ThumbnailDetails>
        {map.labels.length > 0 && (
          <ThumbnailLabels>
            <LabelsCell labels={map.labels} onDelete={(label) => onRemoveLabel(map.id, label.id)} />
          </ThumbnailLabels>
        )}
      </Thumbnail>
    </li>
  );
};

export const MapThumbnail = memo(MapThumbnailComponent);

export const ThumbnailSkeleton = (): React.ReactElement => (
  <li>
    <Thumbnail>
      <PictureFrame />
      <ThumbnailDetails>
        <ThumbnailText>
          <Skeleton width="70%" />
          <Skeleton width="40%" />
        </ThumbnailText>
      </ThumbnailDetails>
    </Thumbnail>
  </li>
);
