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
import type { Designer } from '@wisemapping/mindplot';
import EditorTour from '../../../src/components/editor-tour';
import {
  buildEditorTourLabels,
  buildEditorTourSteps,
} from '../../../src/components/editor-tour/steps';
import { startTour } from '../../../src/components/guided-tour';
import type { TourEnd } from '../../../src/components/guided-tour';

const pause = jest.fn();
const resume = jest.fn();
let mac = false;
jest.mock('@wisemapping/mindplot', () => ({
  DesignerKeyboard: {
    pause: () => pause(),
    resume: () => resume(),
  },
  isMacPlatform: () => mac,
}));

jest.mock('../../../src/components/guided-tour', () => ({
  ...jest.requireActual('../../../src/components/guided-tour'),
  startTour: jest.fn(),
}));
jest.mock('../../../src/components/guided-tour/TourStyles', () => ({
  __esModule: true,
  default: () => <div>tour styles</div>,
}));

const startTourMock = startTour as jest.MockedFunction<typeof startTour>;
const intl = createIntl({ locale: 'en' });

const centralTopic = document.createElementNS('http://www.w3.org/2000/svg', 'g');
const designer = {
  getModel: () => ({
    getCentralTopic: () => ({ get2DElement: () => ({ getNode: () => centralTopic }) }),
  }),
} as unknown as Designer;

// A startTour that waits for the test to say how it went.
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
  const onEnd = (): ((end: TourEnd) => void) => {
    const [, , callback] = startTourMock.mock.calls[0] ?? [];
    return callback ?? (() => undefined);
  };
  return {
    settle: (stop: (() => void) | undefined) => act(async () => settle(stop)),
    fail: (error: Error) => act(async () => fail(error)),
    onEnd,
  };
};

const renderTour = (onEnd: (end: TourEnd) => void = jest.fn()) =>
  render(
    <IntlProvider locale="en">
      <EditorTour designer={designer} onEnd={onEnd} />
    </IntlProvider>,
  );

afterEach(() => {
  jest.clearAllMocks();
  mac = false;
  document.body.innerHTML = '';
});

describe('the editor tour steps', () => {
  it('points at the central topic, the toolbars, undo and share', () => {
    const ids = [
      'editor-toolbar',
      'visualization-toolbar',
      'app-bar-undo-button',
      'app-bar-share-button',
    ];
    const controls = ids.map((id) => {
      const control = document.createElement('div');
      control.setAttribute('data-testid', id);
      document.body.appendChild(control);
      return control;
    });

    const steps = buildEditorTourSteps(designer, intl);

    expect(steps.map((s) => s.element?.())).toEqual([centralTopic, centralTopic, ...controls]);
    expect(steps.map((s) => s.title)).toEqual([
      'Your central idea',
      'Add your ideas',
      'Style and enrich topics',
      'Find your way around',
      'Try things out',
      'Share your map',
    ]);
  });

  it('finds nothing for a control this mode hides', () => {
    const steps = buildEditorTourSteps(designer, intl);
    expect(steps[5]?.element?.()).toBeUndefined();
  });

  it.each([
    [false, 'Ctrl+Z and Ctrl+Shift+Z'],
    [true, '⌘+Z and ⌘+Shift+Z'],
  ])('names the undo keys of the platform (mac: %s)', (isMac, keys) => {
    mac = isMac;
    expect(buildEditorTourSteps(designer, intl)[4]?.description).toContain(keys);
  });

  it('labels the buttons, keeping the progress placeholders for driver.js', () => {
    expect(buildEditorTourLabels(intl)).toEqual({
      next: 'Next',
      previous: 'Back',
      done: 'Done',
      close: 'Close the tour',
      progress: '{{current}} of {{total}}',
    });
  });
});

describe('EditorTour', () => {
  it('pauses the map shortcuts while the tour runs, and reports how it ended', async () => {
    const tour = deferredStart();
    const onEnd = jest.fn();
    renderTour(onEnd);
    await tour.settle(jest.fn());

    expect(pause).toHaveBeenCalledTimes(1);
    expect(resume).not.toHaveBeenCalled();

    act(() => tour.onEnd()('completed'));

    expect(resume).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith('completed');
  });

  it('reports a dismissed tour to the latest callback, without starting over', async () => {
    const tour = deferredStart();
    const first = jest.fn();
    const latest = jest.fn();
    const view = renderTour(first);
    await tour.settle(jest.fn());
    view.rerender(
      <IntlProvider locale="en">
        <EditorTour designer={designer} onEnd={latest} />
      </IntlProvider>,
    );

    act(() => tour.onEnd()('dismissed'));

    expect(startTourMock).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith('dismissed');
  });

  it('takes the tour away when the editor goes, giving the shortcuts back once', async () => {
    const tour = deferredStart();
    const stop = jest.fn();
    const view = renderTour();
    await tour.settle(stop);

    view.unmount();

    expect(stop).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('takes away a tour that starts after the editor went', async () => {
    const tour = deferredStart();
    const stop = jest.fn();
    const view = renderTour();

    view.unmount();
    await tour.settle(stop);

    expect(stop).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('gives the shortcuts back when there is nothing to show', async () => {
    const tour = deferredStart();
    const view = renderTour();
    await tour.settle(undefined);

    expect(resume).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('gives the shortcuts back when the tour can not load', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const tour = deferredStart();
    renderTour();
    await tour.fail(new Error('chunk failed'));

    expect(resume).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('The editor tour could not start:', expect.any(Error));
    error.mockRestore();
  });
});
