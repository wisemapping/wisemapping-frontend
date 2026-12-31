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
import isEqual from 'lodash/isEqual';
import type FeatureModel from './FeatureModel';
import type { NodePropKey } from './INodeModel';
import type Mindmap from './Mindmap';
import type NodeModel from './NodeModel';
import type RelationshipModel from './RelationshipModel';
import type StickyNoteModel from './StickyNoteModel';

/**
 * The properties of a topic that show on the topic itself. Its position, order and collapse state
 * are told apart: the layout works out the first two, and the third is also each viewer's own.
 */
export const CONTENT_KEYS = [
  'text',
  'contentType',
  'imageSize',
  'imageUrl',
  'imageEmojiChar',
  'imageGalleryIconName',
  'metadata',
  'shapeType',
  'fontFamily',
  'fontSize',
  'fontColor',
  'fontWeight',
  'fontStyle',
  'borderColor',
  'borderStyle',
  'boundaryStyle',
  'boundaryColor',
  'boundaryText',
  'backgroundColor',
  'connectionStyle',
  'connectionColor',
  'textWidth',
] as const satisfies readonly NodePropKey[];

export type ContentKey = (typeof CONTENT_KEYS)[number];

export type MindmapDiff = {
  /** Topics to take off the map, each with its branch: deleted, or hanging from another topic. */
  removed: number[];
  /** Topics whose children change: one comes, goes or has another order. By id of the parent. */
  reordered: NodeModel[];
  /** Topics of the new version to add, each with its branch, at the top of the map. */
  addedBranches: NodeModel[];
  /** The topics to update, as the new version has them, with the properties that changed. */
  changed: { next: NodeModel; keys: ContentKey[]; features: boolean }[];
  /** The topics at the top of the map (floating) that were moved. */
  moved: NodeModel[];
  removedRelationships: RelationshipModel[];
  addedRelationships: RelationshipModel[];
  /** By id. */
  removedStickyNotes: number[];
  /** As the new version has them. */
  changedStickyNotes: StickyNoteModel[];
  addedStickyNotes: StickyNoteModel[];
};

/** A blank text or an empty value is no value: the topic shows what its theme gives it. */
const valueOf = (node: NodeModel, key: ContentKey): unknown => {
  const value = node.getProperty(key);
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

/** The properties that are not the same, of those that show on the topic. */
export const changedKeys = (live: NodeModel, next: NodeModel): ContentKey[] =>
  CONTENT_KEYS.filter((key) => !isEqual(valueOf(live, key), valueOf(next, key)));

/** What a feature says. Its id is given when it is loaded: it does not tell it from another. */
export const sameFeature = (a: FeatureModel, b: FeatureModel): boolean =>
  a.getType() === b.getType() && isEqual(a.getAttributes(), b.getAttributes());

export const sameFeatures = (a: FeatureModel[], b: FeatureModel[]): boolean =>
  a.length === b.length &&
  a.every((feature, i) => {
    const other = b[i];
    return other !== undefined && sameFeature(feature, other);
  });

export const childrenByOrder = (node: NodeModel): NodeModel[] =>
  [...node.getChildren()].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));

const sameChildren = (live: NodeModel, next: NodeModel): boolean => {
  const before = childrenByOrder(live);
  const after = childrenByOrder(next);
  return (
    before.length === after.length &&
    before.every((child, i) => {
      const other = after[i];
      return child.getId() === other?.getId() && child.getOrder() === other.getOrder();
    })
  );
};

/** Two relationships with the same key are the same one: they are saved without an id. */
export const relationshipKey = (relationship: RelationshipModel): string => {
  // As they are saved: rounded.
  const point = (value: { x: number; y: number } | undefined) =>
    value && [Math.round(value.x), Math.round(value.y)];
  return JSON.stringify([
    relationship.getFromNode(),
    relationship.getToNode(),
    point(relationship.getSrcCtrlPoint()) ?? '',
    point(relationship.getDestCtrlPoint()) ?? '',
    relationship.getStartArrow(),
    relationship.getEndArrow(),
    relationship.getStrokeColor() || '',
    relationship.getStrokeStyle(),
  ]);
};

