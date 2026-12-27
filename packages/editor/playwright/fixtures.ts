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
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

/** A viewport coordinate. */
export type Point = { x: number; y: number };

/**
 * The `<mindplot-component>` element: `getDesigner()` gives its mindplot Designer, typed by the
 * spec as the part it uses. It throws while the designer is not built yet.
 */
export type DesignerHost<T> = HTMLElement & { getDesigner(): T };

/** The aria-label (or its start) of a toolbar button. */
export type ToolbarButton =
  | 'Add Relationship'
  | 'Add Icon'
  | 'Add Link'
  | 'Add Note'
  | 'Add Topic Image'
  | 'Task'
  | 'Theme'
  | 'Connection Style'
  | 'Relationship Style'
  | 'Font Style'
  | 'Style Topic & Connections';

/**
 * Applied only while a screenshot is taken (toHaveScreenshot's `style`): hover tooltips open
 * after a timer, so whether one shows is a race; the ripple of the last click has a size that
 * differs from run to run; macOS overlay scrollbars fade out on a timer. Playwright itself stops
 * the animations and transitions and hides the caret.
 */
type SelectionDesigner = {
  getModel(): { filterSelectedTopics(): { getId(): number }[] };
};

const SCREENSHOT_STYLE = `
* { scroll-behavior: auto !important; scrollbar-width: none !important; }
*::-webkit-scrollbar { display: none !important; }
.MuiTooltip-popper { visibility: hidden !important; }
.MuiTouchRipple-root { display: none !important; }`;

/** Chrome captures at most 16,384 px (2^14) in one screenshot; see expectScreenshot. */
const MAX_CAPTURE_HEIGHT = 16_384;

/**
 * Waits until the page stops changing: its markup, with the open shadow roots (the mindplot
 * canvas lives in one) and every scroll offset, is the same in 3 samples 200 ms apart. Selecting a
 * topic at the edge of the canvas pans the map a moment later, so a screenshot that only waits for
 * two identical frames (100 ms apart) could be taken before the pan.
 */
const waitForStablePage = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      const parts: string[] = [document.body.innerHTML];
      const collect = (root: Document | ShadowRoot) => {
        root.querySelectorAll('*').forEach((element) => {
          if (element.scrollTop || element.scrollLeft) {
            parts.push(`${element.scrollTop},${element.scrollLeft}`);
          }
          if (element.shadowRoot) {
            parts.push(element.shadowRoot.innerHTML);
            collect(element.shadowRoot);
          }
        });
      };
      collect(document);
      const signature = parts.join('\n');
      const state = window as unknown as { stableSignature?: string; stableSamples?: number };
      state.stableSamples =
        state.stableSignature === signature ? (state.stableSamples ?? 0) + 1 : 0;
      state.stableSignature = signature;
      return state.stableSamples >= 3;
    },
    undefined,
    { polling: 200, timeout: 10_000 },
  );
};

/** Compares the page with playwright/snapshots/<spec>/<name>.png, in bands if it is too tall. */
/** Options of a screenshot comparison. */
export type ScreenshotOptions = {
  timeout?: number;
  /** Leave the pointer where it is: the screenshot is of a hover state. */
  keepPointer?: boolean;
};

const expectPageScreenshot = async (
  page: Page,
  name: string,
  { keepPointer = false, ...options }: ScreenshotOptions = {},
): Promise<void> => {
  // The emoji-picker-react grid (third-party) lands on a different sub-pixel scroll offset after
  // a pick from run to run: it is painted black instead of compared.
  const settings = {
    fullPage: true,
    // Time to get two identical screenshots in a row: a dialog over the map takes a few seconds
    // to settle.
    timeout: 15_000,
    style: SCREENSHOT_STYLE,
    mask: [page.locator('.epr-body')],
    maskColor: '#000000',
    ...options,
  };
  // A real pointer stays where it last clicked, and the button or topic under it shows its hover
  // state: move it off the page, so that a screenshot shows no hover.
  if (!keepPointer) {
    await page.mouse.move(-1, -1);
  }
  await waitForStablePage(page);
  const { width, height } = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  if (height <= MAX_CAPTURE_HEIGHT) {
    await expect(page).toHaveScreenshot(`${name}.png`, settings);
    return;
  }
  // Past 16,384 px a full-page capture starts over from the top of the page: a taller page is
  // compared in bands of that height, <name>-1.png, <name>-2.png, ..., each as wide as the page.
  for (let y = 0, band = 1; y < height; y += MAX_CAPTURE_HEIGHT, band += 1) {
    const clip = { x: 0, y, width, height: Math.min(MAX_CAPTURE_HEIGHT, height - y) };
    await expect(page).toHaveScreenshot(`${name}-${band}.png`, { ...settings, clip });
  }
};

