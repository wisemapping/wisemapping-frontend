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

import debounce from 'lodash/debounce';
import type { ElementClass, ElementPeer } from '@wisemapping/web2d';
import type LinkIcon from './LinkIcon';
import type LinkModel from './model/LinkModel';
import type NoteModel from './model/NoteModel';
import type NoteIcon from './NoteIcon';
import type Topic from './Topic';
import { $msg } from './Messages';
import ContentType from './ContentType';
import HtmlSanitizer from './security/HtmlSanitizer';

export type WidgetEventType = 'none' | 'link' | 'note';

/** Gives the address of a picture of the map that a url opens, or undefined when it has none to show. It never rejects. */
export type MapPictureLoader = (url: string) => Promise<string | undefined>;

/** What a link opens, and the picture of it that is on its way. */
type MapPicture = { url: string; src: Promise<string | undefined> };

// Tooltip timing constants
const TOOLTIP_SHOW_DELAY = 600; // milliseconds to wait before showing tooltip
const TOOLTIP_HIDE_DELAY = 1000; // milliseconds to wait before hiding tooltip

abstract class WidgetBuilder {
  protected _listener: (event: WidgetEventType, topic?: Topic) => void;

  private _showTimeout: number | undefined;

  private _loadMapPicture: MapPictureLoader | undefined;

  // How many times a tooltip was shown: a picture that arrives late is not of what is shown now.
  private _timesShown = 0;

  // Hides the tooltip it is given last, once the pointer has been away from it for a while.
  private _hideTooltip: ReturnType<typeof debounce<(tooltip: HTMLElement) => void>>;

  constructor() {
    this._listener = () => {};

    // Initialize debounced hide function for tooltips
    this._hideTooltip = debounce((tooltip: HTMLElement) => {
      tooltip.style.display = 'none';
    }, TOOLTIP_HIDE_DELAY);
  }

  /**
   * The shadow root of the web component of the topic's designer, which holds its tooltip: each
   * map on the page has its own. Undefined when the topic's map is not in a web component.
   */
  private static shadowRootOf(topic: Topic): ShadowRoot | undefined {
    const root = topic.getDesigner()?.getContainer().getRootNode();
    return root instanceof ShadowRoot ? root : undefined;
  }

  /** Near the icon, and inside the visible part of the map. */
  private static placeTooltip(tooltip: HTMLElement, icon: Element, mindmapComp: Element): void {
    const targetRect = icon.getBoundingClientRect();
    const tooltipWidth = tooltip.offsetWidth || 0;
    const tooltipHeight = tooltip.offsetHeight || 0;

    const containerRect = mindmapComp.getBoundingClientRect();
    const containerWidth = containerRect.width;
    const containerHeight = containerRect.height;

    // Decide whether to place tooltip above or below the icon.
    // Add a small margin so it does not sit directly over the icon.
    const margin = 8;
    const placeAbove =
      targetRect.bottom - containerRect.top + tooltipHeight + margin > containerHeight &&
      targetRect.top - containerRect.top > tooltipHeight + margin;

    let top = placeAbove
      ? targetRect.top - containerRect.top - tooltipHeight - margin
      : targetRect.bottom - containerRect.top + margin;

    // Center horizontally relative to the icon
    let left = targetRect.left - containerRect.left + targetRect.width / 2 - tooltipWidth / 2;

    // Clamp horizontally so the tooltip stays within the mindmap container
    if (left < 0) {
      left = 0;
    } else if (left + tooltipWidth > containerWidth) {
      left = Math.max(0, containerWidth - tooltipWidth);
    }

    // Final safety clamp for top within the container
    if (top < 0) {
      top = 0;
    } else if (top + tooltipHeight > containerHeight) {
      top = Math.max(0, containerHeight - tooltipHeight);
    }

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;
    tooltip.style.position = 'absolute';
  }

  /** A finger does not leave the icon as a mouse does: a press anywhere else closes it. */
  private hideOnPressOutside(tooltip: HTMLElement | null): void {
    const handlePress = (evt: Event): void => {
      if (tooltip && !evt.composedPath().includes(tooltip)) {
        tooltip.style.display = 'none';
        document.removeEventListener('pointerdown', handlePress, true);
      }
    };
    document.addEventListener('pointerdown', handlePress, true);
  }

