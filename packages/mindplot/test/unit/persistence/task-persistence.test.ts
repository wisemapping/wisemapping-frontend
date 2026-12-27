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
import XMLSerializerFactory from '../../../src/components/persistence/XMLSerializerFactory';
import type Mindmap from '../../../src/components/model/Mindmap';

const load = (features: string, version = 'tango'): Mindmap => {
  const xml = `<map name="map" version="${version}"><topic central="true" id="1" text="c">${features}</topic></map>`;
  const document_ = new DOMParser().parseFromString(xml, 'text/xml');
  return XMLSerializerFactory.createFromDocument(document_).loadFromDom(document_, 'map');
};

const save = (mindmap: Mindmap): string =>
  new XMLSerializer().serializeToString(
    XMLSerializerFactory.createFromMindmap(mindmap).toXML(mindmap),
  );

const features = (mindmap: Mindmap) =>
  mindmap
    .getBranches()[0]!
    .getFeatures()
    .map((feature) => [feature.getType(), feature.getAttributes()]);

describe('the task of a saved topic', () => {
  it('is written with its progress and read back', () => {
    const mindmap = load('<task progress="60"/>');
    expect(features(mindmap)).toEqual([['task', { progress: '60' }]]);
    expect(save(mindmap)).toContain('<task progress="60"/>');
  });

  it('keeps the first one when there are several', () => {
    expect(features(load('<task progress="60"/><task progress="10"/><icon id="task_0"/>'))).toEqual(
      [['task', { progress: '60' }]],
    );
  });
});

describe('the priority and the due date of a saved task', () => {
  it('are kept', () => {
    const mindmap = load('<task progress="60" priority="2" due="2026-12-28"/>');
    expect(features(mindmap)).toEqual([
      ['task', { progress: '60', priority: '2', due: '2026-12-28' }],
    ]);
    const saved = save(mindmap);
    expect(saved).toContain('progress="60"');
    expect(saved).toContain('priority="2"');
    expect(saved).toContain('due="2026-12-28"');
  });

  it('are ignored when they are not valid, and the task stays', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const mindmap = load('<task progress="60" priority="12" due="2026-02-30"/>');
    expect(features(mindmap)).toEqual([['task', { progress: '60' }]]);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});

describe('the progress icons of the maps saved before tasks existed', () => {
  it.each(['tango', 'pela'])('become a task (%s)', (version) => {
    const mindmap = load('<icon id="flag_blue"/><icon id="task_75"/>', version);
    expect(features(mindmap)).toEqual([
      ['icon', { id: 'flag_blue' }],
      ['task', { progress: '75' }],
    ]);
    expect(save(mindmap)).not.toContain('task_75');
  });

  it('become one task: a topic could have several of them', () => {
    expect(features(load('<icon id="task_25"/><icon id="task_100"/>'))).toEqual([
      ['task', { progress: '25' }],
    ]);
  });

  it('become a task in a beta map', () => {
    const xml =
      '<map name="map" version="beta"><topic central="true" id="1" text="c"><icon id="task_50"/></topic></map>';
    const document_ = new DOMParser().parseFromString(xml, 'text/xml');
    const mindmap = XMLSerializerFactory.createFromDocument(document_).loadFromDom(
      document_,
      'map',
    );
    expect(features(mindmap)).toEqual([['task', { progress: '50' }]]);
  });
});
