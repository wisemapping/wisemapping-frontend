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
import type { ActionDispatcherCommands } from '../ActionDispatcher';
import type FeatureModel from '../model/FeatureModel';
import type { FeatureAttributes } from '../model/FeatureModel';
import FeatureModelFactory from '../model/FeatureModelFactory';
import type FeatureType from '../model/FeatureType';
import Mindmap from '../model/Mindmap';
import {
  CONTENT_KEYS,
  changedKeys,
  childrenByOrder,
  relationshipKey,
  type ContentKey,
} from '../model/MindmapDiff';
import type NodeModel from '../model/NodeModel';
import type RelationshipModel from '../model/RelationshipModel';
import { STICKY_NOTE_KEYS, type StickyNoteKey } from '../model/StickyNoteModel';
import ModelCodeName from '../persistence/ModelCodeName';
import PersistenceManager from '../PersistenceManager';
import XMLSerializerFactory from '../persistence/XMLSerializerFactory';
import AjaxUtils from '../util/AjaxUtils';

/*
 * THE API HAS THIS SAME CODE IN JAVA: com.wisemapping.mindmap.live (MapAction, LiveMindmap). While
 * several people edit a map, the API applies each action to its copy, which is the one saved, and
 * every browser applies it to theirs. All of them must end with the same map: whatever changes here
 * in how an action is read or applied changes there too. See "The map model has a copy in Java" in
 * CLAUDE.md for how to do it, and how to check it.
 */

/** The type of an action: the command that did it, or what else may change a map. */
export type ActionType = keyof ActionDispatcherCommands | 'undo' | 'redo';

/** What a command changes, as the one who runs it knows it. */
export type ChangeScope = {
  type: ActionType;
  /** Topics whose text, style or features change. */
  content?: number[];
  /** Topics that are added, moved or deleted. */
  tree?: number[];
  /** Topics that are collapsed or expanded. */
  collapsed?: number[];
  relationships?: boolean;
  /** Sticky notes that are added, changed or deleted. */
  stickyNotes?: number[];
  /** Any topic may change. The rest says what of it; without it, everything. */
  everyTopic?: 'order' | 'all';
};

/** What tells a feature: it is saved without an id. */
export type FeatureSign = { type: string; attributes: FeatureAttributes };

/** What tells a relationship: it is saved without an id. See relationshipKey. */
export type RelationshipSign = string;

const STYLES = ['theme', 'layout', 'canvasStyle', 'tasksToCentral'] as const;

/**
 * A change done to a map. It has the topics as they are after it, and only what changed of each, so
 * that it can be applied on a map that somebody else changed meanwhile.
 */
export type RemoteAction = {
  /** The API refuses an action that changes something else than what its type does. */
  type: ActionType;
  /**
   * A map document with what is new: the topics that changed, with their new values, the topics
   * added and the relationships. It is read as a saved map is, with the same checks.
   */
  part: string;
  /** What of the map itself changed; the part has it. */
  style: (typeof STYLES)[number][];
  /** The properties of each topic to take from the part. One the part lacks is cleared. */
  changed: [id: number, keys: ContentKey[]][];
  /** The features each topic loses, and the place of each one of the part among those it has. */
  features: [id: number, removed: FeatureSign[], places: number[]][];
  /** Which topics of the part are new, each with its branch. */
  added: number[];
  removed: number[];
  /** The children of these topics, with their orders, and which ones they had before. */
  children: [parent: number, after: [id: number, order: number][], before: number[]][];
  /** Topics that hang from no other, and where they are. */
  floating: [id: number, x: number, y: number][];
  collapsed: [id: number, collapsed: boolean][];
  /**
   * The relationships that go, those that are another one of the part now, and how many of the part
   * are new: the part has first the changed ones, in order.
   */
  relationships: { removed: RelationshipSign[]; changed: RelationshipSign[]; added: number };
  /**
   * The sticky notes that go, what to take from the part of each one that changes, and which ones
   * of the part are new. Left out when none does.
   */
  stickyNotes?: StickyNoteChanges;
};

type StickyNoteChanges = {
  removed: number[];
  changed: [id: number, keys: StickyNoteKey[]][];
  added: number[];
};