/** The relationships of `from` that `other` does not have. */
const missingFrom = (from: RelationshipModel[], other: RelationshipModel[]) => {
  const counts = new Map<string, number>();
  other.forEach((relationship) => {
    const key = relationshipKey(relationship);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return from.filter((relationship) => {
    const key = relationshipKey(relationship);
    const count = counts.get(key) ?? 0;
    counts.set(key, count - 1);
    return count <= 0;
  });
};

const indexOf = (mindmap: Mindmap): Map<number, NodeModel> => {
  const result = new Map<number, NodeModel>();
  const add = (node: NodeModel) => {
    result.set(node.getId(), node);
    node.getChildren().forEach(add);
  };
  mindmap.getBranches().forEach(add);
  return result;
};

/** The position as it is saved. */
const savedPosition = (node: NodeModel) => {
  const position = node.getPosition();
  return position && { x: Math.ceil(position.x), y: Math.ceil(position.y) };
};

/**
 * What turns the map on the canvas into a newer version of it. Topics are told by their id, which
 * is saved. A topic that hangs from another one now is removed and added with its branch, so every
 * topic that stays has the same parent in both.
 */
export const diffMindmaps = (live: Mindmap, next: Mindmap): MindmapDiff => {
  const liveNodes = indexOf(live);
  const nextNodes = indexOf(next);

  const result: MindmapDiff = {
    removed: [],
    reordered: [],
    addedBranches: [],
    changed: [],
    moved: [],
    removedRelationships: [],
    addedRelationships: [],
    removedStickyNotes: [],
    changedStickyNotes: [],
    addedStickyNotes: [],
  };

  // The topics that stay, found from the top: a topic only stays if the one it hangs from does.
  const staying = new Set<number>();
  const visitLive = (node: NodeModel): void => {
    const other = nextNodes.get(node.getId());
    const stays =
      other !== undefined &&
      other.getType() === node.getType() &&
      other.getParent()?.getId() === node.getParent()?.getId();
    if (stays) {
      staying.add(node.getId());
      node.getChildren().forEach(visitLive);
    } else {
      result.removed.push(node.getId());
    }
  };
  live.getBranches().forEach(visitLive);

  staying.forEach((id) => {
    const before = liveNodes.get(id);
    const after = nextNodes.get(id);
    if (!before || !after) {
      return;
    }

    const keys = changedKeys(before, after);
    const features = !sameFeatures(before.getFeatures(), after.getFeatures());
    if (keys.length > 0 || features) {
      result.changed.push({ next: after, keys, features });
    }
    if (!sameChildren(before, after)) {
      result.reordered.push(after);
    }
    if (
      !after.getParent() &&
      after.getType() !== 'CentralTopic' &&
      !isEqual(savedPosition(before), savedPosition(after))
    ) {
      result.moved.push(after);
    }
  });
  result.addedBranches = next.getBranches().filter((branch) => !staying.has(branch.getId()));

  // A relationship leaves the map with either of its topics, and comes back if they do.
  const keepsTopics = (relationship: RelationshipModel) =>
    staying.has(relationship.getFromNode()) && staying.has(relationship.getToNode());
  const gone = live.getRelationships().filter((relationship) => !keepsTopics(relationship));
  const kept = live.getRelationships().filter(keepsTopics);
  result.removedRelationships = [...gone, ...missingFrom(kept, next.getRelationships())];
  result.addedRelationships = missingFrom(next.getRelationships(), kept);

  result.removedStickyNotes = live
    .getStickyNotes()
    .map((note) => note.getId())
    .filter((id) => !next.findStickyNoteById(id));
  next.getStickyNotes().forEach((note) => {
    const before = live.findStickyNoteById(note.getId());
    if (!before) {
      result.addedStickyNotes.push(note);
    } else if (before.changedKeys(note).length > 0) {
      result.changedStickyNotes.push(note);
    }
  });

  return result;
};
