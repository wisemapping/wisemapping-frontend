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

import type { Harness } from './designer-harness';
import { buildDesigner } from './designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/**
 * Undo and redo with a topic's text editor open, as the toolbar's buttons do: they leave the
 * editor open. New Relic: "Could not find topic. Result: Filter Criteria:231 Current Topics:
 * [...,226]". Removing a topic closes its editor, which committed the text from inside the
 * undo: a step on top of the stack naming the topic just removed, so the next undo threw.
 */

const type = (text: string) => {
  const element = document.querySelector<HTMLTextAreaElement>('#textContainer textarea')!;
  element.value = text;
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

const harnesses: Harness[] = [];
const open = async (): Promise<Harness> => {
  const harness = await buildDesigner();
  harnesses.push(harness);
  return harness;
};

afterEach(() => {
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  document.body.innerHTML = '';
});

describe('undo and redo while a topic text is being typed', () => {
  it('undoes the text typed in a new topic first, then the topic', async () => {
    const { designer, save, topic } = await open();
    const before = save();
    const id = designer.addChildTopic(topic(1))!;
    const added = save();
    topic(id).showTextEditor('');
    type('Typed');

    designer.undo();
    expect(designer.getTextEditor().isActive()).toBe(false);
    expect(save()).toEqual(added);

    designer.undo();
    expect(designer.getModel().findTopicById(id)).toBeUndefined();
    expect(save()).toEqual(before);

    designer.redo();
    designer.redo();
    expect(topic(id).getModel().getText()).toBe('Typed');
  });

  it('commits the text typed before a redo, which leaves nothing to redo', async () => {
    const { designer, save, topic } = await open();
    designer.deleteTopics([topic(2)]);
    designer.undo();
    const restored = save();
    topic(2).showTextEditor('');
    type('Typed');

    designer.redo();
    expect(topic(2).getModel().getText()).toBe('Typed');

    designer.undo();
    expect(save()).toEqual(restored);
  });

  it('redoes with an editor opened and left as it was', async () => {
    const { designer, topic } = await open();
    designer.deleteTopics([topic(2)]);
    designer.undo();
    topic(2).showTextEditor(undefined as unknown as string);

    designer.redo();
    expect(designer.getModel().findTopicById(2)).toBeUndefined();
  });
});
