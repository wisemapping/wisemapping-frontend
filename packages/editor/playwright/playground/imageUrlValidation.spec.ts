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
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test, type DesignerHost } from '../fixtures';

type Designer = {
  addIconType(type: 'image' | 'emoji', iconType: string): void;
  getMindmap(): { getId(): string | undefined };
  getModel(): { getTopics(): { getModel(): { getFeatures(): { getType(): string }[] } }[] };
};

/** A file of the editor package, read in Node. */
const packageFile = (relative: string): string =>
  readFileSync(path.resolve(test.info().project.testDir, '../..', relative), 'utf8');

/** The topic icons on the canvas: link and note icons are <image> elements too, with a test-id. */
const canvasIcons = (host: Locator, within = '') =>
  host.locator(`${within} image:not([test-id])`.trim());

/**
 * The URLs that are not icon URLs the bundler produced (an asset or data URL, never the raw
 * relative path of the source), or that the browser does not decode into an image.
 */
const brokenImageUrls = (page: Page, urls: string[]) =>
  page.evaluate(async (all) => {
    const broken: string[] = [];
    for (const url of all) {
      if (!url || url.includes('undefined') || /^\.\.?\//.test(url)) {
        broken.push(url);
        continue;
      }
      const image = new Image();
      image.src = url;
      await image.decode().catch(() => broken.push(url));
    }
    return broken;
  }, urls);

test.describe('Image URL validation', () => {
  test('every image icon of a map renders with a loadable URL', async ({ mapEditor, page }) => {
    const mapId = 'icon-sample';
    const xml = packageFile(`test/playground/map-render/samples/${mapId}.wxml`);
    const iconsInFile = (xml.match(/<icon\s/g) ?? []).length;
    const topicsInFile = (xml.match(/<topic[\s>]/g) ?? []).length;
    expect(iconsInFile, `icons in ${mapId}.wxml`).toBeGreaterThan(0);

    await mapEditor.openViewer(mapId);
    const features = () =>
      mapEditor.host.evaluate((host: DesignerHost<Designer>) => {
        const designer = host.getDesigner();
        const types = designer
          .getModel()
          .getTopics()
          .flatMap((topic) =>
            topic
              .getModel()
              .getFeatures()
              .map((feature) => feature.getType()),
          );
        return {
          id: designer.getMindmap().getId(),
          topics: designer.getModel().getTopics().length,
          images: types.filter((type) => type === 'icon').length,
          emojis: types.filter((type) => type === 'eicon').length,
        };
      });
    await expect.poll(features).toMatchObject({ id: mapId, topics: topicsInFile });
    const { images, emojis } = await features();
    expect(images + emojis, 'icons loaded from the file').toBe(iconsInFile);
    expect(images, 'image icons').toBeGreaterThan(0);

    const icons = canvasIcons(mapEditor.host);
    await expect(icons).toHaveCount(images);
    const urls = await icons.evaluateAll((all) =>
      all.map((image) => (image as SVGImageElement).href.baseVal),
    );
    expect(await brokenImageUrls(page, urls)).toEqual([]);
  });

  test('the Icons Gallery shows every icon of iconGroups.json with a loadable URL', async ({
    mapEditor,
    page,
  }) => {
    const icons = (
      JSON.parse(
        packageFile('src/components/action-widget/pane/icon-picker/image-icon-tab/iconGroups.json'),
      ) as { icons: string[] }[]
    ).flatMap((group) => group.icons);
    expect(icons.length, 'icons in iconGroups.json').toBeGreaterThan(0);

    await mapEditor.open();
    await mapEditor.topicById(3).click();
    await mapEditor.toolbarButton('Add Icon').click();
    await page.getByRole('tab', { name: 'Icons Gallery' }).click();
    const gallery = page
      .getByRole('menu')
      .filter({ has: page.getByPlaceholder('Search icons...') })
      .locator('img');
    await expect(gallery).toHaveCount(icons.length);
    const urls = await gallery.evaluateAll((all) =>
      all.map((image) => image.getAttribute('src') ?? ''),
    );
    expect(await brokenImageUrls(page, urls)).toEqual([]);
  });

  test('an unknown icon renders without an image and warns', async ({ mapEditor, pageConsole }) => {
    const iconName = 'nonexistent_icon_12345';
    pageConsole.expectWarning(`Icon not found: ${iconName}`);
    await mapEditor.open();
    await mapEditor.topicById(3).click();
    await mapEditor.host.evaluate(
      (host: DesignerHost<Designer>, icon) => host.getDesigner().addIconType('image', icon),
      iconName,
    );
    await expect.poll(() => pageConsole.warnings).toContain(`Icon not found: ${iconName}`);
    const hrefs = await canvasIcons(mapEditor.host, '[test-id="3"]').evaluateAll((all) =>
      all.map((image) => (image as SVGImageElement).href.baseVal),
    );
    expect(hrefs, 'icon URLs of topic 3').toContain('');
  });
});
