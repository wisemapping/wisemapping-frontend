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

import { ReactElement, useEffect, useState, useSyncExternalStore } from 'react';
import { useIntl } from 'react-intl';
import EditIcon from '@mui/icons-material/Edit';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import type { Collaboration, Participant } from '../../types/Collaboration';
import { Attendance, type Announcement } from './Attendance';
import { initialsOf } from './initials';
import type { RemoteCursors } from './RemoteCursors';
import {
  AnnouncementLabel,
  EditingBadge,
  MoreAvatar,
  PeopleRow,
  PersonAvatar,
  PersonButton,
  PersonSlot,
  ScreenReaderText,
  type Whereabouts,
} from './styled';

/** The avatars shown; the rest are counted, and listed on a click. */
const MAX_AVATARS = 4;

type ParticipantsProps = {
  collaboration: Collaboration;
  cursors: RemoteCursors;
  /** Shows the part of the map where the person's pointer is. */
  onLocate: (personId: string) => void;
};

/** Who has the map open, as avatars in the app bar. Nothing is shown to somebody alone on it. */
const Participants = ({
  collaboration: { people, me },
  cursors,
  onLocate,
}: ParticipantsProps): ReactElement | null => {
  const intl = useIntl();
  const [attendance] = useState(() => new Attendance());
  const { shown, announcement } = useSyncExternalStore(attendance.subscribe, attendance.getState);
  const [listAnchor, setListAnchor] = useState<HTMLElement>();

  useEffect(() => () => attendance.dispose(), [attendance]);
  useEffect(() => attendance.update(people), [attendance, people]);

  const announcementText = ({ kind, people: whose }: Announcement): string => {
    const [first] = whose;
    if (whose.length === 1 && first) {
      return kind === 'joined'
        ? intl.formatMessage(
            { id: 'collaboration.joined', defaultMessage: '{name} joined' },
            { name: first.name },
          )
        : intl.formatMessage(
            { id: 'collaboration.left', defaultMessage: '{name} left' },
            { name: first.name },
          );
    }
    return kind === 'joined'
      ? intl.formatMessage(
          {
            id: 'collaboration.joined-together',
            defaultMessage: '{count, plural, one {# person joined} other {# people joined}}',
          },
          { count: whose.length },
        )
      : intl.formatMessage(
          {
            id: 'collaboration.left-together',
            defaultMessage: '{count, plural, one {# person left} other {# people left}}',
          },
          { count: whose.length },
        );
  };

  const nameOf = ({ id, name }: Participant): string =>
    id === me
      ? intl.formatMessage({ id: 'collaboration.you', defaultMessage: '{name} (you)' }, { name })
      : name;

  const roleOf = ({ editing }: Participant): string =>
    editing
      ? intl.formatMessage({ id: 'collaboration.editing', defaultMessage: 'Editing' })
      : intl.formatMessage({ id: 'collaboration.viewing', defaultMessage: 'Viewing' });

  if (shown.length < 2) {
    return null;
  }

  // The editor first, so that the pencil is always in sight, and the user last.
  const rank = ({ id, editing }: Participant): number => (editing ? 0 : id === me ? 2 : 1);
  const ordered = [...shown].sort((a, b) => rank(a.person) - rank(b.person));
  const avatars = ordered.slice(0, MAX_AVATARS);
  const more = ordered.length - avatars.length;

  const whereaboutsOf = (person: Participant, leaving: boolean): Whereabouts => {
    if (!leaving) {
      return 'here';
    }
    return announcement?.kind === 'left' && announcement.people.some(({ id }) => id === person.id)
      ? 'left'
      : 'away';
  };

  // Under the avatar it is about; under all of them for several people, or one not in sight.
  const text = announcement && announcementText(announcement);
  const announced = announcement?.people.length === 1 ? announcement.people[0]?.id : undefined;
  const isInSight = avatars.some(({ person }) => person.id === announced);
  const label = text && (
    <AnnouncementLabel elevation={4} aria-hidden data-testid="collaboration-announcement">
      {text}
    </AnnouncementLabel>
  );

  return (
    <PeopleRow
      role="group"
      aria-label={intl.formatMessage({
        id: 'collaboration.people',
        defaultMessage: 'People on this map',
      })}
      data-testid="collaboration-people"
    >
      <ScreenReaderText role="status">{text}</ScreenReaderText>
      {avatars.map(({ person, leaving }) => (
        <PersonSlot key={person.id} whereabouts={whereaboutsOf(person, leaving)}>
          <Tooltip title={`${nameOf(person)} · ${roleOf(person)}`}>
            <PersonButton
              type="button"
              aria-label={`${nameOf(person)}, ${roleOf(person)}`}
              onClick={() => onLocate(person.id)}
              onPointerEnter={() => cursors.highlight(person.id)}
              onPointerLeave={() => cursors.highlight(undefined)}
              onFocus={() => cursors.highlight(person.id)}
              onBlur={() => cursors.highlight(undefined)}
            >
              <PersonAvatar personColor={person.color}>{initialsOf(person.name)}</PersonAvatar>
              {person.editing && (
                <EditingBadge data-testid="collaboration-editing">
                  <EditIcon />
                </EditingBadge>
              )}
            </PersonButton>
          </Tooltip>
          {person.id === announced && label}
        </PersonSlot>
      ))}
      {more > 0 && (
        <PersonButton
          type="button"
          aria-haspopup="menu"
          aria-label={intl.formatMessage({
            id: 'collaboration.show-everybody',
            defaultMessage: 'Show everybody',
          })}
          onClick={(event) => setListAnchor(event.currentTarget)}
        >
          <MoreAvatar>+{more}</MoreAvatar>
        </PersonButton>
      )}
      {!isInSight && label}
      <Menu
        anchorEl={listAnchor}
        open={listAnchor !== undefined && more > 0}
        onClose={() => setListAnchor(undefined)}
      >
        {ordered
          .filter(({ leaving }) => !leaving)
          .map(({ person }) => (
            <MenuItem
              key={person.id}
              onClick={() => {
                setListAnchor(undefined);
                onLocate(person.id);
              }}
            >
              <ListItemIcon>
                <PersonAvatar personColor={person.color} small>
                  {initialsOf(person.name)}
                </PersonAvatar>
              </ListItemIcon>
              <ListItemText primary={nameOf(person)} secondary={roleOf(person)} />
            </MenuItem>
          ))}
      </Menu>
    </PeopleRow>
  );
};

export default Participants;
