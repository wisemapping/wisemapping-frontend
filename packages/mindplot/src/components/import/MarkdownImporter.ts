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
import ContentType from '../ContentType';
import { DONE, NOT_STARTED } from '../model/TaskModel';
import FeatureModelFactory from '../model/FeatureModelFactory';
import Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import NoteModel from '../model/NoteModel';
import XMLSerializerFactory from '../persistence/XMLSerializerFactory';
import HtmlSanitizer from '../security/HtmlSanitizer';
import ImportError from './ImportError';
import Importer from './Importer';
import {
  type Definitions,
  footnotesOf,
  inlineText,
  linksOf,
  openableUrl,
  parseInline,
} from './markdown/markdownInline';
import { fitNotes, linkBlock, noteBlocks, textBlocks } from './markdown/markdownNote';
import { type Outline, type OutlineTopic, readOutline } from './markdown/markdownOutline';
import { alternatingSidePosition } from './support/MainTopicPosition';
import TopicIdSequence from './support/TopicIdSequence';

const CHECKBOX = /^\[([ xX])\](?:\s+|$)/;

// As MDExporter writes the link of a topic.
const EXPORTED_LINK = /[ \t]*\( \[link\]\(([^()\s]+)\) \)/;

// One that is drawn as such: a © or a ™ is text. With the modifiers and the joined ones.
const EMOJI =
  '(?:\\p{RI}\\p{RI}|(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\uFE0F)\\uFE0F?\\p{EMod}?(?:\\u200D\\p{Extended_Pictographic}\\uFE0F?\\p{EMod}?)*)';
const LEADING_EMOJIS = new RegExp(`^(${EMOJI}(?:,${EMOJI})*)(?:\\s+|$)`, 'u');

// P1 📅 2026-12-27, after the text of a task.
const TASK_DETAILS = /(?:^|\s+)(?:P([1-9]))?(?:(?:^|\s*)📅\s*(\d{4}-\d{2}-\d{2}))?$/u;

/**
 * Imports a Markdown document (.md, .markdown).
 *
 * - **Topics**: the headings, each one under the one of a higher level before it, and the items of
 *   the lists, under their heading and nested as they are indented.
 * - **Central topic**: the only topic under no other, as a single first level heading. With several,
 *   or none, it is the title of the front matter, or else the name of the map.
 * - **Notes**: what is between the topics (paragraphs, quotes, code, tables), and the footnotes, in
 *   the topic that refers to them.
 * - **Tasks**: `- [ ]` and `- [x]`, with the priority and the day at the end: `P1 📅 2026-12-27`.
 * - **Links**: the first one of a topic is its link, and the others go to its note, as the images.
 *   Those that only work next to the file, or inside it, are left as text.
 * - **Icons**: the emojis a topic starts with.
 *
 * It reads back what MDExporter writes. A note can not be of any length, nor have any number of
 * links: what does not fit goes on in the notes of topics added under it, and the links as text.
 */
class MarkdownImporter extends Importer {
  private markdown: string;

  private readonly ids = new TopicIdSequence();

  constructor(map: string) {
    super();
    this.markdown = map;
  }

  import(nameMap: string, description?: string): Promise<string> {
    try {
      if (this.markdown.trim() === '') {
        throw new ImportError('The Markdown file is empty');
      }
      const mindmap = new Mindmap(nameMap);
      this.ids.reset();
      if (description) {
        mindmap.setDescription(description);
      }
      this.addTopics(mindmap, readOutline(this.markdown), nameMap);

      const document = XMLSerializerFactory.createFromMindmap(mindmap).toXML(mindmap);
      return Promise.resolve(new XMLSerializer().serializeToString(document));
    } catch (error) {
      console.error('Error importing Markdown:', error);
      return Promise.reject(ImportError.from(error, 'Markdown'));
    }
  }

