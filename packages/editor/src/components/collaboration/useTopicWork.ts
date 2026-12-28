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

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { useIntl } from 'react-intl';
import { $notify } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import type { Collaboration, Refusal, TopicWork } from '../../types/Collaboration';
import { WorkKeeper, type WorkEnds, type WorkInProgress } from './WorkKeeper';

/** Undefined where the map is not edited with anybody else, as in the stories of a panel. */
export const WorkContext = createContext<WorkKeeper | undefined>(undefined);

/** What the user and the others work on, and what of it the server did not accept. */
export const useWorkKeeper = (
  designer: Designer | undefined,
  collaboration: Collaboration | undefined,
): WorkKeeper | undefined => {
  const intl = useIntl();
  const [kept, setKept] = useState<{ designer: Designer; keeper: WorkKeeper }>();
  if (designer && kept?.designer !== designer) {
    setKept({ designer, keeper: new WorkKeeper(designer) });
  }
  const keeper = kept?.keeper;
  const { shared, status, workOn, subscribeLocks, subscribeRefusals } = collaboration ?? {};
  const tell = shared && status === 'editing' ? workOn : undefined;

  useEffect(() => {
    keeper?.share(tell);
    return () => keeper?.share(undefined);
  }, [keeper, tell]);

  useEffect(() => (tell ? keeper?.watchMap() : undefined), [keeper, tell]);

  useEffect(() => {
    if (!designer || !subscribeLocks) {
      return undefined;
    }
    const stop = subscribeLocks((locks) => designer.setLocks(locks));
    return () => {
      stop();
      designer.setLocks([]);
    };
  }, [designer, subscribeLocks]);

  const onRefused = useEffectEvent((refusal: Refusal) => {
    if (refusal === 'work') {
      keeper?.refused();
      return;
    }
    const texts: Record<Exclude<Refusal, 'work'>, string> = {
      size: intl.formatMessage({
        id: 'collaboration.change-too-large',
        defaultMessage:
          'Your last change was undone: it is too large while other people have the map open.',
      }),
      change: intl.formatMessage({
        id: 'collaboration.change-undone',
        defaultMessage:
          'Your last change was undone: somebody else was changing the same part of the map.',
      }),
      content: intl.formatMessage({
        id: 'collaboration.change-not-allowed',
        defaultMessage: 'Your last change was undone: that content is not allowed in a map.',
      }),
      permission: intl.formatMessage({
        id: 'collaboration.change-not-permitted',
        defaultMessage: 'Your last change was undone: you can not edit this map any more.',
      }),
    };
    $notify(texts[refusal]);
  });
  useEffect(() => subscribeRefusals?.(onRefused), [subscribeRefusals]);

  return keeper;
};

/**
 * The user writes in a topic for as long as the component is shown: nobody else can change it. It
 * closes at once when somebody else is already writing there.
 *
 * @returns to be called as the user types.
 */
export const useTopicWork = (
  kind: TopicWork['kind'],
  topicId: number | undefined,
  ends: WorkEnds,
): (() => void) => {
  const keeper = use(WorkContext);
  const progressRef = useRef<WorkInProgress | undefined>(undefined);
  const finish = useEffectEvent(() => ends.finish());
  const cancel = useEffectEvent(() => ends.cancel());

  useEffect(() => {
    if (!keeper || topicId === undefined) {
      return undefined;
    }
    if (keeper.isTaken(topicId)) {
      cancel();
      return undefined;
    }
    const progress = keeper.begin(
      { kind, topics: [topicId] },
      { finish: () => finish(), cancel: () => cancel() },
    );
    progressRef.current = progress;
    return () => {
      progressRef.current = undefined;
      progress.end();
    };
  }, [keeper, kind, topicId]);

  return useCallback(() => progressRef.current?.goOn(), []);
};
