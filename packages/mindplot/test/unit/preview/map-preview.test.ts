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
import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import createMapPreview, {
  DEFAULT_MAX_TOPICS,
  isTooBigToPreview,
  type MapPreviewOptions,
} from '../../../src/components/preview/mapPreview';
import { LAYOUT_ORIENTATION } from '../../../src/components/layout/LayoutType';
import { LineType } from '../../../src/components/LineType';
import { THEME_TYPES } from '../../../src/components/model/ThemeType';
import { TOPIC_SHAPE_TYPES } from '../../../src/components/model/INodeModel';

/** The document of the preview: fails if there is none, or if it is not well-formed. */
const render = (xml: string, options?: MapPreviewOptions): Element => {
  const preview = createMapPreview(xml, options);
  if (preview.status !== 'ready') {
    throw new Error(`Skipped: ${JSON.stringify(preview)}`);
  }
  const dom = new DOMParser().parseFromString(preview.svg, 'image/svg+xml');
  expect(dom.getElementsByTagName('parsererror')).toHaveLength(0);
  const attributes = Array.from(dom.querySelectorAll('*')).flatMap((node) => [...node.attributes]);
  expect(attributes.filter(({ value }) => /NaN|undefined|Infinity/.test(value))).toEqual([]);
  return dom.documentElement;
};

const texts = (svg: Element): string[] =>
  Array.from(svg.querySelectorAll('text')).map((text) => text.textContent ?? '');

const viewBox = (svg: Element) => {
  const [x = 0, y = 0, width = 0, height = 0] = (svg.getAttribute('viewBox') ?? '')
    .split(' ')
    .map(Number);
  return { x, y, width, height };
};

const map = (content: string, attributes = '', central = '') =>
  `<map name="m" version="tango" ${attributes}><topic central="true" id="1" text="Trip" ${central}>${content}</topic></map>`;

const topic = (id: number, text: string, attributes = '', content = '') =>
  `<topic id="${id}" text="${text}" position="${id * 10},0" ${attributes}>${content}</topic>`;

const THREE_LEVELS = map(
  topic(2, 'Hotel', 'order="0"', topic(3, 'Booked', 'order="0"', topic(4, 'Paid', 'order="0"'))) +
    topic(5, 'Flights', 'order="1"'),
);

const manyTopics = (count: number) =>
  map(Array.from({ length: count - 1 }, (_, i) => topic(i + 2, `T${i}`, `order="${i}"`)).join(''));

let warn: ReturnType<typeof jest.spyOn>;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe('what a preview shows', () => {
  it('writes the text of the first levels only, and a bar for the next one', () => {
    const svg = render(THREE_LEVELS);
    expect(texts(svg).sort()).toEqual(['Flights', 'Hotel', 'Trip']);
    expect(svg.querySelectorAll('rect[opacity]')).toHaveLength(1);
  });

  it('draws as many levels, and writes as many, as it is asked', () => {
    expect(texts(render(THREE_LEVELS, { levels: 3, textLevels: 3 })).sort()).toEqual([
      'Booked',
      'Flights',
      'Hotel',
      'Paid',
      'Trip',
    ]);
    const central = render(THREE_LEVELS, { levels: 0 });
    expect(texts(central)).toEqual(['Trip']);
    expect(central.querySelectorAll('path, polyline')).toHaveLength(0);
  });

  it('does not show what is under a collapsed topic', () => {
    const svg = render(map(topic(2, 'Hotel', 'order="0" shrink="true"', topic(3, 'Booked'))));
    expect(svg.querySelectorAll('rect[opacity]')).toHaveLength(0);
  });

  it('shows a floating topic, where it is', () => {
    const xml = map('').replace('</map>', '<topic id="9" text="Idea" position="300,150"/></map>');
    const svg = render(xml);
    expect(texts(svg).sort()).toEqual(['Idea', 'Trip']);
    const { x, y, width, height } = viewBox(svg);
    expect(x + width).toBeGreaterThan(300);
    expect(y + height).toBeGreaterThan(150);
  });

  it('shows the text that the editor gives to a topic without one', () => {
    expect(
      texts(render('<map version="tango"><topic central="true" id="1"/></map>'))[0],
    ).toBeTruthy();
  });

  it('uses the colours that the map sets', () => {
    const svg = render(
      map(topic(2, 'Hotel', 'order="0" shape="rectangle" bgColor="#123456" brColor="#654321"')),
    );
    const box = svg.querySelector('rect[fill="#123456"]');
    expect(box?.getAttribute('stroke')).toBe('#654321');
    expect(box?.getAttribute('rx')).toBe('0');
  });

  it('changes with the variant', () => {
    const light = createMapPreview(THREE_LEVELS, { variant: 'light' });
    const dark = createMapPreview(THREE_LEVELS, { variant: 'dark' });
    expect(light).not.toEqual(dark);
  });

  it('gives the same picture every time', () => {
    expect(createMapPreview(THREE_LEVELS)).toEqual(createMapPreview(THREE_LEVELS));
  });
});

