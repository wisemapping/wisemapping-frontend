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

import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures';

/**
 * Presenting a map: the Present button of the bottom toolbar tours it as slides, the central
 * topic first, then each topic with children, depth first, and an overview. The example maps
 * (presentation-*.wxml) are made for it: a mind map, a tree and a list, each with a branch the
 * author left collapsed.
 *
 * Product Launch Plan, its slides in reading order (a mind map reads its right side, then its
 * left one), with the ids of their topics:
 *   1 the central topic (1)   4 Beta in March (11)   7 Channels (16)
 *   2 Goals (2)               5 Budget (20)          8 Risks (24), collapsed by the author
 *   3 Timeline (10)           6 Audience (6)         9 the overview
 */

const controls = (page: Page): Locator => page.getByRole('toolbar', { name: 'Presentation' });

const present = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Present', exact: true }).click();
  await expect(controls(page)).toBeVisible();
};

const expectSlide = async (page: Page, slide: number, count: number): Promise<void> => {
  await expect(controls(page)).toContainText(`${slide} / ${count}`);
};

const presentParameter = (page: Page): string | null =>
  new URL(page.url()).searchParams.get('present');

test.describe('Presentation', () => {
  test('tours a mind map, opening each branch as the talk reaches it', async ({
    mapEditor,
    page,
  }) => {
    await mapEditor.openViewer('presentation-launch');
    await present(page);
    await expectSlide(page, 1, 9);
    // The main topics, every branch closed.
    await expect(mapEditor.topic('Goals')).toBeVisible();
    await expect(mapEditor.topic('10,000 sign-ups')).toBeHidden();
    await mapEditor.expectScreenshot('launch-slide-1');

    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 2, 9);
    await expect(mapEditor.topic('10,000 sign-ups')).toBeVisible();
    await mapEditor.expectScreenshot('launch-slide-2');

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 4, 9);
    await expect(mapEditor.topic('Invite 200 users')).toBeVisible();
    await mapEditor.expectScreenshot('launch-slide-4');

    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await expectSlide(page, 8, 9);
    // The branch the author collapsed is presented like any other.
    await expect(mapEditor.topic('Pricing confusion')).toBeVisible();
    await mapEditor.expectScreenshot('launch-slide-8');

    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 9, 9);
    await mapEditor.expectScreenshot('launch-overview');
  });

  test('puts the map back as it was when it ends', async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-launch');
    await mapEditor.expectScreenshot('launch-map');

    await present(page);
    await page.keyboard.press('End');
    await expectSlide(page, 9, 9);
    await page.keyboard.press('Escape');

    await expect(controls(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Present', exact: true })).toBeVisible();
    // The author's Risks branch is collapsed again, and the view is the one before.
    await expect(mapEditor.topic('Pricing confusion')).toBeHidden();
    await mapEditor.expectScreenshot('launch-map');
  });

  test('moves with the keys, a click and the buttons', async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-launch');
    await present(page);

    for (const key of ['ArrowRight', 'ArrowDown', 'Space', 'PageDown', 'Enter']) {
      await page.keyboard.press(key);
    }
    await expectSlide(page, 6, 9);
    for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'Shift+Space']) {
      await page.keyboard.press(key);
    }
    await expectSlide(page, 1, 9);

    await page.mouse.click(300, 300);
    await expectSlide(page, 2, 9);
    await controls(page).getByRole('button', { name: 'Next slide' }).click();
    await expectSlide(page, 3, 9);
    await controls(page).getByRole('button', { name: 'Previous slide' }).click();
    await expectSlide(page, 2, 9);
    await expect(controls(page).getByRole('button', { name: 'Next slide' })).toBeEnabled();

    await page.keyboard.press('End');
    await expect(controls(page).getByRole('button', { name: 'Next slide' })).toBeDisabled();
    await page.keyboard.press('Home');
    await expect(controls(page).getByRole('button', { name: 'Previous slide' })).toBeDisabled();

    await controls(page).getByRole('button', { name: 'End presentation (Esc)' }).click();
    await expect(controls(page)).toBeHidden();
  });

  test("keeps the slide's topic in the address", async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-launch');
    await present(page);
    await expect.poll(() => presentParameter(page)).toBe('1');

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => presentParameter(page)).toBe('10');
    await page.keyboard.press('End');
    await expect.poll(() => presentParameter(page)).toBe('overview');

    await page.keyboard.press('Escape');
    await expect.poll(() => presentParameter(page)).toBeNull();
    expect(new URL(page.url()).searchParams.get('id')).toBe('presentation-launch');
  });

  for (const [link, text, slide] of [
    ['11', 'a topic', 4],
    ['12', 'a leaf, on its parent', 4],
    ['overview', 'the overview', 9],
  ] as const) {
    test(`a link opens on ${text}`, async ({ mapEditor, page }) => {
      await page.goto(`/map-render/html/viewmode.html?id=presentation-launch&present=${link}`);
      await mapEditor.waitUntilDrawn();
      await expect(controls(page)).toContainText(`${slide} / 9`);
    });
  }

  test('a reload keeps the slide, and saves nothing', async ({ mapEditor, page }) => {
    await mapEditor.open();
    await mapEditor.expectScreenshot('welcome-map');
    await present(page);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const slide = presentParameter(page);
    expect(slide).not.toBeNull();

    await page.reload();
    await mapEditor.waitUntilDrawn();
    await expect.poll(() => presentParameter(page)).toBe(slide);
    await expectSlide(page, 3, 9);
    expect(await page.evaluate(() => localStorage.getItem('welcome-xml'))).toBeNull();

    await page.keyboard.press('Escape');
    await expect(mapEditor.undoButton).toBeDisabled();
    await mapEditor.expectScreenshot('welcome-map');
  });

  test('hides the editor around the map while presenting', async ({ mapEditor, page }) => {
    await mapEditor.open();
    await present(page);

    await expect(mapEditor.undoButton).toBeHidden();
    await expect(page.getByRole('button', { name: 'Present', exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Outline' })).toBeHidden();
    // The map's own keys are off: Delete removes nothing, Tab adds nothing.
    await page.keyboard.press('Delete');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(mapEditor.undoButton).toBeDisabled();
  });

  test('enters full screen, and leaving it ends the presentation', async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-launch');
    await present(page);
    const fullscreen = () => page.evaluate(() => document.fullscreenElement !== null);
    await expect.poll(fullscreen).toBe(true);

    await controls(page).getByRole('button', { name: 'Exit full screen' }).click();
    await expect.poll(fullscreen).toBe(false);
    await expect(controls(page)).toBeVisible();

    await controls(page).getByRole('button', { name: 'Full screen' }).click();
    await expect.poll(fullscreen).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(fullscreen).toBe(false);
    await expect(controls(page)).toBeHidden();
  });

  test('tours a tree top to bottom', async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-onboarding');
    await present(page);
    await expectSlide(page, 1, 7);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 4, 7);
    await expect(mapEditor.topic('Pair with a buddy')).toBeVisible();
    await expect(mapEditor.topic('Ship a feature')).toBeHidden();
    await mapEditor.expectScreenshot('onboarding-slide-4');
  });

  test('tours a list top to bottom', async ({ mapEditor, page }) => {
    await mapEditor.openViewer('presentation-research');
    await present(page);
    await expectSlide(page, 1, 7);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expectSlide(page, 3, 7);
    await expect(mapEditor.topic('Diary study')).toBeVisible();
    await expect(mapEditor.topic('Interviews: weeks 2 and 3')).toBeHidden();
    await mapEditor.expectScreenshot('research-slide-3');
  });

  test('lists its keys in the keyboard help', async ({ mapEditor, page }) => {
    await mapEditor.open();
    await page.getByRole('button', { name: 'Keyboard Shortcuts' }).click();
    await page.getByRole('tab', { name: 'Present' }).click();
    await expect(page.getByText('Next slide')).toBeVisible();
    await expect(page.getByText('End the presentation')).toBeVisible();
  });
});
