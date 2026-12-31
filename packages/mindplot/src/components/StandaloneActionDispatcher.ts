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
import TaskModel, { NOT_STARTED, type TaskChange } from './model/TaskModel';
import { taskProgressOf } from './model/taskProgress';
import { $assert } from './util/assert';
import type { ActionDispatcherCommands, BoundaryChange } from './ActionDispatcher';
import ActionDispatcher from './ActionDispatcher';
import DesignerActionRunner from './DesignerActionRunner';
import AddTopicCommand from './commands/AddTopicCommand';
import AddRelationshipCommand from './commands/AddRelationshipCommand';
import AddFeatureToTopicCommand from './commands/AddFeatureToTopicCommand';
import AddStickyNoteCommand from './commands/AddStickyNoteCommand';
import ChangeStickyNoteCommand from './commands/ChangeStickyNoteCommand';
import DeleteCommand from './commands/DeleteCommand';
import RemoveFeatureFromTopicCommand from './commands/RemoveFeatureFromTopicCommand';
import DragTopicCommand from './commands/DragTopicCommand';
import GenericFunctionCommand from './commands/GenericFunctionCommand';
import GenericRelationshipFunctionCommand from './commands/GenericRelationshipFunctionCommand';
import MoveControlPointCommand from './commands/MoveControlPointCommand';
import MoveTopicCommand from './commands/MoveTopicCommand';
import ShrinkBranchCommand from './commands/ShrinkBranchCommand';
import ChangeFeatureToTopicCommand from './commands/ChangeFeatureToTopicCommand';
import ChangeCanvasStyleCommand from './commands/ChangeCanvasStyleCommand';
import ChangeTasksToCentralCommand from './commands/ChangeTasksToCentralCommand';
import ChangeThemeCommand from './commands/ChangeThemeCommand';
import ChangeLayoutCommand from './commands/ChangeLayoutCommand';
import type { CanvasStyleType } from './model/CanvasStyleType';
import type CommandContext from './CommandContext';
import type { FeatureAttributes } from './model/FeatureModel';
import type NodeModel from './model/NodeModel';
import type { StrokeStyle } from './model/RelationshipModel';
import type RelationshipModel from './model/RelationshipModel';
import type StickyNoteModel from './model/StickyNoteModel';
import type Topic from './Topic';
import type Relationship from './Relationship';
import type Command from './Command';
import type FeatureType from './model/FeatureType';
import type PositionType from './PositionType';
import type { PivotType } from './RelationshipControlPoints';
import type { TopicShapeType } from './model/INodeModel';
import type { LineType } from './ConnectionLine';
import type ThemeType from './model/ThemeType';
import type { LayoutType } from './layout/LayoutType';
import type { ChangeScope } from './remote/RemoteAction';
import { lockOfChange } from './remote/TopicLock';
import { toTextWidth } from './textWidth';

class StandaloneActionDispatcher extends ActionDispatcher implements ActionDispatcherCommands {
  private _actionRunner: DesignerActionRunner;

  public get actionRunner(): DesignerActionRunner {
    return this._actionRunner;
  }

  public set actionRunner(value: DesignerActionRunner) {
    this._actionRunner = value;
  }

  constructor(commandContext: CommandContext) {
    super(commandContext);
    this._actionRunner = new DesignerActionRunner(commandContext, this);
  }

  addTopics(models: NodeModel[], parentTopicsId?: number[]): void {
    const command = new AddTopicCommand(models, parentTopicsId);
    this.execute(command, { type: 'addTopics', tree: models.map((model) => model.getId()) });
  }

  addRelationship(model: RelationshipModel) {
    const command = new AddRelationshipCommand(model);
    this.execute(command, { type: 'addRelationship', relationships: true });
  }

  /** */
  deleteEntities(topicsIds: number[], relIds: number[], stickyNoteIds: number[] = []) {
    const command = new DeleteCommand(topicsIds, relIds, stickyNoteIds);
    this.execute(command, {
      type: 'deleteEntities',
      tree: topicsIds,
      relationships: relIds.length > 0,
      stickyNotes: stickyNoteIds,
    });
  }

