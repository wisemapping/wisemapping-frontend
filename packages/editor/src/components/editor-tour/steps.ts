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
import type { IntlShape } from 'react-intl';
import type { Designer } from '@wisemapping/mindplot';
import type { TourLabels, TourStep } from '../guided-tour';

const byTestId = (testId: string) => (): Element | undefined =>
  document.querySelector(`[data-testid="${testId}"]`) ?? undefined;

/** The central topic's shape on the canvas (inside the mindplot component's shadow root). */
const centralTopicOf = (designer: Designer) => (): Element | undefined =>
  designer.getModel().getCentralTopic().get2DElement().getNode();

/** The labels of the tour's buttons, in the user's language. */
export const buildEditorTourLabels = (intl: IntlShape): TourLabels => ({
  next: intl.formatMessage({ id: 'editor-tour.next', defaultMessage: 'Next' }),
  previous: intl.formatMessage({ id: 'editor-tour.previous', defaultMessage: 'Back' }),
  done: intl.formatMessage({ id: 'editor-tour.done', defaultMessage: 'Done' }),
  close: intl.formatMessage({ id: 'editor-tour.close', defaultMessage: 'Close the tour' }),
  progress: intl.formatMessage(
    { id: 'editor-tour.progress', defaultMessage: '{current} of {total}' },
    { current: '{{current}}', total: '{{total}}' },
  ),
});

/**
 * The editor's tour: the most important actions to build a map, in the order a new user needs
 * them. The words do not depend on the layout (no "children go to the right"), and a step whose
 * control this mode hides (Share for an editor, say) is left out when the tour starts.
 */
export const buildEditorTourSteps = (designer: Designer, intl: IntlShape): TourStep[] => [
  {
    element: centralTopicOf(designer),
    side: 'bottom',
    title: intl.formatMessage({
      id: 'editor-tour.central-topic.title',
      defaultMessage: 'Your central idea',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.central-topic.description',
      defaultMessage:
        'Every map grows from this topic. Select it and start typing to rename it, or double-click to edit its text.',
    }),
  },
  {
    element: centralTopicOf(designer),
    side: 'bottom',
    title: intl.formatMessage({
      id: 'editor-tour.add-topics.title',
      defaultMessage: 'Add your ideas',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.add-topics.description',
      defaultMessage:
        'With a topic selected, press Tab to add a child topic and Enter to add a sibling. Use the arrow keys to move between topics, and drag a topic to move it.',
    }),
  },
  {
    element: byTestId('editor-toolbar'),
    side: 'left',
    title: intl.formatMessage({
      id: 'editor-tour.formatting.title',
      defaultMessage: 'Style and enrich topics',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.formatting.description',
      defaultMessage:
        'Change the colour, shape and font of the selected topics, and add icons, images, notes, links and relationships.',
    }),
  },
  {
    element: byTestId('app-bar-layout-button'),
    side: 'bottom',
    title: intl.formatMessage({
      id: 'editor-tour.layout.title',
      defaultMessage: 'Choose a layout',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.layout.description',
      defaultMessage:
        'Show your map as a mind map, a tree, a list, a timeline or a fishbone. You can switch at any time, and your topics stay as they are.',
    }),
  },
  {
    element: byTestId('visualization-toolbar'),
    title: intl.formatMessage({
      id: 'editor-tour.visualization.title',
      defaultMessage: 'Find your way around',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.visualization.description',
      defaultMessage:
        'Zoom, find a topic, expand or collapse branches, and present your map as slides. The keyboard button lists every shortcut.',
    }),
  },
  {
    element: byTestId('app-bar-export-button'),
    side: 'bottom',
    title: intl.formatMessage({
      id: 'editor-tour.export.title',
      defaultMessage: 'Export your map',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.export.description',
      defaultMessage:
        'Download your map as an image or a PDF, as a text or Markdown document, or in a format other mind-mapping tools open.',
    }),
  },
  {
    element: byTestId('app-bar-share-button'),
    side: 'bottom',
    align: 'end',
    title: intl.formatMessage({
      id: 'editor-tour.share.title',
      defaultMessage: 'Share your map',
    }),
    description: intl.formatMessage({
      id: 'editor-tour.share.description',
      defaultMessage:
        'Invite people to view or edit your map, or let anyone with the link view it. Next to it, you can also print it.',
    }),
  },
];
