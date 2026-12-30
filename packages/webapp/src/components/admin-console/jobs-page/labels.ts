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

import type { IntlShape } from 'react-intl';
import type { AdminJobRun } from '../../../classes/client/admin-client';

// The backend names the jobs, statuses and triggers with codes; one added there later shows as is.

export const jobName = (intl: IntlShape, jobId: string): string => {
  switch (jobId) {
    case 'spam-detection':
      return intl.formatMessage({
        id: 'admin.jobs.name.spam-detection',
        defaultMessage: 'Spam detection',
      });
    case 'spam-user-suspension':
      return intl.formatMessage({
        id: 'admin.jobs.name.spam-user-suspension',
        defaultMessage: 'Suspension of spam accounts',
      });
    case 'inactive-user-suspension':
      return intl.formatMessage({
        id: 'admin.jobs.name.inactive-user-suspension',
        defaultMessage: 'Suspension of inactive accounts',
      });
    case 'inactive-mindmap-migration':
      return intl.formatMessage({
        id: 'admin.jobs.name.inactive-mindmap-migration',
        defaultMessage: 'Archive of inactive maps',
      });
    case 'history-cleanup':
      return intl.formatMessage({
        id: 'admin.jobs.name.history-cleanup',
        defaultMessage: 'History cleanup',
      });
    case 'map-content-sweep':
      return intl.formatMessage({
        id: 'admin.jobs.name.map-content-sweep',
        defaultMessage: 'Cleanup of unused bucket files',
      });
    case 'map-content-reconcile':
      return intl.formatMessage({
        id: 'admin.jobs.name.map-content-reconcile',
        defaultMessage: 'Check for orphan files in the bucket',
      });
    case 'map-content-migration':
      return intl.formatMessage({
        id: 'admin.jobs.name.map-content-migration',
        defaultMessage: 'Move of unopened maps to the bucket',
      });
    case 'map-content-release-database':
      return intl.formatMessage({
        id: 'admin.jobs.name.map-content-release-database',
        defaultMessage: 'Removal of the database copies',
      });
    default:
      return jobId;
  }
};

export const jobDescription = (intl: IntlShape, jobId: string): string => {
  switch (jobId) {
    case 'spam-detection':
      return intl.formatMessage({
        id: 'admin.jobs.description.spam-detection',
        defaultMessage: 'Checks the public maps not checked yet and marks the ones that are spam.',
      });
    case 'spam-user-suspension':
      return intl.formatMessage({
        id: 'admin.jobs.description.spam-user-suspension',
        defaultMessage:
          'Suspends the recent accounts with several spam maps, or with mostly spam among their public ones.',
      });
    case 'inactive-user-suspension':
      return intl.formatMessage({
        id: 'admin.jobs.description.inactive-user-suspension',
        defaultMessage: 'Suspends the accounts not used for years.',
      });
    case 'inactive-mindmap-migration':
      return intl.formatMessage({
        id: 'admin.jobs.description.inactive-mindmap-migration',
        defaultMessage: 'Moves the maps of the accounts suspended for inactivity to the archive.',
      });
    case 'history-cleanup':
      return intl.formatMessage({
        id: 'admin.jobs.description.history-cleanup',
        defaultMessage: 'Deletes old versions from the history of the maps.',
      });
    case 'map-content-sweep':
      return intl.formatMessage({
        id: 'admin.jobs.description.map-content-sweep',
        defaultMessage:
          'Keeps the bucket free of contents that nobody uses any more, such as those of deleted maps. When a save, a history cleanup or a deletion replaces a file, it deletes that file 15 minutes later. Runs by itself every 15 minutes.',
      });
    case 'map-content-reconcile':
      return intl.formatMessage({
        id: 'admin.jobs.description.map-content-reconcile',
        defaultMessage:
          'Finds the files that a failure left in the bucket, such as a server that stopped in the middle of a save: files that no map points to. By default it only reports them. Runs by itself on the first of each month.',
      });
    case 'map-content-migration':
      return intl.formatMessage({
        id: 'admin.jobs.description.map-content-migration',
        defaultMessage:
          'Brings into the bucket the maps that nobody opens, as the ones people open move by themselves. It copies them, the most recently edited first, and the database keeps its copy. Run it by hand after the history cleanup: each run lasts at most 3 hours and continues where the last one stopped.',
      });
    case 'map-content-release-database':
      return intl.formatMessage({
        id: 'admin.jobs.description.map-content-release-database',
        defaultMessage:
          'Frees the space the maps take in the database, once they are in the bucket. For each map whose bucket file holds exactly the same content, it empties the database copy. Run it by hand after the move, and only once the bucket is there to stay: afterwards those maps open only from the bucket.',
      });
    default:
      return '';
  }
};