  private addTopics(mindmap: Mindmap, outline: Outline, nameMap: string): void {
    const { root, title, footnotes, links } = outline;
    const definitions: Definitions = { footnotes, links };
    const notOfAnyTopic = new Set(footnotes.keys());

    const [only, ...others] = root.children;
    const central: OutlineTopic =
      only && others.length === 0
        ? { ...only, note: [...root.note, ...only.note] }
        : { ...root, text: '' };

    const convert = (source: OutlineTopic, topic: NodeModel): void => {
      const isCentral = topic.getType() === 'CentralTopic';
      const { text, blocks } = this.readText(source, topic, definitions, notOfAnyTopic);
      topic.setText(text || (isCentral ? title || nameMap : ''));
      blocks.unshift(...noteBlocks(source.note, definitions));
      if (isCentral) {
        source.children.forEach((child) => this.appendTo(mindmap, topic, child, convert));
        // A footnote that nothing refers to is still in the document.
        notOfAnyTopic.forEach((id) =>
          blocks.push(...textBlocks(footnotes.get(id) ?? [], definitions)),
        );
      }

      const [note, ...more] = fitNotes(blocks);
      if (note) {
        MarkdownImporter.addNote(topic, note);
      }
      more.forEach((rest, index) => {
        const next = this.appendTo(mindmap, topic);
        next.setText(`${topic.getText() ?? ''} (${index + 2})`.trim());
        MarkdownImporter.addNote(next, rest);
      });
      if (!isCentral) {
        source.children.forEach((child) => this.appendTo(mindmap, topic, child, convert));
      }
    };

    const centralTopic = mindmap.createNode('CentralTopic', this.ids.next());
    mindmap.addBranch(centralTopic);
    convert(central, centralTopic);
  }

  /** Adds a topic after the other children of `parent`. */
  private appendTo(
    mindmap: Mindmap,
    parent: NodeModel,
    source?: OutlineTopic,
    convert?: (source: OutlineTopic, topic: NodeModel) => void,
  ): NodeModel {
    const topic = mindmap.createNode('MainTopic', this.ids.next());
    const order = parent.getChildren().length;
    const position = alternatingSidePosition(order);
    topic.setPosition(position.x, position.y);
    topic.setOrder(order);
    parent.append(topic);
    if (source) {
      convert?.(source, topic);
    }
    return topic;
  }

  /**
   * Reads the line of a topic: adds its task, icons and link, and answers its text, and what goes
   * in its note.
   * @param unused the footnotes that no topic has yet
   */
  private readText(
    { text: source, isItem }: OutlineTopic,
    topic: NodeModel,
    definitions: Definitions,
    unused: Set<string>,
  ): { text: string; blocks: string[] } {
    const checkbox = isItem ? CHECKBOX.exec(source) : undefined;
    let line = checkbox ? source.slice(checkbox[0].length) : source;
    const exported = EXPORTED_LINK.exec(line);
    const exportedUrl = openableUrl(exported?.[1] ?? '');
    if (exported && exportedUrl !== undefined) {
      line = line.replace(exported[0], '');
    }

    const inlines = parseInline(line, definitions);
    let text = inlineText(inlines)
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .trim();

    if (topic.getType() !== 'CentralTopic') {
      const emojis = LEADING_EMOJIS.exec(text);
      if (emojis) {
        text = text.slice(emojis[0].length);
        emojis[1]?.split(',').forEach((id) => {
          topic.addFeature(FeatureModelFactory.createModel('eicon', { id }));
        });
      }
    }
    if (checkbox) {
      const details = TASK_DETAILS.exec(text);
      text = details ? text.slice(0, details.index) : text;
      topic.addFeature(
        FeatureModelFactory.createModel('task', {
          progress: String(checkbox[1] === ' ' ? NOT_STARTED : DONE),
          ...(details?.[1] !== undefined && { priority: details[1] }),
          ...(details?.[2] !== undefined && { due: details[2] }),
        }),
      );
    }

    const links = linksOf(inlines);
    const url = exportedUrl ?? links.shift()?.url;
    if (url !== undefined) {
      topic.addFeature(FeatureModelFactory.createModel('link', { url }));
    }
    const blocks = links.map(linkBlock);
    footnotesOf(inlines).forEach((id) => {
      unused.delete(id);
      blocks.push(...textBlocks(definitions.footnotes.get(id) ?? [], definitions));
    });
    return { text, blocks };
  }

  private static addNote(topic: NodeModel, html: string): void {
    const note = new NoteModel({ text: HtmlSanitizer.sanitize(html) });
    note.setContentType(ContentType.HTML);
    topic.addFeature(note);
  }
}

export default MarkdownImporter;
