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

import type { ReactElement } from 'react';
import { useIntl } from 'react-intl';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import CloseIcon from '@mui/icons-material/Close';
import type { PresentationControls as Controls } from '../../hooks/usePresentation';
import { CANVAS_INSET_ATTRIBUTE } from '../../hooks/useCanvasViewportInsets';
import { PresentationBar, PresentationCounter, PresentationOverlay } from './styled';

type ControlButtonProps = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactElement;
};

const ControlButton = ({ label, onClick, disabled, children }: ControlButtonProps) => (
  <Tooltip title={label} placement="top">
    {/* A disabled button fires no events: the span keeps the tooltip working. */}
    <span>
      <IconButton aria-label={label} onClick={onClick} disabled={disabled ?? false} size="small">
        {children}
      </IconButton>
    </span>
  </Tooltip>
);

type PresentationControlsProps = {
  controls: Controls;
};

/** While presenting: the layer over the map that advances on a click, and the presenter's bar. */
const PresentationControls = ({ controls }: PresentationControlsProps): ReactElement | null => {
  const intl = useIntl();
  const { current } = controls;
  if (!current) {
    return null;
  }
  const last = current.slide === current.count - 1;

  return (
    <>
      <PresentationOverlay data-testid="presentation-overlay" onClick={controls.next} />
      <PresentationBar
        role="toolbar"
        elevation={3}
        aria-label={intl.formatMessage({
          id: 'presentation.controls',
          defaultMessage: 'Presentation',
        })}
        {...{ [CANVAS_INSET_ATTRIBUTE]: 'bottom' }}
      >
        <ControlButton
          label={intl.formatMessage({
            id: 'presentation.previous',
            defaultMessage: 'Previous slide',
          })}
          onClick={controls.previous}
          disabled={current.slide === 0}
        >
          <NavigateBeforeIcon />
        </ControlButton>
        <PresentationCounter variant="body2" aria-live="polite">
          {intl.formatMessage(
            { id: 'presentation.counter', defaultMessage: '{slide} / {count}' },
            { slide: current.slide + 1, count: current.count },
          )}
        </PresentationCounter>
        <ControlButton
          label={intl.formatMessage({ id: 'presentation.next', defaultMessage: 'Next slide' })}
          onClick={controls.next}
          disabled={last}
        >
          <NavigateNextIcon />
        </ControlButton>
        {controls.toggleFullscreen && (
          <ControlButton
            label={
              controls.fullscreen
                ? intl.formatMessage({
                    id: 'presentation.exit-fullscreen',
                    defaultMessage: 'Exit full screen',
                  })
                : intl.formatMessage({
                    id: 'presentation.fullscreen',
                    defaultMessage: 'Full screen',
                  })
            }
            onClick={controls.toggleFullscreen}
          >
            {controls.fullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          </ControlButton>
        )}
        <ControlButton
          label={intl.formatMessage({
            id: 'presentation.stop',
            defaultMessage: 'End presentation (Esc)',
          })}
          onClick={controls.stop}
        >
          <CloseIcon />
        </ControlButton>
      </PresentationBar>
    </>
  );
};

export default PresentationControls;
