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

import type { Group } from '@wisemapping/web2d';
import debounce from 'lodash/debounce';
import buildDeleteButton from './deleteButton';
import { $assert } from './util/assert';
import type { Removable } from './Icon';
import type PositionType from './PositionType';
import type Designer from './Designer';

class ElementDeleteWidget {
  // Shared by the nodes built without a designer (e.g. in tests).
  private static _instance: ElementDeleteWidget | undefined;

  private static _instanceByDesigner = new WeakMap<Designer, ElementDeleteWidget>();

  private _activeIcon: Removable | undefined;

  private _widget: Group | undefined;

  private _widgetGroup: Group | undefined;

  private _debouncedClose: ReturnType<typeof debounce>;

  // Icons that already show this widget on hover.
  private _decoratedIcons: WeakSet<Removable>;

  private constructor() {
    this._activeIcon = undefined;
    this._widget = undefined;
    this._widgetGroup = undefined;
    this._debouncedClose = debounce(() => this._closeNow(), 200);
    this._decoratedIcons = new WeakSet<Removable>();
  }

  /**
   * Each designer has its own widget, so showing or closing it on one map doesn't affect
   * another map on the page.
   */
  static getInstance(designer?: Designer): ElementDeleteWidget {
    if (designer) {
      let result = ElementDeleteWidget._instanceByDesigner.get(designer);
      if (!result) {
        result = new ElementDeleteWidget();
        ElementDeleteWidget._instanceByDesigner.set(designer, result);
      }
      return result;
    }

    if (!ElementDeleteWidget._instance) {
      ElementDeleteWidget._instance = new ElementDeleteWidget();
    }
    return ElementDeleteWidget._instance;
  }

  show(topicId: number, icon: Removable, group: Group) {
    $assert(icon, 'icon can not be null');
    $assert(group, 'group can not be null');

    // No read-only check here: only removable icons are decorated, and read-only topics
    // never decorate theirs.

    // Nothing to do ...
    if (this._activeIcon !== icon) {
      // If there is an active icon, close it first ...
      if (this._activeIcon) {
        this.close(0);
      }

      // Calculate icon position in topic coordinate system
      const iconGroup = icon.getGroup();
      let iconPosition: PositionType;
      let actualIconWidth: number;

      if (iconGroup) {
        // Icon is in an IconGroup: need to handle coordinate system scaling
        const iconGroupPosition = iconGroup.getPosition();
        const iconGroupSize = iconGroup.getSize();
        const iconGroupCoordSize = iconGroup.getGroup().getCoordSize();
        const scaleX = iconGroupSize.width / iconGroupCoordSize.width;
        const scaleY = iconGroupSize.height / iconGroupCoordSize.height;

        // Get icon position within the IconGroup
        const iconElement = icon.getElement();
        const iconElementPosition = iconElement.getPosition();

        // Transform to topic coordinate system
        iconPosition = {
          x: iconGroupPosition.x + iconElementPosition.x * scaleX,
          y: iconGroupPosition.y + iconElementPosition.y * scaleY,
        };

        // Calculate individual icon size (90 coordinate units scaled)
        actualIconWidth = 90 * scaleX; // ImageIcon.SIZE
        // actualIconHeight = 90 * scaleY; // ImageIcon.SIZE - not used
      } else {
        // Direct positioned icon: use position and size as-is
        iconPosition = icon.getPosition();
        const iconSize = icon.getSize();
        actualIconWidth = iconSize?.width || 0;
      }

      // Register events ...
      const widget = buildDeleteButton();
      widget.addEvent('click', () => {
        icon.remove();
      });

      const me = this;

      widget.addEvent('mouseover', () => {
        me.show(topicId, icon, group);
      });

      widget.addEvent('mouseout', () => {
        me.hide();
      });

      // Position widget at top-right of the icon
      const horizontalOffset = -4; // Move closer to the right edge
      const verticalOffset = 13; // Position above the icon

      const finalPosition = {
        x: iconPosition.x + actualIconWidth + horizontalOffset,
        y: iconPosition.y - verticalOffset,
      };

      widget.setPosition(finalPosition.x, finalPosition.y);

      // Always use the provided group but ignore coordinate system differences
      // The issue is IconGroup passes its internal group, but we'll work around it
      group.append(widget);

      // Setup current element ...
      this._activeIcon = icon;
      this._widget = widget;
      this._widgetGroup = group; // Store the actual group where widget was added
    } else {
      this._debouncedClose.cancel();
    }
  }

  hide() {
    this._debouncedClose();
  }

  close(delay: number) {
    if (delay > 0) {
      this._debouncedClose();
    } else {
      this._debouncedClose.cancel();
      this._closeNow();
    }
  }

  private _closeNow() {
    if (this._activeIcon) {
      const widget = this._widget;
      const widgetGroup = this._widgetGroup;

      this._activeIcon = undefined;
      if (widget && widgetGroup) {
        try {
          widgetGroup.removeChild(widget);
        } catch (error) {
          // Widget might have already been removed or is not a valid child, ignore the error
          console.warn('Widget could not be removed:', error);
        }
      }
      this._widget = undefined;
      this._widgetGroup = undefined;
    }
  }

  decorate(topicId: number, icon: Removable, group: Group) {
    if (!this._decoratedIcons.has(icon)) {
      icon.addEvent('mouseover', () => {
        this.show(topicId, icon, group);
      });

      icon.addEvent('mouseout', () => {
        this.hide();
      });

      this._decoratedIcons.add(icon);
    }
  }
}

export default ElementDeleteWidget;
