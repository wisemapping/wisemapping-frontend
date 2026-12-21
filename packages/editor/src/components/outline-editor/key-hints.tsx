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
import { ReactElement, ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';
import { KeyCap } from '../action-widget/pane/keyboard-shortcut-help/key-cap';
import { RowKeyHints } from './styled';

const key = (label: ReactNode[]): ReactElement => <KeyCap>{label}</KeyCap>;

type KeyHintsProps = {
  /** The topic hangs off another than the central one, so Shift + Tab has a level to raise it to. */
  canOutdent: boolean;
};

/**
 * The keys an outline is written with, beside the row typed, as the map shows its own beside
 * the topic selected. Hidden from screen readers, which would read them on every row: the
 * keyboard help lists the same keys.
 */
const KeyHints = ({ canOutdent }: KeyHintsProps): ReactElement => (
  <RowKeyHints aria-hidden="true" data-testid="outline-key-hints">
    <span>
      <FormattedMessage
        id="outline-editor.hint-enter"
        defaultMessage="<key>Enter</key> to create topics"
        values={{ key }}
      />
    </span>
    <span>
      <FormattedMessage
        id="outline-editor.hint-tab"
        defaultMessage="<key>Tab</key> to indent topics"
        values={{ key }}
      />
    </span>
    {canOutdent && (
      <span>
        <FormattedMessage
          id="outline-editor.hint-outdent"
          defaultMessage="<key>Shift</key> + <key>Tab</key> to outdent topics"
          values={{ key }}
        />
      </span>
    )}
  </RowKeyHints>
);

export default KeyHints;
