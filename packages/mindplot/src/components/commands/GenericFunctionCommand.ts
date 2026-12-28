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
import Command from '../Command';
import type CommandContext from '../CommandContext';
import type Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import type Topic from '../Topic';

/** @param shown the topic on the canvas, only to read what it shows. */
type TopicChange<T> = (node: NodeModel, value: T, shown: Topic) => void;

/** The same change of the content of several topics. */
class GenericFunctionCommand<T> extends Command {
  private _value: T;

  private _topicsIds: number[];

  private _commandFunc: TopicChange<T>;

  constructor(commandFunc: TopicChange<T>, topicsIds: number[], value: T) {
    super();
    this._value = value;
    this._topicsIds = topicsIds;
    this._commandFunc = commandFunc;
  }

  change(mindmap: Mindmap, canvas: CommandContext): void {
    canvas
      .findTopics(this._topicsIds)
      .forEach((topic) =>
        this._commandFunc(mindmap.getNodeById(topic.getId()), this._value, topic),
      );
  }

  override mergeWith(previous: Command): boolean {
    return (
      previous instanceof GenericFunctionCommand &&
      previous._topicsIds.length === this._topicsIds.length &&
      this._topicsIds.every((id) => previous._topicsIds.includes(id))
    );
  }
}

export default GenericFunctionCommand;