/** Features a topic has one of at most. */
const SINGLE_FEATURES: readonly string[] = [
  'note',
  'link',
  'task',
] satisfies readonly FeatureType[];

const signOf = (feature: FeatureModel): FeatureSign => ({
  type: feature.getType(),
  attributes: feature.getAttributes(),
});

/** A copy of a topic, with its id and without its children, that belongs to `mindmap`. */
const copyTopic = (node: NodeModel, mindmap: Mindmap): NodeModel => {
  const result = mindmap.createNode(node.getType(), node.getId());
  node.getPropertiesKeys().forEach((key) => result.putProperty(key, node.getProperty(key)));
  node.getFeatures().forEach((feature) => result.addFeature(feature));
  return result;
};

/** The same with those under it. */
export const copyBranch = (node: NodeModel, mindmap: Mindmap): NodeModel => {
  const result = copyTopic(node, mindmap);
  node.getChildren().forEach((child) => result.append(copyBranch(child, mindmap)));
  return result;
};

const styleOf = (mindmap: Mindmap, style: (typeof STYLES)[number]): unknown =>
  ({
    theme: mindmap.getTheme(),
    layout: mindmap.getLayout(),
    canvasStyle: mindmap.getCanvasStyle(),
    tasksToCentral: mindmap.isTasksToCentral(),
  })[style];

const copyStyle = (
  from: Mindmap,
  to: Mindmap,
  styles: readonly (typeof STYLES)[number][] = STYLES,
): void => {
  if (styles.includes('theme')) {
    to.setTheme(from.getTheme());
  }
  if (styles.includes('layout')) {
    to.setLayout(from.getLayout());
  }
  if (styles.includes('canvasStyle')) {
    to.setCanvasStyle(from.getCanvasStyle());
  }
  if (styles.includes('tasksToCentral')) {
    to.setTasksToCentral(from.isTasksToCentral());
  }
};

/** A copy with the same ids. The features are shared: nothing here changes one. */
export const copyMindmap = (mindmap: Mindmap): Mindmap => {
  const result = new Mindmap(mindmap.getId(), mindmap.getVersion());
  copyStyle(mindmap, result);
  mindmap.getBranches().forEach((branch) => result.addBranch(copyBranch(branch, result)));
  mindmap
    .getRelationships()
    .forEach((relationship) => result.addRelationship(relationship.clone()));
  mindmap.getStickyNotes().forEach((note) => result.addStickyNote(note.clone()));
  return result;
};

/** The same feature for another map: on a canvas, a feature changes in place. */
export const copyFeature = (feature: FeatureModel): FeatureModel =>
  FeatureModelFactory.createModel(feature.getType(), feature.getAttributes());

/** A copy of the map on a canvas that stays as it is now. */
export const snapshotOf = (mindmap: Mindmap): Mindmap => {
  const result = copyMindmap(mindmap);
  const detach = (node: NodeModel) => {
    const features = node.getFeatures().map(copyFeature);
    [...node.getFeatures()].forEach((feature) => node.removeFeature(feature));
    features.forEach((feature) => node.addFeature(feature));
    node.getChildren().forEach(detach);
  };
  result.getBranches().forEach(detach);
  return result;
};

/** As it is saved: a topic without children is never collapsed, and the central one neither. */
const isCollapsed = (node: NodeModel): boolean =>
  node.areChildrenShrunken() && node.getChildren().length > 0 && node.getType() !== 'CentralTopic';

const isCentral = (node: NodeModel): boolean => node.getType() === 'CentralTopic';

export const idsOf = (node: NodeModel): number[] => [
  node.getId(),
  ...node.getChildren().flatMap(idsOf),
];

const placesOf = (node: NodeModel): [id: number, order: number][] =>
  childrenByOrder(node).map((child, index) => [child.getId(), child.getOrder() ?? index]);

/** As it is saved. */
const savedPosition = (node: NodeModel): { x: number; y: number } | undefined => {
  const position = node.getPosition();
  // Without the negative zero, which is not the same as zero once compared or sent.
  return position && { x: Math.ceil(position.x) + 0, y: Math.ceil(position.y) + 0 };
};

