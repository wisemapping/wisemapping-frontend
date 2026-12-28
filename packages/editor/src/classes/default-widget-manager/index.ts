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
import { WidgetBuilder, Topic } from '@wisemapping/mindplot';
import { linkContent, noteContent } from './react-component';
import { currentTopic, linkProperty, noteProperty } from '../model/node-properties';

export class DefaultWidgetBuilder extends WidgetBuilder {
  constructor() {
    super();
  }

  buildEditorForLink(topic: Topic): React.ReactElement {
    return linkContent(
      linkProperty(() => currentTopic(topic)),
      () => {
        this._listener('none');
      },
    );
  }

  buidEditorForNote(topic: Topic): React.ReactElement {
    return noteContent(
      noteProperty(() => currentTopic(topic)),
      () => {
        this._listener('none');
      },
    );
  }
}

export default DefaultWidgetBuilder;
