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
import { expect, MapEditor, test, type DesignerHost } from '../fixtures';

/**
 * Drags "Mind Mapping" (a child of the central topic on its left side, under "Try it Now!") with
 * the mouse and checks where the drop left it: its new parent, and its position in the model.
 *
 * A topic connects to a candidate when it is dropped outside the candidate's outer border, at most
 * 80 px away (DragConnector.MAX_VERTICAL_CONNECTION_TOLERANCE). The drop points are taken from the
 * rendered text of the target topics, so they follow the welcome map's layout.
 */
type TopicNode = {
  getText(): string;
  getPosition(): { x: number; y: number };
  getOutgoingConnectedTopic(): TopicNode | undefined;
};
type Designer = { getModel(): { getTopics(): TopicNode[] } };

const DRAGGED = 'Mind Mapping';
const CENTRAL = 'Welcome To WiseMapping';

test.describe('Topic drag and drop', () => {
  /** A topic's parent (by text) and position, as the model has them. */
  const topicState = (mapEditor: MapEditor, text: string) =>
    mapEditor.host.evaluate((host: DesignerHost<Designer>, wanted) => {
      const topic = host
        .getDesigner()
        .getModel()
        .getTopics()
        .find((t) => t.getText() === wanted);
      return topic
        ? { parent: topic.getOutgoingConnectedTopic()?.getText(), position: topic.getPosition() }
        : undefined;
    }, text);

  const parentOf = async (mapEditor: MapEditor, text: string) =>
    (await topicState(mapEditor, text))?.parent;

  const textBox = async (mapEditor: MapEditor, text: string) => {
    const box = await mapEditor.topic(text).boundingBox();
    expect(box, `"${text}" on screen`).not.toBeNull();
    return box!;
  };

  /** Drags "Mind Mapping" from the middle of its text to `to`. */
  const dragTo = async (mapEditor: MapEditor, to: { x: number; y: number }) =>
    mapEditor.drag(await MapEditor.centerOf(mapEditor.topic(DRAGGED)), to);

  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await expect.poll(() => parentOf(mapEditor, DRAGGED)).toBe(CENTRAL);
  });

  test('moves "Mind Mapping" up, under "Try it Now!"', async ({ mapEditor }) => {
    // Drop it left of "Try it Now!", the topic above it.
    const target = await textBox(mapEditor, 'Try it Now!');
    await dragTo(mapEditor, { x: target.x - 60, y: target.y + target.height / 2 });
    await expect.poll(() => parentOf(mapEditor, DRAGGED)).toBe('Try it Now!');
    await mapEditor.expectScreenshot('moveupNode');
  });

  test('moves "Mind Mapping" down, below "Install In Your Server"', async ({ mapEditor }) => {
    // Drop it next to the central topic, just below "Install In Your Server".
    const central = await textBox(mapEditor, CENTRAL);
    const install = await textBox(mapEditor, 'Install In Your Server');
    await dragTo(mapEditor, { x: central.x - 50, y: install.y + install.height + 25 });
    await expect.poll(() => parentOf(mapEditor, DRAGGED)).toBe(CENTRAL);
    const moved = await topicState(mapEditor, DRAGGED);
    const below = await topicState(mapEditor, 'Install In Your Server');
    expect(moved!.position.y, 'below "Install In Your Server"').toBeGreaterThan(below!.position.y);
    await mapEditor.expectScreenshot('movedownNode');
  });

  test('drops "Mind Mapping" back where it was', async ({ mapEditor }) => {
    // A drop always records a move, even onto the place it came from: Undo tells that the drag
    // ended with a drop, the model that it left the topic where it was.
    await expect(mapEditor.undoButton).toBeDisabled();
    const before = await topicState(mapEditor, DRAGGED);
    const central = await textBox(mapEditor, CENTRAL);
    const dragged = await MapEditor.centerOf(mapEditor.topic(DRAGGED));
    await dragTo(mapEditor, { x: central.x - 50, y: dragged.y });
    await expect(mapEditor.undoButton).toBeEnabled();
    expect(await topicState(mapEditor, DRAGGED)).toEqual(before);
    await mapEditor.expectScreenshot('moveDefaultPosition');
  });

  test('moves "Mind Mapping" to the right side, under "Features"', async ({ mapEditor }) => {
    // Drop it right of "Features", on the other side of the central topic.
    const target = await textBox(mapEditor, 'Features');
    await dragTo(mapEditor, { x: target.x + target.width + 60, y: target.y + target.height / 2 });
    await expect.poll(() => parentOf(mapEditor, DRAGGED)).toBe('Features');
    const moved = await topicState(mapEditor, DRAGGED);
    const central = await topicState(mapEditor, CENTRAL);
    expect(moved!.position.x, 'right of the central topic').toBeGreaterThan(central!.position.x);
    await mapEditor.expectScreenshot('moveleftNode');
  });
});