/** The features `node` lost and got, for a map where it was `before`. */
const describeFeatures = (
  before: NodeModel,
  node: NodeModel,
): { removed: FeatureSign[]; added: { feature: FeatureModel; place: number }[] } => {
  const removed = before.getFeatures().map(signOf);
  const added: { feature: FeatureModel; place: number }[] = [];
  let from = 0;
  // Those that are there, in the same order, stay.
  node.getFeatures().forEach((feature, place) => {
    const sign = signOf(feature);
    const index = removed.findIndex((other, i) => i >= from && isEqual(other, sign));
    if (index === -1) {
      added.push({ feature, place });
    } else {
      removed.splice(index, 1);
      from = index;
    }
  });
  return { removed, added };
};

const describeRelationships = (before: Mindmap, after: Mindmap) => {
  const ids = after.getNodeIds();
  const known = (relationship: RelationshipModel) =>
    ids.has(relationship.getFromNode()) && ids.has(relationship.getToNode());
  const left = before.getRelationships().filter(known).map(relationshipKey);
  const fresh = after
    .getRelationships()
    .filter(known)
    .filter((relationship) => {
      const index = left.indexOf(relationshipKey(relationship));
      if (index !== -1) {
        left.splice(index, 1);
      }
      return index === -1;
    });

  // One that goes and another between the same topics that comes are the same one, changed.
  const changed: { sign: RelationshipSign; next: RelationshipModel }[] = [];
  const added = fresh.filter((relationship) => {
    const index = left.findIndex((sign) => isSamePair(sign, relationship));
    const [sign] = index === -1 ? [] : left.splice(index, 1);
    if (sign !== undefined) {
      changed.push({ sign, next: relationship });
    }
    return sign === undefined;
  });
  return { removed: left, changed, added };
};

const pairOfSign = (sign: RelationshipSign): [from: number, to: number] => {
  const [from, to] = JSON.parse(sign) as [number, number];
  return [from, to];
};

const isSamePair = (sign: RelationshipSign, relationship: RelationshipModel): boolean => {
  const [from, to] = pairOfSign(sign);
  return from === relationship.getFromNode() && to === relationship.getToNode();
};

/** @return undefined when no note of `ids` changed. */
const describeStickyNotes = (
  before: Mindmap,
  after: Mindmap,
  ids: readonly number[],
): StickyNoteChanges | undefined => {
  const result: StickyNoteChanges = { removed: [], changed: [], added: [] };
  ids.forEach((id) => {
    const previous = before.findStickyNoteById(id);
    const note = after.findStickyNoteById(id);
    const keys = previous && note ? previous.changedKeys(note) : [];
    if (previous && !note) {
      result.removed.push(id);
    } else if (note && !previous) {
      result.added.push(id);
    } else if (keys.length > 0) {
      result.changed.push([id, keys]);
    }
  });
  return countStickyNotes(result) > 0 ? result : undefined;
};

const countStickyNotes = (notes: StickyNoteChanges | undefined): number =>
  notes ? notes.removed.length + notes.changed.length + notes.added.length : 0;

/**
 * What turns one map into the other, as far as the scope says that it may have changed.
 * @return undefined when nothing did.
 */
