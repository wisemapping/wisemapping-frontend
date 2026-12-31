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
jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/*
 * The preview has its own drawing, and shares the rest with the canvas. Here the same map goes
 * through both, with the same size of text, and every topic has to be in the same place and to look
 * the same: a change of the editor that the preview misses fails here.
 */
import fs from 'fs';
import path from 'path';
import { describe, expect, it, jest } from '@jest/globals';
import { buildDesigner, SAMPLE_MAP } from '../commands/designer-harness';
import { LAYOUT_ORIENTATION } from '../../../src/components/layout/LayoutType';
import { LineType } from '../../../src/components/LineType';
import { THEME_TYPES } from '../../../src/components/model/ThemeType';
import type Topic from '../../../src/components/Topic';
import XMLSerializerFactory from '../../../src/components/persistence/XMLSerializerFactory';
import { drawConnection } from '../../../src/components/preview/drawPreview';
import { previewTopics } from '../../../src/components/preview/mapPreview';
import type PreviewTopic from '../../../src/components/preview/PreviewTopic';

const input = (file: string) =>
  fs.readFileSync(path.resolve(__dirname, '../export/input', file), 'utf8');

const withLayout = (xml: string, layout: string) =>
  xml.replace('<map ', `<map layout="${layout}" `);

const previewOf = (xml: string): PreviewTopic[] => {
  const dom = new DOMParser().parseFromString(xml, 'text/xml');
  const mindmap = XMLSerializerFactory.createFromDocument(dom).loadFromDom(dom, 'sample');
  return previewTopics(mindmap, {
    levels: Number.POSITIVE_INFINITY,
    // The box that the harness gives to every text.
    measureText: (lines) => ({ width: 60, height: 14, fontHeight: 14 / lines.length }),
  });
};

const isPlain = (topic: Topic): boolean =>
  topic.getModel().getFeatures().length === 0 && !topic.getModel().getImageEmojiChar();

const LAYOUTS = Object.keys(LAYOUT_ORIENTATION);
const LINES = Object.values(LineType).filter((value) => typeof value === 'number');

const MAPS: [string, string][] = [
  ...THEME_TYPES.map((theme): [string, string] => [
    `the theme ${theme}`,
    SAMPLE_MAP.replace('<map ', `<map theme="${theme}" `),
  ]),
  // A style set on the central topic is that of all the lines.
  ...LAYOUTS.flatMap((layout) =>
    LINES.map((line): [string, string] => [
      `lines of type ${line} in the layout ${layout}`,
      withLayout(SAMPLE_MAP, layout).replace(
        'central="true"',
        `central="true" connStyle="${line}"`,
      ),
    ]),
  ),
  ...LAYOUTS.map((layout): [string, string] => [
    `boundaries in the layout ${layout}`,
    withLayout(SAMPLE_MAP, layout)
      .replace('id="1"', 'id="1" boundary="solid" boundaryText="All"')
      .replace('id="2"', 'id="2" boundary="dashed" boundaryColor="#ff0000"'),
  ]),
  ['i18n.wxml', input('i18n.wxml')],
  ['shape-none-test.wxml', input('shape-none-test.wxml')],
];

describe.each(MAPS)('%s', (_, xml) => {
  it('has every topic where the editor has it, with its size and its look', async () => {
    const { designer } = await buildDesigner(xml);
    const canvas = designer.getModel().getTopics();
    // Icons take room, and the preview leaves them out: such a map would not compare.
    expect(canvas.every(isPlain)).toBe(true);

    const preview = previewOf(xml);
    expect(preview).toHaveLength(canvas.length);
    preview.forEach((topic) => {
      const same = canvas.find((other) => other.getId() === topic.getId())!;
      const look = (t: Topic | PreviewTopic) => ({
        id: t.getId(),
        position: t.getPosition(),
        size: t.getSize(),
        order: t.getOrder(),
        shape: t.getShapeType(),
        border: t.getBorderColor('light'),
        line: t.getConnectionColor('light'),
      });
      expect(look(topic)).toEqual(look(same));
      expect(topic.theme.getBackgroundColor(topic)).toBe(same.getBackgroundColor('light'));
      expect(topic.theme.getFontColor(topic)).toBe(same.getFontColor('light'));
    });
  });

  it('has the lines of the editor', async () => {
    const { designer } = await buildDesigner(xml);
    previewOf(xml).forEach((topic) => {
      const parent = topic.getParent();
      if (!parent) return;
      const same = designer.getModel().findTopicById(topic.getId())!;
      const line = same.getOutgoingLine()!.getLine().getElementClass().peer._native as Element;
      const drawn = new DOMParser().parseFromString(
        drawConnection(topic, parent, same.getOrientation()),
        'image/svg+xml',
      ).documentElement;
      expect(drawn.tagName).toBe(line.tagName);
      expect(drawn.getAttribute('stroke')).toBe(line.getAttribute('stroke'));
      expect(Number(drawn.getAttribute('stroke-width'))).toBe(
        Number(line.getAttribute('stroke-width')),
      );
      expect(drawn.getAttribute('points')).toBe(line.getAttribute('points'));

      // The canvas takes the wiggle of a neuron from its first draw, before the topics are in their
      // place: only its ends compare.
      const isNeuron = parent.theme.getConnectionType(parent) === LineType.NEURON;
      const pathOf = (node: Element) => {
        const d = node.getAttribute('d');
        const points = d?.match(/-?[\d.]+,-?[\d.]+/g);
        return isNeuron ? [points?.[0], points?.[points.length - 1]] : d;
      };
      expect(pathOf(drawn)).toEqual(pathOf(line));
    });
  });
});
