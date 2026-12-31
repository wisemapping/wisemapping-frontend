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

import dayjs from 'dayjs';
import { defineMessages, type IntlShape } from 'react-intl';

const messages = defineMessages({
  center: { id: 'welcome-map.center', defaultMessage: 'Welcome to WiseMapping' },
  start: { id: 'welcome-map.start', defaultMessage: 'Start here' },
  open: { id: 'welcome-map.open', defaultMessage: 'Open your first map' },
  edit: { id: 'welcome-map.edit', defaultMessage: 'Double-click a topic to edit it' },
  sibling: { id: 'welcome-map.sibling', defaultMessage: 'Press Enter to add a topic beside it' },
  child: { id: 'welcome-map.child', defaultMessage: 'Press Tab to add a topic under it' },
  drag: { id: 'welcome-map.drag', defaultMessage: 'Drag a topic to move it' },
  style: { id: 'welcome-map.style', defaultMessage: 'Make it yours' },
  colors: { id: 'welcome-map.colors', defaultMessage: 'Themes, colors and shapes' },
  background: { id: 'welcome-map.background', defaultMessage: 'Change the background of the map' },
  icons: { id: 'welcome-map.icons', defaultMessage: 'Icons and emojis' },
  note: { id: 'welcome-map.note', defaultMessage: 'Add notes' },
  noteText: {
    id: 'welcome-map.note-text',
    defaultMessage: 'Keep the details in a note, so the map stays easy to read. A note can have:',
  },
  noteFormat: { id: 'welcome-map.note-format', defaultMessage: 'Bold, italic and lists' },
  noteLinks: { id: 'welcome-map.note-links', defaultMessage: 'Links to web pages' },
  link: { id: 'welcome-map.link', defaultMessage: 'Link web pages and other maps' },
  image: { id: 'welcome-map.image', defaultMessage: 'Add images to topics' },
  boundary: { id: 'welcome-map.boundary', defaultMessage: 'Put a boundary around a branch' },
  sticky: { id: 'welcome-map.sticky', defaultMessage: 'Sticky notes' },
  stickyText: { id: 'welcome-map.sticky-text', defaultMessage: 'Put them anywhere on the map' },
  plan: { id: 'welcome-map.plan', defaultMessage: 'Plan your work' },
  tasks: { id: 'welcome-map.tasks', defaultMessage: 'Turn topics into tasks' },
  priority: { id: 'welcome-map.priority', defaultMessage: 'Set a priority and a due date' },
  progress: { id: 'welcome-map.progress', defaultMessage: 'See the progress of a whole branch' },
  view: { id: 'welcome-map.view', defaultMessage: 'See it your way' },
  present: { id: 'welcome-map.present', defaultMessage: 'Present it in full screen' },
  outline: { id: 'welcome-map.outline', defaultMessage: 'Edit it as an outline (Ctrl/⌘ + O)' },
  layout: { id: 'welcome-map.layout', defaultMessage: 'Map, tree or list layout' },
  find: { id: 'welcome-map.find', defaultMessage: 'Find any topic (Ctrl/⌘ + F)' },
  share: { id: 'welcome-map.share', defaultMessage: 'Work together' },
  invite: { id: 'welcome-map.invite', defaultMessage: 'Invite people to edit with you, live' },
  anyone: { id: 'welcome-map.anyone', defaultMessage: 'Let anyone with the link view it' },
  embed: { id: 'welcome-map.embed', defaultMessage: 'Embed it in your website' },
  files: { id: 'welcome-map.files', defaultMessage: 'Bring it in, take it out' },
  import: {
    id: 'welcome-map.import',
    defaultMessage: 'Import from XMind, FreeMind or MindManager',
  },
  export: { id: 'welcome-map.export', defaultMessage: 'Export to PDF, image or Markdown' },
  history: { id: 'welcome-map.history', defaultMessage: 'Go back to an earlier version' },
});

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The map of the try page, in the language of the visitor. A new account starts with the same one:
 * when this changes, change `samples/tutorial.vm` of the API too.
 */
