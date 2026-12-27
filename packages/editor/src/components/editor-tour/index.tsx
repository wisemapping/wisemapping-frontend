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
import { useIntl } from 'react-intl';
import { DesignerKeyboard } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import { startTour } from '../guided-tour';
import type { TourEnd } from '../guided-tour';
import TourStyles from '../guided-tour/TourStyles';
import { buildEditorTourLabels, buildEditorTourSteps } from './steps';
import { trackEditorInteraction } from '../../utils/analytics';

type EditorTourProps = {
  /** The designer of the loaded map. */
  designer: Designer;
  /** Runs once, when the user finishes or closes the tour. */
  onEnd: (end: TourEnd) => void;
};

/**
 * Walks a new user through the editor once its map has loaded. The map's keyboard shortcuts
 * are paused meanwhile: the arrow keys and Escape belong to the tour, and Enter or Tab must not
 * add topics behind it.
 */
const EditorTour = ({ designer, onEnd }: EditorTourProps): ReactElement => {
  const intl = useIntl();
  // The host passes a new callback on every render; the tour must not start over for it.
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    let active = true;
    let stopTour: (() => void) | undefined;
    let paused = true;
    DesignerKeyboard.pause();
    const resumeKeyboard = () => {
      if (paused) {
        paused = false;
        DesignerKeyboard.resume();
      }
    };

    trackEditorInteraction('tour_started');
    startTour(buildEditorTourSteps(designer, intl), buildEditorTourLabels(intl), (end) => {
      resumeKeyboard();
      trackEditorInteraction(end === 'completed' ? 'tour_completed' : 'tour_dismissed');
      onEndRef.current(end);
    })
      .then((stop) => {
        if (stop === undefined) {
          // Nothing of the editor on screen to show.
          resumeKeyboard();
        } else if (active) {
          stopTour = stop;
        } else {
          stop();
        }
      })
      .catch((error: unknown) => {
        // A tour that can not load (its chunk failed) must not keep the shortcuts paused.
        console.error('The editor tour could not start:', error);
        resumeKeyboard();
      });

    return () => {
      active = false;
      stopTour?.();
      resumeKeyboard();
    };
  }, [designer, intl]);

  return <TourStyles />;
};

export default EditorTour;
