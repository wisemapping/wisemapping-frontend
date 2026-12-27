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
import { ReactElement, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import { PRIORITIES } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import Input from '../../input';
import { PriorityButton, TaskPanel } from './styled';
import { useSelectedTasks } from './useSelectedTasks';

/** A year being typed goes through 0002, 0020 and 0202: only a whole one is a date to keep. */
const isWholeDate = (value: string): boolean => value >= '1900';

type TaskEditorProps = {
  designer: Designer;
  closeModal: () => void;
};

/** The task of the selected topics: whether they are one, its priority and the day it is due. */
const TaskEditor = ({ designer, closeModal }: TaskEditorProps): ReactElement => {
  const intl = useIntl();
  const { isTask, isDerived, priority, dueDate } = useSelectedTasks(designer);
  // The date being typed, until it is one or the field is left.
  const [typedDate, setTypedDate] = useState<string>();

  const priorityLabel = intl.formatMessage({
    id: 'task-editor.priority',
    defaultMessage: 'Priority',
  });

  const changeDueDate = (value: string) => {
    if (value === '' || isWholeDate(value)) {
      setTypedDate(undefined);
      designer.changeTask({ dueDate: value || undefined });
    } else {
      setTypedDate(value);
    }
  };

  return (
    <TaskPanel>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <FormControlLabel
          control={
            <Switch
              checked={isTask || isDerived}
              disabled={isDerived}
              onChange={() => designer.toggleTask()}
            />
          }
          label={intl.formatMessage({ id: 'task-editor.is-task', defaultMessage: 'Task' })}
        />
        <IconButton
          size="small"
          onClick={closeModal}
          aria-label={intl.formatMessage({ id: 'task-editor.close', defaultMessage: 'Close' })}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      {isDerived && (
        <Typography variant="body2" color="text.secondary">
          <FormattedMessage
            id="task-editor.derived"
            defaultMessage="Its progress is worked out from its subtopics."
          />
        </Typography>
      )}
      <Stack spacing={0.5}>
        <Typography variant="body2" color="text.secondary">
          {priorityLabel}
        </Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          aria-label={priorityLabel}
          value={priority ?? null}
          // Pressing the one in use clears it: MUI then gives null.
          onChange={(_event, value: number | null) =>
            designer.changeTask({ priority: value ?? undefined })
          }
        >
          {PRIORITIES.map((value) => (
            <PriorityButton
              key={value}
              value={value}
              aria-label={intl.formatMessage(
                { id: 'task-editor.priority-value', defaultMessage: 'Priority {value}' },
                { value },
              )}
            >
              {value}
            </PriorityButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      <Input
        type="date"
        size="small"
        fullWidth
        label={intl.formatMessage({ id: 'task-editor.due-date', defaultMessage: 'Due date' })}
        value={typedDate ?? dueDate ?? ''}
        onChange={(event) => changeDueDate(event.target.value)}
        onBlur={() => setTypedDate(undefined)}
        slotProps={{ inputLabel: { shrink: true } }}
      />
    </TaskPanel>
  );
};

export default TaskEditor;
