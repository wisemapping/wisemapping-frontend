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
import type { ActionDispatcherCommands } from '../ActionDispatcher';
import type FeatureModel from '../model/FeatureModel';
import Mindmap from '../model/Mindmap';
import { CONTENT_KEYS, childrenByOrder } from '../model/MindmapDiff';
import type NodeModel from '../model/NodeModel';
import ModelCodeName from '../persistence/ModelCodeName';
import PersistenceManager from '../PersistenceManager';
import XMLSerializerFactory from '../persistence/XMLSerializerFactory';
import AjaxUtils from '../util/AjaxUtils';

/** What a command is about to change, as the one who runs it knows it. */
export type ChangeScope = {
  name: keyof ActionDispatcherCommands;
  /** Topics whose text, style or features change. */
  content?: number[];
  /** Topics that are added, moved or deleted. */
  tree?: number[];
  /** Topics that are collapsed or expanded. */
  collapsed?: number[];
  relationships?: boolean;
  /** The order of any topic may change. */
  everyOrder?: boolean;
};

/**
 * A change just done to a map, for whoever views it to see it before it is saved. It tells how the
 * topics are after the change, not what to do to them, so the result is the same as the editor's.
 */
export type RemoteAction = {
  /** The command that did it. Only to tell one from another. */
  name: string;
  /**
   * A map document with the style of the map and only the topics that changed, one next to the
   * other. It is read as a saved map is, with the same checks.
   */
  part: string;
  /** Which topics of the part have a new content. The rest are there for the relationships. */
  changed: number[];
  /** Which topics of the part are new, each with its branch. */
  added: number[];
  /** The notes of the changed topics, by their place among its features: they are not sent. */
  notes: [id: number, index: number][];
  removed: number[];
  /** All the children of these topics, with their orders. */
  children: [parent: number, children: [id: number, order: number][]][];
  /** Topics that hang from no other, and where they are. */
  floating: [id: number, x: number, y: number][];
  collapsed: [id: number, collapsed: boolean][];
  /** Whether the relationships of the part replace those of the map. */
  relationships: boolean;
};

/** A copy of a topic, with its id and without its children, that belongs to `mindmap`. */
const copyTopic = (
  node: NodeModel,
  mindmap: Mindmap,
  features: FeatureModel[] = node.getFeatures(),
): NodeModel => {
  const result = mindmap.createNode(node.getType(), node.getId());
  node.getPropertiesKeys().forEach((key) => result.putProperty(key, node.getProperty(key)));
  features.forEach((feature) => result.addFeature(feature));
  return result;
};

const copyBranch = (node: NodeModel, mindmap: Mindmap): NodeModel => {
  const result = copyTopic(node, mindmap);
  node.getChildren().forEach((child) => result.append(copyBranch(child, mindmap)));
  return result;
};

const copyStyle = (from: Mindmap, to: Mindmap): void => {
  to.setTheme(from.getTheme());
  to.setLayout(from.getLayout());
  to.setCanvasStyle(from.getCanvasStyle());
};

/** A copy with the same ids. The features are shared: nothing here changes one. */
export const copyMindmap = (mindmap: Mindmap): Mindmap => {
  const result = new Mindmap(mindmap.getId(), mindmap.getVersion());
  copyStyle(mindmap, result);
  mindmap.getBranches().forEach((branch) => result.addBranch(copyBranch(branch, result)));
  mindmap
    .getRelationships()
    .forEach((relationship) => result.addRelationship(relationship.clone()));
  return result;
};

const hasNotes = (node: NodeModel): boolean =>
  node.findFeatureByType('note').length > 0 || node.getChildren().some(hasNotes);

/** As it is saved: a topic without children is never collapsed, and the central one neither. */
const isCollapsed = (node: NodeModel): boolean =>
  node.areChildrenShrunken() && node.getChildren().length > 0 && node.getType() !== 'CentralTopic';

/**
 * To be called before a command runs. What it returns, called after, describes what the command
 * did; undefined when it has to wait for the save: the server only checks notes there.
 */