export const buildWelcomeMap = (intl: IntlShape): string => {
  // In a week, so that it is not overdue.
  const dueDate = dayjs().add(7, 'day').format('YYYY-MM-DD');
  const text = (message: keyof typeof messages): string =>
    escapeXml(intl.formatMessage(messages[message]));

  return `<map name="welcome" version="tango" theme="prism" backgroundPattern="dots" backgroundGridColor="#9e9e9e">
    <topic central="true" text="${text('center')}" id="1">
        <eicon id="👋"/>
        <topic position="220,-120" order="0" text="${text('start')}" id="2">
            <eicon id="🚀"/>
            <topic position="400,-160" order="0" text="${text('open')}" id="3">
                <task progress="100"/>
            </topic>
            <topic position="400,-135" order="1" text="${text('edit')}" id="4">
                <task progress="0"/>
            </topic>
            <topic position="400,-110" order="2" text="${text('sibling')}" id="5">
                <task progress="0"/>
            </topic>
            <topic position="400,-85" order="3" text="${text('child')}" id="6">
                <task progress="0"/>
            </topic>
            <topic position="400,-60" order="4" text="${text('drag')}" id="7">
                <task progress="0"/>
            </topic>
        </topic>
        <topic position="-220,-120" order="1" text="${text('view')}" id="8">
            <eicon id="👀"/>
            <topic position="-400,-160" order="0" text="${text('present')}" id="9">
                <eicon id="🎬"/>
            </topic>
            <topic position="-400,-135" order="1" text="${text('outline')}" id="10"/>
            <topic position="-400,-110" order="2" text="${text('layout')}" id="11"/>
            <topic position="-400,-85" order="3" text="${text('find')}" id="12">
                <eicon id="🔍"/>
            </topic>
        </topic>
        <topic position="220,0" order="2" text="${text('style')}" id="13">
            <eicon id="🎨"/>
            <topic position="400,-40" order="0" text="${text('colors')}" shape="rounded rectangle" bgColor="#ffe0b2" brColor="#fb8c00" fontStyle=";;#5d4037;bold;" id="14"/>
            <topic position="400,-15" order="1" text="${text('background')}" id="15"/>
            <topic position="400,10" order="2" text="${text('icons')}" id="16">
                <icon id="flag_blue"/><icon id="chart_pie"/><eicon id="😀"/><eicon id="💡"/>
            </topic>
            <topic position="400,35" order="3" text="${text('note')}" id="17">
                <note contentType="html"><![CDATA[<p>${text('noteText')}</p><ul><li><b>${text('noteFormat')}</b></li><li>${text('noteLinks')}</li></ul>]]></note>
            </topic>
            <topic position="400,60" order="4" text="${text('link')}" id="18">
                <link url="https://www.wisemapping.com" urlType="url"/>
            </topic>
            <topic position="400,85" order="5" text="${text('image')}" imageEmoji="🌈" id="31"/>
        </topic>
        <topic position="-220,0" order="3" text="${text('share')}" id="19">
            <eicon id="🤝"/>
            <topic position="-400,-40" order="0" text="${text('invite')}" id="20">
                <eicon id="👥"/>
            </topic>
            <topic position="-400,-15" order="1" text="${text('anyone')}" id="21">
                <eicon id="🔗"/>
            </topic>
            <topic position="-400,10" order="2" text="${text('embed')}" id="22"/>
        </topic>
        <topic position="220,120" order="4" text="${text('plan')}" boundary="dashed" boundaryText="${text('boundary')}" id="23">
            <eicon id="📋"/>
            <topic position="400,80" order="0" text="${text('tasks')}" id="24">
                <task progress="100"/>
            </topic>
            <topic position="400,105" order="1" text="${text('priority')}" id="25">
                <task progress="50" priority="1" due="${dueDate}"/>
            </topic>
            <topic position="400,130" order="2" text="${text('progress')}" id="26">
                <task progress="30" priority="2"/>
            </topic>
        </topic>
        <topic position="-220,120" order="5" text="${text('files')}" id="27">
            <eicon id="📦"/>
            <topic position="-400,80" order="0" text="${text('import')}" id="28"/>
            <topic position="-400,105" order="1" text="${text('export')}" id="29"/>
            <topic position="-400,130" order="2" text="${text('history')}" id="30">
                <eicon id="🕑"/>
            </topic>
        </topic>
    </topic>
    <relationship srcTopicId="19" destTopicId="23" lineType="3" srcCtrlPoint="60,110" destCtrlPoint="-130,20" endArrow="true" startArrow="false"/>
    <sticky id="32" position="-270,-325" text="${text('sticky')}&#10;${text('stickyText')}"/>
</map>`;
};
