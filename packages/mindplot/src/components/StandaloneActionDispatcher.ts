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
import type { FontStyleType } from './FontStyleType';
import type { FontWeightType } from './FontWeightType';
import { describeChange, type ChangeScope } from './remote/RemoteAction';

// The value of a toggle command when it runs: toggle what the topic shows. Undo passes the
// model value to set back instead.
const TOGGLE = Symbol('toggle');

class StandaloneActionDispatcher extends ActionDispatcher implements ActionDispatcherCommands {
  private _actionRunner: DesignerActionRunner;

  private _actionsFollowed = false;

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
    this.execute(command, { name: 'addTopics', tree: models.map((model) => model.getId()) });
  }

  addRelationship(model: RelationshipModel) {
    const command = new AddRelationshipCommand(model);
    this.execute(command, { name: 'addRelationship', relationships: true });
  }

  /** */
  deleteEntities(topicsIds: number[], relIds: number[]) {
    const command = new DeleteCommand(topicsIds, relIds);
    this.execute(command, {
      name: 'deleteEntities',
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
    this.execute(command, { name: 'dragTopic', tree: [topicId] });
  }

  /** */
  moveTopic(topicId: number, position: PositionType): void {
    $assert(typeof topicId === 'number', 'topicsId can not be null');
    $assert(position, 'position can not be null');

    const commandFunc = (topic: Topic, pos: PositionType) => {
      const result = topic.getPosition();
      topic.getLayoutEventBus().fireEvent('topicMoved', {
        node: topic.getModel(),
        position: pos,
      });

      // Ensure relationships are redrawn when topic moves
      topic.redraw(topic.getThemeVariant(), false);

      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, [topicId], position);
    this.execute(command, { name: 'moveTopic', tree: [topicId] });
  }

  /** */
  moveControlPoint(model: RelationshipModel, ctrlPoint: PositionType, index: PivotType): void {
    const command = new MoveControlPointCommand(model, ctrlPoint, index);
    this.execute(command, { name: 'moveControlPoint', relationships: true });
  }

  /** */
  changeFontStyleToTopic(topicsIds: number[]) {
    // Toggles from what the topic shows; undo sets back the model value, so a style the theme
    // decided is not pinned on the topic.
    const commandFunc = (topic: Topic, value: FontStyleType | undefined | typeof TOGGLE) => {
      const result = topic.getModel().getFontStyle();
      const style = topic.getFontStyle() === 'italic' ? 'normal' : 'italic';
      topic.setFontStyle(value === TOGGLE ? style : value);
      return result;
    };
    const command = new GenericFunctionCommand<FontStyleType | undefined | typeof TOGGLE>(
      commandFunc,
      topicsIds,
      TOGGLE,
    );
    this.execute(command, { name: 'changeFontStyleToTopic', content: topicsIds });
  }

  changeTextToTopic(topicsIds: number[], text: string): void {
    $assert(topicsIds, 'topicsIds can not be null');

    const commandFunc = (topic: Topic, value: string | undefined) => {
      // Keep the model value (undefined when empty): getText() returns the theme placeholder.
      const result = topic.getModel().getText();
      topic.setText(value);
      return result;
    };
    commandFunc.commandType = 'changeTextToTopic';

    const command = new GenericFunctionCommand(commandFunc, topicsIds, text);
    this.execute(command, { name: 'changeTextToTopic', content: topicsIds });
  }

  changeFontFamilyToTopic(topicIds: number[], fontFamily: string | undefined) {
    $assert(topicIds, 'topicIds can not be null');

    const commandFunc = (topic: Topic, commandFontFamily: string | undefined) => {
      // Keep the model value (undefined when the theme decides) so undo does not pin the theme one.
      const result = topic.getModel().getFontFamily();
      topic.setFontFamily(commandFontFamily);

      topic.redraw(topic.getThemeVariant(), false);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicIds, fontFamily);
    this.execute(command, { name: 'changeFontFamilyToTopic', content: topicIds });
  }

  changeFontColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (topic: Topic, commandColor: string | undefined) => {
      // Keep the model value (undefined when the theme decides) so undo does not pin the theme color.
      const result = topic.getModel().getFontColor();
      topic.setFontColor(commandColor);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('fontColorCommandId');
    this.execute(command, { name: 'changeFontColorToTopic', content: topicsIds });
  }

  changeBackgroundColorToTopic(topicsIds: number[], color: string | undefined) {
    const commandFunc = (topic: Topic, value: string | undefined) => {
      const result = topic.getModel().getBackgroundColor();
      topic.setBackgroundColor(value);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('backColor');
    this.execute(command, { name: 'changeBackgroundColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderColorToTopic(topicsIds: number[], color: string | undefined): void {
    const commandFunc = (topic: Topic, commandColor: string | undefined) => {
      const result = topic.getModel().getBorderColor();
      topic.setBorderColor(commandColor);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, color);
    command.setDiscardDuplicated('borderColorCommandId');
    this.execute(command, { name: 'changeBorderColorToTopic', content: topicsIds });
  }

  /** */
  changeBorderStyleToTopic(topicsIds: number[], style: string | undefined): void {
    const commandFunc = (topic: Topic, commandStyle: string | undefined) => {
      const result = topic.getBorderStyle();
      topic.setBorderStyle(commandStyle);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, style);
    command.setDiscardDuplicated('borderStyleCommandId');
    this.execute(command, { name: 'changeBorderStyleToTopic', content: topicsIds });
  }

  /** */
  changeFontSizeToTopic(topicsIds: number[], size: number) {
    $assert(topicsIds, 'topicIds can not be null');
    $assert(size, 'size can not be null');

    const commandFunc = (topic: Topic, commandSize: number | undefined) => {
      const result = topic.getModel().getFontSize();
      topic.setFontSize(commandSize);

      topic.redraw(topic.getThemeVariant(), false);
      return result;
    };

    const command = new GenericFunctionCommand<number | undefined>(commandFunc, topicsIds, size);
    this.execute(command, { name: 'changeFontSizeToTopic', content: topicsIds });
  }

  changeImageEmojiCharToTopic(topicsIds: number[], imageEmojiChar: string | undefined) {
    const commandFunc = (topic: Topic, commandImageEmojiChar: string | undefined) => {
      const result = topic.getImageEmojiChar();
      topic.setImageEmojiChar(commandImageEmojiChar);

      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageEmojiChar);
    this.execute(command, { name: 'changeImageEmojiCharToTopic', content: topicsIds });
  }

  changeImageGalleryIconNameToTopic(topicsIds: number[], imageGalleryIconName: string | undefined) {
    const commandFunc = (topic: Topic, commandImageGalleryIconName: string | undefined) => {
      const result = topic.getImageGalleryIconName();
      topic.setImageGalleryIconName(commandImageGalleryIconName);

      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, imageGalleryIconName);
    this.execute(command, { name: 'changeImageGalleryIconNameToTopic', content: topicsIds });
  }

  changeShapeTypeToTopic(topicsIds: number[], shapeType: TopicShapeType | undefined) {
    const commandFunc = (topic: Topic, commandShapeType: TopicShapeType | undefined) => {
      const result = topic.getModel().getShapeType();
      topic.setShapeType(commandShapeType);

      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, shapeType);
    this.execute(command, { name: 'changeShapeTypeToTopic', content: topicsIds });
  }

  changeConnectionStyleToTopic(topicsIds: number[], lineType: LineType | undefined) {
    const commandFunc = (topic: Topic, type: LineType | undefined) => {
      const result = topic.getModel().getConnectionStyle();
      topic.setConnectionStyle(type);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, lineType);
    this.execute(command, { name: 'changeConnectionStyleToTopic', content: topicsIds });
  }

  changeConnectionColorToTopic(topicsIds: number[], value: string | undefined) {
    const commandFunc = (topic: Topic, color: string | undefined) => {
      const result = topic.getModel().getConnectionColor();
      topic.setConnectionColor(color);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, value);
    this.execute(command, { name: 'changeConnectionColorToTopic', content: topicsIds });
  }

  changeRelationshipColor(relationships: Relationship[], value: string | undefined) {
    const commandFunc = (relationship: Relationship, color: string | undefined) => {
      const result: string | undefined = relationship.getModel().getStrokeColor();
      relationship.getModel().setStrokeColor(color);
      if (color) {
        relationship.setStroke(color, 'solid', 1);
      } else {
        // Use default color when color is undefined
        const defaultColor = Relationship.getStrokeColor();
        relationship.setStroke(defaultColor, 'solid', 1);
      }
      return result;
    };

    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { name: 'changeRelationshipColor', relationships: true });
  }

  changeRelationshipStrokeStyle(relationships: Relationship[], strokeStyle: StrokeStyle) {
    const commandFunc = (relationship: Relationship, style: StrokeStyle) => {
      const result: StrokeStyle = relationship.getModel().getStrokeStyle();
      relationship.getModel().setStrokeStyle(style);
      relationship.redraw();
      return result;
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, strokeStyle);
    this.execute(command, { name: 'changeRelationshipStrokeStyle', relationships: true });
  }

  changeRelationshipEndArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: Relationship, endArrow: boolean) => {
      const result: boolean = relationship.getModel().getEndArrow();
      relationship.getModel().setEndArrow(endArrow);
      relationship.setShowEndArrow(endArrow);
      return result;
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { name: 'changeRelationshipEndArrow', relationships: true });
  }

  changeRelationshipStartArrow(relationships: Relationship[], value: boolean) {
    const commandFunc = (relationship: Relationship, startArrow: boolean) => {
      const result: boolean = relationship.getModel().getStartArrow();
      relationship.getModel().setStartArrow(startArrow);
      relationship.setShowStartArrow(startArrow);
      return result;
    };
    const command = new GenericRelationshipFunctionCommand(commandFunc, relationships, value);
    this.execute(command, { name: 'changeRelationshipStartArrow', relationships: true });
  }

  changeFontWeightToTopic(topicsIds: number[]) {
    $assert(topicsIds, 'topicsIds can not be null');

    // Toggles from what the topic shows, between normal and bold; undo sets back the model value.
    const commandFunc = (topic: Topic, value: FontWeightType | undefined | typeof TOGGLE) => {
      const result = topic.getModel().getFontWeight();
      const weight = topic.getFontWeight() === 'bold' ? 'normal' : 'bold';
      topic.setFontWeight(value === TOGGLE ? weight : value);
      topic.redraw(topic.getThemeVariant(), false);
      return result;
    };

    const command = new GenericFunctionCommand<FontWeightType | undefined | typeof TOGGLE>(
      commandFunc,
      topicsIds,
      TOGGLE,
    );
    this.execute(command, { name: 'changeFontWeightToTopic', content: topicsIds });
  }

  changeTheme(themeType: ThemeType): void {
    const command = new ChangeThemeCommand(themeType);
    this.execute(command, { name: 'changeTheme' });
  }

  changeLayout(layoutType: LayoutType): void {
    const command = new ChangeLayoutCommand(layoutType);
    this.execute(command, { name: 'changeLayout', everyOrder: true });
  }

  /** */
  shrinkBranch(topicsIds: number[], collapse: boolean) {
    $assert(topicsIds, 'topicsIds can not be null');

    const commandFunc = (topic: Topic, isShrink: boolean) => {
      // Collapse/expand all also hits branches already in that state: undo must leave them as they were.
      const result = topic.getModel().areChildrenShrunken();
      topic.setChildrenShrunken(isShrink);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, collapse);
    this.execute(command, { name: 'shrinkBranch', collapsed: topicsIds });
  }

  addFeatureToTopic(topicId: number[], featureType: FeatureType, attributes: FeatureAttributes) {
    const command = new AddFeatureToTopicCommand(topicId, featureType, attributes);
    this.execute(
      command,
      featureType === 'note' ? undefined : { name: 'addFeatureToTopic', content: topicId },
    );
  }

  /** */
  changeFeatureToTopic(topicId: number, featureId: number, attributes: FeatureAttributes) {
    const command = new ChangeFeatureToTopicCommand(topicId, featureId, attributes);
    this.execute(
      command,
      this.isNote(topicId, featureId)
        ? undefined
        : { name: 'changeFeatureToTopic', content: [topicId] },
    );
  }

  /** */
  removeFeatureFromTopic(topicId: number, featureId: number) {
    const command = new RemoveFeatureFromTopicCommand(topicId, featureId);
    this.execute(
      command,
      this.isNote(topicId, featureId)
        ? undefined
        : { name: 'removeFeatureFromTopic', content: [topicId] },
    );
  }

  /** */
  changeTaskToTopic(topicsIds: number[], change: TaskChange | undefined) {
    // The task as it was undoes the change: a whole state, or undefined when there was none.
    const commandFunc = (topic: Topic, value: TaskChange | undefined): TaskChange | undefined => {
      const result = topic.getTask();
      const task = value && {
        progress: value.progress ?? result?.progress ?? NOT_STARTED,
        priority: 'priority' in value ? value.priority : result?.priority,
        dueDate: 'dueDate' in value ? value.dueDate : result?.dueDate,
      };
      // Clearing the last thing a topic with task subtopics was given leaves nothing of its own.
      const isEmpty =
        task?.progress === NOT_STARTED &&
        task.priority === undefined &&
        task.dueDate === undefined &&
        value?.progress === undefined &&
        topic.isTaskProgressDerived();
      topic.setTask(isEmpty ? undefined : task);
      return result;
    };

    const command = new GenericFunctionCommand(commandFunc, topicsIds, change);
    this.execute(command, { name: 'changeTaskToTopic', content: topicsIds });
  }

  changeCanvasStyle(style: CanvasStyleType | undefined): void {
    const command = new ChangeCanvasStyleCommand(style);
    this.execute(command, { name: 'changeCanvasStyle' });
  }

  /** The server checks the content of a note as it is saved: it is not told before. */
  private isNote(topicId: number, featureId: number): boolean {
    const topic = this.getCommandContext().findTopic(topicId);
    return topic.findFeatureById(featureId).getType() === 'note';
  }

  /** See Designer.setActionsFollowed. */
  setActionsFollowed(followed: boolean): void {
    this._actionsFollowed = followed;
  }

  /** @param scope what it changes. Without it, whoever follows the map waits for the save. */
  execute(command: Command, scope?: ChangeScope) {
    const describe =
      this._actionsFollowed && scope
        ? describeChange(this.getCommandContext().designer.getMindmap(), scope)
        : undefined;
    this._actionRunner.execute(command, describe);
  }
}

export default StandaloneActionDispatcher;
