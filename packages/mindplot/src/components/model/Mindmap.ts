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
import { $assert } from '../util/assert';
import IMindmap from './IMindmap';
import type { NodeModelType } from './INodeModel';
import type INodeModel from './INodeModel';
import NodeModel from './NodeModel';
import RelationshipModel from './RelationshipModel';
import type StickyNoteModel from './StickyNoteModel';
import ModelCodeName from '../persistence/ModelCodeName';
import type ThemeType from './ThemeType';
import type { CanvasStyleType } from './CanvasStyleType';
import type { LayoutType } from '../layout/LayoutType';

class Mindmap extends IMindmap {
  private _description: string;

  private _version: string;

  private _id: string | undefined;

  private _branches: Array<NodeModel>;

  private _relationships: Array<RelationshipModel>;

  private _stickyNotes: StickyNoteModel[] = [];

  private _theme: ThemeType;

  private _canvasStyle: CanvasStyleType | undefined;

  private _layout: LayoutType;

  private _tasksToCentral = false;

  /**
   * The nodes by id (see findNodeById). It follows what is added and removed, and is built again when
   * it can not: undefined until then.
   */
  private _nodeIndex: Map<number, NodeModel> | undefined;

  /** Whether some id is repeated or missing: only a walk tells which node has it then. */
  private _hasUnclearIds = false;

  constructor(id?: string, version: string = ModelCodeName.TANGO) {
    super();
    this._branches = [];
    this._description = '';
    this._relationships = [];
    this._theme = 'classic'; // Default theme
    this._version = version;
    this._id = id;
    this._layout = 'mindmap'; // Default layout
  }

  getTheme(): ThemeType {
    return this._theme;
  }

  setTheme(value: ThemeType): void {
    this._theme = value;
  }

  getCanvasStyle(): CanvasStyleType | undefined {
    return this._canvasStyle;
  }

  setCanvasStyle(value: CanvasStyleType | undefined): void {
    // Without a pattern there is no background of its own, as in a saved map: the theme gives it.
    this._canvasStyle = value?.backgroundPattern === undefined ? undefined : value;
  }

  getLayout(): LayoutType {
    return this._layout;
  }

  setLayout(layout: LayoutType): void {
    this._layout = layout;
  }

  /**
   * Whether every topic with tasks under it sums them up, as far as the central one. Otherwise only
   * those that are tasks do. See taskProgressOf.
   */
  isTasksToCentral(): boolean {
    return this._tasksToCentral;
  }

  setTasksToCentral(value: boolean): void {
    this._tasksToCentral = value;
  }

  /** */
  getDescription(): string {
    return this._description;
  }

  /** */
  setDescription(value: string) {
    this._description = value;
  }

  getId(): string | undefined {
    return this._id;
  }

  /** */
  setId(id: string) {
    this._id = id;
  }

  /** */
  getVersion(): string {
    return this._version;
  }

  /** */
  setVersion(version: string): void {
    this._version = version;
  }

  /**
   * @param {mindplot.model.NodeModel} nodeModel
   * @throws will throw an error if nodeModel is null, undefined or not a node model object
   * @throws will throw an error if
   */
  addBranch(nodeModel: INodeModel): void {
    $assert(nodeModel && nodeModel.isNodeModel(), 'Add node must be invoked with model objects');
    const branches = this.getBranches();
    if (branches.length === 0) {
      $assert(nodeModel.getType() === 'CentralTopic', 'First element must be the central topic');
      nodeModel.setPosition(0, 0);
    } else {
      $assert(nodeModel.getType() !== 'CentralTopic', 'Mindmaps only have one cental topic');
    }

    const node = nodeModel as NodeModel;
    node.adoptInto(this);
    this._branches.push(node);
    this.addToIndex(node);
  }

  /**
   * @param nodeModel
   */
  removeBranch(nodeModel: INodeModel): void {
    $assert(nodeModel && nodeModel.isNodeModel(), 'Remove node must be invoked with model objects');
    this._branches = this._branches.filter((b) => b !== nodeModel);
    // One that was just connected to another node is still on the map.
    if (!nodeModel.getParent()) {
      this.nodeRemoved(nodeModel as NodeModel);
    }
  }

  getBranches(): NodeModel[] {
    return this._branches;
  }

  getRelationships(): Array<RelationshipModel> {
    return this._relationships;
  }

  hasAlreadyAdded(node: NodeModel): boolean {
    // Check in not connected nodes.
    return this._branches.some((branch) => branch.isChildNode(node));
  }

  createNode(type: NodeModelType = 'MainTopic', id?: number): NodeModel {
    return new NodeModel(type, this, id);
  }

  createRelationship(sourceNodeId: number, targetNodeId: number): RelationshipModel {
    $assert(typeof sourceNodeId === 'number', 'from node cannot be null');
    $assert(typeof targetNodeId === 'number', 'to node cannot be null');

    return new RelationshipModel(sourceNodeId, targetNodeId);
  }

