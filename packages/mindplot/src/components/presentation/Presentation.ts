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

import type Designer from '../Designer';
import type { DesignerView, ViewportInsets } from '../Designer';
import type Topic from '../Topic';
import { buildTour, rootsOf } from './tour';

/** How far a slide may magnify its topics: up to twice their size. */
const SLIDE_MIN_ZOOM = 0.5;

/** Where a slide is: the topic it presents, by id, or the overview. */
export type SlideKey = number | 'overview';

export type PresentationOptions = {
  /**
   * The slide to open on: by its topic's id (a topic with no slide of its own opens the slide
   * it is shown on, its parent's), or the overview. The first slide when not given or not found.
   */
  at?: SlideKey;
  /**
   * The part of each edge of the canvas covered, as fitTopics takes it. By default, the insets
   * set on the designer (setViewportInsets).
   */
  insets?: ViewportInsets | (() => ViewportInsets);
  /** Glide from slide to slide (true by default). */
  animate?: boolean;
};

/**
 * Presents a map as a tour of slides (see buildTour), revealing each branch as the talk reaches
 * it: on a slide, the topics presented so far are expanded and the others collapsed, and the
 * camera frames the slide's topic with its children. The last slide is an overview of the whole
 * map, unless the first one already shows it all.
 *
 * It changes the map only through the topics, never through a command: nothing is undone,
 * nothing fires modelUpdate, so nothing asks for a save. stop() puts back the collapse state the
 * author left and the view the presentation started from. A save while it runs still writes the
 * map as the author left it: see withOriginalState.
 *
 * Start one with Designer.startPresentation(), which ends any other, and ends it on a new map or
 * on dispose.
 */
class Presentation {
  private readonly _designer: Designer;

  private readonly _tour: Topic[];

  private readonly _hasOverview: boolean;

  // Every topic with children, but the central one, and whether the author left it collapsed.
  private readonly _authorCollapsed: Map<Topic, boolean>;

  private readonly _view: DesignerView;

  private readonly _insets: ViewportInsets | (() => ViewportInsets) | undefined;

  private readonly _animate: boolean;

  private readonly _listeners = new Set<() => void>();

  private _slide = -1;

  private _active = true;

  constructor(designer: Designer, options: PresentationOptions = {}) {
    this._designer = designer;
    const topics = designer.getModel().getTopics();
    const roots = rootsOf(topics);
    this._tour = buildTour(roots);
    // A single root with no grandchildren is all on the first slide: an overview would repeat it.
    this._hasOverview = this._tour.length > 1 || roots.length > 1;
    this._authorCollapsed = new Map(
      topics
        .filter((topic) => !topic.isCentralTopic() && topic.getChildren().length > 0)
        .map((topic) => [topic, topic.getModel().areChildrenShrunken()]),
    );
    this._view = designer.captureView();
    this._insets = options.insets;
    this._animate = options.animate ?? true;
    this.goTo(options.at === undefined ? 0 : this.slideOf(options.at));
  }

  /**
   * The slide that shows `key`: the overview, a topic's own slide, or for a topic with none, the
   * slide of its closest ancestor that has one. 0 for a topic not on the map.
   */
  slideOf(key: SlideKey): number {
    if (key === 'overview') {
      return this.getSlideCount() - 1;
    }
    let topic = this._designer.getModel().findTopicById(key);
    while (topic) {
      const slide = this._tour.indexOf(topic);
      if (slide >= 0) {
        return slide;
      }
      topic = topic.getParent();
    }
    return 0;
  }

  /** The key of a slide, to name it in a link: its topic's id, or 'overview'. */
  keyOf(slide = this._slide): SlideKey {
    return this.getSlideTopic(slide)?.getId() ?? 'overview';
  }

  /** How many slides there are: one per topic of the tour, and the overview. */
  getSlideCount(): number {
    return this._tour.length + (this._hasOverview ? 1 : 0);
  }

  /** The slide shown, from 0. */
  getSlide(): number {
    return this._slide;
  }

  /** The topic the slide presents, or undefined on the overview. */
  getSlideTopic(slide = this._slide): Topic | undefined {
    return this._tour[slide];
  }

  isActive(): boolean {
    return this._active;
  }

  /** Shows a slide: from 0, the nearest one when out of range. */
  goTo(slide: number): void {
    if (!this._active) {
      return;
    }
    const target = Math.min(Math.max(Math.trunc(slide), 0), this.getSlideCount() - 1);
    const changed = target !== this._slide;
    this._slide = target;

    // The topics presented so far, this one included, are open; the others are closed.
    const presented = new Set(this._tour.slice(0, target + 1));
    this._setCollapsed((topic) => !presented.has(topic));

    // A slide frames its topic with its children; the overview, the whole map.
    const topic = this.getSlideTopic();
    const framed = topic ? [topic, ...topic.getChildren()] : this._visibleTopics();
    const insets = typeof this._insets === 'function' ? this._insets() : this._insets;
    this._designer.fitTopics(framed, {
      ...(insets && { insets }),
      minZoom: topic ? SLIDE_MIN_ZOOM : 1,
      animate: this._animate,
    });

    if (changed) {
      this._notify();
    }
  }

  next(): void {
    this.goTo(this._slide + 1);
  }

  previous(): void {
    this.goTo(this._slide - 1);
  }

  /** Ends the presentation: the map is collapsed and framed as before it started. */
  stop(): void {
    if (!this._active) {
      return;
    }
    this._active = false;
    this._setCollapsed((topic) => this._authorCollapsed.get(topic) ?? false);
    this._designer.restoreView(this._view);
    this._designer.presentationEnded(this);
    this._notify();
  }

  /**
   * Runs `fn` with the model as the author left it: the collapse state of each topic and the zoom
   * the presentation started from, so that a save while it runs (an autosave, the flush of a
   * closing page) writes the map, not the slide. Only the model changes, for the time of `fn`,
   * which must serialize synchronously: nothing is laid out or drawn again.
   */
  withOriginalState<T>(fn: () => T): T {
    if (!this._active) {
      return fn();
    }
    const model = this._designer.getModel();
    const changed = [...this._authorCollapsed].filter(
      ([topic, collapsed]) => topic.getModel().areChildrenShrunken() !== collapsed,
    );
    const zoom = model.getZoom();
    changed.forEach(([topic, collapsed]) => topic.getModel().setChildrenShrunken(collapsed));
    model.setZoom(this._view.zoom);
    try {
      return fn();
    } finally {
      changed.forEach(([topic, collapsed]) => topic.getModel().setChildrenShrunken(!collapsed));
      model.setZoom(zoom);
    }
  }

  /** Calls `listener` when the slide changes or the presentation ends. Returns how to stop. */
  subscribe(listener: () => void): () => void {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  private _setCollapsed(collapsed: (topic: Topic) => boolean): void {
    let changed = false;
    this._authorCollapsed.forEach((_author, topic) => {
      const value = collapsed(topic);
      if (topic.areChildrenShrunken() !== value) {
        topic.setChildrenShrunken(value);
        changed = true;
      }
    });
    if (changed) {
      this._designer.getLayoutEventBus().fireEvent('forceLayout');
    }
  }

  private _visibleTopics(): Topic[] {
    return this._designer
      .getModel()
      .getTopics()
      .filter((topic) => topic.isVisible());
  }

  private _notify(): void {
    this._listeners.forEach((listener) => listener());
  }
}

export default Presentation;
