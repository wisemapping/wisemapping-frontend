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
import { ReactElement, useEffect, useRef } from 'react';
import { IntlShape, useIntl } from 'react-intl';
// By path: the editor's entry point would put the whole editor in the maps list's chunk.
import { startTour } from '@wisemapping/editor/components/guided-tour';
import type { TourEnd, TourLabels, TourStep } from '@wisemapping/editor/components/guided-tour';
import TourStyles from '@wisemapping/editor/components/guided-tour/TourStyles';
import { trackMindmapListAction } from '../../../utils/analytics';

const byTestId = (testId: string) => (): Element | undefined =>
  document.querySelector(`[data-testid="${testId}"]`) ?? undefined;

/** The labels of the tour's buttons, in the user's language. */
export const buildMapsTourLabels = (intl: IntlShape): TourLabels => ({
  next: intl.formatMessage({ id: 'maps-tour.next', defaultMessage: 'Next' }),
  previous: intl.formatMessage({ id: 'maps-tour.previous', defaultMessage: 'Back' }),
  done: intl.formatMessage({ id: 'maps-tour.done', defaultMessage: 'Done' }),
  close: intl.formatMessage({ id: 'maps-tour.close', defaultMessage: 'Close the tour' }),
  progress: intl.formatMessage(
    { id: 'maps-tour.progress', defaultMessage: '{current} of {total}' },
    { current: '{{current}}', total: '{{total}}' },
  ),
});

/** The maps list's tour: where maps are created, found and helped with. */
export const buildMapsTourSteps = (intl: IntlShape): TourStep[] => [
  {
    element: byTestId('create'),
    side: 'bottom',
    align: 'start',
    title: intl.formatMessage({ id: 'maps-tour.create.title', defaultMessage: 'Create a map' }),
    description: intl.formatMessage({
      id: 'maps-tour.create.description',
      defaultMessage: 'Start a new mind map here. Give it a name, and it opens in the editor.',
    }),
  },
  {
    element: byTestId('import'),
    side: 'bottom',
    align: 'start',
    title: intl.formatMessage({ id: 'maps-tour.import.title', defaultMessage: 'Import your maps' }),
    description: intl.formatMessage({
      id: 'maps-tour.import.description',
      defaultMessage:
        'Bring in maps made with other tools, such as FreeMind, MindManager, XMind or OPML outlines.',
    }),
  },
  {
    element: byTestId('maps-list-section'),
    side: 'top',
    title: intl.formatMessage({ id: 'maps-tour.list.title', defaultMessage: 'Your maps' }),
    description: intl.formatMessage({
      id: 'maps-tour.list.description',
      defaultMessage:
        'Your maps are listed here. Open one to edit it, or use its menu to share, duplicate, label or export it.',
    }),
  },
  {
    element: byTestId('maps-filters'),
    side: 'right',
    title: intl.formatMessage({ id: 'maps-tour.filters.title', defaultMessage: 'Find your maps' }),
    description: intl.formatMessage({
      id: 'maps-tour.filters.description',
      defaultMessage:
        'Show only your own maps, your starred ones, those shared with you or the public ones, and organise them with labels.',
    }),
  },
  {
    element: byTestId('help-button'),
    side: 'top',
    align: 'end',
    title: intl.formatMessage({ id: 'maps-tour.help.title', defaultMessage: 'Need help?' }),
    description: intl.formatMessage({
      id: 'maps-tour.help.description',
      defaultMessage: 'Find support here, and take this tour again whenever you like.',
    }),
  },
];

type MapsTourProps = {
  /** Runs once, when the user finishes or closes the tour. */
  onEnd: (end: TourEnd) => void;
};

const MapsTour = ({ onEnd }: MapsTourProps): ReactElement => {
  const intl = useIntl();
  // The page passes a new callback on every render; the tour must not start over for it.
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    let active = true;
    let stopTour: (() => void) | undefined;
    trackMindmapListAction('tour_started', 'guided_tour');
    startTour(buildMapsTourSteps(intl), buildMapsTourLabels(intl), (end) => {
      trackMindmapListAction(
        end === 'completed' ? 'tour_completed' : 'tour_dismissed',
        'guided_tour',
      );
      onEndRef.current(end);
    })
      .then((stop) => {
        if (active) {
          stopTour = stop;
        } else {
          stop?.();
        }
      })
      .catch((error: unknown) => {
        console.error('The maps tour could not start:', error);
      });
    return () => {
      active = false;
      stopTour?.();
    };
  }, [intl]);

  return <TourStyles />;
};

export default MapsTour;
