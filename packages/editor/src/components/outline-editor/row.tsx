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

import React, { ReactElement, useEffect, useEffectEvent, useLayoutEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import Tooltip from '@mui/material/Tooltip';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import NoteAddOutlinedIcon from '@mui/icons-material/NoteAddOutlined';
import StickyNote2OutlinedIcon from '@mui/icons-material/StickyNote2Outlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import { isMacPlatform, longDueDate, shortDueDate } from '@wisemapping/mindplot';
import type { TopicMove } from '@wisemapping/mindplot';
import type { WorkEnds } from '../collaboration/WorkKeeper';
import KeyHints from './key-hints';
import type { OutlineRow } from './outline-rows';
import {
  RowBullet,
  RowBulletCollapsed,
  RowDecorations,
  RowMarkers,
  RowNoteButton,
  RowRoot,
  RowTaskLabel,
  RowText,
  RowToggle,
  RowToggleSpace,
} from './styled';

/** What a row asks the outline to do to its topic, by id. */
export type OutlineActions = {
  rename: (id: number, text: string) => void;
  addSibling: (id: number, before: boolean) => void;
  move: (id: number, move: TopicMove, caret: number) => void;
  setCollapsed: (id: number, collapsed: boolean) => void;
  removeEmpty: (id: number) => void;
  focusNext: (id: number, direction: 1 | -1) => void;
  undo: (id: number, redo: boolean) => void;
  paste: (id: number, text: string) => boolean;
  /** The row has text typed: `commit` puts it on the map before the map is saved. */
  typing: (commit: () => void) => () => void;
  /** Whether somebody else is writing in the topic: the user is told so. */
  isTaken: (id: number) => boolean;
  /** The user writes in the topic, and nobody else does until the function returned is called. */
  write: (id: number, ends: WorkEnds) => () => void;
  focused: (id: number) => void;
  /** Opens the topic's note, or a new one: beside the row's note button. */
  openNote: (id: number) => void;
  registerNoteButton: (id: number, button: HTMLElement | undefined) => void;
  register: (id: number, field: HTMLTextAreaElement | undefined) => void;
};

type OutlineRowViewProps = {
  row: OutlineRow;
  readOnly: boolean;
  actions: OutlineActions;
};

type Field = HTMLTextAreaElement | HTMLInputElement;

/** How long typing pauses before the text typed goes to the map (and so to its autosave). */
export const TYPING_PAUSE_MS = 1000;

/**
 * One topic of the outline: its text, edited in place, and the keys of an outliner (MindMeister's):
 * Enter adds a topic, Tab and Shift+Tab change its level, Ctrl/Cmd+↑/↓ move it, Backspace on an
 * empty topic removes it. The text typed goes to the map, one undo step each time, when typing
 * pauses, when the row is left, and when the page or the outline closes: it is then saved with the
 * map, as an edit on the map is.
 */
const OutlineRowView = ({ row, readOnly, actions }: OutlineRowViewProps): ReactElement => {
  const intl = useIntl();
  // The text being typed; undefined when the row shows the map's text.
  const [editing, setEditing] = useState<string | undefined>(undefined);
  const [focused, setFocused] = useState(false);
  const value = editing ?? row.text;

  const commit = () => {
    if (editing !== undefined && editing !== row.text) {
      actions.rename(row.id, editing);
    }
    setEditing(undefined);
  };

  const commitTyped = useEffectEvent(() => commit());
  useEffect(() => {
    if (editing === undefined) {
      return undefined;
    }
    const timer = window.setTimeout(() => commitTyped(), TYPING_PAUSE_MS);
    // A save before the pause (the page closing) commits it first.
    const stopTyping = actions.typing(() => commitTyped());
    return () => {
      window.clearTimeout(timer);
      stopTyping();
    };
  }, [editing, actions]);
  // While others edit the map, nobody else changes the text meanwhile.
  const writing = editing !== undefined;
  useEffect(
    () =>
      writing
        ? actions.write(row.id, {
            finish: () => commitTyped(),
            cancel: () => setEditing(undefined),
          })
        : undefined,
    [writing, actions, row.id],
  );
  // The outline closing (a layout effect: before the editor's own cleanup saves the map).
  useLayoutEffect(() => () => commitTyped(), []);

  // A read-only map has its notes to read, and none to add.
  const hasNoteButton = row.hasNote || !readOnly;

  const onKeyDown = (event: React.KeyboardEvent<Field>) => {
    const field = event.currentTarget;
    const { key, shiftKey, altKey } = event;
    const mod = isMacPlatform() ? event.metaKey : event.ctrlKey;
    const otherMod = isMacPlatform() ? event.ctrlKey : event.metaKey;
    const start = field.selectionStart ?? 0;
    const end = field.selectionEnd ?? 0;
    const lowerKey = key.toLowerCase();
    const handle = (action: () => void) => {
      event.preventDefault();
      action();
    };

    if (mod && !altKey && (lowerKey === 'z' || lowerKey === 'y')) {
      handle(() => {
        commit();
        actions.undo(row.id, lowerKey === 'y' || shiftKey);
      });
      return;
    }
    if (mod && !altKey && !shiftKey && lowerKey === 's') {
      // Everything is saved by itself: the key, pressed out of habit, only finishes the text.
      handle(commit);
      return;
    }
    if (mod && !altKey && !shiftKey && lowerKey === 'k' && hasNoteButton) {
      handle(() => {
        commit();
        actions.openNote(row.id);
      });
      return;
    }
    if (mod && shiftKey && !altKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
      handle(() => actions.setCollapsed(row.id, key === 'ArrowUp'));
      return;
    }
    const plain = !mod && !otherMod && !altKey;
    if (plain && !shiftKey && key === 'ArrowUp' && !value.slice(0, start).includes('\n')) {
      handle(() => actions.focusNext(row.id, -1));
      return;
    }
    if (plain && !shiftKey && key === 'ArrowDown' && !value.slice(end).includes('\n')) {
      handle(() => actions.focusNext(row.id, 1));
      return;
    }
    if (readOnly) {
      return;
    }

    if (plain && !shiftKey && key === 'Enter') {
      handle(() => {
        commit();
        actions.addSibling(row.id, start === 0 && end === 0 && value.length > 0);
      });
    } else if (plain && key === 'Tab') {
      handle(() => {
        commit();
        actions.move(row.id, shiftKey ? 'outdent' : 'indent', start);
      });
    } else if (
      (key === 'ArrowUp' || key === 'ArrowDown') &&
      ((mod && !shiftKey && !altKey) || (altKey && shiftKey && !mod))
    ) {
      handle(() => {
        commit();
        actions.move(row.id, key === 'ArrowUp' ? 'up' : 'down', start);
      });
    } else if (
      plain &&
      !shiftKey &&
      key === 'Backspace' &&
      value.length === 0 &&
      !row.hasFeatures &&
      !row.hasChildren &&
      !row.isRoot
    ) {
      handle(() => actions.removeEmpty(row.id));
    } else if (key === 'Escape' && editing !== undefined) {
      handle(() => setEditing(undefined));
    }
  };

  const onPaste = (event: React.ClipboardEvent<HTMLElement>) => {
    if (readOnly) {
      return;
    }
    const text = event.clipboardData.getData('text/plain');
    // One line is pasted as text; several lines become topics.
    if (/\r|\n/.test(text.trim())) {
      commit();
      if (actions.paste(row.id, text)) {
        event.preventDefault();
      }
    }
  };

  const toggleLabel = row.collapsed
    ? intl.formatMessage({ id: 'outline-editor.expand', defaultMessage: 'Expand' })
    : intl.formatMessage({ id: 'outline-editor.collapse', defaultMessage: 'Collapse' });
  const noteLabel = row.hasNote
    ? intl.formatMessage({ id: 'outline-editor.open-note', defaultMessage: 'Open the note' })
    : intl.formatMessage({ id: 'editor-panel.tooltip-add-note', defaultMessage: 'Add Note' });
  const heading = row.isRoot && row.level === 1;
  const Bullet = row.collapsed ? RowBulletCollapsed : RowBullet;

  return (
    <RowRoot
      level={row.level}
      role="treeitem"
      aria-level={row.level}
      aria-expanded={row.hasChildren && !heading ? !row.collapsed : undefined}
      aria-label={row.text}
      data-topic-id={row.id}
    >
      {/* As on the map: not on a topic that has children already. */}
      {focused && !readOnly && !row.isRoot && !row.hasChildren && (
        <KeyHints canOutdent={row.level > 2} />
      )}
      {row.hasChildren && !heading ? (
        <RowToggle
          size="small"
          tabIndex={-1}
          aria-label={toggleLabel}
          // Keep the focus, and the text being typed, in the row's text.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => actions.setCollapsed(row.id, !row.collapsed)}
        >
          {row.collapsed ? <ChevronRightIcon /> : <ExpandMoreIcon />}
        </RowToggle>
      ) : (
        !heading && <RowToggleSpace />
      )}
      {!heading && <Bullet />}
      {(row.task !== undefined ||
        row.iconUrls.length > 0 ||
        row.emojis.length > 0 ||
        row.imageEmoji !== undefined) && (
        <RowDecorations>
          {row.task && (
            <img src={row.task.iconUrl} alt={row.task.percentage} title={row.task.percentage} />
          )}
          {row.task?.priority !== undefined && (
            <RowTaskLabel
              title={intl.formatMessage(
                { id: 'task-editor.priority-value', defaultMessage: 'Priority {value}' },
                { value: row.task.priority },
              )}
            >
              {row.task.priority}
            </RowTaskLabel>
          )}
          {row.task?.dueDate !== undefined && (
            <RowTaskLabel
              overdue={row.task.overdue}
              title={
                row.task.overdue
                  ? intl.formatMessage(
                      { id: 'outline-editor.overdue', defaultMessage: 'Overdue: {date}' },
                      { date: longDueDate(row.task.dueDate, intl.locale) },
                    )
                  : intl.formatMessage(
                      { id: 'outline-editor.due', defaultMessage: 'Due: {date}' },
                      { date: longDueDate(row.task.dueDate, intl.locale) },
                    )
              }
            >
              {shortDueDate(row.task.dueDate, intl.locale)}
            </RowTaskLabel>
          )}
          {row.imageEmoji !== undefined && <span>{row.imageEmoji}</span>}
          {row.iconUrls.map((url) => (
            <img key={url} src={url} alt="" />
          ))}
          {row.emojis.map((emoji) => (
            <span key={emoji}>{emoji}</span>
          ))}
        </RowDecorations>
      )}
      <RowText
        heading={heading}
        bold={row.bold}
        italic={row.italic}
        done={row.task?.done ?? false}
        multiline
        fullWidth
        value={value}
        readOnly={readOnly}
        placeholder={intl.formatMessage({
          id: 'outline-editor.placeholder',
          defaultMessage: 'Type a topic',
        })}
        inputRef={(field: HTMLTextAreaElement | null) =>
          actions.register(row.id, field ?? undefined)
        }
        onChange={(event) => {
          // Not over somebody else who is writing in it.
          if (writing || !actions.isTaken(row.id)) {
            setEditing(event.target.value);
          }
        }}
        onFocus={() => {
          setFocused(true);
          actions.focused(row.id);
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        slotProps={{
          input: {
            'aria-label': intl.formatMessage({
              id: 'outline-editor.topic-text',
              defaultMessage: 'Topic text',
            }),
            spellCheck: true,
          },
        }}
      />
      {(row.linkUrl !== undefined || hasNoteButton || row.hasImage) && (
        <RowMarkers>
          {row.hasImage && (
            <ImageOutlinedIcon
              aria-label={intl.formatMessage({
                id: 'outline-editor.has-image',
                defaultMessage: 'Has an image',
              })}
            />
          )}
          {row.linkUrl !== undefined && (
            <Tooltip title={row.linkUrl}>
              {row.linksToMap ? (
                <HubOutlinedIcon
                  aria-label={intl.formatMessage({
                    id: 'outline-editor.has-map-link',
                    defaultMessage: 'Has a link to a mind map',
                  })}
                />
              ) : (
                <LinkOutlinedIcon
                  aria-label={intl.formatMessage({
                    id: 'outline-editor.has-link',
                    defaultMessage: 'Has a link',
                  })}
                />
              )}
            </Tooltip>
          )}
          {hasNoteButton && (
            <Tooltip title={noteLabel} disableInteractive>
              <RowNoteButton
                onDemand={!row.hasNote}
                aria-label={noteLabel}
                // In an editable row Tab changes the level: the note opens with Ctrl/Cmd+K.
                tabIndex={readOnly ? 0 : -1}
                ref={(button: HTMLButtonElement | null) =>
                  actions.registerNoteButton(row.id, button ?? undefined)
                }
                // Keep the focus, and the text being typed, in the row's text.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => actions.openNote(row.id)}
              >
                {row.hasNote ? <StickyNote2OutlinedIcon /> : <NoteAddOutlinedIcon />}
              </RowNoteButton>
            </Tooltip>
          )}
        </RowMarkers>
      )}
    </RowRoot>
  );
};

export default React.memo(OutlineRowView);