export const describeChange = (
  mindmap: Mindmap,
  scope: ChangeScope,
): (() => RemoteAction | undefined) => {
  const tree = scope.tree ?? [];
  const parentOf = (id: number) => mindmap.findNodeById(id)?.getParent()?.getId();
  const before = new Map(
    tree
      .filter((id) => mindmap.findNodeById(id) !== undefined)
      .map((id) => [id, parentOf(id)] as const),
  );

  return () => {
    const nodes = (ids: Iterable<number>): NodeModel[] =>
      [...new Set(ids)].flatMap((id) => mindmap.findNodeById(id) ?? []);

    const isNew = (node: NodeModel) => tree.includes(node.getId()) && !before.has(node.getId());
    const isUnderNew = (node: NodeModel): boolean => {
      const parent = node.getParent();
      return parent !== undefined && (isNew(parent) || isUnderNew(parent));
    };
    const added = nodes(tree).filter((node) => isNew(node) && !isUnderNew(node));
    if (added.some(hasNotes)) {
      return undefined;
    }

    const changed = nodes(scope.content ?? []);
    const moved = nodes(tree).filter((node) => !isUnderNew(node));
    const touched = [...before.values(), ...moved.map((node) => node.getParent()?.getId())];
    const parents = nodes(
      scope.everyOrder ? mindmap.getNodeIds() : touched.filter((id) => id !== undefined),
    ).filter((node) => !scope.everyOrder || node.getChildren().length > 0);

    // A document must start with its central topic, and have both topics of each relationship.
    const part = new Mindmap(mindmap.getId(), ModelCodeName.TANGO);
    copyStyle(mindmap, part);
    const changedIds = new Set(changed.map((node) => node.getId()));
    const relationships = scope.relationships ? mindmap.getRelationships() : [];
    const known = new Set(added.flatMap(idsOf));
    const central = mindmap.getBranches()[0];
    const include = (id: number) => {
      const node = mindmap.findNodeById(id);
      if (!node || known.has(id)) {
        return;
      }
      known.add(id);
      if (changedIds.has(id)) {
        const features = node.getFeatures().filter((feature) => feature.getType() !== 'note');
        part.addBranch(copyTopic(node, part, features));
      } else {
        part.addBranch(part.createNode(node.getType(), id));
      }
    };
    if (central) {
      include(central.getId());
    }
    changedIds.forEach(include);
    added.forEach((node) => part.addBranch(copyBranch(node, part)));
    relationships.forEach((relationship) => {
      include(relationship.getFromNode());
      include(relationship.getToNode());
      part.addRelationship(relationship);
    });

    return {
      name: scope.name,
      part: new XMLSerializer().serializeToString(
        XMLSerializerFactory.createFromMindmap(part).toXML(part),
      ),
      changed: [...changedIds],
      added: added.map((node) => node.getId()),
      notes: changed.flatMap((node) =>
        node
          .getFeatures()
          .flatMap((feature, index): [number, number][] =>
            feature.getType() === 'note' ? [[node.getId(), index]] : [],
          ),
      ),
      removed: [...before.keys()].filter((id) => mindmap.findNodeById(id) === undefined),
      children: parents.map((parent) => [
        parent.getId(),
        childrenByOrder(parent).map((child, index) => [child.getId(), child.getOrder() ?? index]),
      ]),
      floating: moved.flatMap((node): [number, number, number][] => {
        const position = node.getPosition();
        return node.getParent() || !position ? [] : [[node.getId(), position.x, position.y]];
      }),
      collapsed: [...nodes(scope.collapsed ?? []), ...parents].map((node) => [
        node.getId(),
        isCollapsed(node),
      ]),
      relationships: scope.relationships ?? false,
    };
  };
};

const idsOf = (node: NodeModel): number[] => [node.getId(), ...node.getChildren().flatMap(idsOf)];

const isNumber = (value: unknown): value is number => Number.isFinite(value);

const isListOf = (value: unknown, isItem: (item: unknown) => boolean): boolean =>
  Array.isArray(value) && value.every(isItem);

const isTuple = (value: unknown, ...checks: ((item: unknown) => boolean)[]): boolean =>
  Array.isArray(value) &&
  value.length === checks.length &&
  checks.every((check, i) => check(value[i]));

const isBoolean = (value: unknown) => typeof value === 'boolean';

