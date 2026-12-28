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

import { ReactElement } from 'react';
import { useIntl } from 'react-intl';
import Button from '@mui/material/Button';
import type { Collaboration } from '../../types/Collaboration';
import { Notice } from './styled';

type RoomNoticeProps = {
  collaboration: Collaboration;
};

/** Why the map can not be edited now, and what the user can do about it. */
const RoomNotice = ({
  collaboration: {
    people,
    me,
    status,
    shared,
    seat,
    editorName,
    becameEditor,
    startEditing,
    loadLatest,
  },
}: RoomNoticeProps): ReactElement | null => {
  const intl = useIntl();

  if (status === 'outdated') {
    const user = people.find(({ id }) => id === me);
    const canEdit = user?.canEdit ?? true;
    // Back after a cut, the user may be the editor again: it was somebody else before.
    const takenBy = seat === 'held' && canEdit && !user?.editing ? editorName : undefined;
    return (
      <Notice role="status" elevation={3} className="no-print" data-testid="collaboration-notice">
        {!canEdit &&
          intl.formatMessage({
            id: 'collaboration.outdated-viewer',
            defaultMessage: 'You can only view this map now. Your last changes were not saved.',
          })}
        {canEdit &&
          (takenBy
            ? intl.formatMessage(
                {
                  id: 'collaboration.outdated-by',
                  defaultMessage: '{name} is editing now. Your last changes were not saved.',
                },
                { name: takenBy },
              )
            : intl.formatMessage({
                id: 'collaboration.outdated',
                defaultMessage: 'Somebody else changed the map. Your last changes were not saved.',
              }))}
        <Button size="small" variant="contained" onClick={loadLatest}>
          {intl.formatMessage({
            id: 'collaboration.load-latest',
            defaultMessage: 'Load latest version',
          })}
        </Button>
      </Notice>
    );
  }

  if (status === 'editing') {
    return becameEditor ? (
      <Notice role="status" elevation={3} className="no-print" data-testid="collaboration-notice">
        {intl.formatMessage({
          id: 'collaboration.became-editor',
          defaultMessage: 'Nobody else is editing, so you can edit this map now.',
        })}
      </Notice>
    ) : null;
  }

  if (shared) {
    return (
      <Notice role="status" elevation={3} className="no-print" data-testid="collaboration-notice">
        {intl.formatMessage({
          id: 'collaboration.viewing-shared',
          defaultMessage: 'You can view this map. Changes appear here as they are made.',
        })}
      </Notice>
    );
  }

  // Somebody who can only view the map is told who edits it, not that nobody does.
  if (seat === 'free' && !startEditing) {
    return null;
  }

  const name = editorName ?? '';
  const canEdit = people.find(({ id }) => id === me)?.canEdit ?? false;
  return (
    <Notice role="status" elevation={3} className="no-print" data-testid="collaboration-notice">
      {seat === 'free' &&
        intl.formatMessage({ id: 'collaboration.nobody', defaultMessage: 'Nobody is editing' })}
      {seat === 'held' &&
        (canEdit
          ? intl.formatMessage(
              {
                id: 'collaboration.is-editing-wait',
                defaultMessage:
                  '{name} is editing. Only one person can edit at a time, so you can edit once they leave.',
              },
              { name },
            )
          : intl.formatMessage(
              {
                id: 'collaboration.is-editing-view',
                defaultMessage: '{name} is editing. Their changes appear here as they are made.',
              },
              { name },
            ))}
      {seat === 'leaving' &&
        (canEdit
          ? intl.formatMessage(
              {
                id: 'collaboration.left-wait',
                defaultMessage:
                  "{name} left. If they don't come back, you can edit in a few seconds.",
              },
              { name },
            )
          : intl.formatMessage(
              { id: 'collaboration.left', defaultMessage: '{name} left' },
              { name },
            ))}
      {startEditing && (
        <Button size="small" variant="contained" onClick={startEditing}>
          {intl.formatMessage({
            id: 'collaboration.start-editing',
            defaultMessage: 'Start editing',
          })}
        </Button>
      )}
    </Notice>
  );
};

export default RoomNotice;
