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
import type Designer from './Designer';
import type { Typing } from './Designer';
import type EventBusDispatcher from './layout/EventBusDispatcher';
import type Mindmap from './model/Mindmap';
import type NodeModel from './model/NodeModel';
import type { ContentKey } from './model/MindmapDiff';
import { childrenByOrder, diffMindmaps, sameFeature } from './model/MindmapDiff';
import type Topic from './Topic';
import { copyMindmap } from './remote/RemoteAction';

/**
 * Brings the map on the canvas to a newer saved version of it, changing only the topics that
 * differ: the others keep their shapes, and the viewer keeps their view and what they collapsed.
 * It is not an edit: it is not undone, nor saved.
 */
class RemoteChanges {
  private readonly _designer: Designer;

  private readonly _dispatcher: EventBusDispatcher;

  // The collapsed topics of the version on the canvas, as it was saved. One that differs from it on
  // the canvas is the viewer's own choice, kept unless the editor collapses or expands it too.
  private _savedShrunken: Set<number>;

  // The map as the editor has it: what the viewer collapsed, and what the layout worked out here, is
  // not in it. Undefined until something is applied.
  private _latest: Mindmap | undefined;

  // What the editor is typing, which is on the canvas but not in the map above.
  private _typing: Typing | undefined;

  constructor(designer: Designer, dispatcher: EventBusDispatcher, loaded: Mindmap) {
    this._designer = designer;
    this._dispatcher = dispatcher;
    this._savedShrunken = RemoteChanges.shrunkenOf(loaded);
  }

  /** The map as the editor has it, to play on it what they do next. It is not to be changed. */
  getLatest(): Mindmap {
    if (!this._latest) {
      this._latest = copyMindmap(this._designer.getMindmap());
      const restore = (node: NodeModel) => {
        node.setChildrenShrunken(this._savedShrunken.has(node.getId()));
        node.getChildren().forEach(restore);
      };
      this._latest.getBranches().forEach(restore);
    }
    return this._latest;
  }

  private static shrunkenOf(mindmap: Mindmap): Set<number> {
    const result = new Set<number>();
    const visit = (node: NodeModel) => {
      if (node.areChildrenShrunken()) {
        result.add(node.getId());
      }
      node.getChildren().forEach(visit);
    };
    mindmap.getBranches().forEach(visit);
    return result;
  }

  /**
   * @throws when the changes can not be applied. The map may be left halfway: load it again.
   */
  apply(next: Mindmap): void {
    const designer = this._designer;
    const live = designer.getMindmap();
    this.applyMapStyle(live, next);

    const diff = diffMindmaps(live, next);
    const shrunken = this.shrunkenToShow(live, next);

    this._dispatcher.beginBatch();
    try {
      const relationships = new Set(diff.removedRelationships);
      designer
        .getModel()
        .getRelationships()
        .filter((relationship) => relationships.has(relationship.getModel()))
        .forEach((relationship) => designer.deleteRelationship(relationship));

      diff.removed.forEach((id) => designer.removeBranch(this.topic(id)));
      diff.reordered.forEach((parent) => this.placeChildren(parent, shrunken));
      diff.addedBranches.forEach((branch) => {
        const model = this.copyBranch(branch, shrunken);
        live.addBranch(model);
        this.show(designer.nodeModelToTopic(model));
      });
      diff.moved.forEach((node) =>
        this._dispatcher.getLayoutManager().moveNode(node.getId(), node.getPositionOrThrow()),
      );
      diff.changed.forEach(({ next: node, keys, features }) => {
        const topic = this.topic(node.getId());
        if (keys.length > 0) {
          this.applyContent(topic, node, keys);
        }
        if (features) {
          RemoteChanges.applyFeatures(topic, node);
        }
      });
      this.applyShrunken(shrunken);
    } finally {
      this._dispatcher.endBatch();
    }

    designer.refreshTaskIcons();
    designer.getLayoutEventBus().fireEvent('forceLayout');

    // Drawn once their topics are in place. One that joins a topic that is not there is skipped, as
    // the load does.
    diff.addedRelationships.forEach((relationship) => designer.addRelationship(relationship));

    this._savedShrunken = RemoteChanges.shrunkenOf(next);
    this._latest = next;
    if (this._typing) {
      this.showText(this._typing.topicId, this._typing.text);
    }
  }

  showTyping(typing: Typing | undefined): void {
    const previous = this._typing;
    if (!previous && !typing) {
      return;
    }
    // From the map as it was before anything was typed.
    const latest = this.getLatest();
    this._typing = typing;
    if (previous && previous.topicId !== typing?.topicId) {
      this.showText(previous.topicId, latest.findNodeById(previous.topicId)?.getText());
    }
    if (typing) {
      this.showText(typing.topicId, typing.text);
    }
  }

  private showText(topicId: number, text: string | undefined): void {
    const topic = this._designer.getModel().findTopicById(topicId);
    // Not there yet: its text is shown once it is added.
    if (topic && (topic.getModel().getText() ?? '') !== (text ?? '')) {
      topic.setText(text);
      this._designer.getLayoutEventBus().fireEvent('forceLayout');
    }
  }

  private topic(id: number): Topic {
    const result = this._designer.getModel().findTopicById(id);
    if (!result) {
      throw new Error(`Topic ${id} is not on the canvas`);
    }
    return result;
  }