/** Whether what came from another browser has the shape of an action. */
export const isRemoteAction = (value: unknown): value is RemoteAction => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const action = value as Partial<Record<keyof RemoteAction, unknown>>;
  return (
    typeof action.name === 'string' &&
    typeof action.part === 'string' &&
    isListOf(action.changed, isNumber) &&
    isListOf(action.added, isNumber) &&
    isListOf(action.notes, (item) => isTuple(item, isNumber, isNumber)) &&
    isListOf(action.removed, isNumber) &&
    isListOf(action.children, (item) =>
      isTuple(item, isNumber, (children) =>
        isListOf(children, (child) => isTuple(child, isNumber, isNumber)),
      ),
    ) &&
    isListOf(action.floating, (item) => isTuple(item, isNumber, isNumber, isNumber)) &&
    isListOf(action.collapsed, (item) => isTuple(item, isNumber, isBoolean)) &&
    isBoolean(action.relationships)
  );
};

const playAction = (mindmap: Mindmap, action: unknown): Mindmap => {
  if (!isRemoteAction(action)) {
    throw new Error('What was received is not an action on a map');
  }
  const result = copyMindmap(mindmap);
  const find = (id: number, map: Mindmap = result): NodeModel => {
    const node = map.findNodeById(id);
    if (!node) {
      throw new Error(`The action ${action.name} needs the topic ${id}, which is not there`);
    }
    return node;
  };
  const detach = (node: NodeModel) => {
    const parent = node.getParent();
    if (parent) {
      parent.removeChild(node);
    } else {
      result.removeBranch(node);
    }
  };

  const part = PersistenceManager.loadFromDom(
    result.getId() ?? 'part',
    AjaxUtils.parseXML(action.part),
  );
  copyStyle(part, result);

  action.removed.forEach((id) => {
    const node = result.findNodeById(id);
    // It may have gone with the one it hung from.
    if (node) {
      detach(node);
    }
  });
  action.added.forEach((id) => {
    const branch = find(id, part);
    if (idsOf(branch).some((newId) => result.findNodeById(newId))) {
      throw new Error(`The topic ${id} is already there`);
    }
    result.addBranch(copyBranch(branch, result));
  });
  action.floating.forEach(([id, x, y]) => {
    const node = find(id);
    detach(node);
    result.addBranch(node);
    node.setPosition(x, y);
  });
  action.children.forEach(([parentId, children]) => {
    const parent = find(parentId);
    children.forEach(([id, order]) => {
      const node = find(id);
      if (node.getParent() !== parent) {
        if (idsOf(node).includes(parentId)) {
          throw new Error(`The topic ${id} can not hang from its own branch`);
        }
        detach(node);
        parent.append(node);
      }
      node.setOrder(order);
    });
  });
  // Once all are in place: one may have left a parent for another one of the list.
  action.children.forEach(([parentId, children]) => {
    if (find(parentId).getChildren().length !== children.length) {
      throw new Error(`The topic ${parentId} has other children`);
    }
  });

  action.changed.forEach((id) => {
    const node = find(id);
    const next = find(id, part);
    CONTENT_KEYS.forEach((key) => node.putProperty(key, next.getProperty(key)));

    const notes = node.findFeatureByType('note');
    const features = [...next.getFeatures()];
    const places = action.notes.filter(([noteId]) => noteId === id);
    if (places.length !== notes.length) {
      throw new Error(`The topic ${id} has other notes`);
    }
    places.forEach(([, index], i) => features.splice(index, 0, ...notes.slice(i, i + 1)));
    [...node.getFeatures()].forEach((feature) => node.removeFeature(feature));
    features.forEach((feature) => node.addFeature(feature));
  });
  action.collapsed.forEach(([id, collapsed]) => find(id).setChildrenShrunken(collapsed));

  const ids = result.getNodeIds();
  [...result.getRelationships()].forEach((relationship) => {
    const isolated = !ids.has(relationship.getFromNode()) || !ids.has(relationship.getToNode());
    if (action.relationships || isolated) {
      result.deleteRelationship(relationship);
    }
  });
  if (action.relationships) {
    part.getRelationships().forEach((relationship) => result.addRelationship(relationship));
  }
  return result;
};

/** What was received is not an action, or was not done on this map: something was missed. */
export class RemoteActionError extends Error {}

/**
 * The map after some actions, as a new one: `mindmap` stays as it was.
 *
 * @throws RemoteActionError when one can not be played.
 */
export const playActions = (mindmap: Mindmap, actions: readonly unknown[]): Mindmap => {
  try {
    return actions.reduce<Mindmap>(playAction, mindmap);
  } catch (error) {
    throw new RemoteActionError(error instanceof Error ? error.message : String(error));
  }
};
