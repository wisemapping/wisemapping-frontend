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
import type { Harness } from '../commands/designer-harness';
import type Designer from '../../../src/components/Designer';
import { resize, sizeContainer, viewportOf } from '../designer/viewport';
import { FLAT_MAP, TOUR_MAP } from './maps';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

// The tour of TOUR_MAP: Central, A, A2, C, B, Floating, then the overview.
const SLIDES = { central: 0, a: 1, a2: 2, c: 3, b: 4, floating: 5, overview: 6 };

const designers: Designer[] = [];

const build = async (xml = TOUR_MAP(), mode?: Parameters<typeof buildDesigner>[2]) => {
  const harness = await buildDesigner(xml, undefined, mode);
  designers.push(harness.designer);
  sizeContainer(harness.designer, 1000, 600);
  return harness;
};

afterEach(() => {
  designers.splice(0).forEach((designer) => designer.dispose());
  document.body.innerHTML = '';
  jest.useRealTimers();
});

/** The ids of the topics shown, sorted. */
const shown = ({ designer }: Harness): number[] =>
  designer
    .getModel()
    .getTopics()
    .filter((topic) => topic.isVisible())
    .map((topic) => topic.getId())
    .sort((a, b) => a - b);

/** The ids of the topics whose branch is collapsed, sorted. */
const collapsed = ({ designer }: Harness): number[] =>
  designer
    .getModel()
    .getTopics()
    .filter((topic) => topic.areChildrenShrunken())
    .map((topic) => topic.getId())
    .sort((a, b) => a - b);

