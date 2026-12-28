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
import { render } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import type { Config, DriveStep } from 'driver.js';
import { resolveSteps, startTour, TOUR_POPOVER_CLASS } from '../../../src/components/guided-tour';
import type { TourLabels, TourStep } from '../../../src/components/guided-tour';
import TourStyles from '../../../src/components/guided-tour/TourStyles';
import { createGuidedTourStyles } from '../../../src/theme/guided-tour';

const drive = jest.fn();
const destroy = jest.fn();
let config: Config | undefined;
jest.mock('driver.js', () => ({
  driver: (c: Config) => {
    config = c;
    return { drive, destroy };
  },
}));

const labels: TourLabels = {
  next: 'Next',
  previous: 'Back',
  done: 'Done',
  close: 'Close the tour',
  progress: '{{current}} of {{total}}',
};

// jsdom lays nothing out: an element on screen is one that says it has a size.
const element = (width = 120, height = 40, attached = true): Element => {
  const result = document.createElement('div');
  if (attached) {
    document.body.appendChild(result);
  }
  result.getBoundingClientRect = () => ({ width, height }) as DOMRect;
  return result;
};

const step = (target?: Element, extra: Partial<TourStep> = {}): TourStep => ({
  ...(target !== undefined && { element: () => target }),
  title: 'Title',
  description: 'Description',
  ...extra,
});

// What driver.js calls when the tour goes away, for the reason given.
const destroyed = (reason: string) =>
  config?.onDestroyed?.(undefined, {} as DriveStep, { reason } as never);

afterEach(() => {
  jest.clearAllMocks();
  config = undefined;
  document.body.innerHTML = '';
});

describe('resolveSteps', () => {
  it('keeps the steps whose element is on screen, with where the popover goes', () => {
    const target = element();
    expect(resolveSteps([step(target, { side: 'left', align: 'end' })])).toEqual([
      {
        element: target,
        popover: { title: 'Title', description: 'Description', side: 'left', align: 'end' },
      },
    ]);
  });

  it('keeps a step without an element, for the middle of the page', () => {
    expect(resolveSteps([step()])).toEqual([
      { popover: { title: 'Title', description: 'Description' } },
    ]);
  });

  it('leaves out the steps whose element is missing, detached or not on screen', () => {
    const missing: TourStep = { ...step(), element: () => undefined };
    expect(
      resolveSteps([
        missing,
        step(element(120, 40, false)),
        step(element(0, 0)),
        step(element(0, 9)),
      ]),
    ).toEqual([]);
  });
});

describe('startTour', () => {
  it('starts nothing when no step is on screen', async () => {
    const onEnd = jest.fn();
    await expect(startTour([step(element(0, 0))], labels, onEnd)).resolves.toBeUndefined();
    expect(drive).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('drives the steps on screen, in the popover style and with the labels given', async () => {
    await startTour([step(element()), step(element(0, 0)), step(element())], labels, jest.fn());

    expect(drive).toHaveBeenCalledTimes(1);
    expect(config).toEqual(
      expect.objectContaining({
        popoverClass: TOUR_POPOVER_CLASS,
        showProgress: true,
        progressText: '{{current}} of {{total}}',
        nextBtnText: 'Next',
        prevBtnText: 'Back',
        doneBtnText: 'Done',
        closeBtnLabel: 'Close the tour',
        disableActiveInteraction: true,
      }),
    );
    expect(config?.steps).toHaveLength(2);
  });

  it('shows no progress for a single step', async () => {
    await startTour([step(element())], labels, jest.fn());
    expect(config?.showProgress).toBe(false);
  });

  it('says the tour was completed when the user goes past its last step, once', async () => {
    const onEnd = jest.fn();
    await startTour([step(element())], labels, onEnd);

    destroyed('done');
    destroyed('done');

    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith('completed');
  });

  it.each(['close', 'escape', 'overlay'])('says the tour was dismissed on %s', async (reason) => {
    const onEnd = jest.fn();
    await startTour([step(element())], labels, onEnd);

    destroyed(reason);

    expect(onEnd).toHaveBeenCalledWith('dismissed');
  });

  it('takes the tour away without reporting an end, once', async () => {
    const onEnd = jest.fn();
    const stop = await startTour([step(element())], labels, onEnd);

    stop?.();
    destroyed('api');
    stop?.();

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('does not destroy a tour the user already ended', async () => {
    const stop = await startTour([step(element())], labels, jest.fn());

    destroyed('close');
    stop?.();

    expect(destroy).not.toHaveBeenCalled();
  });
});

describe('the tour popover style', () => {
  it('styles the tour popover with the theme', () => {
    const theme = createTheme({ palette: { mode: 'dark' } });
    const styles = createGuidedTourStyles(theme);
    const popover = `.driver-popover.${TOUR_POPOVER_CLASS}`;

    expect(styles[popover]).toEqual(
      expect.objectContaining({
        backgroundColor: theme.palette.background.paper,
        color: theme.palette.text.primary,
        borderRadius: Number(theme.shape.borderRadius) * 2,
      }),
    );
    expect(styles[`${popover} .driver-popover-next-btn`]).toEqual(
      expect.objectContaining({ backgroundColor: theme.palette.primary.main }),
    );
    expect(styles[`${popover} .driver-popover-arrow-side-top`]).toEqual({
      borderTopColor: theme.palette.background.paper,
    });
  });

  it('keeps a radius the theme gives as CSS', () => {
    const theme = createTheme({ shape: { borderRadius: '6px' } });
    expect(createGuidedTourStyles(theme)[`.driver-popover.${TOUR_POPOVER_CLASS}`]).toEqual(
      expect.objectContaining({ borderRadius: '6px' }),
    );
  });

  it('adds the style to the page while a tour runs', () => {
    render(
      <ThemeProvider theme={createTheme()}>
        <TourStyles />
      </ThemeProvider>,
    );
    // Emotion inserts global rules through the CSSOM, not as text.
    const rules = Array.from(document.styleSheets).flatMap((sheet) =>
      Array.from(sheet.cssRules).map((rule) => rule.cssText),
    );
    expect(rules.join('\n')).toContain(`.driver-popover.${TOUR_POPOVER_CLASS}`);
  });
});