/** What a run did, or why it failed. */
export const runResult = (intl: IntlShape, run: AdminJobRun): string => {
  if (run.errorMessage) {
    return run.errorMessage;
  }
  if (run.itemsChanged === undefined) {
    return '';
  }
  const changed = intl.formatNumber(run.itemsChanged);
  const processed = intl.formatNumber(run.itemsProcessed ?? 0);
  switch (run.jobId) {
    case 'spam-detection':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.spam-detection',
          defaultMessage: 'Marked as spam: {changed}. Maps checked: {processed}.',
        },
        { changed, processed },
      );
    case 'spam-user-suspension':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.spam-user-suspension',
          defaultMessage: 'Accounts suspended: {changed}',
        },
        { changed },
      );
    case 'inactive-user-suspension':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.inactive-user-suspension',
          defaultMessage: 'Accounts suspended: {changed}. Accounts checked: {processed}.',
        },
        { changed, processed },
      );
    case 'inactive-mindmap-migration':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.inactive-mindmap-migration',
          defaultMessage: 'Maps archived: {changed}. Accounts checked: {processed}.',
        },
        { changed, processed },
      );
    case 'history-cleanup':
      return intl.formatMessage(
        { id: 'admin.jobs.result.history-cleanup', defaultMessage: 'Versions deleted: {changed}' },
        { changed },
      );
    case 'map-content-sweep':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.map-content-sweep',
          defaultMessage: 'Files deleted: {changed}. Files checked: {processed}.',
        },
        { changed, processed },
      );
    case 'map-content-reconcile':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.map-content-reconcile',
          defaultMessage: 'Sent for deletion: {changed}. Files in the bucket: {processed}.',
        },
        { changed, processed },
      );
    case 'map-content-migration':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.map-content-migration',
          defaultMessage: 'Contents moved: {changed}. Maps checked: {processed}.',
        },
        { changed, processed },
      );
    case 'map-content-release-database':
      return intl.formatMessage(
        {
          id: 'admin.jobs.result.map-content-release-database',
          defaultMessage: 'Copies released: {changed}. Contents checked: {processed}.',
        },
        { changed, processed },
      );
    default:
      return changed;
  }
};

export const statusLabel = (intl: IntlShape, status: AdminJobRun['status']): string => {
  switch (status) {
    case 'QUEUED':
      return intl.formatMessage({ id: 'admin.jobs.status.queued', defaultMessage: 'Waiting' });
    case 'RUNNING':
      return intl.formatMessage({ id: 'admin.jobs.status.running', defaultMessage: 'Running' });
    case 'SUCCEEDED':
      return intl.formatMessage({ id: 'admin.jobs.status.succeeded', defaultMessage: 'Finished' });
    case 'FAILED':
      return intl.formatMessage({ id: 'admin.jobs.status.failed', defaultMessage: 'Failed' });
    case 'INTERRUPTED':
      return intl.formatMessage({
        id: 'admin.jobs.status.interrupted',
        defaultMessage: 'Interrupted',
      });
    default:
      return status;
  }
};

export const triggerLabel = (intl: IntlShape, trigger: AdminJobRun['trigger']): string => {
  switch (trigger) {
    case 'SCHEDULE':
      return intl.formatMessage({ id: 'admin.jobs.trigger.schedule', defaultMessage: 'Schedule' });
    case 'STARTUP':
      return intl.formatMessage({
        id: 'admin.jobs.trigger.startup',
        defaultMessage: 'Server start',
      });
    case 'MANUAL':
      return intl.formatMessage({
        id: 'admin.jobs.trigger.manual',
        defaultMessage: 'Administrator',
      });
    default:
      return trigger;
  }
};
