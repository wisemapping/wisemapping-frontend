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
import { NOT_STARTED, type TaskChange } from './model/TaskModel';
import { $assert } from './util/assert';
import type { ActionDispatcherCommands } from './ActionDispatcher';
import ActionDispatcher from './ActionDispatcher';
import DesignerActionRunner from './DesignerActionRunner';
import AddTopicCommand from './commands/AddTopicCommand';
import AddRelationshipCommand from './commands/AddRelationshipCommand';
import AddFeatureToTopicCommand from './commands/AddFeatureToTopicCommand';
import DeleteCommand from './commands/DeleteCommand';
import RemoveFeatureFromTopicCommand from './commands/RemoveFeatureFromTopicCommand';
import DragTopicCommand from './commands/DragTopicCommand';
import GenericFunctionCommand from './commands/GenericFunctionCommand';
import GenericRelationshipFunctionCommand from './commands/GenericRelationshipFunctionCommand';
import MoveControlPointCommand from './commands/MoveControlPointCommand';
import ChangeFeatureToTopicCommand from './commands/ChangeFeatureToTopicCommand';
import ChangeCanvasStyleCommand from './commands/ChangeCanvasStyleCommand';
import ChangeThemeCommand from './commands/ChangeThemeCommand';
import ChangeLayoutCommand from './commands/ChangeLayoutCommand';
import type { CanvasStyleType } from './model/CanvasStyleType';
import type CommandContext from './CommandContext';
import type { FeatureAttributes } from './model/FeatureModel';
import type NodeModel from './model/NodeModel';
import type { StrokeStyle } from './model/RelationshipModel';
import type RelationshipModel from './model/RelationshipModel';
import type Topic from './Topic';
import Relationship from './Relationship';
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
  deleteEntities(topicsIds: number[], relIds: number[]) {
    const command = new DeleteCommand(topicsIds, relIds);
    this.execute(command, {
      type: 'deleteEntities',
      tree: topicsIds,
      relationships: relIds.length > 0,
    });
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

    const commandFunc = (topic: Topic, pos: PositionType) => {
      topic.getLayoutEventBus().fireEvent('topicMoved', {
        node: topic.getModel(),
        position: pos,
      });

      // Ensure relationships are redrawn when topic moves
      topic.redraw(topic.getThemeVariant(), false);
    };

    const command = new GenericFunctionCommand(commandFunc, [topicId], position);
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
    const commandFunc = (topic: Topic) => {
      topic.setFontStyle(topic.getFontStyle() === 'italic' ? 'normal' : 'italic');
    };
    const command = new GenericFunctionCommand(commandFunc, topicsIds, undefined);
    this.execute(command, { type: 'changeFontStyleToTopic', content: topicsIds });
  }

  changeTextToTopic(topicsIds: number[], text: string): void {
    $assert(topicsIds, 'topicsIds can not be null');

    const commandFunc = (topic: Topic, value: string | undefined) => {
      topic.setText(value);
    };
    commandFunc.commandType = 'changeTextToTopic';

    const command = new GenericFunctionCommand(commandFunc, topicsIds, text);
    this.execute(command, { type: 'changeTextToTopic', content: topicsIds });
  }

  changeFontFamilyToTopic(topicIds: number[], fontFamily: string | undefined) {
    $assert(topicIds, 'topicIds can not be null');

    const commandFunc = (topic: Topic, commandFontFamily: string | undefined) => {
      topic.setFontFamily(commandFontFamily);

      topic.redraw(topic.getThemeVariant(), false);
    };

    const command = new GenericFunctionCommand(commandFunc, topicIds, fontFamily);
    this.execute(command, { type: 'changeFontFamilyToTopic', content: topicIds });
  }

  changeFontColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (topic: Topic, commandColor: string | undefined) => {
      topic.setFontColor(commandColor);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('fontColorCommandId');
    this.execute(command, { type: 'changeFontColorToTopic', content: topicsIds });
  }

  changeBackgroundColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (topic: Topic, value: string | undefined) => {
      topic.setBackgroundColor(value);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('backColor');
    this.execute(command, { type: 'changeBackgroundColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderColorToTopic(topicsIds: number[], color: string | undefined): void {
    const commandFunc = (topic: Topic, commandColor: string | undefined) => {
      topic.setBorderColor(commandColor);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('borderColorCommandId');
    this.execute(command, { type: 'changeBorderColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderStyleToTopic(topicsIds: number[], style: string | undefined): void {
    const commandFunc = (topic: Topic, commandStyle: string | undefined) => {
      topic.setBorderStyle(commandStyle);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, style);
    command.setDiscardDuplicated('borderStyleCommandId');
    this.execute(command, { type: 'changeBorderStyleToTopic', content: topicsIds });
  }

  /** */
  changeFontSizeToTopic(topicsIds: number[], size: number) {
    $assert(topicsIds, 'topicIds can not be null');
    $assert(size, 'size can not be null');

    const commandFunc = (topic: Topic, commandSize: number | undefined) => {
      topic.setFontSize(commandSize);

      topic.redraw(topic.getThemeVariant(), false);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, size);
    this.execute(command, { type: 'changeFontSizeToTopic', content: topicsIds });
  }

  changeImageEmojiCharToTopic(topicsIds: number[], imageEmojiChar: string | undefined) {
    const commandFunc = (topic: Topic, commandImageEmojiChar: string | undefined) => {
      topic.setImageEmojiChar(commandImageEmojiChar);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageEmojiChar);
    this.execute(command, { type: 'changeImageEmojiCharToTopic', content: topicsIds });
  }

  changeImageGalleryIconNameToTopic(topicsIds: number[], imageGalleryIconName: string | undefined) {
    const commandFunc = (topic: Topic, commandImageGalleryIconName: string | undefined) => {
      topic.setImageGalleryIconName(commandImageGalleryIconName);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageGalleryIconName);
    this.execute(command, { type: 'changeImageGalleryIconNameToTopic', content: topicsIds });
  }

  changeShapeTypeToTopic(topicsIds: number[], shapeType: TopicShapeType | undefined) {
    const commandFunc = (topic: Topic, commandShapeType: TopicShapeType | undefined) => {
      topic.setShapeType(commandShapeType);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, shapeType);
    this.execute(command, { type: 'changeShapeTypeToTopic', content: topicsIds });
  }

  changeConnectionStyleToTopic(topicsIds: number[], lineType: LineType | undefined) {
    const commandFunc = (topic: Topic, type: LineType | undefined) => {
      topic.setConnectionStyle(type);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, lineType);
    this.execute(command, { type: 'changeConnectionStyleToTopic', content: topicsIds });
  }

  changeConnectionColorToTopic(topicsIds: number[], value: string | undefined) {
    const commandFunc = (topic: Topic, color: string | undefined) => {
      topic.setConnectionColor(color);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, value);
    this.execute(command, { type: 'changeConnectionColorToTopic', content: topicsIds });
  }

  changeRelationshipColor(relationships: Relationship[], value: string | undefined) {
    const commandFunc = (relationship: Relationship, color: string | undefined) => {
      relationship.getModel().setStrokeColor(color);
      if (color) {
        relationship.setStroke(color, 'solid', 1);
      } else {
        // Use default color when color is undefined
        const defaultColor = Relationship.getStrokeColor();
        relationship.setStroke(defaultColor, 'solid', 1);
      }
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipColor', relationships: true });
  }

  changeRelationshipStrokeStyle(relationships: Relationship[], strokeStyle: StrokeStyle) {
    const commandFunc = (relationship: Relationship, style: StrokeStyle) => {
      relationship.getModel().setStrokeStyle(style);
      relationship.redraw();
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, strokeStyle);
    this.execute(command, { type: 'changeRelationshipStrokeStyle', relationships: true });
  }

  changeRelationshipEndArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: Relationship, endArrow: boolean) => {
      relationship.getModel().setEndArrow(endArrow);
      relationship.setShowEndArrow(endArrow);
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipEndArrow', relationships: true });
  }

  changeRelationshipStartArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: Relationship, startArrow: boolean) => {
      relationship.getModel().setStartArrow(startArrow);
      relationship.setShowStartArrow(startArrow);
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { type: 'changeRelationshipStartArrow', relationships: true });
  }

  changeFontWeightToTopic(topicsIds: number[]) {
    $assert(topicsIds, 'topicsIds can not be null');

    // Toggles from what the topic shows, between normal and bold.
    const commandFunc = (topic: Topic) => {
      topic.setFontWeight(topic.getFontWeight() === 'bold' ? 'normal' : 'bold');
      topic.redraw(topic.getThemeVariant(), false);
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

    const commandFunc = (topic: Topic, isShrink: boolean) => {
      topic.setChildrenShrunken(isShrink);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, collapse);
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
    const commandFunc = (topic: Topic, value: TaskChange | undefined) => {
      const current = topic.getTask();
      const task = value && {
        progress: value.progress ?? current?.progress ?? NOT_STARTED,
        priority: 'priority' in value ? value.priority : current?.priority,
        dueDate: 'dueDate' in value ? value.dueDate : current?.dueDate,
      };
      // Clearing the last thing a topic with task subtopics was given leaves nothing of its own.
      const isEmpty =
        task?.progress === NOT_STARTED &&
        task.priority === undefined &&
        task.dueDate === undefined &&
        value?.progress === undefined &&
        topic.isTaskProgressDerived();
      topic.setTask(isEmpty ? undefined : task);
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, change);
    this.execute(command, { type: 'changeTaskToTopic', content: topicsIds });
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
