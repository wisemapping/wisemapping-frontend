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
import type RelationshipModel from './model/RelationshipModel';
import type { ContentKey } from './model/MindmapDiff';
import {
  changedKeys,
  childrenByOrder,
  diffMindmaps,
  relationshipKey,
  sameFeature,
  sameFeatures,
} from './model/MindmapDiff';
import type Topic from './Topic';
import { copyFeature, idsOf, type RemoteAction } from './remote/RemoteAction';

/** The topics a relationship joins. */
const pairOf = (relationship: RelationshipModel): string =>
  `${relationship.getFromNode()}/${relationship.getToNode()}`;

/**
 * Brings the map on the canvas to a newer saved version of it, changing only the topics that
 * differ: the others keep their shapes, and the viewer keeps their view and what they collapsed.
 */
class RemoteChanges {
  private readonly _designer: Designer;

  private readonly _dispatcher: EventBusDispatcher;

  // The collapsed topics of the version on the canvas, as it was saved. One that differs from it on
  // the canvas is the viewer's own choice, kept unless the editor collapses or expands it too.
  private _savedShrunken: Set<number>;

  // The map that was last put on the canvas: what the viewer collapsed, and what the layout worked
  // out here, is not in it. Undefined until something is.
  private _latest: Mindmap | undefined;

  // What the others are typing, by topic: it is on the canvas but not in the map above.
  private _typings = new Map<number, string>();

  // The text each one had, while no map was put on the canvas yet.
  private readonly _typedOver = new Map<number, string | undefined>();

  constructor(designer: Designer, dispatcher: EventBusDispatcher, loaded: Mindmap) {
    this._designer = designer;
    this._dispatcher = dispatcher;
    this._savedShrunken = RemoteChanges.shrunkenOf(loaded);
  }

  /** The canvas has this map already: it was changed here. */
  setShown(shown: Mindmap): void {
    this._latest = shown;
    this._savedShrunken = RemoteChanges.shrunkenOf(shown);
  }