  /** The host gives the pictures of the maps: without it, a link to a map shows its url only. */
  setMapPictureLoader(loader: MapPictureLoader | undefined): void {
    this._loadMapPicture = loader;
  }

  private createTooltip(
    topic: Topic,
    mindmapElement: ElementClass<ElementPeer>,
    // Read when it is shown: an edit can change what the link opens.
    title: () => string,
    linkModel?: LinkModel,
    noteModel?: NoteModel,
    // Where a click does nothing else, it shows the tooltip at once.
    showOnClick = false,
  ) {
    const webcomponentShadowRoot = WidgetBuilder.shadowRootOf(topic);
    if (!webcomponentShadowRoot) {
      console.warn('The map of the topic is not in a web component: it has no tooltips');
      return;
    }
    const mindmapComp = webcomponentShadowRoot.host;

    let tooltip = webcomponentShadowRoot.getElementById('mindplot-svg-tooltip');

    if (!tooltip) {
      const tooltipHTML =
        '<div id="mindplot-svg-tooltip" class="mindplot-svg-tooltip">' +
        '<div id="mindplot-svg-tooltip-content" class="mindplot-svg-tooltip-content">' +
        '<a id="mindplot-svg-tooltip-content-link" alt="Open in new window ..." class="mindplot-svg-tooltip-content-link" target="_blank" rel="nofollow noopener noreferrer"></a>' +
        '<a id="mindplot-svg-tooltip-content-map" class="mindplot-svg-tooltip-content-map" target="_blank" rel="nofollow noopener noreferrer" style="display: none"><img></a>' +
        '<p id="mindplot-svg-tooltip-content-note" class="mindplot-svg-tooltip-content-note"></p>' +
        '</div>' +
        '<div id="mindplot-svg-tooltip-title" class="mindplot-svg-tooltip-title"></div>' +
        '</div>';
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = tooltipHTML;
      webcomponentShadowRoot.appendChild(tempDiv.firstChild as HTMLElement);
      tooltip = webcomponentShadowRoot.getElementById('mindplot-svg-tooltip');

      if (tooltip) {
        tooltip.addEventListener('mouseover', (evt) => {
          // Cancel any pending hide when hovering over tooltip
          this._hideTooltip.cancel();
          (evt.currentTarget as HTMLElement).style.display = 'block';
          evt.stopPropagation();
        });
        tooltip.addEventListener('mouseleave', (evt) => {
          // Schedule hiding with debounce
          this._hideTooltip(evt.currentTarget as HTMLElement);
          evt.stopPropagation();
        });
      }
    }

    const loadPicture = (): MapPicture | undefined =>
      linkModel?.isMapLink() && this._loadMapPicture
        ? { url: linkModel.getUrl(), src: this._loadMapPicture(linkModel.getUrl()) }
        : undefined;

    const show = (targetElement: Element, picture: MapPicture | undefined): void => {
      // Built together with the tooltip, above.
      const tooltipTitle = webcomponentShadowRoot.getElementById('mindplot-svg-tooltip-title');
      const tooltipLink = webcomponentShadowRoot.getElementById(
        'mindplot-svg-tooltip-content-link',
      );
      const tooltipMap = webcomponentShadowRoot.getElementById('mindplot-svg-tooltip-content-map');
      const tooltipNote = webcomponentShadowRoot.getElementById(
        'mindplot-svg-tooltip-content-note',
      );
      if (!tooltipTitle || !tooltipLink || !tooltipMap || !tooltipNote) {
        return;
      }
      tooltipTitle.textContent = title();
      tooltipMap.style.display = 'none';

      // Configure content based on tooltip type
      if (linkModel) {
        tooltipLink.setAttribute('href', linkModel.getUrl());
        tooltipLink.setAttribute('rel', 'nofollow noopener noreferrer');
        tooltipLink.textContent = linkModel.getUrl();
        tooltipLink.style.display = 'block';
        tooltipNote.style.display = 'none';
      }

      if (noteModel) {
        if (noteModel.getContentType() === ContentType.HTML) {
          try {
            // Its links open in a new tab, so the map stays open.
            tooltipNote.innerHTML = HtmlSanitizer.sanitizeForDisplay(noteModel.getText());
          } catch {
            // Too large to sanitize: show its text instead.
            tooltipNote.textContent = noteModel.getPlainText();
          }
        } else {
          tooltipNote.textContent = noteModel.getText();
        }
        tooltipNote.style.display = 'block';
        tooltipLink.style.display = 'none';
      }

      if (tooltip) {
        // Shown first: hidden, it has no size to place it by.
        tooltip.style.display = 'block';
        WidgetBuilder.placeTooltip(tooltip, targetElement, mindmapComp);
      }

      this._timesShown += 1;
      const shown = this._timesShown;
      void picture?.src.then((src) => {
        if (src === undefined || shown !== this._timesShown || !tooltip) {
          return;
        }
        tooltipMap.setAttribute('href', picture.url);
        const image = tooltipMap.querySelector('img');
        image?.setAttribute('src', src);
        image?.setAttribute('alt', $msg('MAP_LINK'));
        tooltipMap.style.display = 'block';
        // It is bigger now.
        WidgetBuilder.placeTooltip(tooltip, targetElement, mindmapComp);
      });
    };

    mindmapElement.addEvent('mouseenter', (evt: Event) => {
      // Cancel any pending hide operation
      this._hideTooltip.cancel();

      // Capture target element for positioning
      const targetElement = evt.target as Element;

      // Asked for now, so that it can be there when the tooltip shows.
      const picture = loadPicture();

      // Delay showing tooltip to avoid flashing on quick hover
      window.clearTimeout(this._showTimeout);
      this._showTimeout = window.setTimeout(() => {
        show(targetElement, picture);
        this._showTimeout = undefined;
      }, TOOLTIP_SHOW_DELAY);

      evt.stopPropagation();
    });

    if (showOnClick) {
      mindmapElement.addEvent('click', (evt: Event) => {
        window.clearTimeout(this._showTimeout);
        this._showTimeout = undefined;
        this._hideTooltip.cancel();
        show(evt.target as Element, loadPicture());
        this.hideOnPressOutside(tooltip);
        evt.stopPropagation();
      });
    }

    mindmapElement.addEvent('mouseleave', (evt: Event) => {
      // Cancel pending show if mouse left before delay completed
      if (this._showTimeout) {
        clearTimeout(this._showTimeout);
        this._showTimeout = undefined;
      }

      // Schedule hiding with debounce delay
      if (tooltip) {
        this._hideTooltip(tooltip);
      }
      evt.stopPropagation();
    });
  }