export const describeChange = (
  before: Mindmap,
  after: Mindmap,
  scope: ChangeScope,
): RemoteAction | undefined => {
  const everyId = () => [...new Set([...before.getNodeIds(), ...after.getNodeIds()])];
  const all = scope.everyTopic === 'all';
  const contentIds = all ? everyId() : [...new Set(scope.content ?? [])];
  const treeIds = scope.everyTopic ? everyId() : [...new Set(scope.tree ?? [])];
  const pairOf = (id: number) => {
    const node = after.findNodeById(id);
    const previous = before.findNodeById(id);
    return node && previous ? [{ id, node, previous }] : [];
  };

  // What a document must have: its central topic first, and both topics of each relationship.
  const part = new Mindmap(after.getId(), ModelCodeName.TANGO);
  copyStyle(after, part);
  const inPart = new Map<number, NodeModel>();
  const include = (id: number): NodeModel | undefined => {
    const known = inPart.get(id);
    const node = known ?? after.findNodeById(id);
    if (known || !node) {
      return known;
    }
    const result = part.createNode(node.getType(), id);
    inPart.set(id, result);
    part.addBranch(result);
    return result;
  };
  const central = after.getBranches()[0];
  if (central) {
    include(central.getId());
  }

  const changed: RemoteAction['changed'] = [];
  const features: RemoteAction['features'] = [];
  contentIds.flatMap(pairOf).forEach(({ id, node, previous }) => {
    const keys = new Set(changedKeys(previous, node));
    if (keys.has('shapeType') && node.getShapeType() === 'image') {
      keys.add('imageUrl').add('imageSize');
    }
    if (keys.size > 0) {
      changed.push([id, CONTENT_KEYS.filter((key) => keys.has(key))]);
      // The image is only written next to its shape.
      [...keys, 'shapeType' as const].forEach((key) =>
        include(id)?.putProperty(key, node.getProperty(key)),
      );
    }
    const { removed, added } = describeFeatures(previous, node);
    if (removed.length + added.length > 0) {
      features.push([id, removed, added.map(({ place }) => place)]);
      const target = include(id);
      added.forEach(({ feature }) => target?.addFeature(feature));
    }
  });

  const isNew = (node: NodeModel) => before.findNodeById(node.getId()) === undefined;
  const isUnder = (node: NodeModel, test: (parent: NodeModel) => boolean): boolean => {
    const parent = node.getParent();
    return parent !== undefined && (test(parent) || isUnder(parent, test));
  };
  const isGone = (node: NodeModel) => after.findNodeById(node.getId()) === undefined;
  const present = treeIds.flatMap((id) => after.findNodeById(id) ?? []);
  const past = treeIds.flatMap((id) => before.findNodeById(id) ?? []);

  const added = present.filter((node) => isNew(node) && !isUnder(node, isNew));
  added.forEach((node) => {
    const branch = copyBranch(node, part);
    part.addBranch(branch);
    idsOf(branch).forEach((id) => inPart.set(id, branch.findNodeById(id) ?? branch));
  });
  const removed = past.filter((node) => isGone(node) && !isUnder(node, isGone));

  const parentIds = new Set(
    [...past, ...present].flatMap((node) => node.getParent()?.getId() ?? []),
  );
  const parents = [...parentIds].flatMap(pairOf);
  const children: RemoteAction['children'] = [];
  parents.forEach(({ id, node, previous }) => {
    const now = placesOf(node);
    const then = placesOf(previous);
    if (!isEqual(now, then)) {
      children.push([id, now, then.map(([child]) => child)]);
    }
  });

  const floating = present.flatMap((node): RemoteAction['floating'] => {
    const position = savedPosition(node);
    const previous = before.findNodeById(node.getId());
    const stays =
      previous && !previous.getParent() && isEqual(savedPosition(previous), position ?? undefined);
    return node.getParent() || isCentral(node) || stays || !position
      ? []
      : [[node.getId(), position.x, position.y]];
  });

  // A parent that gets a topic is expanded with it.
  const collapsedIds = all ? everyId() : [...(scope.collapsed ?? []), ...parentIds];
  const collapsed = [...new Set(collapsedIds)]
    .flatMap(pairOf)
    .filter(({ node, previous }) => isCollapsed(node) !== isCollapsed(previous))
    .map(({ id, node }): [number, boolean] => [id, isCollapsed(node)]);

  const relationships =
    scope.relationships || all ? describeRelationships(before, after) : undefined;
  const relationshipsOfPart = [
    ...(relationships?.changed.map(({ next }) => next) ?? []),
    ...(relationships?.added ?? []),
  ];
  relationshipsOfPart.forEach((relationship) => {
    include(relationship.getFromNode());
    include(relationship.getToNode());
    part.addRelationship(relationship);
  });

  const notesOf = (mindmap: Mindmap) => mindmap.getStickyNotes().map((note) => note.getId());
  const noteIds = all ? [...notesOf(before), ...notesOf(after)] : (scope.stickyNotes ?? []);
  const stickyNotes = describeStickyNotes(before, after, [...new Set(noteIds)]);
  [...(stickyNotes?.changed.map(([id]) => id) ?? []), ...(stickyNotes?.added ?? [])]
    .flatMap((id) => after.findStickyNoteById(id) ?? [])
    .forEach((note) => part.addStickyNote(note));

  const style = STYLES.filter((key) => !isEqual(styleOf(before, key), styleOf(after, key)));
  const result: RemoteAction = {
    type: scope.type,
    part: new XMLSerializer().serializeToString(
      XMLSerializerFactory.createFromMindmap(part).toXML(part),
    ),
    style,
    changed,
    features,
    added: added.map((node) => node.getId()),
    removed: removed.map((node) => node.getId()),
    children,
    floating,
    collapsed,
    relationships: {
      removed: relationships?.removed ?? [],
      changed: relationships?.changed.map(({ sign }) => sign) ?? [],
      added: relationships?.added.length ?? 0,
    },
    ...(stickyNotes && { stickyNotes }),
  };
  return isEmptyAction(result) ? undefined : result;
};

