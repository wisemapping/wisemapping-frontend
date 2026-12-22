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

/**
 * @jest-environment jsdom
 */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import PresentationControls from '../../../src/components/presentation';
import type { PresentationControls as Controls } from '../../../src/hooks/usePresentation';
import { renderPane } from '../cov-panes/helpers';

const controls = (overrides: Partial<Controls> = {}): Controls => ({
  current: { slide: 2, count: 7 },
  start: jest.fn(),
  stop: jest.fn(),
  next: jest.fn(),
  previous: jest.fn(),
  fullscreen: false,
  toggleFullscreen: jest.fn(),
  ...overrides,
});

describe('PresentationControls', () => {
  it('draws nothing when not presenting', () => {
    const { container } = renderPane(
      <PresentationControls controls={controls({ current: undefined })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the slide out of how many there are', () => {
    renderPane(<PresentationControls controls={controls()} />);
    expect(screen.getByRole('toolbar', { name: 'Presentation' })).toHaveTextContent('3 / 7');
  });

  it('goes back, forward and ends with its buttons', () => {
    const given = controls();
    renderPane(<PresentationControls controls={given} />);

    fireEvent.click(screen.getByRole('button', { name: 'Previous slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next slide' }));
    fireEvent.click(screen.getByRole('button', { name: 'End presentation (Esc)' }));
    expect(given.previous).toHaveBeenCalledTimes(1);
    expect(given.next).toHaveBeenCalledTimes(1);
    expect(given.stop).toHaveBeenCalledTimes(1);
  });

  it('goes forward on a click anywhere on the map', () => {
    const given = controls();
    renderPane(<PresentationControls controls={given} />);
    fireEvent.click(screen.getByTestId('presentation-overlay'));
    expect(given.next).toHaveBeenCalledTimes(1);
  });

  it('can not go back from the first slide, nor forward from the last', () => {
    const { rerender } = renderPane(
      <PresentationControls controls={controls({ current: { slide: 0, count: 3 } })} />,
    );
    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeEnabled();

    rerender(<PresentationControls controls={controls({ current: { slide: 2, count: 3 } })} />);
    expect(screen.getByRole('button', { name: 'Previous slide' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next slide' })).toBeDisabled();
  });

  it('enters and leaves full screen', () => {
    const given = controls();
    const { rerender } = renderPane(<PresentationControls controls={given} />);
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(given.toggleFullscreen).toHaveBeenCalledTimes(1);

    rerender(<PresentationControls controls={{ ...given, fullscreen: true }} />);
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeInTheDocument();
  });

  it('offers no full screen where the page can not go full screen', () => {
    renderPane(<PresentationControls controls={controls({ toggleFullscreen: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Full screen' })).not.toBeInTheDocument();
  });

  it('tells the fit which edge of the canvas it covers', () => {
    renderPane(<PresentationControls controls={controls()} />);
    expect(screen.getByRole('toolbar')).toHaveAttribute('data-canvas-inset', 'bottom');
  });
});
