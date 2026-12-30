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
import { $assert } from './util/assert';
import ImageIcon from './ImageIcon';
import LinksImage from '../../assets/icons/links.svg';
import MapLinkImage from '../../assets/icons/map_link.svg';
import type LinkModel from './model/LinkModel';
import type Topic from './Topic';
import type FeatureModel from './model/FeatureModel';

class LinkIcon extends ImageIcon {
  private _linksModel: LinkModel;

  private _topic: Topic;

  private _readOnly: boolean;

  constructor(topic: Topic, linkModel: LinkModel, readOnly: boolean) {
    $assert(topic, 'topic can not be null');
    $assert(linkModel, 'linkModel can not be null');

    super(LinkIcon._imageOf(linkModel));
    this._linksModel = linkModel;
    this._topic = topic;
    this._readOnly = readOnly;

    this.getImageElement().setTestId('topic-link-icon');

    // An edit, or its undo, can turn a link to a page into a link to a map, and back.
    linkModel.setChangeListener(() => this.getImageElement().setHref(LinkIcon._imageOf(linkModel)));

    this._registerEvents();
  }

  private static _imageOf(linkModel: LinkModel): string {
    return linkModel.isMapLink() ? LinkIcon.MAP_IMAGE_URL : LinkIcon.IMAGE_URL;
  }

  private _registerEvents() {
    this.getElement().setCursor('pointer');
    const topic = this._topic;

    // Hover tooltip ...
    const designer = topic.getDesigner();
    if (!designer) {
      console.warn('LinkIcon: designer not provided. Tooltips will be disabled.');
      return;
    }

    const wm = designer.getWidgetManager();
    // Whoever only views the map has nothing to edit: a click shows where the link goes.
    wm.createTooltipForLink(this._topic, this._linksModel, this, this._readOnly);

    if (!this._readOnly) {
      this.getElement().addEvent('click', (evt) => {
        designer.fireEvent('featureEdit', { event: 'link', topic });
        evt.stopPropagation();
      });
    }
  }

  getModel(): FeatureModel {
    return this._linksModel;
  }

  override remove() {
    const actionDispatcher = this._topic.getActionDispatcher();
    const featureId = this._linksModel.getId();
    actionDispatcher.removeFeatureFromTopic(this._topic.getId(), featureId);
  }

  static IMAGE_URL = LinksImage;

  static MAP_IMAGE_URL = MapLinkImage;
}

export default LinkIcon;
