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
import Popover from '@mui/material/Popover';
import type { PopoverOrigin } from '@mui/material/Popover';
import Box from '@mui/material/Box';
import React, { use, useState, useCallback, useEffect } from 'react';
import Typography from '@mui/material/Typography';
import { FormattedMessage, defineMessage, useIntl } from 'react-intl';
import type { MessageDescriptor } from 'react-intl';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import { isTouchDevice, WidgetBuilder, WidgetEventType } from '@wisemapping/mindplot';
import { Topic } from '@wisemapping/mindplot';
import type { Designer } from '@wisemapping/mindplot';
import { DraftsContext } from '../../contexts/DraftsContext';
import BottomSheet from '../touch/bottom-sheet';
import { usePopoverFollowsSize } from '../../hooks/usePopoverFollowsSize';

type WidgetPopoverProps = {
  widgetManager: WidgetBuilder;
  /**
   * Notified when the popover closes. Previously this component read a bare
   * `designer` identifier, which resolved to the `globalThis.designer` that
   * Designer's constructor assigns -- an undeclared dependency TypeScript could
   * not see, and one rename away from a runtime ReferenceError.
   */
  designer?: Designer | undefined;
};

export const WidgetPopover = ({
  widgetManager,
  designer,
}: WidgetPopoverProps): React.ReactElement => {
  const [event, setEvent] = useState<WidgetEventType>('none');
  const [panelTitle, setPanelTitle] = useState<MessageDescriptor | undefined>(undefined);
  const [anchorElem, setAnchorElem] = useState<Element | undefined>(undefined);
  const [editorComponent, setEditorComponent] = useState<React.ReactElement | undefined>(undefined);
  const [anchorOrigin, setAnchorOrigin] = useState<PopoverOrigin>({
    vertical: 'bottom',
    horizontal: 'left',
  });
  const [transformOrigin, setTransformOrigin] = useState<PopoverOrigin>({
    vertical: 'top',
    horizontal: 'left',
  });

  const { actionRef, contentRef } = usePopoverFollowsSize();

  const intl = useIntl();
  const drafts = use(DraftsContext);
  // Only a click outside keeps what is typed.
  const closeEditor = (keeps: boolean) => {
    if (keeps) {
      drafts?.acceptDrafts();
    } else {
      drafts?.discardDrafts();
    }
    setEvent('none');
    setAnchorElem(undefined);
  };
  const handleWidgetEvent = useCallback(
    (newEvent: WidgetEventType, topic?: Topic) => {
      setEvent(newEvent);

      let title: MessageDescriptor | undefined = undefined;
      let component: React.ReactElement = <></>;

      switch (newEvent) {
        case 'note': {
          title = defineMessage({ id: 'editor-panel.note-panel-title', defaultMessage: 'Note' });
          component = widgetManager.buidEditorForNote(topic!);
          break;
        }
        case 'link':
          title = defineMessage({ id: 'editor-panel.link-panel-title', defaultMessage: 'Link' });
          component = widgetManager.buildEditorForLink(topic!);
          break;
        case 'none':
          designer?.fireEvent('featureEdit', { event: 'close' });
          break;
      }

      topic?.closeEditors();

      const anchorElement = topic?.getOuterShape().getNode();

      if (anchorElement) {
        const rect = anchorElement.getBoundingClientRect();
        const isBottomHalf = rect.top > window.innerHeight / 2;
        const isRightHalf = rect.left > window.innerWidth / 2;

        const nextAnchorOrigin: PopoverOrigin = {
          vertical: isBottomHalf ? 'top' : 'bottom',
          horizontal: isRightHalf ? 'right' : 'left',
        };

        const nextTransformOrigin: PopoverOrigin = {
          vertical: isBottomHalf ? 'bottom' : 'top',
          horizontal: isRightHalf ? 'right' : 'left',
        };

        setAnchorOrigin(nextAnchorOrigin);
        setTransformOrigin(nextTransformOrigin);
      }

      setPanelTitle(title);
      setEditorComponent(component);
      setAnchorElem(anchorElement);
    },
    [widgetManager, designer],
  );

  useEffect(() => {
    widgetManager.addHander(handleWidgetEvent);
    return () => {
      widgetManager.addHander(() => undefined);
    };
  }, [widgetManager, handleWidgetEvent]);

  const isOpen = event != 'none';
  if (isTouchDevice()) {
    // As the same panels from the bar, which keep or drop what is typed by themselves.
    return (
      <BottomSheet
        open={isOpen}
        onClose={() => {
          setEvent('none');
          setAnchorElem(undefined);
        }}
      >
        {isOpen && editorComponent}
      </BottomSheet>
    );
  }
  return (
    <>
      {isOpen && (
        <Popover
          id="popover"
          action={actionRef}
          open={isOpen}
          anchorEl={anchorElem}
          onClose={(_event, reason) => closeEditor(reason === 'backdropClick')}
          anchorOrigin={anchorOrigin}
          transformOrigin={transformOrigin}
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              px: 2,
              py: 1,
              borderBottom: '1px solid',
              borderColor: 'divider',
              backgroundColor: 'background.default',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                fontSize: '11px',
                fontWeight: 500,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                opacity: 0.7,
              }}
            >
              {panelTitle && <FormattedMessage {...panelTitle} />}
            </Typography>

            <IconButton
              onClick={() => closeEditor(false)}
              aria-label={intl.formatMessage({ id: 'common.close', defaultMessage: 'Close' })}
              size="small"
              sx={{
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: 'action.hover',
                },
              }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <div ref={contentRef}>{editorComponent}</div>
        </Popover>
      )}
    </>
  );
};