/** The editor in a playground page (test/playground/map-render/html). */
export class MapEditor {
  /** The `<mindplot-component>`: the canvas lives in its open shadow root. */
  readonly host: Locator;

  constructor(private readonly page: Page) {
    this.host = page.locator('mindplot-component');
  }

  /** Opens the editor on the welcome map, `maps` with others to link to, and waits for it. */
  async open({ maps = false }: { maps?: boolean } = {}): Promise<void> {
    await this.page.goto(`/map-render/html/editor.html${maps ? '?maps' : ''}`);
    await this.waitUntilLoaded();
  }

  /** Opens the read-only viewer on the sample map `mapId` and waits until it is drawn. */
  async openViewer(mapId: string): Promise<void> {
    await this.page.goto(`/map-render/html/viewmode.html?id=${mapId}`);
    await this.waitUntilDrawn();
  }

  /** The map is drawn: no loading spinner, the canvas and a topic shown, the fonts loaded. */
  async waitUntilDrawn(): Promise<void> {
    await expect(this.page.getByLabel('vortex-loading')).toHaveCount(0, { timeout: 120_000 });
    await expect(this.host.locator('svg > path').filter({ visible: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(this.host.locator('svg rect').first()).toBeAttached();
    await this.page.evaluate(async () => {
      await document.fonts.ready;
    });
  }

  /** The map is drawn and the designer is ready: the zoom buttons are enabled. */
  async waitUntilLoaded(): Promise<void> {
    await this.waitUntilDrawn();
    await expect(this.page.locator('button[aria-label*="Zoom"]').first()).toBeEnabled();
  }

  /** The topic whose text contains `text`, on the canvas. */
  topic(text: string): Locator {
    return this.host.getByText(text);
  }

  /** The topic with the model id `id` (its `test-id` attribute). */
  topicById(id: number): Locator {
    return this.host.locator(`[test-id="${id}"]`);
  }

  /** The toolbar button whose aria-label starts with `label` (some add a shortcut after it). */
  toolbarButton(label: ToolbarButton): Locator {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return this.page.getByRole('button', { name: new RegExp(`^${escaped}`) });
  }

  /**
   * Clicks a relationship line as a user does, on the line itself: the middle of its path (the
   * middle of its box can be off a curved line).
   */
  async clickRelationship(relationship: Locator): Promise<void> {
    const point = await relationship.evaluate((element) => {
      const path = (
        element instanceof SVGPathElement ? element : element.querySelector('path')
      ) as SVGPathElement;
      const middle = path.getPointAtLength(path.getTotalLength() / 2);
      const screen = new DOMPoint(middle.x, middle.y).matrixTransform(path.getScreenCTM()!);
      return { x: screen.x, y: screen.y };
    });
    await this.page.mouse.click(point.x, point.y);
  }

  /**
   * The ids of the selected topics, read from the designer: what a user sees as the selection
   * frame. Read only, to check where an action left the selection; the input stays real.
   */
  async selectedTopicIds(): Promise<number[]> {
    return this.host.evaluate((host: DesignerHost<SelectionDesigner>) =>
      host
        .getDesigner()
        .getModel()
        .filterSelectedTopics()
        .map((topic) => topic.getId())
        .sort((a, b) => a - b),
    );
  }

  /** The toolbar's Undo button. */
  get undoButton(): Locator {
    return this.page.getByRole('button', { name: /^Undo / });
  }

  /** The toolbar's Redo button. */
  get redoButton(): Locator {
    return this.page.getByRole('button', { name: /^Redo / });
  }

  /**
   * A point of the empty canvas (the root <svg> of the workspace, in the shadow root of
   * <mindplot-component>): below the app bar, on no topic, line or panel.
   */
  async emptyCanvasPoint(): Promise<Point> {
    const barBottom = await this.appBarBottom();
    const point = await this.page.evaluate((top) => {
      const hitAt = (x: number, y: number): Element | null => {
        let target = document.elementFromPoint(x, y);
        while (target?.shadowRoot) {
          const inner = target.shadowRoot.elementFromPoint(x, y);
          if (!inner || inner === target) {
            break;
          }
          target = inner;
        }
        return target;
      };
      for (let y = Math.ceil(top) + 20; y < innerHeight - 20; y += 20) {
        for (let x = 20; x < innerWidth - 20; x += 20) {
          const hit = hitAt(x, y);
          if (
            hit?.tagName.toLowerCase() === 'svg' &&
            (hit as SVGElement).ownerSVGElement === null &&
            hit.getRootNode() !== document
          ) {
            return { x, y };
          }
        }
      }
      return null;
    }, barBottom);
    expect(point, 'an empty spot of the canvas').not.toBeNull();
    return point!;
  }

  /** The bottom of the app bar, which covers the top of the canvas. */
  async appBarBottom(): Promise<number> {
    return this.page
      .locator('[data-canvas-inset="top"]')
      .evaluateAll((bars) => Math.max(0, ...bars.map((bar) => bar.getBoundingClientRect().bottom)));
  }

  /** The centre of an element on screen. */
  static async centerOf(locator: Locator): Promise<Point> {
    const box = await locator.boundingBox();
    expect(box, 'element on screen').not.toBeNull();
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  }

  /**
   * Drags with the left button, as a user does: press at `from`, move to `to` in a few steps,
   * release. The events are real, so they cross the canvas's shadow root.
   */
  async drag(from: Point, to: Point): Promise<void> {
    await this.page.mouse.move(from.x, from.y);
    await this.page.mouse.down();
    await this.page.mouse.move(to.x, to.y, { steps: 4 });
    await this.page.mouse.up();
  }

  /**
   * Compares the page with the baseline playwright/snapshots/<spec>/<name>.png, once the map is
   * loaded (the MUI loading skeleton gone). Playwright takes screenshots until two in a row are
   * the same, and only then compares.
   */
  async expectScreenshot(name: string, options: ScreenshotOptions = {}): Promise<void> {
    await expect(this.page.locator('.MuiSkeleton-root')).toHaveCount(0, { timeout: 240_000 });
    await expectPageScreenshot(this.page, name, options);
  }
}

/** Opens the editor's Storybook stories, one per page. */
export class Storybook {
  /** The rendered story: the specs query inside it, not the whole preview page. */
  readonly root: Locator;

  constructor(private readonly page: Page) {
    this.root = page.locator('#storybook-root');
  }

  /**
   * Opens the story `id` and waits until Storybook shows it (not its spinner or an error) and the
   * story has rendered an element.
   */
  async open(id: string): Promise<void> {
    await this.page.goto(`/iframe.html?id=${id}&viewMode=story`);
    await expect(this.page.locator('body')).toHaveClass(/\bsb-show-main\b/, { timeout: 30_000 });
    await expect(this.root.locator(':scope > *').first()).toBeAttached({ timeout: 30_000 });
  }
}

/** console.warn calls the pages make on purpose. Any other warning fails the test. */
const ALLOWED_WARNINGS: RegExp[] = [
  // Designer.copyToClipboard / pasteClipboard: headless Chrome denies the system clipboard (the
  // page has no focus, or no clipboard-read permission), so the designer uses its internal one.
  /^System clipboard not available(?: for reading)?, using internal clipboard/,
  // LocalStorageManager.load: a map fetch that fails is retried before giving up with an error.
  /^Fetch failed for \S+, retrying in 500ms/,
];

/**
 * What the page logs while a test runs. A `console.error`, an uncaught error, or a `console.warn`
 * that is neither in ALLOWED_WARNINGS nor expected by the test fails the test.
 */
export class PageConsole {
  /** The warnings logged so far. */
  readonly warnings: string[] = [];

  readonly problems: string[] = [];

  private readonly expected: string[] = [];

  constructor(page: Page) {
    page.on('console', (message) => {
      const text = message.text();
      if (message.type() === 'error') {
        this.problems.push(`console.error: ${text}`);
      } else if (message.type() === 'warning') {
        this.warnings.push(text);
      }
    });
    page.on('pageerror', (error) => this.problems.push(`uncaught: ${error.message}`));
  }

  /** The test provokes this warning on purpose: it must be logged, and does not fail the test. */
  expectWarning(text: string): void {
    this.expected.push(text);
  }

  /** The problems the test ends with: the unexpected messages, and the expected ones missing. */
  unexpected(): string[] {
    const warnings = this.warnings
      .filter((text) => !this.expected.includes(text))
      .filter((text) => !ALLOWED_WARNINGS.some((allowed) => allowed.test(text)))
      .map((text) => `console.warn: ${text}`);
    const missing = this.expected
      .filter((text) => !this.warnings.includes(text))
      .map((text) => `expected console.warn not logged: ${text}`);
    return [...this.problems, ...warnings, ...missing];
  }
}

/**
 * The `test` of the editor specs: it adds the `mapEditor` and `storybook` fixtures, and the
 * `pageConsole` that fails a test whose page logs an error or an unexpected warning.
 */
export const test = base.extend<{
  mapEditor: MapEditor;
  storybook: Storybook;
  pageConsole: PageConsole;
}>({
  mapEditor: async ({ page }, use) => {
    await use(new MapEditor(page));
  },
  storybook: async ({ page }, use) => {
    await use(new Storybook(page));
  },
  pageConsole: [
    async ({ page }, use) => {
      // Chrome asks every page for /favicon.ico, which the servers do not serve: the 404 it logs
      // is the browser's, not the page's.
      await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }));
      const pageConsole = new PageConsole(page);
      await use(pageConsole);
      expect(pageConsole.unexpected(), 'console errors and warnings').toEqual([]);
    },
    { auto: true },
  ],
});
