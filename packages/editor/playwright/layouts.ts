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
import type { Page } from '@playwright/test';
import { expect, MapEditor, type DesignerHost } from './fixtures';

/* What the specs of the layouts read of a map, and how they choose one. */

type Position = { x: number; y: number };
type TopicNode = {
  getText(): string;
  getOrder(): number | undefined;
  getChildren(): TopicNode[];
  getPosition(): Position;
  getSize(): { width: number; height: number };
};
export type Designer = {
  getModel(): {
    getCentralTopic(): TopicNode;
    getTopics(): TopicNode[];
    filterSelectedTopics(): TopicNode[];
  };
};

/** The map as an indented text, a line per topic: what the model holds. */
export const structure = (mapEditor: MapEditor): Promise<string[]> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) => {
    const lines = (topic: TopicNode, level: number): string[] => [
      `${'  '.repeat(level)}${topic.getText()}`,
      ...[...topic.getChildren()]
        .sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0))
        .flatMap((child) => lines(child, level + 1)),
    ];
    return lines(host.getDesigner().getModel().getCentralTopic(), 0);
  });

export const selectedText = (mapEditor: MapEditor): Promise<string | undefined> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) =>
    host.getDesigner().getModel().filterSelectedTopics()[0]?.getText(),
  );

export type ScreenBox = { left: number; right: number; top: number; bottom: number };

/** The box of a topic on screen, as the layout placed it (with the shape it may not draw). */
export const topicBox = (mapEditor: MapEditor, text: string): Promise<ScreenBox> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>, wanted) => {
    const topic = host
      .getDesigner()
      .getModel()
      .getTopics()
      .find((candidate) => candidate.getText() === wanted)!;
    const { x, y } = topic.getPosition();
    const { width, height } = topic.getSize();
    const toScreen = host.shadowRoot!.querySelector('svg')!.getScreenCTM()!;
    const corner = (dx: number, dy: number) =>
      new DOMPoint(x + (dx * width) / 2, y + (dy * height) / 2).matrixTransform(toScreen);
    const [topLeft, bottomRight] = [corner(-1, -1), corner(1, 1)];
    return { left: topLeft.x, right: bottomRight.x, top: topLeft.y, bottom: bottomRight.y };
  }, text);

export const chooseLayout = async (page: Page, name: string): Promise<void> => {
  const dialog = page.getByRole('dialog', { name: 'Choose Layout' });
  await page.getByRole('button', { name: 'Change Layout' }).click();
  await dialog.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await expect(dialog).toBeHidden();
};
