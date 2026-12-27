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
import { act, render } from '@testing-library/react';
import { createIntl, IntlProvider } from 'react-intl';
import { startTour } from '@wisemapping/editor/components/guided-tour';
import type { TourEnd } from '@wisemapping/editor/components/guided-tour';
import MapsTour, {
  buildMapsTourLabels,
  buildMapsTourSteps,
} from '../../../src/components/maps-page/maps-tour';
import { trackMindmapListAction } from '../../../src/utils/analytics';

jest.mock('@wisemapping/editor/components/guided-tour', () => ({
  ...jest.requireActual('@wisemapping/editor/components/guided-tour'),
  startTour: jest.fn(),
}));
jest.mock('@wisemapping/editor/components/guided-tour/TourStyles', () => ({
  __esModule: true,
  default: () => <div>tour styles</div>,
}));
jest.mock('../../../src/utils/analytics', () => ({ trackMindmapListAction: jest.fn() }));

const startTourMock = startTour as jest.MockedFunction<typeof startTour>;
const intl = createIntl({ locale: 'en' });

const deferredStart = () => {
  let settle: (stop: (() => void) | undefined) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  startTourMock.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        settle = resolve;
        fail = reject;
      }),
  );
  return {
    settle: (stop: (() => void) | undefined) => act(async () => settle(stop)),
    fail: (error: Error) => act(async () => fail(error)),
    end: (end: TourEnd) => act(() => startTourMock.mock.calls[0]?.[2](end)),
  };
};

const renderTour = (onEnd: (end: TourEnd) => void = jest.fn()) =>
  render(
    <IntlProvider locale="en">
      <MapsTour onEnd={onEnd} />
    </IntlProvider>,
  );

afterEach(() => {
  jest.clearAllMocks();
  document.body.innerHTML = '';
});

describe('the maps tour steps', () => {
  it('points at creating, importing, the list, the filters and help', () => {
    const ids = ['create', 'import', 'maps-list-section', 'maps-filters', 'help-button'];
    const controls = ids.map((id) => {
      const control = document.createElement('div');
      control.setAttribute('data-testid', id);
      document.body.appendChild(control);
      return control;
    });

    const steps = buildMapsTourSteps(intl);

    expect(steps.map((s) => s.element?.())).toEqual(controls);
    expect(steps.map((s) => s.title)).toEqual([
      'Create a map',
      'Import your maps',
      'Your maps',
      'Find your maps',
      'Need help?',
    ]);
  });

  it('finds nothing for a control that is not on the page', () => {
    expect(buildMapsTourSteps(intl)[0]?.element?.()).toBeUndefined();
  });

  it('labels the buttons, keeping the progress placeholders for driver.js', () => {
    expect(buildMapsTourLabels(intl).progress).toBe('{{current}} of {{total}}');
  });
});

describe('MapsTour', () => {
  it('reports how the tour ended to the latest callback, without starting over', async () => {
    const tour = deferredStart();
    const first = jest.fn();
    const latest = jest.fn();
    const view = renderTour(first);
    await tour.settle(jest.fn());
    view.rerender(
      <IntlProvider locale="en">
        <MapsTour onEnd={latest} />
      </IntlProvider>,
    );

    tour.end('completed');

    expect(startTourMock).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith('completed');
    expect(trackMindmapListAction).toHaveBeenCalledWith('tour_completed', 'guided_tour');
  });

  it('tracks a dismissed tour', async () => {
    const tour = deferredStart();
    renderTour();
    await tour.settle(jest.fn());

    tour.end('dismissed');

    expect(trackMindmapListAction).toHaveBeenCalledWith('tour_dismissed', 'guided_tour');
  });

  it('takes the tour away when the page goes', async () => {
    const tour = deferredStart();
    const stop = jest.fn();
    const view = renderTour();
    await tour.settle(stop);

    view.unmount();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('takes away a tour that starts after the page went, or never started', async () => {
    const stop = jest.fn();
    const late = deferredStart();
    renderTour().unmount();
    await late.settle(stop);
    expect(stop).toHaveBeenCalledTimes(1);

    const nothing = deferredStart();
    renderTour().unmount();
    await nothing.settle(undefined);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('says so when the tour can not load', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const tour = deferredStart();
    renderTour();
    await tour.fail(new Error('chunk failed'));

    expect(error).toHaveBeenCalledWith('The maps tour could not start:', expect.any(Error));
    error.mockRestore();
  });
});
