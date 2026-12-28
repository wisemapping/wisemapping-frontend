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

import type { Designer, Typing } from '@wisemapping/mindplot';
import isEqual from 'lodash/isEqual';
import type { TopicWork } from '../../types/Collaboration';

/** Without typing for this long, what is being written is finished for the rest to go on. */
export const IDLE_MS = 60000;

export type WorkEnds = {
  /** Keeps what is done, and closes. */
  finish: () => void;
  /** Closes without a change: somebody else was first. */
  cancel: () => void;
};

export type WorkInProgress = {
  /** The user goes on, maybe elsewhere. */
  goOn: (work?: TopicWork) => void;
  end: () => void;
};

type Entry = WorkEnds & { work: TopicWork };

/**
 * What the user works on now: a text, a note or a link being written, or a topic being dragged.
 * While others edit the map too, nobody else can change it, for as long as the user goes on.
 */
export class WorkKeeper {
  /** The last one is what the user does: a note is written from the text of its row, still open. */
  private entries: Entry[] = [];

  private tell: ((work: TopicWork | undefined) => void) | undefined;

  private told: TopicWork | undefined;

  private idleTimer: number | undefined;

  constructor(private readonly designer: Designer) {}

  /** @param tell tells the others what the user works on, or undefined when nobody else edits. */
  share(tell: ((work: TopicWork | undefined) => void) | undefined): void {
    this.tell = tell;
    this.told = undefined;
    this.changed();
  }

  /** Whether somebody else is writing in the topic. The user is told so. */
  isTaken(topicId: number): boolean {
    return this.designer.isContentLocked(topicId);
  }

  begin(work: TopicWork, ends: WorkEnds): WorkInProgress {
    const entry: Entry = { work, ...ends };
    this.entries.push(entry);
    this.changed();
    return {
      goOn: (next) => {
        if (this.entries.includes(entry)) {
          entry.work = next ?? entry.work;
          this.changed();
        }
      },
      end: () => {
        if (this.entries.includes(entry)) {
          this.entries = this.entries.filter((other) => other !== entry);
          this.changed();
        }
      },
    };
  }

  /** Somebody else got first to what the user had just begun. */
  refused(): void {
    const entry = this.current();
    if (!entry) {
      return;
    }
    entry.cancel();
    const [topicId] = entry.work.topics;
    if (topicId !== undefined) {
      // Both tell the user who it is.
      if (entry.work.kind === 'drag') {
        this.designer.isBranchLocked(topicId);
      } else {
        this.designer.isContentLocked(topicId);
      }
    }
  }

  /** Follows the text box and the drags of the map. Returns how to stop. */
  watchMap(): () => void {
    const { designer } = this;
    let text: { topicId: number; progress: WorkInProgress } | undefined;
    let drag: WorkInProgress | undefined;

    const onTextEdit = ({ typing }: { typing: Typing | undefined }) => {
      if (typing && text?.topicId === typing.topicId) {
        text.progress.goOn();
        return;
      }
      text?.progress.end();
      text = typing && {
        topicId: typing.topicId,
        progress: this.begin(
          { kind: 'text', topics: [typing.topicId] },
          { finish: () => designer.commitTextEdit(), cancel: () => designer.cancelEdition() },
        ),
      };
    };
    const onDrag = (event: {
      drag: { topicId: number; target: number | undefined } | undefined;
    }) => {
      if (!event.drag) {
        drag?.end();
        drag = undefined;
        return;
      }
      const work: TopicWork = {
        kind: 'drag',
        topics: [event.drag.topicId],
        target: event.drag.target,
      };
      const cancel = () => designer.cancelEdition();
      if (drag) {
        drag.goOn(work);
      } else {
        drag = this.begin(work, { finish: cancel, cancel });
      }
    };

    designer.addEvent('textEdit', onTextEdit);
    designer.addEvent('topicDrag', onDrag);
    return () => {
      designer.removeEvent('textEdit', onTextEdit);
      designer.removeEvent('topicDrag', onDrag);
      text?.progress.end();
      drag?.end();
    };
  }

  private current(): Entry | undefined {
    return this.entries[this.entries.length - 1];
  }

  private changed(): void {
    window.clearTimeout(this.idleTimer);
    const { tell } = this;
    if (!tell) {
      return;
    }
    const entry = this.current();
    if (!isEqual(entry?.work, this.told)) {
      this.told = entry?.work;
      tell(this.told);
    }
    if (entry) {
      this.idleTimer = window.setTimeout(() => entry.finish(), IDLE_MS);
    }
  }
}