export const isEmptyAction = (action: RemoteAction): boolean =>
  action.style.length +
    action.changed.length +
    action.features.length +
    action.added.length +
    action.removed.length +
    action.children.length +
    action.floating.length +
    action.collapsed.length +
    action.relationships.removed.length +
    action.relationships.changed.length +
    action.relationships.added +
    countStickyNotes(action.stickyNotes) ===
  0;

const readPart = (action: RemoteAction, mapId: string | undefined): Mindmap =>
  PersistenceManager.loadFromDom(mapId ?? 'part', AjaxUtils.parseXML(action.part));

const touchOfPair = (from: number, to: number): string => `relationship:${from}/${to}`;

const touchOfNote = (id: number, what: StickyNoteKey | 'place'): string => `sticky:${id}:${what}`;

const pairsOf = (action: RemoteAction): [from: number, to: number][] => {
  const { removed, changed, added } = action.relationships;
  // Only the part tells which ones are new.
  const incoming = added > 0 ? readPart(action, undefined).getRelationships() : [];
  return [
    ...[...removed, ...changed].map(pairOfSign),
    ...incoming.map((relationship): [number, number] => [
      relationship.getFromNode(),
      relationship.getToNode(),
    ]),
  ];
};

/**
 * The topics and what of each an action changes, and between which ones it changes relationships, to
 * know whether another one changed the same.
 */
export const touchedBy = (action: RemoteAction): Set<string> => {
  const result = new Set<string>();
  action.style.forEach((style) => result.add(`map:${style}`));
  action.changed.forEach(([id, keys]) => keys.forEach((key) => result.add(`${id}:${key}`)));
  action.features.forEach(([id, removed]) => {
    result.add(`${id}:features`);
    removed.forEach(({ type }) => result.add(`${id}:${type}`));
  });
  action.children.forEach(([id, after, before]) => {
    result.add(`${id}:children`);
    after
      .filter(([child]) => !before.includes(child))
      .forEach(([child]) => result.add(`${child}:place`));
  });
  [...action.added, ...action.removed, ...action.floating.map(([id]) => id)].forEach((id) =>
    result.add(`${id}:place`),
  );
  pairsOf(action).forEach(([from, to]) => result.add(touchOfPair(from, to)));
  const notes = action.stickyNotes;
  notes?.changed.forEach(([id, keys]) => keys.forEach((key) => result.add(touchOfNote(id, key))));
  [...(notes?.added ?? []), ...(notes?.removed ?? [])].forEach((id) =>
    result.add(touchOfNote(id, 'place')),
  );
  return result;
};

const notesWithoutTouched = (
  notes: StickyNoteChanges,
  touched: ReadonlySet<string>,
): StickyNoteChanges => ({
  // One that somebody else wrote in, or moved, stays.
  removed: notes.removed.filter(
    (id) =>
      ![...STICKY_NOTE_KEYS, 'place' as const].some((key) => touched.has(touchOfNote(id, key))),
  ),
  changed: notes.changed
    .map(([id, keys]): StickyNoteChanges['changed'][number] => [
      id,
      keys.filter((key) => !touched.has(touchOfNote(id, key))),
    ])
    .filter(([, keys]) => keys.length > 0),
  added: notes.added.filter((id) => !touched.has(touchOfNote(id, 'place'))),
});