  /** What applies to the whole map: its layout, theme and background. */
  private applyMapStyle(live: Mindmap, next: Mindmap): void {
    const designer = this._designer;
    if (live.getLayout() !== next.getLayout()) {
      // It goes to the central topic, but the viewer stays where they are.
      const view = designer.captureView();
      designer.applyLayout(next.getLayout());
      designer.restoreView(view);
    }
    if (JSON.stringify(live.getCanvasStyle()) !== JSON.stringify(next.getCanvasStyle())) {
      live.setCanvasStyle(next.getCanvasStyle());
      designer.applyCanvasStyle();
    }
    if (live.getTheme() !== next.getTheme()) {
      designer.applyTheme(next.getTheme());
    }
  }

  /** Which topics are to be collapsed: as saved where the editor changed it, else as they are. */
  private shrunkenToShow(live: Mindmap, next: Mindmap): Set<number> {
    const onCanvas = RemoteChanges.shrunkenOf(live);
    const saved = RemoteChanges.shrunkenOf(next);
    const known = live.getNodeIds();
    const result = new Set<number>();
    next.getNodeIds().forEach((id) => {
      const changed = saved.has(id) !== this._savedShrunken.has(id);
      const source = changed || !known.has(id) ? saved : onCanvas;
      if (source.has(id)) {
        result.add(id);
      }
    });
    return result;
  }

  private applyShrunken(shrunken: Set<number>): void {
    this._designer
      .getModel()
      .getTopics()
      .filter((topic) => topic.getModel().areChildrenShrunken() !== shrunken.has(topic.getId()))
      .forEach((topic) => {
        topic.setChildrenShrunken(shrunken.has(topic.getId()));
        // Expanding it shows its children, also inside a branch that is collapsed further up.
        if (topic.isCollapsed()) {
          topic.setVisibility(false);
        }
      });
  }

  /**
   * Gives a topic the children of the new version, in its orders. They are connected to the layout
   * one by one from the first one, as a load does: inserting into the current orders would give
   * orders that depend on what was there.
   */
  private placeChildren(next: NodeModel, shrunken: Set<number>): void {
    const layout = this._dispatcher.getLayoutManager();
    const parent = this.topic(next.getId());
    const staying = new Set(parent.getChildren().map((child) => child.getId()));
    staying.forEach((id) => layout.disconnectNode(id));

    childrenByOrder(next).forEach((node, index) => {
      const order = node.getOrder() ?? index;
      if (staying.has(node.getId())) {
        this.topic(node.getId()).setOrder(order);
        layout.connectNode(next.getId(), node.getId(), order);
      } else {
        const model = this.copyBranch(node, shrunken);
        model.setOrder(order);
        this._designer.getMindmap().addBranch(model);
        model.connectTo(parent.getModel());
        this.show(this._designer.nodeModelToTopic(model));
      }
    });
  }

  /** A copy of a branch of the new version, with its ids, that belongs to the map on the canvas. */
  private copyBranch(node: NodeModel, shrunken: Set<number>): NodeModel {
    const mindmap = this._designer.getMindmap();
    const result = mindmap.createNode(node.getType(), node.getId());
    node.getPropertiesKeys().forEach((key) => result.putProperty(key, node.getProperty(key)));
    result.setChildrenShrunken(shrunken.has(node.getId()));
    node.getFeatures().forEach((feature) => result.addFeature(feature));
    node.getChildren().forEach((child) => result.append(this.copyBranch(child, shrunken)));
    return result;
  }

  private show(topic: Topic): void {
    const parent = topic.getParent();
    const hidden = parent && (parent.areChildrenShrunken() || parent.isCollapsed());
    if (!hidden) {
      topic.setVisibility(true);
      // The button that collapses it comes with its first child.
      parent?.getShrinkConnector()?.setVisibility(true);
    }
  }

  private applyContent(topic: Topic, next: NodeModel, keys: ContentKey[]): void {
    const model = topic.getModel();
    keys.forEach((key) => model.putProperty(key, next.getProperty(key)));

    // The image of a topic is a shape of its own, which only its setters change. Each one takes the
    // other out, so the one the topic has goes last.
    if (keys.includes('imageEmojiChar') || keys.includes('imageGalleryIconName')) {
      const emoji = next.getImageEmojiChar();
      const icon = next.getImageGalleryIconName();
      topic.setImageEmojiChar(undefined);
      topic.setImageGalleryIconName(undefined);
      if (emoji) {
        topic.setImageEmojiChar(emoji);
      }
      if (icon) {
        topic.setImageGalleryIconName(icon);
      }
    }

    // Its descendants take their colours and lines from it.
    this._designer.redrawBranch(topic);
  }

  private static applyFeatures(topic: Topic, next: NodeModel): void {
    const live = [...topic.getModel().getFeatures()];
    const wanted = next.getFeatures();

    // The first ones that are the same stay: the rest goes and comes back in the new order.
    const firstChange = wanted.findIndex((feature, i) => {
      const current = live[i];
      return !current || !sameFeature(current, feature);
    });
    const same = firstChange === -1 ? wanted.length : firstChange;
    live.slice(same).forEach((feature) => topic.removeFeature(feature));
    wanted.slice(same).forEach((feature) => topic.addFeature(feature));
  }
}

export default RemoteChanges;
