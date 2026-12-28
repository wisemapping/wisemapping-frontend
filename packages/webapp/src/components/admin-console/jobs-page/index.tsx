/*
 *    Copyright [2007-2025] [wisemapping]
 *
 *   Licensed under WiseMapping Public License, Version 1.0 (the "License").
 *   It is basically the Apache License, Version 2.0 (the "License") plus the
 *   "powered by wisemapping" text requirement on every single page;
 *   you may obtain a copy of the license at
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RefreshIcon from '@mui/icons-material/Refresh';
import AppConfig from '../../../classes/app-config';
import type { AdminJob, AdminJobRun } from '../../../classes/client/admin-client';
import { useDate } from '../../../classes/app-i18n/dates';
import { formatDuration } from '../shared/formatDuration';
import { useAdminPage, useClampedPage } from '../shared/useAdminPage';
import { FilterBar, PaginationBar, SectionHeader } from '../styled';
import { jobDescription, jobName, runResult, statusLabel, triggerLabel } from './labels';
import { ResultCell, SectionTitle } from './styled';

const PAGE_SIZE = 20;
// Often while a job runs, to follow it.
const ACTIVE_REFRESH_MS = 3000;
const IDLE_REFRESH_MS = 30000;

const STATUS_COLORS = {
  QUEUED: 'default',
  RUNNING: 'info',
  SUCCEEDED: 'success',
  FAILED: 'error',
  INTERRUPTED: 'warning',
} as const;

const isActive = (run: AdminJobRun | undefined): boolean =>
  run?.status === 'QUEUED' || run?.status === 'RUNNING';

const refreshInterval = (runs: (AdminJobRun | undefined)[] | undefined): number =>
  runs?.some(isActive) ? ACTIVE_REFRESH_MS : IDLE_REFRESH_MS;

const JobsPage = (): ReactElement => {
  const intl = useIntl();
  const date = useDate();
  const client = AppConfig.getAdminClient();
  const queryClient = useQueryClient();
  const [jobFilter, setJobFilter] = useState('');
  const [page, setPage] = useAdminPage([jobFilter]);
  const [jobToRun, setJobToRun] = useState<string | undefined>(undefined);

  const jobs = useQuery({
    queryKey: ['adminJobs'],
    queryFn: () => client.getAdminJobs(),
    refetchInterval: ({ state }) => refreshInterval(state.data?.map((job) => job.lastRun)),
  });
  const runs = useQuery({
    queryKey: ['adminJobRuns', jobFilter, page],
    queryFn: () =>
      client.getAdminJobRuns({
        jobId: jobFilter || undefined,
        page: page - 1,
        pageSize: PAGE_SIZE,
      }),
    refetchInterval: ({ state }) => refreshInterval(state.data?.data),
  });
  useClampedPage(page, setPage, runs.data?.totalPages);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['adminJobs'] });
    queryClient.invalidateQueries({ queryKey: ['adminJobRuns'] });
  };

  const startJob = useMutation({
    mutationFn: (jobId: string) => client.startAdminJob(jobId),
    // Also when it was refused: somebody else may have started it.
    onSettled: refresh,
  });

  const handleConfirm = () => {
    if (jobToRun !== undefined) {
      startJob.mutate(jobToRun);
    }
    setJobToRun(undefined);
  };

  const formatDate = (value: string | undefined): string =>
    value === undefined ? '—' : date(value).format('LLL');

  // A run that has not finished shows the time it takes so far, as of the last answer.
  const durationOf = (run: AdminJobRun, asOf: number): string => {
    if (run.durationMs !== undefined) {
      return formatDuration(intl, run.durationMs);
    }
    return run.status === 'RUNNING' && run.startedAt
      ? formatDuration(intl, asOf - Date.parse(run.startedAt))
      : '—';
  };

  const statusChip = (run: AdminJobRun): ReactElement => (
    <Chip
      size="small"
      label={statusLabel(intl, run.status)}
      color={STATUS_COLORS[run.status] ?? 'default'}
    />
  );

  const lastRunCell = ({ lastRun }: AdminJob): ReactElement =>
    lastRun ? (
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        {statusChip(lastRun)}
        <Typography variant="body2">
          {formatDate(lastRun.startedAt ?? lastRun.requestedAt)}
        </Typography>
      </Box>
    ) : (
      <FormattedMessage id="admin.jobs.never" defaultMessage="Never" />
    );

  if (jobs.isLoading || runs.isLoading) {
    return (
      <Box sx={{ p: 3 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <SectionHeader>
        <Typography variant="h5" component="h1">
          <FormattedMessage id="admin.jobs.title" defaultMessage="Scheduled Jobs" />
        </Typography>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={refresh}>
          <FormattedMessage id="common.refresh" defaultMessage="Refresh" />
        </Button>
      </SectionHeader>

      {(jobs.error || runs.error) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <FormattedMessage id="admin.jobs.error" defaultMessage="Failed to load the jobs" />
        </Alert>
      )}
      {startJob.isError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => startJob.reset()}>
          <FormattedMessage
            id="admin.jobs.start-error"
            defaultMessage="The job was not started. It may be running already."
          />
        </Alert>
      )}

      <TableContainer component={Paper} sx={{ mb: 4 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.job" defaultMessage="Job" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.next-run" defaultMessage="Next run" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.last-run" defaultMessage="Last run" />
              </TableCell>
              <TableCell align="right">
                <FormattedMessage id="admin.maps.table.actions" defaultMessage="Actions" />
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {jobs.data?.map((job) => (
              <TableRow key={job.id}>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 'fontWeightMedium' }}>
                    {jobName(intl, job.id)}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {jobDescription(intl, job.id)}
                  </Typography>
                </TableCell>
                <TableCell>
                  {job.enabled ? (
                    formatDate(job.nextRun)
                  ) : (
                    <FormattedMessage id="admin.jobs.disabled" defaultMessage="Disabled" />
                  )}
                </TableCell>
                <TableCell>{lastRunCell(job)}</TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<PlayArrowIcon />}
                    disabled={!job.enabled || isActive(job.lastRun) || startJob.isPending}
                    onClick={() => setJobToRun(job.id)}
                  >
                    <FormattedMessage id="admin.jobs.run-now" defaultMessage="Run now" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <SectionTitle variant="h6" component="h2">
        <FormattedMessage id="admin.jobs.history" defaultMessage="Run history" />
      </SectionTitle>
      <FilterBar gutter={2}>
        <FormControl size="small" sx={{ minWidth: 260 }}>
          <InputLabel id="job-filter-label" shrink>
            <FormattedMessage id="admin.jobs.table.job" defaultMessage="Job" />
          </InputLabel>
          <Select
            labelId="job-filter-label"
            displayEmpty
            notched
            value={jobFilter}
            label={intl.formatMessage({ id: 'admin.jobs.table.job', defaultMessage: 'Job' })}
            onChange={(event) => setJobFilter(event.target.value)}
          >
            <MenuItem value="">
              <FormattedMessage id="admin.jobs.all" defaultMessage="All jobs" />
            </MenuItem>
            {jobs.data?.map((job) => (
              <MenuItem key={job.id} value={job.id}>
                {jobName(intl, job.id)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </FilterBar>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.job" defaultMessage="Job" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.started" defaultMessage="Started" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.duration" defaultMessage="Duration" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.trigger" defaultMessage="Started by" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.status" defaultMessage="Status" />
              </TableCell>
              <TableCell>
                <FormattedMessage id="admin.jobs.table.result" defaultMessage="Result" />
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {runs.data?.data.map((run) => (
              <TableRow key={run.id}>
                <TableCell>{jobName(intl, run.jobId)}</TableCell>
                <TableCell>{formatDate(run.startedAt)}</TableCell>
                <TableCell>{durationOf(run, runs.dataUpdatedAt)}</TableCell>
                <TableCell>{triggerLabel(intl, run.trigger)}</TableCell>
                <TableCell>{statusChip(run)}</TableCell>
                <ResultCell>{runResult(intl, run)}</ResultCell>
              </TableRow>
            ))}
            {runs.data?.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} align="center">
                  <FormattedMessage id="admin.jobs.no-runs" defaultMessage="No runs yet" />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      {(runs.data?.totalPages ?? 0) > 1 && (
        <PaginationBar>
          <Pagination
            count={runs.data?.totalPages ?? 1}
            page={page}
            onChange={(_event, value) => setPage(value)}
            color="primary"
            variant="outlined"
            shape="rounded"
          />
        </PaginationBar>
      )}

      <Dialog open={jobToRun !== undefined} onClose={() => setJobToRun(undefined)}>
        <DialogTitle>
          <FormattedMessage id="admin.jobs.confirm.title" defaultMessage="Run this job now?" />
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1 }}>{jobToRun && jobName(intl, jobToRun)}</Typography>
          <DialogContentText>{jobToRun && jobDescription(intl, jobToRun)}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setJobToRun(undefined)}>
            <FormattedMessage id="admin.cancel" defaultMessage="Cancel" />
          </Button>
          <Button variant="contained" onClick={handleConfirm}>
            <FormattedMessage id="admin.jobs.run-now" defaultMessage="Run now" />
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default JobsPage;