  private static shrunkenOf(mindmap: Mindmap): Set<number> {
    const result = new Set<number>();
    const visit = (node: NodeModel) => {
      if (node.areChildrenShrunken() && node.getChildren().length > 0) {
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
    const selected = designer
      .getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getId());
    // The text typed here is not in the map that arrives: it stays over it.
    const editing = designer.getTextEditor().getActiveTopic();
    const typed = editing?.getModel().getText();
    this.applyMapStyle(live, next);

    const diff = diffMindmaps(live, next);
    const shrunken = this.shrunkenToShow(live, next);
    // A topic that was moved is another one on the canvas, and so are its relationships.
    const moved = new Set(diff.removed.flatMap((id) => this.branchIds(live.findNodeById(id))));
    // One that goes and another between the same topics that comes are the same one, changed: it
    // stays, with its selection.
    const added = [...diff.addedRelationships];
    const changed = new Map<RelationshipModel, RelationshipModel>();
    diff.removedRelationships.forEach((previous) => {
      if (moved.has(previous.getFromNode()) || moved.has(previous.getToNode())) {
        return;
      }
      const index = added.findIndex((other) => pairOf(other) === pairOf(previous));
      const [other] = index === -1 ? [] : added.splice(index, 1);
      if (other) {
        changed.set(previous, other);
      }
    });

    this._dispatcher.beginBatch();
    try {
      const relationships = new Set(
        diff.removedRelationships.filter((model) => !changed.has(model)),
      );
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
    designer
      .getModel()
      .getRelationships()
      .forEach((relationship) => {
        const update = changed.get(relationship.getModel());
        if (update) {
          relationship.update(update);
        }
      });
    added.forEach((relationship) => designer.addRelationship(relationship.clone()));

    this.setShown(next);
    this._typings.forEach((text, id) => this.showText(id, text));
    if (editing) {
      this.showText(editing.getId(), typed);
      designer.getTextEditor().followTopic();
    }
    // A topic that was moved is another one on the canvas.
    selected
      .flatMap((id) => designer.getModel().findTopicById(id) ?? [])
      .filter((topic) => !topic.isOnFocus())
      .forEach((topic) => topic.setOnFocus(true));
  }

  /** See Designer.showPlayed. The canvas has the rest of the map already. */
  showPlayed(action: RemoteAction): boolean {
    const shown = this._latest;
    if (!shown) {
      return false;
    }
    const live = this._designer.getMindmap();
    const added = action.added.flatMap((id) => {
      const branch = shown.findNodeById(id);
      return branch ? idsOf(branch) : [];
    });
    const changed = [...action.changed, ...action.features].map(([id]) => id);
    // What is being typed there, by this person or another, is over the text of the map.
    const editing =
      action.type === 'changeTextToTopic'
        ? undefined
        : this._designer.getTextEditor().getActiveTopic()?.getId();
    let result = false;
    new Set([...changed, ...added]).forEach((id) => {
      const next = shown.findNodeById(id);
      const node = live.findNodeById(id);
      if (!next || !node) {
        return;
      }
      const isTyped = this._typings.has(id) || id === editing;
      const keys = changedKeys(node, next).filter((key) => key !== 'text' || !isTyped);
      if (keys.length > 0) {
        this.applyContent(this.topic(id), next, keys);
        result = true;
      }
      if (!sameFeatures(node.getFeatures(), next.getFeatures())) {
        RemoteChanges.applyFeatures(this.topic(id), next);
        result = true;
      }
    });
    return this.dropRepeated(action, shown) || result;
  }

  /** The relationships just added that the map had already: it keeps one of each. */
  private dropRepeated(action: RemoteAction, shown: Mindmap): boolean {
    if (action.relationships.added === 0) {
      return false;
    }
    const left = shown.getRelationships().map(relationshipKey);
    const repeated = this._designer
      .getModel()
      .getRelationships()
      .filter((relationship) => {
        const index = left.indexOf(relationshipKey(relationship.getModel()));
        if (index !== -1) {
          left.splice(index, 1);
        }
        return index === -1;
      });
    repeated.forEach((relationship) => this._designer.deleteRelationship(relationship));
    return repeated.length > 0;
  }

  private branchIds(node: NodeModel | undefined): number[] {
    return node
      ? [node.getId(), ...node.getChildren().flatMap((child) => this.branchIds(child))]
      : [];
  }

  /** Shows what the others are typing now. The topics where nobody types get their text back. */
  showTypings(typings: readonly Typing[]): void {
    const previous = this._typings;
    this._typings = new Map(typings.map(({ topicId, text }) => [topicId, text]));
    previous.forEach((_text, id) => {
      if (!this._typings.has(id)) {
        this.showText(id, this.textOf(id));
      }
    });
    this._typings.forEach((text, id) => {
      if (!previous.has(id)) {
        this._typedOver.set(id, this._designer.getMindmap().findNodeById(id)?.getText());
      }
      this.showText(id, text);
    });
  }

  /** Runs something that reads the map on the canvas, without what is being typed. */
  withoutTypings<T>(run: () => T, editing: number | undefined): T {
    const ids = [...this._typings.keys(), ...(editing === undefined ? [] : [editing])];
    const typed = ids.flatMap((id) => {
      const node = this._designer.getMindmap().findNodeById(id);
      return node ? [{ node, text: node.getText() }] : [];
    });
    typed.forEach(({ node }) => node.setText(this.textOf(node.getId())));
    try {
      return run();
    } finally {
      typed.forEach(({ node, text }) => node.setText(text));
    }
  }

  private textOf(id: number): string | undefined {
    return this._latest ? this._latest.findNodeById(id)?.getText() : this._typedOver.get(id);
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
      // The text of the topics contrasts with it.
      designer.redrawAllTopics();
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
    // A branch where this person is working stays open for them.
    const working = this._designer.getTextEditor().getActiveTopic();
    [...this._designer.getModel().filterSelectedTopics(), ...(working ? [working] : [])]
      .map((topic) => next.findNodeById(topic.getId())?.getParent())
      .forEach((parent) => {
        for (let node = parent; node; node = node.getParent()) {
          if (!onCanvas.has(node.getId())) {
            result.delete(node.getId());
          }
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
    node.getFeatures().forEach((feature) => result.addFeature(copyFeature(feature)));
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
    wanted.slice(same).forEach((feature) => topic.addFeature(copyFeature(feature)));
  }
}

export default RemoteChanges;
