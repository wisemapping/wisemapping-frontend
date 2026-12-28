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
import type { Alignment, DriveStep, Side } from 'driver.js';

/**
 * A spotlight tour: the page is dimmed except for one control at a time, with a popover that
 * says what it is for. driver.js draws it; this module is the one place that knows it, so the
 * editor's tour and the webapp's maps list tour look and behave the same.
 *
 * The webapp imports this module by its path, not through the editor's entry point, so that the
 * maps list does not pull in the editor. driver.js and its stylesheet load when a tour starts.
 * It has no text of its own: each package words its steps and buttons in its own messages.
 */

/** The class of every tour popover, which the theme styles (`theme/guided-tour.ts`). */
export const TOUR_POPOVER_CLASS = 'wisemapping-tour';

export type TourStep = {
  /**
   * The element the step points at, looked up when the tour starts. A step whose element is not
   * there, or not on screen (a toolbar hidden in this mode, a drawer hidden on a phone), is left
   * out. Without it, the popover stands in the middle of the page.
   */
  element?: () => Element | undefined;
  title: string;
  description: string;
  side?: Side;
  align?: Alignment;
};

export type TourLabels = {
  next: string;
  previous: string;
  done: string;
  close: string;
  /** Which step of how many, with driver.js's `{{current}}` and `{{total}}` placeholders. */
  progress: string;
};

/** How a tour ended: the user went through it, or closed it before the last step. */
export type TourEnd = 'completed' | 'dismissed';

const isOnScreen = (element: Element): boolean => {
  if (!element.isConnected) {
    return false;
  }
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

/** The steps that can be shown now, as driver.js takes them. */
export const resolveSteps = (steps: TourStep[]): DriveStep[] =>
  steps.flatMap((step): DriveStep[] => {
    const popover = {
      title: step.title,
      description: step.description,
      ...(step.side !== undefined && { side: step.side }),
      ...(step.align !== undefined && { align: step.align }),
    };
    if (step.element === undefined) {
      return [{ popover }];
    }
    const element = step.element();
    return element !== undefined && isOnScreen(element) ? [{ element, popover }] : [];
  });

// The page lays out what the tour points at in the frame after it is shown.
const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Starts a tour of the steps that are on screen. Resolves to a function that takes the tour
 * away, without calling `onEnd`: for a page that goes away, which says nothing about the tour.
 * `onEnd` runs once, when the user finishes or closes it. With no step to show, nothing starts:
 * it resolves to undefined and `onEnd` does not run.
 */
export const startTour = async (
  steps: TourStep[],
  labels: TourLabels,
  onEnd: (end: TourEnd) => void,
): Promise<(() => void) | undefined> => {
  const [{ driver }] = await Promise.all([
    import('driver.js'),
    import('driver.js/dist/driver.css'),
  ]);
  await nextFrame();

  const driveSteps = resolveSteps(steps);
  if (driveSteps.length === 0) {
    return undefined;
  }

  let stopped = false;
  const tour = driver({
    steps: driveSteps,
    popoverClass: TOUR_POPOVER_CLASS,
    showProgress: driveSteps.length > 1,
    progressText: labels.progress,
    nextBtnText: labels.next,
    prevBtnText: labels.previous,
    doneBtnText: labels.done,
    closeBtnLabel: labels.close,
    // The tour shows the controls; clicking one would open its dialog under the overlay.
    disableActiveInteraction: true,
    stagePadding: 6,
    stageRadius: 8,
    onDestroyed: (_element, _step, { reason }) => {
      if (!stopped) {
        stopped = true;
        onEnd(reason === 'done' ? 'completed' : 'dismissed');
      }
    },
  });
  tour.drive();

  return () => {
    if (!stopped) {
      stopped = true;
      tour.destroy();
    }
  };
};
