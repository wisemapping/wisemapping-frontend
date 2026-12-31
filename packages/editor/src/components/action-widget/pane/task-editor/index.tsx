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
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import { PRIORITIES, taskPercentage } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import Input from '../../input';
import { PriorityButton, ProgressBar, SliderFrame, TaskPanel } from './styled';
import { useSelectedTasks } from './useSelectedTasks';

/** A year being typed goes through 0002, 0020 and 0202: only a whole one is a date to keep. */
const isWholeDate = (value: string): boolean => value >= '1900';

type TaskEditorProps = {
  designer: Designer;
  closeModal: () => void;
};

/** The task of the selected topics: whether they are one, its progress, its priority and the day
 * it is due. */
const TaskEditor = ({ designer, closeModal }: TaskEditorProps): ReactElement => {
  const intl = useIntl();
  const { isTask, isDerived, isSumFixed, isTasksToCentral, progress, priority, dueDate } =
    useSelectedTasks(designer);
  // The date being typed, until it is one or the field is left.
  const [typedDate, setTypedDate] = useState<string>();

  // The progress being dragged: the map gets the one it is left at, which one undo takes back.
  const [draggedProgress, setDraggedProgress] = useState<number>();
  const shownProgress = draggedProgress ?? progress;

  const progressLabel = intl.formatMessage({
    id: 'task-editor.progress',
    defaultMessage: 'Progress',
  });
  const priorityLabel = intl.formatMessage({
    id: 'task-editor.priority',
    defaultMessage: 'Priority',
  });

  const changeProgress = (value: number) => {
    setDraggedProgress(undefined);
    if (value !== progress) {
      designer.setTaskProgress(value);
    }
  };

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
              checked={isTask || isSumFixed}
              disabled={isSumFixed}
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
      <Stack>
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {progressLabel}
          </Typography>
          {shownProgress !== undefined && (
            <Typography variant="body2">{taskPercentage(shownProgress)}</Typography>
          )}
        </Stack>
        <SliderFrame>
          <ProgressBar
            step={10}
            marks
            value={shownProgress ?? 0}
            disabled={isDerived}
            aria-label={progressLabel}
            getAriaValueText={taskPercentage}
            onChange={(_event, value) => setDraggedProgress(Number(value))}
            onChangeCommitted={(_event, value) => changeProgress(Number(value))}
          />
        </SliderFrame>
        {isDerived && (
          <Typography variant="body2" color="text.secondary">
            <FormattedMessage
              id="task-editor.derived"
              defaultMessage="Its progress is worked out from its subtopics."
            />
          </Typography>
        )}
      </Stack>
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
      <FormControlLabel
        control={
          <Checkbox
            size="small"
            checked={isTasksToCentral}
            onChange={(_event, checked) => designer.setTasksToCentral(checked)}
          />
        }
        label={intl.formatMessage({
          id: 'task-editor.tasks-to-central',
          defaultMessage: 'Sum up all the tasks of the map up to the central topic',
        })}
        slotProps={{ typography: { variant: 'body2' } }}
      />
    </TaskPanel>
  );
};

export default TaskEditor;
