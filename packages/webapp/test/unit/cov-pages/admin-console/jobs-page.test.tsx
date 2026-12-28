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

import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import JobsPage from '../../../../src/components/admin-console/jobs-page';
import AppConfig from '../../../../src/classes/app-config';
import type {
  AdminClientInterface,
  AdminJob,
  AdminJobRun,
} from '../../../../src/classes/client/admin-client';
import { defined } from '../../defined';
import { renderWithWrapper } from '../providers';
import { buildAdminClient, MockAdminClient, page } from './fixtures';

const makeRun = (overrides: Partial<AdminJobRun> = {}): AdminJobRun => ({
  id: 1,
  jobId: 'spam-detection',
  status: 'SUCCEEDED',
  trigger: 'SCHEDULE',
  requestedAt: '2026-01-03T00:00:00Z',
  startedAt: '2026-01-03T00:00:00Z',
  durationMs: 189000,
  itemsProcessed: 120,
  itemsChanged: 7,
  ...overrides,
});

const JOBS: AdminJob[] = [
  {
    id: 'spam-detection',
    enabled: true,
    nextRun: '2026-01-04T00:00:00Z',
    lastRun: makeRun(),
  },
  { id: 'history-cleanup', enabled: false },
];

let client: MockAdminClient;

const setup = (jobs: AdminJob[] = JOBS, runs: AdminJobRun[] = [makeRun()], totalPages = 1) => {
  client.getAdminJobs.mockResolvedValue(jobs);
  client.getAdminJobRuns.mockResolvedValue(page(runs, totalPages));
  return renderWithWrapper(<JobsPage />);
};

const tables = async () => {
  const [jobs, runs] = await screen.findAllByRole('table');
  return { jobs: within(defined(jobs)), runs: within(defined(runs)) };
};

describe('JobsPage', () => {
  beforeEach(() => {
    client = buildAdminClient();
    jest
      .spyOn(AppConfig, 'getAdminClient')
      .mockReturnValue(client as unknown as AdminClientInterface);
  });

  test('shows the jobs, and offers to run only those enabled', async () => {
    setup();
    const { jobs } = await tables();

    expect(jobs.getByText('Spam detection')).toBeTruthy();
    expect(jobs.getByText('Finished')).toBeTruthy();
    expect(jobs.getByText('Disabled')).toBeTruthy();
    expect(jobs.getByText('Never')).toBeTruthy();
    const [detection, cleanup] = jobs.getAllByRole<HTMLButtonElement>('button', {
      name: 'Run now',
    });
    expect(defined(detection).disabled).toBe(false);
    expect(defined(cleanup).disabled).toBe(true);
  });

  test('shows how long each run took and what it did', async () => {
    setup(JOBS, [
      makeRun(),
      makeRun({
        id: 2,
        jobId: 'history-cleanup',
        status: 'FAILED',
        trigger: 'MANUAL',
        durationMs: 850,
        itemsProcessed: undefined as never,
        itemsChanged: undefined as never,
        errorMessage: 'Database gone',
      }),
    ]);
    const { runs } = await tables();

    expect(runs.getByText('3m 9s')).toBeTruthy();
    expect(runs.getByText('Marked as spam: 7. Maps checked: 120.')).toBeTruthy();
    expect(runs.getByText('Schedule')).toBeTruthy();
    expect(runs.getByText('850ms')).toBeTruthy();
    expect(runs.getByText('Database gone')).toBeTruthy();
    expect(runs.getByText('Administrator')).toBeTruthy();
    expect(runs.getByText('Failed')).toBeTruthy();
  });

  test('runs a job after confirming it', async () => {
    client.startAdminJob.mockResolvedValue(makeRun({ status: 'QUEUED' }));
    setup();
    const { jobs } = await tables();

    fireEvent.click(defined(jobs.getAllByRole('button', { name: 'Run now' })[0]));
    const dialog = within(await screen.findByRole('dialog'));
    expect(client.startAdminJob).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Run now' }));

    await waitFor(() => expect(client.startAdminJob).toHaveBeenCalledWith('spam-detection'));
    // It is asked for again, to follow the run.
    await waitFor(() => expect(client.getAdminJobs).toHaveBeenCalledTimes(2));
  });

  test('cancelling runs nothing', async () => {
    setup();
    const { jobs } = await tables();

    fireEvent.click(defined(jobs.getAllByRole('button', { name: 'Run now' })[0]));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(client.startAdminJob).not.toHaveBeenCalled();
  });

  test('a job that is running can not be started again', async () => {
    const running: AdminJobRun = {
      id: 5,
      jobId: 'spam-detection',
      status: 'RUNNING',
      trigger: 'MANUAL',
      requestedAt: new Date().toISOString(),
      startedAt: new Date(Date.now() - 65000).toISOString(),
    };
    setup([{ id: 'spam-detection', enabled: true, lastRun: running }], [running]);
    const { jobs, runs } = await tables();

    expect(jobs.getByRole<HTMLButtonElement>('button', { name: 'Run now' }).disabled).toBe(true);
    expect(runs.getByText('Running')).toBeTruthy();
    expect(runs.getByText(/^1m \d+s$/)).toBeTruthy();
  });

  test('tells when a job was not started, and when the jobs do not load', async () => {
    client.startAdminJob.mockRejectedValue({ status: 409 });
    setup();
    const { jobs } = await tables();
    fireEvent.click(defined(jobs.getAllByRole('button', { name: 'Run now' })[0]));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Run now' }),
    );
    expect(
      await screen.findByText('The job was not started. It may be running already.'),
    ).toBeTruthy();
  });

  test('tells when the jobs could not be loaded', async () => {
    client.getAdminJobs.mockRejectedValue({ msg: 'Down' });
    renderWithWrapper(<JobsPage />);

    expect(await screen.findByText('Failed to load the jobs')).toBeTruthy();
    expect(screen.getByText('No runs yet')).toBeTruthy();
  });

  test('filters the history by job, from its first page', async () => {
    setup(JOBS, [makeRun()], 3);
    await tables();
    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    await waitFor(() =>
      expect(client.getAdminJobRuns).toHaveBeenLastCalledWith({
        jobId: undefined,
        page: 1,
        pageSize: 20,
      }),
    );

    fireEvent.mouseDown(await screen.findByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'History cleanup' }));

    await waitFor(() =>
      expect(client.getAdminJobRuns).toHaveBeenLastCalledWith({
        jobId: 'history-cleanup',
        page: 0,
        pageSize: 20,
      }),
    );
  });
});