  addStickyNote(model: StickyNoteModel): void {
    const command = new AddStickyNoteCommand(model);
    this.execute(command, { type: 'addStickyNote', stickyNotes: [model.getId()] });
  }

  moveStickyNote(noteId: number, position: PositionType): void {
    const command = new ChangeStickyNoteCommand([noteId], (note) => note.setPosition(position));
    this.execute(command, { type: 'moveStickyNote', stickyNotes: [noteId] });
  }

  changeTextToStickyNote(noteId: number, text: string): void {
    const command = new ChangeStickyNoteCommand([noteId], (note) =>
      note.setText(text.trim() === '' ? undefined : text),
    );
    this.execute(command, { type: 'changeTextToStickyNote', stickyNotes: [noteId] });
  }

  changeColorToStickyNote(noteIds: number[], color: string | undefined): void {
    const command = new ChangeStickyNoteCommand(noteIds, (note) => note.setColor(color));
    command.setDiscardDuplicated('stickyNoteColor');
    this.execute(command, { type: 'changeColorToStickyNote', stickyNotes: noteIds });
  }

  /** */
  dragTopic(
    topicId: number,
    position: PositionType,
    order: number | undefined,
    parentTopic: Topic | undefined,
  ): void {
    const command = new DragTopicCommand(topicId, position, order, parentTopic);
    this.execute(command, { type: 'dragTopic', tree: [topicId] });
  }

  /** */
  moveTopic(topicId: number, position: PositionType): void {
    $assert(typeof topicId === 'number', 'topicsId can not be null');
    $assert(position, 'position can not be null');

    const command = new MoveTopicCommand(topicId, position);
    this.execute(command, { type: 'moveTopic', tree: [topicId] });
  }

  /** */
  moveControlPoint(model: RelationshipModel, ctrlPoint: PositionType, index: PivotType): void {
    const command = new MoveControlPointCommand(model, ctrlPoint, index);
    this.execute(command, { type: 'moveControlPoint', relationships: true });
  }

  /** */
  changeFontStyleToTopic(topicsIds: number[]) {
    // Toggles from what the topic shows.
    const commandFunc = (node: NodeModel, _value: undefined, shown: Topic) => {
      node.setFontStyle(shown.getFontStyle() === 'italic' ? 'normal' : 'italic');
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, undefined);
    this.execute(command, { type: 'changeFontStyleToTopic', content: topicsIds });
  }

  changeTextToTopic(topicsIds: number[], text: string): void {
    $assert(topicsIds, 'topicsIds can not be null');

    // Avoid empty nodes ...
    const commandFunc = (node: NodeModel, value: string) => {
      node.setText(value && value.trim().length > 0 ? value : undefined);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, text);
    this.execute(command, { type: 'changeTextToTopic', content: topicsIds });
  }

  changeFontFamilyToTopic(topicIds: number[], fontFamily: string | undefined) {
    $assert(topicIds, 'topicIds can not be null');

    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setFontFamily(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicIds, fontFamily);
    this.execute(command, { type: 'changeFontFamilyToTopic', content: topicIds });
  }

  changeFontColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setFontColor(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('fontColorCommandId');
    this.execute(command, { type: 'changeFontColorToTopic', content: topicsIds });
  }

  changeBackgroundColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setBackgroundColor(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('backColor');
    this.execute(command, { type: 'changeBackgroundColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderColorToTopic(topicsIds: number[], color: string | undefined): void {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setBorderColor(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('borderColorCommandId');
    this.execute(command, { type: 'changeBorderColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderStyleToTopic(topicsIds: number[], style: string | undefined): void {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setBorderStyle(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, style);
    command.setDiscardDuplicated('borderStyleCommandId');
    this.execute(command, { type: 'changeBorderStyleToTopic', content: topicsIds });
  }

  changeTextWidthToTopic(topicsIds: number[], width: number | undefined): void {
    const commandFunc = (node: NodeModel, value: number | undefined) => {
      node.setTextWidth(value);
    };

    const command = new GenericFunctionCommand(
      commandFunc,
      topicsIds,
      width === undefined ? undefined : toTextWidth(width),
    );
    this.execute(command, { type: 'changeTextWidthToTopic', content: topicsIds });
  }

  changeBoundaryToTopic(topicsIds: number[], change: BoundaryChange | undefined): void {
    const commandFunc = (node: NodeModel, value: BoundaryChange | undefined) => {
      if (value === undefined) {
        node.setBoundaryStyle(undefined);
        node.setBoundaryColor(undefined);
        node.setBoundaryText(undefined);
        return;
      }
      // A colour or a text given to a branch without a boundary gives it one.
      node.setBoundaryStyle(value.style ?? node.getBoundaryStyle() ?? 'solid');
      if ('color' in value) {
        node.setBoundaryColor(value.color);
      }
      if ('text' in value) {
        // In one line.
        node.setBoundaryText(value.text?.replace(/\s+/g, ' ').trim() || undefined);
      }
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, change);
    this.execute(command, { type: 'changeBoundaryToTopic', content: topicsIds });
  }

  /** */
  changeFontSizeToTopic(topicsIds: number[], size: number) {
    $assert(topicsIds, 'topicIds can not be null');
    $assert(size, 'size can not be null');

    const commandFunc = (node: NodeModel, value: number) => {
      node.setFontSize(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, size);
    this.execute(command, { type: 'changeFontSizeToTopic', content: topicsIds });
  }

  changeImageEmojiCharToTopic(topicsIds: number[], imageEmojiChar: string | undefined) {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setImageEmojiChar(value);
      // A topic has one image at most.
      if (value) {
        node.setImageGalleryIconName(undefined);
      }
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageEmojiChar);
    this.execute(command, { type: 'changeImageEmojiCharToTopic', content: topicsIds });
  }

  changeImageGalleryIconNameToTopic(topicsIds: number[], imageGalleryIconName: string | undefined) {
    const commandFunc = (node: NodeModel, value: string | undefined) => {
      node.setImageGalleryIconName(value);
      // A topic has one image at most.
      if (value) {
        node.setImageEmojiChar(undefined);
      }
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageGalleryIconName);
    this.execute(command, { type: 'changeImageGalleryIconNameToTopic', content: topicsIds });
  }

  changeShapeTypeToTopic(topicsIds: number[], shapeType: TopicShapeType | undefined) {
    const commandFunc = (node: NodeModel, value: TopicShapeType | undefined) => {
      node.setShapeType(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, shapeType);
    this.execute(command, { type: 'changeShapeTypeToTopic', content: topicsIds });
  }

  changeConnectionStyleToTopic(topicsIds: number[], lineType: LineType | undefined) {
    const commandFunc = (node: NodeModel, value: LineType | undefined) => {
      node.setConnectionStyle(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, lineType);
    this.execute(command, { type: 'changeConnectionStyleToTopic', content: topicsIds });
  }

  changeConnectionColorToTopic(topicsIds: number[], value: string | undefined) {
    const commandFunc = (node: NodeModel, color: string | undefined) => {
      node.setConnectionColor(color);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, value);
    this.execute(command, { type: 'changeConnectionColorToTopic', content: topicsIds });
  }

  changeRelationshipColor(relationships: Relationship[], value: string | undefined) {
    const commandFunc = (relationship: RelationshipModel, color: string | undefined) => {
      relationship.setStrokeColor(color);
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipColor', relationships: true });
  }

  changeRelationshipStrokeStyle(relationships: Relationship[], strokeStyle: StrokeStyle) {
    const commandFunc = (relationship: RelationshipModel, style: StrokeStyle) => {
      relationship.setStrokeStyle(style);
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, strokeStyle);
    this.execute(command, { type: 'changeRelationshipStrokeStyle', relationships: true });
  }

  changeRelationshipEndArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: RelationshipModel, endArrow: boolean) => {
      relationship.setEndArrow(endArrow);
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipEndArrow', relationships: true });
  }

  changeRelationshipStartArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: RelationshipModel, startArrow: boolean) => {
      relationship.setStartArrow(startArrow);
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipStartArrow', relationships: true });
  }

  changeFontWeightToTopic(topicsIds: number[]) {
    $assert(topicsIds, 'topicsIds can not be null');

    // Toggles from what the topic shows, between normal and bold.
    const commandFunc = (node: NodeModel, _value: undefined, shown: Topic) => {
      node.setFontWeight(shown.getFontWeight() === 'bold' ? 'normal' : 'bold');
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, undefined);
    this.execute(command, { type: 'changeFontWeightToTopic', content: topicsIds });
  }

  changeTheme(themeType: ThemeType): void {
    const command = new ChangeThemeCommand(themeType);
    this.execute(command, { type: 'changeTheme' });
  }

  changeLayout(layoutType: LayoutType): void {
    const command = new ChangeLayoutCommand(layoutType);
    this.execute(command, { type: 'changeLayout', everyTopic: 'order' });
  }

  /** */
  shrinkBranch(topicsIds: number[], collapse: boolean) {
    $assert(topicsIds, 'topicsIds can not be null');

    const command = new ShrinkBranchCommand(topicsIds, collapse);
    this.execute(command, { type: 'shrinkBranch', collapsed: topicsIds });
  }

  addFeatureToTopic(topicId: number[], featureType: FeatureType, attributes: FeatureAttributes) {
    const command = new AddFeatureToTopicCommand(topicId, featureType, attributes);
    this.execute(command, { type: 'addFeatureToTopic', content: topicId });
  }

  /** */
  changeFeatureToTopic(topicId: number, featureId: number, attributes: FeatureAttributes) {
    const command = new ChangeFeatureToTopicCommand(topicId, featureId, attributes);
    this.execute(command, { type: 'changeFeatureToTopic', content: [topicId] });
  }

  /** */
  removeFeatureFromTopic(topicId: number, featureId: number) {
    const command = new RemoveFeatureFromTopicCommand(topicId, featureId);
    this.execute(command, { type: 'removeFeatureFromTopic', content: [topicId] });
  }

  /** */
  changeTaskToTopic(topicsIds: number[], change: TaskChange | undefined) {
    const commandFunc = (node: NodeModel, value: TaskChange | undefined) => {
      const [own] = node.findFeatureByType('task');
      const current = own?.getState();
      const task = value && {
        progress: value.progress ?? current?.progress ?? NOT_STARTED,
        priority: 'priority' in value ? value.priority : current?.priority,
        dueDate: 'dueDate' in value ? value.dueDate : current?.dueDate,
      };
      // A topic that sums up without being a task goes back to be none once nothing is left of what
      // it was given.
      const isEmpty =
        node.getMindmap().isTasksToCentral() &&
        task?.progress === NOT_STARTED &&
        task.priority === undefined &&
        task.dueDate === undefined &&
        value?.progress === undefined &&
        taskProgressOf(node)?.derived;
      const next = task && !isEmpty ? new TaskModel() : undefined;
      if (next && task) {
        next.setState(task);
      }
      if (own && next) {
        node.replaceFeature(own, next);
      } else if (own) {
        node.removeFeature(own);
      } else if (next) {
        node.addFeature(next);
      }
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, change);
    this.execute(command, { type: 'changeTaskToTopic', content: topicsIds });
  }

  changeTasksToCentral(value: boolean): void {
    this.execute(new ChangeTasksToCentralCommand(value), { type: 'changeTasksToCentral' });
  }

  changeCanvasStyle(style: CanvasStyleType | undefined): void {
    const command = new ChangeCanvasStyleCommand(style);
    this.execute(command, { type: 'changeCanvasStyle' });
  }

  /** @param scope what it changes. It waits for whoever else is working there. */
  execute(command: Command, scope: ChangeScope) {
    const { designer } = this.getCommandContext();
    const locks = designer.getLocks();
    const lock = locks.length > 0 && lockOfChange(locks, scope, designer.getMindmap());
    if (lock) {
      designer.notifyLock(lock);
      return;
    }
    this._actionRunner.execute(command, scope);
  }
}

export default StandaloneActionDispatcher;
