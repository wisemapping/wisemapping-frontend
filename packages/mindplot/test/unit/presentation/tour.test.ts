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

import { buildDesigner } from '../commands/designer-harness';
import type Designer from '../../../src/components/Designer';
import { buildTour, rootsOf } from '../../../src/components/presentation/tour';
import { FLAT_MAP, TOUR_MAP } from './maps';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const designers: Designer[] = [];

afterEach(() => {
  designers.splice(0).forEach((designer) => designer.dispose());
  document.body.innerHTML = '';
});

const tourOf = async (xml: string): Promise<number[]> => {
  const { designer } = await buildDesigner(xml);
  designers.push(designer);
  return buildTour(rootsOf(designer.getModel().getTopics())).map((topic) => topic.getId());
};

describe('buildTour', () => {
  it('stops at the central topic, then at each topic with children, depth first', async () => {
    // A mind map reads its right side (A, then C), then its left one (B). A1, A2a, C1, B1 and
    // F1 are leaves: each is shown on its parent's slide.
    expect(await tourOf(TOUR_MAP())).toEqual([0, 1, 3, 7, 5, 8]);
  });

  it('tours a branch the author collapsed, as any other', async () => {
    expect(await tourOf(TOUR_MAP())).toContain(5);
  });

  it('reads a tree top to bottom', async () => {
    // A tree has one side: the main topics in their order, A, B, then C.
    expect(await tourOf(TOUR_MAP('tree'))).toEqual([0, 1, 3, 5, 7, 8]);
  });

  it('reads a list top to bottom', async () => {
    expect(await tourOf(TOUR_MAP('list'))).toEqual([0, 1, 3, 5, 7, 8]);
  });

  it('always stops at a root, even one with no children', async () => {
    expect(await tourOf(FLAT_MAP)).toEqual([0]);
  });
});

describe('rootsOf', () => {
  it('puts the central topic first, then the floating ones', async () => {
    const { designer } = await buildDesigner(TOUR_MAP());
    designers.push(designer);
    const topics = designer.getModel().getTopics();
    // Whatever order the model lists them in.
    expect(rootsOf([...topics].reverse()).map((topic) => topic.getId())).toEqual([0, 8]);
  });
});