describe('relationships', () => {
  const related = (attributes: string, to = 5) =>
    THREE_LEVELS.replace(
      '</map>',
      `<relationship srcTopicId="2" destTopicId="${to}" ${attributes}/></map>`,
    );
  const drawn = (svg: Element) => svg.querySelectorAll('path[stroke="#00ff00"]');

  it('draws the line and the arrows that it has', () => {
    const attributes = 'strokeColor="#00ff00" endArrow="true"';
    expect(drawn(render(related(`${attributes} startArrow="true"`)))).toHaveLength(3);
    expect(drawn(render(related(`${attributes} startArrow="false"`)))).toHaveLength(2);
  });

  it.each([
    ['deeper than what is drawn', 4],
    ['that does not exist', 99],
  ])('skips one to a topic %s', (_, to) => {
    expect(drawn(render(related('strokeColor="#00ff00"', to)))).toHaveLength(0);
  });
});

describe('the size of the picture', () => {
  it('is 320 x 200, or the one asked for', () => {
    expect(render(THREE_LEVELS).getAttribute('width')).toBe('320');
    expect(render(THREE_LEVELS).getAttribute('height')).toBe('200');
    expect(render(THREE_LEVELS, { size: { width: 90, height: 60 } }).getAttribute('width')).toBe(
      '90',
    );
  });

  it.each([
    ['wide', { width: 400, height: 100 }],
    ['tall', { width: 100, height: 400 }],
  ])('holds the whole map, in the proportions of a %s picture', (_, size) => {
    const svg = render(manyTopics(30), { size });
    const { x, y, width, height } = viewBox(svg);
    expect(width / height).toBeCloseTo(size.width / size.height, 1);
    svg.querySelectorAll('rect[stroke]').forEach((rect) => {
      const at = (name: string) => Number(rect.getAttribute(name));
      expect(at('x')).toBeGreaterThanOrEqual(x);
      expect(at('y')).toBeGreaterThanOrEqual(y);
      expect(at('x') + at('width')).toBeLessThanOrEqual(x + width);
      expect(at('y') + at('height')).toBeLessThanOrEqual(y + height);
    });
  });

  it('leaves the deepest level out when the map would be too small to see', () => {
    const branches = Array.from({ length: 8 }, (_, i) => {
      const id = (i + 2) * 10;
      const children = Array.from({ length: 12 }, (_child, j) =>
        topic(id + j + 100, 'child', `order="${j}"`),
      );
      return topic(id, `Branch ${i}`, `order="${i}"`, children.join(''));
    });
    const xml = map(branches.join(''), 'layout="list"');
    const bars = (options?: MapPreviewOptions) =>
      render(xml, options).querySelectorAll('rect[opacity]').length;
    expect(bars()).toBe(0);
    expect(texts(render(xml))).toHaveLength(9);
    expect(bars({ size: { width: 2000, height: 2000 } })).toBe(8 * 12);
  });

  it('ends with the main topics, however small they are', () => {
    expect(
      texts(render(manyTopics(150), { size: { width: 20, height: 20 }, levels: 9 })),
    ).toHaveLength(150);
  });

  it('does not blow up a small map', () => {
    expect(viewBox(render(map('')))).toMatchObject({ width: 320, height: 200 });
  });
});

describe('a big map', () => {
  it('is skipped, past the limit', () => {
    expect(createMapPreview(manyTopics(DEFAULT_MAX_TOPICS)).status).toBe('ready');
    expect(createMapPreview(manyTopics(DEFAULT_MAX_TOPICS + 1))).toEqual({
      status: 'skipped',
      reason: 'too-big',
    });
  });

  it('has the limit it is asked', () => {
    expect(isTooBigToPreview(manyTopics(10), 10)).toBe(false);
    expect(isTooBigToPreview(manyTopics(11), 10)).toBe(true);
  });

  it('is skipped too when it has few topics and too much text', () => {
    expect(isTooBigToPreview(map(`<note><![CDATA[${'x'.repeat(1_000_001)}]]></note>`))).toBe(true);
  });

  it('is never parsed', () => {
    const parse = jest.spyOn(DOMParser.prototype, 'parseFromString');
    createMapPreview(manyTopics(5000));
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });

  it('is told by its topics, and not by what starts like one', () => {
    const xml = map(topic(2, 'a').replace('</topic>', '<topical/></topic>'));
    expect(isTooBigToPreview(xml, 2)).toBe(false);
  });
});