  addHander(listener: (event: WidgetEventType, topic?: Topic) => void): void {
    this._listener = listener;
  }

  fireEvent(event: WidgetEventType, topic?: Topic): void {
    this._listener(event, topic);
  }

  createTooltipForLink(
    topic: Topic,
    linkModel: LinkModel,
    linkIcon: LinkIcon,
    showOnClick = false,
  ) {
    this.createTooltip(
      topic,
      linkIcon.getElement(),
      () => (linkModel.isMapLink() ? $msg('MAP_LINK') : $msg('LINK')),
      linkModel,
      undefined,
      showOnClick,
    );
  }

  configureTooltipForNode(topic: Topic, noteModel: NoteModel, noteIcon: NoteIcon): void {
    this.createTooltip(topic, noteIcon.getElement(), () => $msg('NOTE'), undefined, noteModel);
  }

  abstract buildEditorForLink(topic: Topic): React.ReactElement;

  abstract buidEditorForNote(topic: Topic): React.ReactElement;

  /** The size of the web component of the topic's map, or of the window outside one. */
  getContainerSize(topic: Topic): { width: number; height: number } {
    const mindmapComp = WidgetBuilder.shadowRootOf(topic)?.host;
    if (mindmapComp) {
      const rect = mindmapComp.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    }
    return { width: window.innerWidth, height: window.innerHeight };
  }
}

export default WidgetBuilder;