/**
 * What is left of an action that takes a change back, without what somebody else changed since:
 * `touched` has it, as touchedBy tells it.
 * @param mindmap the map it is about to be applied on.
 */
export const withoutTouched = (
  action: RemoteAction,
  touched: ReadonlySet<string>,
  mindmap: Mindmap,
): RemoteAction | undefined => {
  if (touched.size === 0) {
    return action;
  }
  const enters = ([, after, before]: RemoteAction['children'][number]) =>
    after.filter(([id]) => !before.includes(id));
  const placed = [
    ...action.removed,
    ...action.added,
    ...action.floating.map(([id]) => id),
    ...action.children.flatMap(enters).map(([id]) => id),
  ];
  const topics = new Set([...touched].map((touch) => Number.parseInt(touch, 10)));
  const isUsed = (id: number) => {
    const branch = mindmap.findNodeById(id);
    const ids = new Set(branch && idsOf(branch));
    return (
      [...ids].some((used) => topics.has(used)) ||
      // Somebody else joined it to another one.
      mindmap
        .getRelationships()
        .map((relationship) => [relationship.getFromNode(), relationship.getToNode()] as const)
        .some(([from, to]) => (ids.has(from) || ids.has(to)) && touched.has(touchOfPair(from, to)))
    );
  };
  // Where a topic goes is all or nothing: half of it would leave topics out of the map.
  if (placed.some((id) => touched.has(`${id}:place`)) || action.removed.some(isUsed)) {
    return undefined;
  }

  const relationships = mindmap.getRelationships().map(relationshipKey);
  const { removed, changed } = action.relationships;
  const result: RemoteAction = {
    ...action,
    style: action.style.filter((style) => !touched.has(`map:${style}`)),
    changed: action.changed
      .map(([id, keys]): RemoteAction['changed'][number] => [
        id,
        keys.filter((key) => !touched.has(`${id}:${key}`)),
      ])
      .filter(([, keys]) => keys.length > 0),
    features: action.features.filter(([id, gone]) => {
      const signs = mindmap.findNodeById(id)?.getFeatures().map(signOf) ?? [];
      return (
        !touched.has(`${id}:features`) ||
        (gone.length > 0 && gone.every((sign) => signs.some((other) => isEqual(other, sign))))
      );
    }),
    // The order somebody else gave to the topics that were there stays.
    children: action.children
      .map((entry): RemoteAction['children'][number] =>
        touched.has(`${entry[0]}:children`) ? [entry[0], enters(entry), []] : entry,
      )
      .filter(([, after, before]) => after.length + before.length > 0),
    relationships: [...removed, ...changed].every((sign) => relationships.includes(sign))
      ? action.relationships
      : { removed: [], changed: [], added: 0 },
    ...(action.stickyNotes && {
      stickyNotes: notesWithoutTouched(action.stickyNotes, touched),
    }),
  };
  return isEmptyAction(result) ? undefined : result;
};

/**
 * Orders the children of a topic, as a saved map has them: one after another from zero, and for the
 * central topic of a mind map, each side with its own even or odd orders.
 */
const renumber = (parent: NodeModel, sorted: NodeModel[], mindmap: Mindmap): void => {
  if (!isCentral(parent) || mindmap.getLayout() !== 'mindmap') {
    sorted.forEach((child, index) => child.setOrder(index));
    return;
  }
  [0, 1].forEach((side) =>
    sorted
      .filter((child) => Math.abs(child.getOrder() ?? 0) % 2 === side)
      .forEach((child, index) => child.setOrder(index * 2 + side)),
  );
};

/**
 * The children sorted by their orders. `last` go after those of the same order, as they came from
 * somebody else.
 */
const sortChildren = (parent: NodeModel, last: ReadonlySet<number> = new Set()): NodeModel[] => {
  const rank = (node: NodeModel) => (last.has(node.getId()) ? 1 : 0);
  return [...parent.getChildren()].sort(
    (a, b) =>
      (a.getOrder() ?? 0) - (b.getOrder() ?? 0) || rank(a) - rank(b) || a.getId() - b.getId(),
  );
};

/** As it is saved, and so as somebody who comes now gets it. */
const putInOrder = (parent: NodeModel): void => {
  parent.arrangeChildren(sortChildren(parent));
};

