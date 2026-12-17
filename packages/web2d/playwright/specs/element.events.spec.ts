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
import { expect, test, type Storybook } from '../fixtures';

/** The "<element>:<type>" items of the story's on-page event log. */
const eventLog = (storybook: Storybook): Promise<string[]> =>
  storybook.root.getByTestId('event-log').getByRole('listitem').allTextContents();

test.describe('Element events', () => {
  test.beforeEach(async ({ storybook }) => {
    await storybook.open('shapes-element--events');
  });

  test('renders', async ({ storybook }) => {
    await storybook.expectScreenshot('element-events');
  });

  test('dispatches click, dblclick, mouseover and mouseout', async ({ page, storybook }) => {
    const rect = storybook.root.locator('rect');
    await rect.click({ position: { x: 5, y: 5 } });
    await rect.dblclick({ position: { x: 5, y: 5 } });
    await storybook.root.locator('ellipse').hover();
    await page.mouse.move(0, 0);
    await expect
      .poll(() => eventLog(storybook))
      .toEqual(
        expect.arrayContaining([
          'rect:click',
          'rect:dblclick',
          'ellipse:mouseover',
          'ellipse:mouseout',
        ]),
      );
  });
});

test.describe('Element events registration', () => {
  // A real click also moves the pointer, which logs mouseover/mouseout: only the clicks count.
  const clicks = (storybook: Storybook) =>
    storybook.root
      .getByTestId('event-log')
      .getByRole('listitem')
      .filter({ hasText: /:click$/ });
  const clickInnerCircle = (storybook: Storybook): Promise<void> =>
    storybook.root.locator('ellipse').last().click();
  const open = (storybook: Storybook, stopEventPropagation: boolean): Promise<void> =>
    storybook.open('shapes-element--events-registration', {
      enableForWorkspace: true,
      enableForInnerCircle: true,
      stopEventPropagation,
    });

  test('renders', async ({ storybook }) => {
    await storybook.open('shapes-element--events-registration');
    await storybook.expectScreenshot('element-events-registration');
  });

  test('with nothing enabled logs nothing', async ({ storybook }) => {
    await storybook.open('shapes-element--events-registration');
    await clickInnerCircle(storybook);
    await expect(storybook.root.getByTestId('event-log').getByRole('listitem')).toHaveCount(0);
  });

  test('stops propagation at the inner circle', async ({ storybook }) => {
    await open(storybook, true);
    await clickInnerCircle(storybook);
    await expect(clicks(storybook)).toHaveText(['inner:click']);
  });

  test('bubbles to the workspace', async ({ storybook }) => {
    await open(storybook, false);
    await clickInnerCircle(storybook);
    await expect(clicks(storybook)).toHaveText(['inner:click', 'workspace:click']);
  });
});
