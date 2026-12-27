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
import Mindmap from '../../../src/components/model/Mindmap';
import type NodeModel from '../../../src/components/model/NodeModel';
import EmojiIconModel from '../../../src/components/model/EmojiIconModel';
import { addTask } from '../../../src/components/model/taskProgress';
import FreeplaneImporter from '../../../src/components/import/FreeplaneImporter';
import TextExporterFactory from '../../../src/components/export/TextExporterFactory';

/**
 * Release (not a task, 50% from its subtopics)
 * ├── Build: 100
 * └── Ship: a task of its own at 0, worked out from Test (100) to 100
 * Draft: 60
 */
const buildMindmap = (): Mindmap => {
  const mindmap = new Mindmap('tasks');
  let nextId = 1;
  const add = (parent: NodeModel | undefined, text: string, progress?: number): NodeModel => {
    const topic = mindmap.createNode(parent ? 'MainTopic' : 'CentralTopic', nextId++);
    topic.setText(text);
    if (progress !== undefined) {
      addTask(topic, progress);
    }
    if (parent) {
      topic.setPosition(200, 0);
      topic.setOrder(parent.getChildren().length);
      parent.append(topic);
    } else {
      mindmap.addBranch(topic);
    }
    return topic;
  };
  const central = add(undefined, 'Central');
  const release = add(central, 'Release');
  add(release, 'Build', 100);
  add(add(release, 'Ship', 0), 'Test', 100);
  add(central, 'Draft', 60).addFeature(new EmojiIconModel({ id: '😀' }));
  return mindmap;
};

describe('the export of tasks', () => {
  it('writes them as a Markdown task list, checked when they show as done', async () => {
    const lines = (await TextExporterFactory.create('md', buildMindmap()).export()).split('\n');
    expect(lines).toEqual([
      '# Central',
      '',
      '- Release',
      '\t- [x] Build',
      '\t- [x] Ship',
      '\t\t- [x] Test',
      '- [ ] 😀 Draft',
      '',
      '',
    ]);
  });

  it('keeps a task without text in the Markdown', async () => {
    const mindmap = buildMindmap();
    const topic = mindmap.createNode('MainTopic', 50);
    addTask(topic, 0);
    mindmap.getBranches()[0]!.append(topic);
    expect(await TextExporterFactory.create('md', mindmap).export()).toContain('\n- [ ] \n');
  });

  it('writes the progress they show as the Freeplane progress icons', async () => {
    const xml = await TextExporterFactory.create('mmx', buildMindmap()).export();
    const document_ = new DOMParser().parseFromString(xml, 'text/xml');
    const icons = Array.from(document_.querySelectorAll('icon')).map((icon) => [
      icon.parentElement!.getAttribute('TEXT'),
      icon.getAttribute('BUILTIN'),
    ]);
    expect(icons).toEqual(
      expect.arrayContaining([
        ['Build', '100%'],
        ['Ship', '100%'],
        ['Test', '100%'],
        ['Draft', '50%'],
      ]),
    );
    expect(icons.filter(([text]) => text === 'Release')).toEqual([]);
  });

  it('writes their priority and due date', async () => {
    const mindmap = buildMindmap();
    const [draft] = mindmap.getBranches()[0]!.getChildren().slice(-1);
    draft!.findFeatureByType('task')[0]!.setAttributes({ priority: 2, due: '2026-12-27' });
    const markdown = await TextExporterFactory.create('md', mindmap).export();
    expect(markdown).toContain('- [ ] 😀 Draft P2 📅 2026-12-27\n');

    // As the priority icon of Freeplane, which comes back as the priority of the task.
    const xml = await TextExporterFactory.create('mmx', mindmap).export();
    expect(xml).toContain('BUILTIN="full-2"');
    const imported = await new FreeplaneImporter(xml).import('tasks');
    expect(imported).toContain('<task progress="50" priority="2"/>');
  });

  it('leaves them out of FreeMind, which has no progress icons', async () => {
    const xml = await TextExporterFactory.create('mm', buildMindmap()).export();
    expect(xml).not.toContain('%');
  });
});