/**
 * The map as it is on a canvas and as it is saved from it: old maps repeat orders of main topics, or
 * skip some, and have topics collapsed without children. The API does this to the map it takes, and
 * so does whoever comes to edit it, so all start from the same one.
 */
export const normalized = (mindmap: Mindmap): Mindmap => {
  const result = copyMindmap(mindmap);
  const central = result.getBranches()[0];
  if (central) {
    renumber(central, sortChildren(central), result);
  }
  const visit = (node: NodeModel) => {
    if (node.getChildren().length === 0) {
      node.setChildrenShrunken(false);
    }
    putInOrder(node);
    node.getChildren().forEach(visit);
  };
  result.getBranches().forEach(visit);
  return result;
};

const playFeatures = (
  node: NodeModel,
  removed: FeatureSign[],
  places: number[],
  incoming: FeatureModel[],
): void => {
  const isSingle = (type: string) => SINGLE_FEATURES.includes(type);
  const result = [...node.getFeatures()];
  const removeType = (type: string) => {
    const index = result.findIndex((feature) => feature.getType() === type);
    if (index !== -1) {
      result.splice(index, 1);
    }
  };
  removed.forEach((sign) => {
    const index = result.findIndex((feature) => isEqual(signOf(feature), sign));
    if (index !== -1) {
      result.splice(index, 1);
    } else if (isSingle(sign.type)) {
      removeType(sign.type);
    }
  });
  incoming.forEach((feature, i) => {
    if (isSingle(feature.getType())) {
      removeType(feature.getType());
    }
    result.splice(places[i] ?? result.length, 0, feature);
  });
  [...node.getFeatures()].forEach((feature) => node.removeFeature(feature));
  result.forEach((feature) => node.addFeature(feature));
};

/**
 * Applies an action on a map, which may not be the one it was done on: what it needs and is not
 * there any more is left out. Of two changes of the same thing, the last one stays.
 *
 * Every browser and the API must get the same map from the same actions: nothing here depends on
 * anything else, and the Java code follows the same steps in the same order.
 */
const playInto = (result: Mindmap, action: RemoteAction): void => {
  const part = readPart(action, result.getId());
  // The parents whose children changed, and those children that came from somebody else.
  const touched = new Map<number, Set<number>>();
  const touch = (parent: NodeModel): Set<number> => {
    const known = touched.get(parent.getId()) ?? new Set<number>();
    touched.set(parent.getId(), known);
    return known;
  };
  const find = (id: number) => result.findNodeById(id);
  const findMovable = (id: number) => {
    const node = find(id);
    return node && !isCentral(node) ? node : undefined;
  };
  const detach = (node: NodeModel) => {
    const parent = node.getParent();
    if (parent) {
      touch(parent);
      parent.removeChild(node);
    } else {
      result.removeBranch(node);
    }
  };

  copyStyle(part, result, action.style);
  const central = result.getBranches()[0];
  if (central && action.style.includes('layout')) {
    // Each layout orders the main topics in its own way.
    touch(central);
  }

  action.removed.forEach((id) => {
    const node = findMovable(id);
    if (node) {
      detach(node);
    }
  });

  const placed = new Set<number>(action.floating.map(([id]) => id));
  const added = action.added.filter((id) => {
    const branch = part.findNodeById(id);
    // Received twice: it is there already.
    if (!branch || isCentral(branch) || idsOf(branch).some((newId) => find(newId))) {
      return false;
    }
    result.addBranch(copyBranch(branch, result));
    return true;
  });

  action.floating.forEach(([id, x, y]) => {
    const node = findMovable(id);
    if (node) {
      if (node.getParent()) {
        detach(node);
        result.addBranch(node);
      }
      node.setPosition(x, y);
      // It is among no others.
      node.setOrder(undefined);
    }
  });

  action.children.forEach(([parentId, after, before]) => {
    const parent = find(parentId);
    if (!parent) {
      return;
    }
    const listed = new Set<number>();
    after.forEach(([id, order]) => {
      const node = findMovable(id);
      if (!node) {
        return;
      }
      if (node.getParent() !== parent) {
        // Somebody else took it away, or hung this one from it.
        if (before.includes(id) || idsOf(node).includes(parentId)) {
          return;
        }
        detach(node);
        parent.append(node);
        placed.add(id);
      }
      node.setOrder(order);
      listed.add(id);
    });
    const others = touch(parent);
    parent
      .getChildren()
      .filter((child) => !listed.has(child.getId()))
      .forEach((child) => others.add(child.getId()));
  });

  // What they were to hang from is gone.
  added
    .filter((id) => !placed.has(id))
    .forEach((id) => {
      const node = find(id);
      if (node && !node.getParent()) {
        detach(node);
      }
    });

  touched.forEach((others, id) => {
    const parent = find(id);
    if (!parent) {
      return;
    }
    renumber(parent, sortChildren(parent, others), result);
    if (parent.getChildren().length === 0) {
      // Not saved either: the next topic it gets is to be seen.
      parent.setChildrenShrunken(false);
    }
    putInOrder(parent);
  });

  action.changed.forEach(([id, keys]) => {
    const node = find(id);
    const next = part.findNodeById(id);
    if (node && next) {
      keys
        .filter((key) => CONTENT_KEYS.includes(key))
        .forEach((key) => node.putProperty(key, next.getProperty(key)));
    }
  });
  action.features.forEach(([id, removed, places]) => {
    const node = find(id);
    const next = part.findNodeById(id);
    if (node) {
      playFeatures(node, removed, places, next?.getFeatures() ?? []);
    }
  });
  action.collapsed.forEach(([id, collapsed]) => find(id)?.setChildrenShrunken(collapsed));

  playRelationships(result, action.relationships, part.getRelationships());
  if (action.stickyNotes) {
    playStickyNotes(result, action.stickyNotes, part);
  }
};