describe('Presentation', () => {
  describe('slides', () => {
    it('has a slide per topic of the tour, and an overview', async () => {
      const { designer } = await build();
      const presentation = designer.startPresentation({ animate: false });

      expect(presentation.getSlideCount()).toBe(7);
      expect(presentation.getSlide()).toBe(0);
      expect(
        [0, 1, 2, 3, 4, 5, 6].map((slide) => presentation.getSlideTopic(slide)?.getId()),
      ).toEqual([0, 1, 3, 7, 5, 8, undefined]);
    });

    it('has no overview when the first slide already shows the whole map', async () => {
      const { designer } = await build(FLAT_MAP);
      const presentation = designer.startPresentation({ animate: false });

      expect(presentation.getSlideCount()).toBe(1);
    });

    it('moves forward and back, and stays within the tour', async () => {
      const { designer } = await build();
      const presentation = designer.startPresentation({ animate: false });

      presentation.previous();
      expect(presentation.getSlide()).toBe(0);
      presentation.next();
      presentation.next();
      expect(presentation.getSlide()).toBe(2);
      presentation.previous();
      expect(presentation.getSlide()).toBe(1);
      presentation.goTo(99);
      expect(presentation.getSlide()).toBe(SLIDES.overview);
      presentation.next();
      expect(presentation.getSlide()).toBe(SLIDES.overview);
      presentation.goTo(-3);
      expect(presentation.getSlide()).toBe(0);
    });
  });

  describe('progressive reveal', () => {
    it('opens on the central topic with its main topics, every branch closed', async () => {
      const harness = await build();
      harness.designer.startPresentation({ animate: false });

      expect(shown(harness)).toEqual([0, 1, 5, 7, 8]);
    });

    it('opens a branch when the talk reaches it, and keeps the branches presented open', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });

      presentation.goTo(SLIDES.a);
      expect(shown(harness)).toEqual([0, 1, 2, 3, 5, 7, 8]);

      presentation.goTo(SLIDES.a2);
      expect(shown(harness)).toEqual([0, 1, 2, 3, 4, 5, 7, 8]);

      presentation.goTo(SLIDES.c);
      expect(shown(harness)).toEqual([0, 1, 2, 3, 4, 5, 7, 8, 10]);
    });

    it('opens a branch the author left collapsed when the talk reaches it', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });

      presentation.goTo(SLIDES.b);
      expect(shown(harness)).toContain(6);
    });

    it('closes a branch again when going back before it', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });

      presentation.goTo(SLIDES.a2);
      presentation.goTo(SLIDES.central);
      expect(shown(harness)).toEqual([0, 1, 5, 7, 8]);
    });

    it('shows the whole map on the overview', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });

      presentation.goTo(SLIDES.overview);
      expect(shown(harness)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(collapsed(harness)).toEqual([]);
    });
  });

  describe('camera', () => {
    it("frames the slide's topic with its children", async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a);
      const onSlide = viewportOf(harness.designer);

      // The same fit, asked for directly.
      harness.designer.zoomToFit();
      harness.designer.fitTopics([harness.topic(1), harness.topic(2), harness.topic(3)], {
        minZoom: 0.5,
      });
      expect(viewportOf(harness.designer)).toEqual(onSlide);
    });

    it('may magnify a slide up to twice its size', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.c);

      // C and C1 are small next to a 1000x600 canvas: the zoom stops at 0.5 units per pixel.
      expect(viewportOf(harness.designer).size.width).toBeCloseTo(500, 6);
    });

    it('frames the whole map on the overview, as zoom to fit does', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.overview);
      const overview = viewportOf(harness.designer);

      harness.designer.zoomToFit();
      expect(viewportOf(harness.designer)).toEqual(overview);
    });

    it("leaves room for the presenter's controls", async () => {
      const harness = await build();
      const plain = harness.designer.startPresentation({ animate: false });
      plain.goTo(SLIDES.a);
      const withoutInsets = viewportOf(harness.designer);
      plain.stop();

      const presentation = harness.designer.startPresentation({
        animate: false,
        insets: () => ({ bottom: 200 }),
        at: 1,
      });
      expect(presentation.getSlide()).toBe(SLIDES.a);
      expect(viewportOf(harness.designer)).not.toEqual(withoutInsets);
    });

    it('keeps clear of the insets set on the designer', async () => {
      const harness = await build();
      const given = harness.designer.startPresentation({
        animate: false,
        insets: { bottom: 200 },
        at: 1,
      });
      const withInsets = viewportOf(harness.designer);
      given.stop();

      harness.designer.setViewportInsets(() => ({ bottom: 200 }));
      harness.designer.startPresentation({ animate: false, at: 1 });
      expect(viewportOf(harness.designer)).toEqual(withInsets);
    });

    it('glides from slide to slide', async () => {
      const harness = await build();
      jest.useFakeTimers();
      const presentation = harness.designer.startPresentation();
      jest.advanceTimersByTime(1000);
      const first = viewportOf(harness.designer);

      presentation.next();
      jest.advanceTimersByTime(200);
      const midway = viewportOf(harness.designer);
      jest.advanceTimersByTime(1000);
      const second = viewportOf(harness.designer);

      expect(midway).not.toEqual(first);
      expect(midway).not.toEqual(second);
      // At the end, the slide's own fit.
      presentation.goTo(SLIDES.central);
      jest.advanceTimersByTime(1000);
      harness.designer.fitTopics([harness.topic(1), harness.topic(2), harness.topic(3)], {
        minZoom: 0.5,
      });
      expect(viewportOf(harness.designer)).toEqual(second);
    });

    it('frames the slide again when the canvas is resized', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a);

      resize(harness.designer, 1400, 900);
      const resized = viewportOf(harness.designer);
      presentation.goTo(SLIDES.a);
      expect(viewportOf(harness.designer)).toEqual(resized);
    });
  });

  describe('stop', () => {
    it('puts back the collapse state the author left', async () => {
      const harness = await build();
      const before = shown(harness);
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.overview);

      presentation.stop();
      expect(shown(harness)).toEqual(before);
      expect(collapsed(harness)).toEqual([5]);
      expect(presentation.isActive()).toBe(false);
    });

    it('puts back the view and the zoom it started from', async () => {
      const harness = await build();
      harness.designer.zoomIn();
      const view = viewportOf(harness.designer);
      const { zoom } = harness.designer.getMindmapProperties();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a2);

      presentation.stop();
      expect(viewportOf(harness.designer)).toEqual(view);
      expect(harness.designer.getMindmapProperties().zoom).toBe(zoom);
    });

    it('keeps re-fitting the map on a resize when the view was a zoom to fit', async () => {
      const harness = await build();
      harness.designer.zoomToFit();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a);
      presentation.stop();

      resize(harness.designer, 1400, 900);
      const resized = viewportOf(harness.designer);
      harness.designer.zoomToFit();
      expect(viewportOf(harness.designer)).toEqual(resized);
    });

    it('ignores the slide keys once stopped', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.stop();
      const after = shown(harness);

      presentation.next();
      presentation.goTo(SLIDES.overview);
      expect(shown(harness)).toEqual(after);
      expect(presentation.getSlide()).toBe(0);
    });
  });

  describe('the map is not changed', () => {
    it('records no change: nothing to undo, nothing to save', async () => {
      const harness = await build();
      const xml = harness.save();
      const updates = jest.fn();
      harness.designer.addEvent('modelUpdate', updates);
      const presentation = harness.designer.startPresentation({ animate: false });

      for (let slide = 0; slide < presentation.getSlideCount(); slide++) {
        presentation.goTo(slide);
      }
      presentation.stop();
      expect(updates).not.toHaveBeenCalled();

      harness.designer.undo();
      expect(harness.save()).toEqual(xml);
    });

    it('saves the map as the author left it while presenting', async () => {
      const harness = await build();
      const xml = harness.save();
      const { zoom } = harness.designer.getMindmapProperties();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a2);
      // The slide does change the model: what a save would write without the guard.
      expect(harness.save()).not.toEqual(xml);
      expect(harness.designer.getMindmapProperties().zoom).not.toBe(zoom);

      const saved = presentation.withOriginalState(() => ({
        xml: harness.save(),
        zoom: harness.designer.getMindmapProperties().zoom,
      }));
      expect(saved).toEqual({ xml, zoom });
    });

    it('goes back to the slide once the save has the map', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a2);
      const slide = { xml: harness.save(), zoom: harness.designer.getMindmapProperties().zoom };

      presentation.withOriginalState(() => harness.save());
      expect({ xml: harness.save(), zoom: harness.designer.getMindmapProperties().zoom }).toEqual(
        slide,
      );
    });

    it('goes back to the slide even when the save throws', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });
      presentation.goTo(SLIDES.a2);
      const slide = harness.save();

      expect(() =>
        presentation.withOriginalState(() => {
          throw new Error('offline');
        }),
      ).toThrow('offline');
      expect(harness.save()).toEqual(slide);
    });

    it('presents a map the user can only view', async () => {
      const harness = await build(TOUR_MAP(), 'viewonly-public');
      const presentation = harness.designer.startPresentation({ animate: false });

      presentation.goTo(SLIDES.overview);
      expect(shown(harness)).toHaveLength(11);
      presentation.stop();
      expect(collapsed(harness)).toEqual([5]);
    });
  });

  describe('deep links', () => {
    it("opens on a topic's slide", async () => {
      const { designer } = await build();
      expect(designer.startPresentation({ animate: false, at: 3 }).getSlide()).toBe(SLIDES.a2);
    });

    it('opens a leaf on the slide it is shown on, its parent', async () => {
      const { designer } = await build();
      expect(designer.startPresentation({ animate: false, at: 4 }).getSlide()).toBe(SLIDES.a2);
      expect(designer.startPresentation({ animate: false, at: 6 }).getSlide()).toBe(SLIDES.b);
      expect(designer.startPresentation({ animate: false, at: 9 }).getSlide()).toBe(
        SLIDES.floating,
      );
    });

    it('opens on the overview', async () => {
      const { designer } = await build();
      expect(designer.startPresentation({ animate: false, at: 'overview' }).getSlide()).toBe(
        SLIDES.overview,
      );
    });

    it('opens on the first slide for a topic that is not on the map', async () => {
      const { designer } = await build();
      expect(designer.startPresentation({ animate: false, at: 404 }).getSlide()).toBe(0);
    });

    it('names each slide by its topic, and the last one as the overview', async () => {
      const { designer } = await build();
      const presentation = designer.startPresentation({ animate: false });

      expect([0, 1, 2, 3, 4, 5, 6].map((slide) => presentation.keyOf(slide))).toEqual([
        0,
        1,
        3,
        7,
        5,
        8,
        'overview',
      ]);
      presentation.goTo(SLIDES.c);
      expect(presentation.keyOf()).toBe(7);
    });
  });

  describe('listeners', () => {
    it('hears each new slide and the end, not a slide shown again', async () => {
      const { designer } = await build();
      const presentation = designer.startPresentation({ animate: false });
      const listener = jest.fn();
      const unsubscribe = presentation.subscribe(listener);

      presentation.next();
      presentation.goTo(SLIDES.a);
      expect(listener).toHaveBeenCalledTimes(1);
      presentation.stop();
      expect(listener).toHaveBeenCalledTimes(2);

      unsubscribe();
      presentation.next();
      expect(listener).toHaveBeenCalledTimes(2);
    });
  });

  describe('on the designer', () => {
    it('runs one presentation at a time', async () => {
      const harness = await build();
      const first = harness.designer.startPresentation({ animate: false });
      first.goTo(SLIDES.overview);
      const second = harness.designer.startPresentation({ animate: false });

      expect(first.isActive()).toBe(false);
      expect(harness.designer.getPresentation()).toBe(second);
      // The second one started from the author's map, not from the first one's slide.
      second.stop();
      expect(collapsed(harness)).toEqual([5]);
    });

    it('forgets a presentation once it ends', async () => {
      const { designer } = await build();
      designer.startPresentation({ animate: false }).stop();
      expect(designer.getPresentation()).toBeUndefined();
    });

    it('ends the presentation when another map is loaded', async () => {
      const harness = await build();
      const presentation = harness.designer.startPresentation({ animate: false });

      await harness.designer.loadMap(harness.designer.getMindmap());
      expect(presentation.isActive()).toBe(false);
      expect(harness.designer.getPresentation()).toBeUndefined();
    });

    it('ends the presentation when the designer is disposed', async () => {
      const { designer } = await build();
      const presentation = designer.startPresentation({ animate: false });

      designer.dispose();
      expect(presentation.isActive()).toBe(false);
    });
  });
});
