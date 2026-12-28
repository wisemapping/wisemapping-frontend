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
import { ReactElement, use, useMemo } from 'react';
import Popover from '@mui/material/Popover';
import { HtmlSanitizer } from '@wisemapping/mindplot';
import type { Topic } from '@wisemapping/mindplot';
import { currentTopic, noteProperty } from '../../classes/model/node-properties';
import { DraftsContext } from '../../contexts/DraftsContext';
import RichTextNoteEditor from '../action-widget/pane/rich-text-note-editor';
import { NoteReader } from './styled';

type NotePopoverProps = {
  topic: Topic;
  /** The row's note button: the note opens beside it. */
  anchor: Element;
  readOnly: boolean;
  onClose: () => void;
};

/**
 * The note of a row's topic, opened beside the row: in the map's note editor, or only to read on
 * a map that can not be changed. Closing it gives the focus back to the row's text.
 */
const NotePopover = ({ topic, anchor, readOnly, onClose }: NotePopoverProps): ReactElement => {
  const noteModel = useMemo(() => noteProperty(() => currentTopic(topic)), [topic]);
  const drafts = use(DraftsContext);
  return (
    <Popover
      open
      anchorEl={anchor}
      onClose={(_event, reason) => {
        if (reason === 'backdropClick') {
          drafts?.acceptDrafts();
        } else {
          drafts?.discardDrafts();
        }
        onClose();
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
    >
      {readOnly ? (
        <NoteReader
          data-testid="outline-note"
          tabIndex={-1}
          ref={(element: HTMLDivElement | null) => {
            if (element) {
              // As the map shows it: sanitized, its links opening in a new tab.
              element.innerHTML = HtmlSanitizer.sanitizeForDisplay(noteModel.getValue() ?? '');
            }
          }}
        />
      ) : (
        <RichTextNoteEditor closeModal={onClose} noteModel={noteModel} />
      )}
    </Popover>
  );
};

export default NotePopover;
