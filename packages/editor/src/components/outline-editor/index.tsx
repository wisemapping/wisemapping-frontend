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

import {
  ReactElement,
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useIntl } from 'react-intl';
import { DesignerKeyboard } from '@wisemapping/mindplot';
import type { Designer, Topic } from '@wisemapping/mindplot';
import type Model from '../../classes/model/editor';
import { trackEditorInteraction } from '../../utils/analytics';
import { WorkContext } from '../collaboration/useTopicWork';
import { buildOutlineRows, keepSameRows, OutlineRow } from './outline-rows';
import { parseOutline } from './parse-outline';
import OutlineHelp from './help';
import NotePopover from './note-popover';
import OutlineRowView, { OutlineActions } from './row';
import { OutlineColumn, OutlinePage } from './styled';

/** Where to put the caret: an offset in the text, or its end. */
type Caret = number | 'end';

/**
 * The rows of the outline, drawn again whenever the map changes: every command, undo and redo,
 * a map loaded, and the finished topics hidden or shown.
 */
const useOutlineRows = (
  designer: Designer,
  collapsedOverride: ReadonlyMap<number, boolean>,
): OutlineRow[] => {
  const store = useMemo(() => {
    let rows = buildOutlineRows(designer, collapsedOverride);
    return {
      subscribe: (onChange: () => void) => {
        const changed = () => {
          rows = keepSameRows(rows, buildOutlineRows(designer, collapsedOverride));
          onChange();
        };
        designer.addEvent('modelUpdate', changed);
        designer.addEvent('loadSuccess', changed);
        designer.addEvent('completedHidden', changed);
        return () => {
          designer.removeEvent('modelUpdate', changed);
          designer.removeEvent('loadSuccess', changed);
          designer.removeEvent('completedHidden', changed);
        };
      },
      getSnapshot: () => rows,
    };
  }, [designer, collapsedOverride]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
};

type OutlineEditorProps = {
  model: Model;
  /** Opens with a guide on how to use it, above the rows (the try page). */
  showHelp?: boolean;
};

/**
 * The map as a bulleted outline, in place of the canvas: the central topic is the heading, and
 * each topic a row below its parent. Every change goes through the map's commands, so the map,
 * its undo history and its autosave follow, and the map's own keys are paused meanwhile.
 * Leaving the outline shows the map centred on the topic the outline was on.
 */
const OutlineEditor = ({ model, showHelp = false }: OutlineEditorProps): ReactElement => {
  const intl = useIntl();
  const [helpOpen, setHelpOpen] = useState(showHelp);
  const designer = model.getDesigner();
  const readOnly = designer.isReadOnly();
  const keeper = use(WorkContext);
  // A read-only map can not be changed: the outline opens and closes its branches for itself.
  const [collapsedOverride, setCollapsedOverride] = useState<ReadonlyMap<number, boolean>>(
    () => new Map(),
  );
  const rows = useOutlineRows(designer, collapsedOverride);

  const fieldsRef = useRef(new Map<number, HTMLTextAreaElement>());
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const lastFocusedRef = useRef<number | undefined>(undefined);
  const noteButtonsRef = useRef(new Map<number, HTMLElement>());
  const [openNote, setOpenNote] = useState<{ topic: Topic; anchor: HTMLElement }>();
  // The row to focus once the rows the last command changed are drawn.
  const pendingFocusRef = useRef<{ id: number; caret: Caret } | undefined>(undefined);

  const focusField = (id: number, caret: Caret): boolean => {
    const field = fieldsRef.current.get(id);
    if (!field) {
      return false;
    }
    field.focus();
    const offset = caret === 'end' ? field.value.length : Math.min(caret, field.value.length);
    field.setSelectionRange(offset, offset);
    return true;
  };

  useLayoutEffect(() => {
    const pending = pendingFocusRef.current;
    if (pending && focusField(pending.id, pending.caret)) {
      pendingFocusRef.current = undefined;
    }
  }, [rows]);

  // The map's keys would act on the map behind the outline.
  useEffect(() => {
    DesignerKeyboard.pause();
    return () => DesignerKeyboard.resume();
  }, []);

  // Start on the topic selected on the map (or the central topic); come back to the map on the
  // topic the outline was on.
  useEffect(() => {
    const selected = designer.getModel().selectedTopic();
    const start = rowsRef.current.find((row) => row.id === selected?.getId()) ?? rowsRef.current[0];
    if (start) {
      focusField(start.id, 'end');
    }
    return () => {
      const topic =
        lastFocusedRef.current !== undefined
          ? designer.getModel().findTopicById(lastFocusedRef.current)
          : undefined;
      if (topic) {
        designer.revealNode(topic, true);
      }
    };
  }, [designer]);

  const actions: OutlineActions = useMemo(() => {
    const topicOf = (id: number) => designer.getModel().findTopicById(id);
    const focusAfterChange = (id: number, caret: Caret) => {
      pendingFocusRef.current = { id, caret };
    };
    return {
      rename: (id, text) => {
        const topic = topicOf(id);
        if (topic) {
          designer.renameTopic(topic, text);
        }
      },
      addSibling: (id, before) => {
        const topic = topicOf(id);
        if (!topic) {
          return;
        }
        const added = designer.addSiblingTopic(topic, { before });
        if (added !== undefined) {
          trackEditorInteraction('outline_add_topic');
          // Enter at the start of a text moves it down: the caret stays at its start.
          focusAfterChange(before ? id : added, before ? 0 : 'end');
        }
      },
      move: (id, move, caret) => {
        const topic = topicOf(id);
        if (topic && designer.moveTopicInTree(topic, move)) {
          trackEditorInteraction(`outline_${move}`);
          focusAfterChange(id, caret);
        }
      },
      setCollapsed: (id, collapsed) => {
        const topic = topicOf(id);
        if (!topic || topic.getChildren().length === 0 || topic.isCentralTopic()) {
          return;
        }
        if (designer.isReadOnly()) {
          setCollapsedOverride((current) => new Map(current).set(id, collapsed));
        } else {
          designer.setBranchCollapsed(topic, collapsed);
        }
        focusAfterChange(id, 'end');
      },
      removeEmpty: (id) => {
        const topic = topicOf(id);
        const index = rowsRef.current.findIndex((row) => row.id === id);
        const previous = rowsRef.current[index - 1];
        if (topic && designer.deleteTopics([topic]) && previous) {
          focusAfterChange(previous.id, 'end');
        }
      },
      focusNext: (id, direction) => {
        const index = rowsRef.current.findIndex((row) => row.id === id);
        const next = rowsRef.current[index + direction];
        if (next) {
          focusField(next.id, direction === 1 ? 0 : 'end');
        }
      },
      undo: (id, redo) => {
        if (redo) {
          designer.redo();
        } else {
          designer.undo();
        }
        focusAfterChange(id, 'end');
      },
      paste: (id, text) => {
        const topic = topicOf(id);
        const branches = parseOutline(text);
        if (!topic || branches.length === 0) {
          return false;
        }
        const added = designer.addBranchesAfter(topic, branches);
        trackEditorInteraction('outline_paste');
        // Pasted on a new, empty topic: the pasted ones take its place.
        const pastedOn = rowsRef.current.find((row) => row.id === id);
        if (
          !topic.getModel().getText() &&
          topic.getChildren().length === 0 &&
          topic.getParent() &&
          !pastedOn?.hasFeatures
        ) {
          designer.deleteTopics([topic]);
        }
        const last = added[added.length - 1];
        if (last !== undefined) {
          focusAfterChange(last, 'end');
        }
        return true;
      },
      typing: (commit) => model.addPendingEdit(commit),
      isTaken: (id) => keeper?.isTaken(id) ?? false,
      write: (id, ends) => {
        const progress = keeper?.begin({ kind: 'text', topics: [id] }, ends);
        return () => progress?.end();
      },
      focused: (id) => {
        lastFocusedRef.current = id;
        // The topic typed is the one selected on the map: the toolbar's tools act on it.
        const topic = topicOf(id);
        const selected = designer.getModel().filterSelectedTopics();
        if (topic && !(selected.length === 1 && selected[0] === topic)) {
          designer.goToNode(topic);
        }
      },
      openNote: (id) => {
        const topic = topicOf(id);
        const anchor = noteButtonsRef.current.get(id);
        if (topic && anchor) {
          // From its text, which gets the focus back when the note closes.
          focusField(id, 'end');
          trackEditorInteraction('outline_note');
          setOpenNote({ topic, anchor });
        }
      },
      registerNoteButton: (id, button) => {
        if (button) {
          noteButtonsRef.current.set(id, button);
        } else {
          noteButtonsRef.current.delete(id);
        }
      },
      register: (id, field) => {
        if (field) {
          fieldsRef.current.set(id, field);
        } else {
          fieldsRef.current.delete(id);
        }
      },
    };
  }, [designer, model, keeper]);

  return (
    <OutlinePage data-testid="outline-editor">
      {helpOpen && (
        <OutlineColumn>
          <OutlineHelp
            onClose={() => {
              setHelpOpen(false);
              const id = lastFocusedRef.current;
              if (id !== undefined) {
                focusField(id, 'end');
              }
            }}
          />
        </OutlineColumn>
      )}
      <OutlineColumn
        role="tree"
        aria-label={intl.formatMessage({
          id: 'outline-editor.label',
          defaultMessage: 'Outline of the map',
        })}
      >
        {rows.map((row) => (
          <OutlineRowView key={row.id} row={row} readOnly={readOnly} actions={actions} />
        ))}
      </OutlineColumn>
      {openNote && (
        <NotePopover
          topic={openNote.topic}
          anchor={openNote.anchor}
          readOnly={readOnly}
          onClose={() => setOpenNote(undefined)}
        />
      )}
    </OutlinePage>
  );
};

export default OutlineEditor;