  /**
   * @param relationship
   */
  addRelationship(relationship: RelationshipModel) {
    this._relationships.push(relationship);
  }

  /**
   * @param relationship
   */
  deleteRelationship(relationship: RelationshipModel) {
    this._relationships = this._relationships.filter((r) => r !== relationship);
  }

  /** By id, which is how they are saved and stacked: the last one added is on top. */
  getStickyNotes(): readonly StickyNoteModel[] {
    return this._stickyNotes;
  }

  findStickyNoteById(id: number): StickyNoteModel | undefined {
    return this._stickyNotes.find((note) => note.getId() === id);
  }

  addStickyNote(note: StickyNoteModel): void {
    $assert(!this.findStickyNoteById(note.getId()), 'The sticky note is already on the map');
    this._stickyNotes = [...this._stickyNotes, note].sort((a, b) => a.getId() - b.getId());
  }

  deleteStickyNote(id: number): void {
    this._stickyNotes = this._stickyNotes.filter((note) => note.getId() !== id);
  }

  /**
   * The node with the given id, from an index of the map's nodes: many lookups cost one walk, not
   * one each, also while nodes are added and removed.
   */
  findNodeById(id: number): NodeModel | undefined {
    this._nodeIndex ??= this.buildNodeIndex();
    return this._nodeIndex.get(id);
  }

  /** As findNodeById, for a topic that must be there. */
  getNodeById(id: number): NodeModel {
    const result = this.findNodeById(id);
    $assert(result, `Could not find topic ${id}`);
    return result;
  }

  // Branch by branch, a node before its children: with two nodes of the same id, the first one
  // found, as the walk of NodeModel.findNodeById. A Map finds NaN, which === does not: left out.
  private buildNodeIndex(): Map<number, NodeModel> {
    const result = new Map<number, NodeModel>();
    this._hasUnclearIds = false;
    const add = (node: NodeModel): void => {
      const id = node.getId();
      if (Number.isNaN(id) || result.has(id)) {
        this._hasUnclearIds = true;
      } else {
        result.set(id, node);
      }
      node.getChildren().forEach(add);
    };
    this._branches.forEach(add);
    return result;
  }

  /** @internal A node of this map has another id. */
  nodeRenamed(): void {
    this._nodeIndex = undefined;
  }

  /** @internal A node of this map, that may be on none of its branches yet, has another child. */
  nodeAppended(parent: NodeModel, child: NodeModel): void {
    if (this._hasUnclearIds) {
      this._nodeIndex = undefined;
    } else if (this._nodeIndex?.get(parent.getId()) === parent) {
      this.addToIndex(child);
    }
  }

  /** @internal A node of this map, with those under it, is not where it was. */
  nodeRemoved(node: NodeModel): void {
    const index = this._nodeIndex;
    if (!index) {
      return;
    }
    if (this._hasUnclearIds) {
      this._nodeIndex = undefined;
      return;
    }
    const remove = (removed: NodeModel): void => {
      if (index.get(removed.getId()) === removed) {
        index.delete(removed.getId());
      }
      removed.getChildren().forEach(remove);
    };
    remove(node);
  }

  private addToIndex(node: NodeModel): void {
    const index = this._nodeIndex;
    if (!index) {
      return;
    }
    const add = (added: NodeModel): boolean => {
      const known = index.get(added.getId());
      if (Number.isNaN(added.getId()) || (known !== undefined && known !== added)) {
        return false;
      }
      index.set(added.getId(), added);
      return added.getChildren().every(add);
    };
    if (this._hasUnclearIds || !add(node)) {
      this._nodeIndex = undefined;
    }
  }

  /**
   * The ids of every node of the map, in one walk: to check many ids, use this rather than
   * findNodeById, which walks the map on each call. findNodeById finds no node for NaN, so it is
   * left out.
   */
  getNodeIds(): Set<number> {
    const result = new Set<number>();
    const collect = (node: INodeModel): void => {
      const id = node.getId();
      if (!Number.isNaN(id)) {
        result.add(id);
      }
      node.getChildren().forEach(collect);
    };
    this._branches.forEach(collect);
    return result;
  }

  /**
   * Calculate the maximum depth of the mindmap tree
   * @returns the maximum depth level in the mindmap
   */
  getMaxDepth(): number {
    let maxDepth = 0;

    const calculateNodeDepth = (node: NodeModel, currentDepth: number): void => {
      maxDepth = Math.max(maxDepth, currentDepth);

      const children = node.getChildren();
      children.forEach((child) => {
        calculateNodeDepth(child, currentDepth + 1);
      });
    };

    // Start from central topic (first branch)
    const centralTopic = this._branches[0];
    if (centralTopic) {
      calculateNodeDepth(centralTopic, 0);
    }

    return maxDepth;
  }

  static buildEmpty = (mapId: string) => {
    const result = new Mindmap(mapId);
    const node = result.createNode('CentralTopic', 0);
    result.addBranch(node);
    return result;
  };
}

export default Mindmap;
