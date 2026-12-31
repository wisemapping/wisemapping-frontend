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
import {
  childrenByOrder,
  diffMindmaps,
  sameFeature,
  type ContentKey,
  type MindmapDiff,
} from './model/MindmapDiff';
import type FeatureType from './model/FeatureType';
import type Topic from './Topic';
import { copyFeature, type RemoteAction } from './remote/RemoteAction';

/** The features whose icons follow what they say. */
const IN_PLACE: readonly FeatureType[] = ['icon', 'link', 'note', 'task'];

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

  private setShown(shown: Mindmap): void {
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
   * @param own the change done here that leads to that version, if it is one.
   * @throws when the changes can not be applied. The map may be left halfway: load it again.
   */
  apply(next: Mindmap, own?: RemoteAction): void {
    const designer = this._designer;
    const live = designer.getMindmap();
    const selected = designer
      .getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getId());
    // The text typed here is not in the map that arrives: it stays over it.
    const active = designer.getTextEditor().getActiveTopic();
    // Unless it is what arrives: the editor is still open while it leaves its text.
    const isFinished = own?.changed.some(
      ([id, keys]) => id === active?.getId() && keys.includes('text'),
    );
    const editing = isFinished ? undefined : active;
    const typed = editing?.getModel().getText();
    const note = designer.getTextEditor().getActiveStickyNote();
    const isNoteFinished = own?.stickyNotes?.changed.some(
      ([id, keys]) => id === note?.getId() && keys.includes('text'),
    );
    const typedNote = isNoteFinished ? undefined : note?.getModel().getText();
    this.applyMapStyle(live, next);
    this.moveBranches(live, next);

    const diff = diffMindmaps(live, next);
    const shrunken = this.shrunkenToShow(live, next);
    // One that goes takes its relationships with it.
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
      diff.moved.forEach((node) => this.moveTo(node));
      this.applyContents(diff.changed);
      diff.changed
        .filter(({ features }) => features)
        .forEach(({ next: node }) => RemoteChanges.applyFeatures(this.topic(node.getId()), node));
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
    this.applyStickyNotes(diff);

    this.setShown(next);
    this._typings.forEach((text, id) => this.showText(id, text));
    if (editing) {
      this.showText(editing.getId(), typed);
      designer.getTextEditor().followTopic();
    }
    if (note && !isNoteFinished && designer.getTextEditor().getActiveStickyNote() === note) {
      note.setText(typedNote);
      designer.getTextEditor().followTopic();
    }
    // One that was replaced is another one on the canvas.
    selected
      .flatMap((id) => designer.getModel().findTopicById(id) ?? [])
      .filter((topic) => !topic.isOnFocus() && !topic.isCollapsed() && !topic.isInHiddenBranch())
      .forEach((topic) => topic.setOnFocus(true));
  }

  private applyStickyNotes(diff: MindmapDiff): void {
    const designer = this._designer;
    const find = (id: number) => designer.getModel().findStickyNoteById(id);
    diff.removedStickyNotes
      .flatMap((id) => find(id) ?? [])
      .forEach((note) => designer.removeStickyNote(note));
    diff.changedStickyNotes.forEach((next) => find(next.getId())?.update(next));
    diff.addedStickyNotes.forEach((next) => designer.showStickyNote(next.clone()));
    if (diff.addedStickyNotes.length + diff.addedBranches.length + diff.reordered.length > 0) {
      // The topics that came are over them now.
      designer
        .getModel()
        .getStickyNotes()
        .forEach((note) => note.moveToFront());
    }
  }

  /**
   * Hangs the topics that go elsewhere from where they are now, with their branches, before the rest
   * is compared: they are the same ones on the canvas, with their shapes and relationships.
   */
  private moveBranches(live: Mindmap, next: Mindmap): void {
    const visit = (node: NodeModel): void => {
      const current = live.findNodeById(node.getId());
      const parent = node.getParent();
      const isMoved =
        current !== undefined &&
        current.getType() === node.getType() &&
        current.getParent()?.getId() !== parent?.getId();
      if (isMoved) {
        this.moveBranch(this.topic(node.getId()), node, parent);
      }
      node.getChildren().forEach(visit);
    };
    next.getBranches().forEach(visit);
  }

  private moveBranch(topic: Topic, next: NodeModel, parent: NodeModel | undefined): void {
    const designer = this._designer;
    const canvas = designer.getWorkSpace();
    // One that comes with this version is not there yet: the topic is made again with it.
    const target = parent && designer.getModel().findTopicById(parent.getId());
    if (parent && !target) {
      return;
    }
    topic.setVisibility(false);
    if (topic.getOutgoingConnectedTopic()) {
      topic.disconnect(canvas);
    }
    if (target) {
      const order = next.getOrder() ?? 0;
      const hasSides = target.isCentralTopic() && designer.getLayout() === 'mindmap';
      // The rest of them get theirs later (see placeChildren): until then there may be fewer.
      topic.setOrder(hasSides ? order : Math.min(order, target.getChildren().length));
      topic.connectTo(target, canvas);
    } else {
      // It is among no others.
      topic.setOrder(undefined);
      this.moveTo(next);
    }
    topic.setVisibility(!topic.isCollapsed() && !topic.isInHiddenBranch());
  }

  /** Puts a topic that hangs from no other where it is in the new version. */
  private moveTo(node: NodeModel): void {
    const position = node.getPositionOrThrow();
    this._designer.getLayoutEventBus().fireEvent('topicMoved', { node, position });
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

  /** What applies to the whole map: its layout, theme, background and where its tasks are summed up. */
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
    // The progress the topics show is brought up to date at the end, as after any other change.
    live.setTasksToCentral(next.isTasksToCentral());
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
    const hidden =
      parent && (parent.areChildrenShrunken() || parent.isCollapsed() || parent.isInHiddenBranch());
    if (!hidden) {
      topic.setVisibility(true);
      // The button that collapses it comes with its first child.
      parent?.getShrinkConnector()?.setVisibility(true);
    }
  }

  private applyContents(changes: MindmapDiff['changed']): void {
    const redrawn = new Set<Topic>();
    changes.forEach(({ next, keys }) => {
      const topic = this.topic(next.getId());
      if (keys.length === 1 && keys[0] === 'text') {
        // Neither this nor its width changes how the topics under it look.
        topic.setText(next.getText());
      } else if (keys.length === 1 && keys[0] === 'textWidth') {
        topic.setTextWidth(next.getTextWidth());
      } else if (keys.length > 0) {
        this.applyContent(topic, next, keys);
        redrawn.add(topic);
      }
    });
    // Its descendants take their colours and lines from it: each one is redrawn once.
    const isRedrawn = (topic: Topic | undefined): boolean =>
      topic !== undefined && (redrawn.has(topic) || isRedrawn(topic.getParent()));
    redrawn.forEach((topic) => {
      if (!isRedrawn(topic.getParent())) {
        this._designer.redrawBranch(topic);
      }
    });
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
  }

  private static applyFeatures(topic: Topic, next: NodeModel): void {
    const wanted = next.getFeatures();
    // Those that only go leave the rest as they are.
    if (wanted.length < topic.getModel().getFeatures().length) {
      [...topic.getModel().getFeatures()]
        .filter((feature) => !wanted.some((other) => sameFeature(feature, other)))
        .forEach((feature) => topic.removeFeature(feature));
    }
    const live = [...topic.getModel().getFeatures()];

    // One that only says something else stays, as its panel may be open.
    wanted.forEach((feature, i) => {
      const current = live[i];
      if (
        current &&
        current.getType() === feature.getType() &&
        IN_PLACE.includes(feature.getType()) &&
        !sameFeature(current, feature)
      ) {
        const none = Object.fromEntries(
          Object.keys(current.getAttributes()).map((key) => [key, undefined]),
        );
        current.setAttributes({ ...none, ...feature.getAttributes() });
      }
    });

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