const playStickyNotes = (
  mindmap: Mindmap,
  { removed, changed, added }: StickyNoteChanges,
  part: Mindmap,
): void => {
  removed.forEach((id) => mindmap.deleteStickyNote(id));
  changed.forEach(([id, keys]) => {
    const next = part.findStickyNoteById(id);
    if (next) {
      mindmap.findStickyNoteById(id)?.take(next, keys);
    }
  });
  added.forEach((id) => {
    const note = part.findStickyNoteById(id);
    // Received twice: it is there already.
    if (note && !mindmap.findStickyNoteById(id)) {
      mindmap.addStickyNote(note.clone());
    }
  });
};

const playRelationships = (
  mindmap: Mindmap,
  { removed, changed, added }: RemoteAction['relationships'],
  incoming: RelationshipModel[],
): void => {
  const ids = mindmap.getNodeIds();
  const isWhole = (relationship: RelationshipModel) =>
    ids.has(relationship.getFromNode()) && ids.has(relationship.getToNode());
  const result = mindmap.getRelationships().filter(isWhole);
  const indexOf = (sign: RelationshipSign) =>
    result.findIndex((relationship) => relationshipKey(relationship) === sign);

  removed.forEach((sign) => {
    const index = indexOf(sign);
    if (index !== -1) {
      result.splice(index, 1);
    }
  });
  changed.forEach((sign, i) => {
    const next = incoming[i];
    const exact = indexOf(sign);
    // Somebody else changed it too, or took it off.
    const index =
      exact !== -1 ? exact : result.findIndex((relationship) => isSamePair(sign, relationship));
    if (next && index !== -1) {
      result[index] = next;
    }
  });
  incoming.slice(changed.length, changed.length + added).forEach((relationship) => {
    if (isWhole(relationship) && indexOf(relationshipKey(relationship)) === -1) {
      result.push(relationship);
    }
  });

  [...mindmap.getRelationships()].forEach((relationship) =>
    mindmap.deleteRelationship(relationship),
  );
  result.forEach((relationship) => mindmap.addRelationship(relationship));
};

/** The map after some actions, as a new one: `mindmap` stays as it was. */
export const playActions = (mindmap: Mindmap, actions: readonly RemoteAction[]): Mindmap => {
  if (actions.length === 0) {
    return mindmap;
  }
  const result = copyMindmap(mindmap);
  actions.forEach((action) => playInto(result, action));
  return result;
};
