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
import type { KeyboardEvent, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { FormattedDate, FormattedMessage, useIntl } from 'react-intl';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Typography from '@mui/material/Typography';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { DesignerKeyboard, mapIdOfUrl, mapUrlOf } from '@wisemapping/mindplot';
import type NodeProperty from '../../../../classes/model/node-property';
import type { LinkableMap, MapLinks } from '../../../../types/MapLinks';
import { useMapPicture } from '../../../../contexts/MapPictureContext';
import { useTopicWork } from '../../../collaboration/useTopicWork';
import Input from '../../input';
import SaveAndDelete from '../save-and-delete';
import LinkedMapPicture from './linked-map-picture';
import { CurrentMap, MapsArea, MapsList, MapsMessage } from './styled';

/** The rows drawn at once: an account can have thousands of maps, and the search finds the rest. */
const MAX_ROWS = 100;

type LoadedMaps = { status: 'loading' | 'failed' } | { status: 'loaded'; maps: LinkableMap[] };

type MapPickerProps = {
  mapLinks: MapLinks;
  urlModel: NodeProperty<string | undefined>;
  closeModal: () => void;
};

/** The user's maps, searched by title: a click links the topic to one. */
const MapPicker = ({ mapLinks, urlModel, closeModal }: MapPickerProps): ReactElement => {
  const intl = useIntl();
  const [loaded, setLoaded] = useState<LoadedMaps>({ status: 'loading' });
  const [query, setQuery] = useState('');

  const [topicId] = useState(() => urlModel.topicId?.());
  const goOn = useTopicWork('link', topicId, { finish: closeModal, cancel: closeModal });

  const currentUrl = urlModel.getValue() ?? '';
  const currentId = mapIdOfUrl(currentUrl);
  const loadPicture = useMapPicture();
  const showPicture = currentId !== undefined && loadPicture !== undefined;

  // The map's shortcuts stay off while the focus is on the list too, not only in the field.
  useEffect(() => {
    DesignerKeyboard.pause();
    return () => DesignerKeyboard.resume();
  }, []);

  useEffect(() => {
    let closed = false;
    mapLinks.fetchMaps().then(
      (maps) => {
        if (!closed) {
          setLoaded({ status: 'loaded', maps });
        }
      },
      (error: unknown) => {
        console.error('The maps to link to could not be loaded:', error);
        if (!closed) {
          setLoaded({ status: 'failed' });
        }
      },
    );
    return () => {
      closed = true;
    };
  }, [mapLinks]);

  const maps = loaded.status === 'loaded' ? loaded.maps : [];
  const text = query.trim().toLowerCase();
  const matches = maps.filter((map) => map.title.toLowerCase().includes(text));

  const linkTo = (map: LinkableMap): void => {
    closeModal();
    urlModel.setValue(mapUrlOf(map.id));
  };

  // Enter takes the only map left, as there is nothing else it could mean.
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    const [only, ...others] = matches;
    if (only && others.length === 0) {
      linkTo(only);
    }
  };

  const renderMaps = (): ReactElement => {
    if (loaded.status === 'loading') {
      return (
        <MapsMessage>
          <CircularProgress
            size={24}
            aria-label={intl.formatMessage({
              id: 'link.maps-loading',
              defaultMessage: 'Loading your mind maps',
            })}
          />
        </MapsMessage>
      );
    }
    if (loaded.status === 'failed') {
      return (
        <MapsMessage role="alert">
          <FormattedMessage
            id="link.maps-failed"
            defaultMessage="Your mind maps could not be loaded. Try again later."
          />
        </MapsMessage>
      );
    }
    if (matches.length === 0) {
      return (
        <MapsMessage role="status">
          {maps.length === 0 ? (
            <FormattedMessage
              id="link.maps-none"
              defaultMessage="You have no other mind maps to link to."
            />
          ) : (
            <FormattedMessage
              id="link.maps-no-match"
              defaultMessage="No mind map has that in its title."
            />
          )}
        </MapsMessage>
      );
    }
    return (
      <>
        <MapsList
          aria-label={intl.formatMessage({
            id: 'link.maps-list',
            defaultMessage: 'Your mind maps',
          })}
        >
          {matches.slice(0, MAX_ROWS).map((map) => (
            <ListItem key={map.id} disablePadding>
              <ListItemButton
                selected={map.id === currentId}
                aria-current={map.id === currentId || undefined}
                onClick={() => linkTo(map)}
              >
                <HubOutlinedIcon fontSize="small" color="action" />
                <ListItemText
                  primary={map.title}
                  secondary={
                    map.lastModified && (
                      <FormattedDate value={map.lastModified} dateStyle="medium" />
                    )
                  }
                  slotProps={{
                    primary: { variant: 'body2', noWrap: true, title: map.title },
                    secondary: { variant: 'caption' },
                  }}
                />
              </ListItemButton>
            </ListItem>
          ))}
        </MapsList>
        {matches.length > MAX_ROWS && (
          <Typography variant="caption" component="p" color="text.secondary" sx={{ p: 1 }}>
            <FormattedMessage
              id="link.maps-more"
              defaultMessage="Showing {count} of {total}. Search to find the rest."
              values={{ count: MAX_ROWS, total: matches.length }}
            />
          </Typography>
        )}
      </>
    );
  };

  const searchLabel = intl.formatMessage({
    id: 'link.maps-search',
    defaultMessage: 'Search your mind maps',
  });

  return (
    <>
      {currentId !== undefined && (
        <CurrentMap>
          <HubOutlinedIcon fontSize="small" />
          {/* A map that is not among the user's, or not loaded yet, is known by its url alone. */}
          <Typography variant="body2" noWrap sx={{ flex: 1 }}>
            {maps.find((map) => map.id === currentId)?.title ?? currentUrl}
          </Typography>
          <IconButton
            size="small"
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={intl.formatMessage({
              id: 'link.open-map',
              defaultMessage: 'Open the linked mind map in a new tab',
            })}
          >
            <OpenInNewOutlinedIcon fontSize="small" />
          </IconButton>
        </CurrentMap>
      )}
      {showPicture && (
        <LinkedMapPicture key={currentUrl} url={currentUrl} loadPicture={loadPicture} />
      )}
      <Input
        autoFocus
        fullWidth
        size="small"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          goOn();
        }}
        onKeyDown={handleKeyDown}
        placeholder={searchLabel}
        slotProps={{
          htmlInput: { 'aria-label': searchLabel },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          },
        }}
      />
      <MapsArea belowPicture={showPicture}>{renderMaps()}</MapsArea>
      <SaveAndDelete model={urlModel} closeModal={closeModal} />
    </>
  );
};

export default MapPicker;