describe('a map that can not be read', () => {
  it.each([
    ['empty', ''],
    ['not XML', 'hello'],
    ['cut', THREE_LEVELS.slice(0, 80)],
    ['another document', '<html><body/></html>'],
    ['without a central topic', '<map version="tango"/>'],
    ['of an unknown version', map('').replace('tango', 'waltz')],
  ])('is skipped: %s', (_, xml) => {
    expect(createMapPreview(xml)).toMatchObject({ status: 'skipped', reason: 'invalid' });
  });

  it.each([
    ['positions', topic(2, 'a', 'order="0"').replace('20,0', 'NaN,NaN')],
    ['no positions', '<topic id="2" text="a" order="0"/><topic id="3" text="b" order="1"/>'],
    ['no orders', topic(2, 'a') + topic(3, 'b') + topic(4, 'c')],
    ['the same order', topic(2, 'a', 'order="0"') + topic(3, 'b', 'order="0"')],
    ['holes in the orders', topic(2, 'a', 'order="7"') + topic(3, 'b', 'order="40"')],
  ])('is still drawn with damaged %s', (_, content) => {
    expect(texts(render(map(content)))).toContain('a');
  });
});

describe('what a map says can not get out of the picture', () => {
  const HOSTILE = '&quot;/&gt;&lt;script&gt;alert(1)&lt;/script&gt;';

  it('in a text', () => {
    const svg = render(map(topic(2, '&lt;script&gt;x&lt;/script&gt;', 'order="0"')));
    expect(svg.querySelectorAll('script')).toHaveLength(0);
    expect(texts(svg)).toContain('<script>x</script>');
  });

  it.each(['bgColor', 'brColor', 'connColor'])('in %s', (name) => {
    const svg = render(map(topic(2, 'a', `order="0" shape="rectangle" ${name}="${HOSTILE}"`)));
    expect(svg.querySelectorAll('script')).toHaveLength(0);
  });

  it('in the font', () => {
    const svg = render(map(topic(2, 'a', `order="0" fontStyle="${HOSTILE};;;;;"`)));
    expect(svg.querySelectorAll('script')).toHaveLength(0);
  });

  it('nor bring a link, a picture or a style in', () => {
    const content = '<link url="https://example.com"/><note><![CDATA[<img src="x">]]></note>';
    const svg = render(map(topic(2, 'a', 'order="0"', content)));
    expect(svg.querySelectorAll('a, image, foreignObject, style')).toHaveLength(0);
  });
});

describe('every look that a map may have', () => {
  const layouts = Object.keys(LAYOUT_ORIENTATION);
  const lines = Object.values(LineType).filter((value) => typeof value === 'number');

  it.each(layouts.flatMap((layout) => lines.map((line) => [layout, line] as const)))(
    'layout %s with lines of type %s',
    (layout, line) => {
      const xml = map(
        topic(2, 'a', 'order="0"', topic(3, 'c', 'order="0"')) + topic(4, 'b', 'order="1"'),
        `layout="${layout}"`,
        `connStyle="${line}"`,
      );
      expect(render(xml).querySelectorAll('path, polyline')).toHaveLength(3);
    },
  );

  it.each(THEME_TYPES.flatMap((theme) => [[theme, 'light'] as const, [theme, 'dark'] as const]))(
    'theme %s, %s',
    (theme, variant) => {
      const xml = THREE_LEVELS.replace('<map ', `<map theme="${theme}" `);
      expect(texts(render(xml, { variant }))).toHaveLength(3);
    },
  );

  it.each([...TOPIC_SHAPE_TYPES])('shape %s', (shape) => {
    const svg = render(map(topic(2, 'a', `order="0" shape="${shape}"`)));
    expect(texts(svg)).toHaveLength(shape === 'image' ? 1 : 2);
  });
});

describe('the attributes that a map sets', () => {
  const styled = (attributes: string) =>
    render(map(topic(2, 'Hotel', `order="0" shape="rectangle" ${attributes}`)));
  const box = (svg: Element) => Array.from(svg.querySelectorAll('rect[stroke]')).pop();
  const label = (svg: Element) =>
    Array.from(svg.querySelectorAll('text')).find((text) => text.textContent === 'Hotel');

  it('the style of the border', () => {
    const solid = box(styled('brStyle="solid"'))?.getAttribute('stroke-dasharray');
    const dashed = box(styled('brStyle="dashed"'))?.getAttribute('stroke-dasharray');
    const dotted = box(styled('brStyle="dotted"'))?.getAttribute('stroke-dasharray');
    expect(solid).toBeNull();
    expect(dashed).toBeTruthy();
    expect(dotted).toBeTruthy();
    expect(dotted).not.toBe(dashed);
  });

  it('the font: family, size, colour, weight and style', () => {
    const text = label(styled('fontStyle="Arial;20;#112233;bold;italic;"'));
    expect(text?.getAttribute('font-family')).toMatch(/^Arial/);
    expect(text?.getAttribute('fill')).toBe('#112233');
    expect(text?.getAttribute('font-weight')).toBe('bold');
    expect(text?.getAttribute('font-style')).toBe('italic');
    const small = label(styled('fontStyle="Arial;10;;;;"'));
    expect(Number(text?.getAttribute('font-size'))).toBeCloseTo(
      Number(small?.getAttribute('font-size')) * 2,
      0,
    );
  });

  it('a bigger font makes a bigger box', () => {
    const width = (size: number) =>
      Number(box(styled(`fontStyle=";${size};;;;"`))?.getAttribute('width'));
    expect(width(24)).toBeGreaterThan(width(10));
  });

  it('the colour of a line, which its branch inherits', () => {
    const child = topic(3, 'Booked', 'order="0"');
    const svg = render(map(topic(2, 'Hotel', 'order="0" connColor="#aa00bb"', child)));
    expect(svg.querySelectorAll('path[stroke="#aa00bb"], polyline[stroke="#aa00bb"]')).toHaveLength(
      2,
    );
  });

  it('the type of the lines of one branch only', () => {
    const branch = (id: number, attributes: string) =>
      topic(id, 'x', attributes, topic(id + 10, 'y', 'order="0"'));
    const xml = map(
      branch(2, `order="0" connStyle="${LineType.POLYLINE_STRAIGHT}"`) + branch(3, 'order="1"'),
      'theme="classic"',
    );
    const svg = render(xml);
    expect(svg.querySelectorAll('polyline')).toHaveLength(1);
    expect(svg.querySelectorAll('path')).toHaveLength(3);
  });

  it('the style of a relationship', () => {
    const dashes = (style: string) =>
      render(
        THREE_LEVELS.replace(
          '</map>',
          `<relationship srcTopicId="2" destTopicId="5" strokeColor="#00ff00" strokeStyle="${style}" endArrow="false" startArrow="false"/></map>`,
        ),
      )
        .querySelector('path[stroke="#00ff00"]')
        ?.getAttribute('stroke-dasharray');
    expect(dashes('solid')).toBeNull();
    expect(dashes('dashed')).toBeTruthy();
    expect(dashes('dotted')).not.toBe(dashes('dashed'));
  });

  it('the layout: each one places the topics its own way', () => {
    const viewBoxes = Object.keys(LAYOUT_ORIENTATION).map((layout) =>
      render(THREE_LEVELS.replace('<map ', `<map layout="${layout}" `), {
        size: { width: 10, height: 10 },
      }).getAttribute('viewBox'),
    );
    expect(new Set(viewBoxes).size).toBe(Object.keys(LAYOUT_ORIENTATION).length);
  });

  it('the background of the canvas', () => {
    const xml = THREE_LEVELS.replace(
      '<map ',
      '<map backgroundColor="#fafad2" backgroundPattern="solid" ',
    );
    expect(render(xml).querySelector('rect')?.getAttribute('fill')).toBe('#fafad2');
  });
});

describe('real maps', () => {
  const folders = [
    path.resolve(__dirname, '../export/input'),
    path.resolve(__dirname, '../../../../editor/test/playground/map-render/samples'),
  ];
  const files = folders.flatMap((folder) =>
    fs
      .readdirSync(folder)
      .filter((file) => file.endsWith('.wxml'))
      .map((file) => [file, path.join(folder, file)] as const),
  );

  it.each(files)('%s', (_, file) => {
    const xml = fs.readFileSync(file, 'utf8');
    const preview = createMapPreview(xml);
    if (isTooBigToPreview(xml)) {
      expect(preview).toEqual({ status: 'skipped', reason: 'too-big' });
    } else {
      expect(preview.status).toBe('ready');
      expect(texts(render(xml)).length).toBeGreaterThan(0);
    }
  });
});

describe('The sticky notes of a preview', () => {
  const sticky = (id: number, x: number) =>
    `<sticky id="${id}" position="${x},400" text="Buy milk" bgColor="#ff0000"/>`;
  const withNotes = (notes: string) => THREE_LEVELS.replace('</map>', `${notes}</map>`);

  it('are drawn, with their colour, and within the picture', () => {
    const svg = render(withNotes(sticky(20, 900)));
    expect(texts(svg).join(' ')).toContain('Buy milk');
    expect(svg.outerHTML).toContain('#ff0000');
    const { x, width } = viewBox(svg);
    expect(x + width).toBeGreaterThanOrEqual(900);
  });

  it('count for a map that is too big', () => {
    const many = Array.from({ length: DEFAULT_MAX_TOPICS + 1 }, (_, i) => sticky(100 + i, i));
    expect(isTooBigToPreview(withNotes(many.join('')))).toBe(true);
    expect(isTooBigToPreview(withNotes(sticky(20, 0)))).toBe(false);
  });
});
