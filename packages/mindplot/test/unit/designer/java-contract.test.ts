/*
 * The API has a copy in Java of the map model, its XML and how an action is applied. The cases here
 * are the contract: from the same map, the same actions give the same map. The files are committed
 * and copied to the API, whose tests check them too (see "The map model has a copy in Java" in
 * CLAUDE.md).
 *
 * This fails when the frontend does not give the committed maps any more. If the change is meant,
 * write them again with `yarn workspace @wisemapping/mindplot contract:update` and change the Java
 * code to match.
 */
import fs from 'fs';
import path from 'path';
import INodeModel from '../../../src/components/model/INodeModel';
import {
  normalized,
  playActions,
  type RemoteAction,
} from '../../../src/components/remote/RemoteAction';
import { EVERY_CASE, SEVERAL } from './command-cases';
import { everythingMap, LAYOUTS } from './command-invariants';
import { randomEdit, randomFrom, randomStickyNoteEdit } from './random-edits';
import { parse, Room, serialize } from './room';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

type Contract = {
  /** A map as somebody saved it, maybe years ago. */
  source: string;
  /** As it is once loaded: what the API starts from. */
  start: string;
  /** What several people did to it, in the order the API took it, and the map after each few. */
  steps: { actions: RemoteAction[]; result: string }[];
};

const SAMPLES = path.join(__dirname, '../export/input');
const CONTRACTS = path.join(__dirname, '../../contract');
const isUpdate = process.env['CONTRACT'] === 'update';
const ACTIONS_PER_STEP = 20;

/** The ids of topics without one follow the last one the page saw. */
const forgetIds = () => {
  INodeModel.setIdSlot();
  (INodeModel as unknown as { _nextUuid: number })._nextUuid = 0;
};

const build = async (source: string, seed: number): Promise<Contract> => {
  forgetIds();
  const room = new Room(source);
  const start = serialize(room.mindmap);
  const people = [await room.join(1), await room.join(2), await room.join(3)];
  const random = randomFrom(seed);
  const randomOfNotes = randomFrom(seed);
  for (let round = 0; round < 6; round += 1) {
    for (let i = 0; i < 20; i += 1) {
      const person = people[random(people.length)]!;
      const what = random(12);
      if (what < 8) {
        person.act((map) => randomEdit(map, random));
        if (randomOfNotes(3) === 0) {
          person.act((map) => randomStickyNoteEdit(map, randomOfNotes));
        }
      } else if (what === 8) {
        person.act((map) => map.designer.undo());
      } else if (what === 9) {
        person.act((map) => map.designer.redo());
      } else if (what === 10) {
        room.take(person);
      } else {
        await person.receive(random(person.inbox.length + 1));
      }
    }
    await room.settle();
  }

  let mindmap = parse(start);
  const steps: Contract['steps'] = [];
  for (let i = 0; i < room.history.length; i += ACTIONS_PER_STEP) {
    const actions = room.history.slice(i, i + ACTIONS_PER_STEP);
    mindmap = playActions(mindmap, actions);
    steps.push({ actions, result: serialize(mindmap) });
  }
  return { source, start, steps };
};

/**
 * Every command, with several topics, and its undo and redo, on a map with something of everything.
 * After each one, what it did is taken back.
 */
const buildCommands = async (source: string): Promise<Contract> => {
  forgetIds();
  const room = new Room(source);
  const start = serialize(room.mindmap);
  const person = await room.join(1);
  let mindmap = parse(start);
  const steps: Contract['steps'] = [];
  const step = async () => {
    const from = room.history.length;
    await room.settle();
    const actions = room.history.slice(from);
    mindmap = playActions(mindmap, actions);
    steps.push({ actions, result: serialize(mindmap) });
  };
  for (const { run } of EVERY_CASE) {
    person.act((map) => {
      run(map);
      map.designer.undo();
      map.designer.redo();
    });
    await step();
    person.act((map) => map.designer.undo());
  }
  // Two changes that are one step, where the first one does not change every topic.
  person.act(({ designer }) => {
    const actions = designer.getActionDispatcher();
    actions.changeBackgroundColorToTopic(SEVERAL, '#ff0000');
    actions.changeBackgroundColorToTopic(SEVERAL, '#00ff00');
  });
  await step();
  person.act((map) => map.designer.undo());
  await step();
  return { source, start, steps };
};

const COMMANDS = LAYOUTS.map((layout): [string, string] => [
  `commands-${layout}`,
  everythingMap(layout),
]);

/** Maps with what only old or damaged ones have. */
const RARE: Record<string, string> = {
  'rare-ids': `<map version="tango"><topic central="true" text="C" id="1">
    <topic text="No id" order="1"/><topic text="Repeated" id="4" order="1"/>
    <topic text="Repeated too" id="4" order="5"/><topic text="Last" id="9" order="3"/></topic>
    <relationship srcTopicId="4" destTopicId="9" lineType="2" srcCtrlPoint="1.6,2" endArrow="true"/>
    <relationship srcTopicId="4" destTopicId="77"/></map>`,
  'rare-attributes': `<map version="tango" theme="dark-prism" layout="unknown"
    backgroundPattern="none" backgroundColor="#fff" backgroundGridSize="12px">
    <topic central="true" text="C" id="1" shrink="true" shape="rounded rectagle" position="4,5">
    <topic id="2" order="0" position="NaN,NaN" fontStyle="Arial;x;#fff;heavy;italic;" shape="star"
      connStyle="42" brStyle="wavy" boundary="cloud" boundaryColor="#0a0b0c" boundaryText=" a&#10;b " metadata="{&quot;a&quot;:1}" imageGallery="Cloud">
      <topic id="3" order="4" position="10,20"><link url="example.org"/></topic><topic id="5" order="2" shrink="true" boundary="dotted"><link url="0042" urlType="map"/></topic>
      <icon id="task_50"/><icon id="flag_red"/><task progress="20"/><icon id="unknown_icon"/>
      <link url="c0ffee00c0ffee00c0ffee00c0ffee00" urlType="map"/><note text="Old%20note%u00f1"/></topic>
    <topic id="6" order="2" shape="image" image="30,40:https://example.org/a:b.png">
      <text>  </text><note>Plain note</note><task progress="150" priority="12" due="2026-02-30"/>
      <link url="javascript:alert(1)"/><note contentType="html"><![CDATA[<b>x</b>]]></note></topic>
    </topic><topic id="7" text="Free" order="3"><link url="C0FFEE00C0FFEE00C0FFEE00C0FFEE00"
      urlType="map"/></topic></map>`,
  'rare-tasks-to-central': `<map version="tango" tasksToCentral="1"><topic central="true" text="C" id="1">
    <topic id="2" text="A" order="0"><task progress="50"/></topic></topic></map>`,
  'rare-text-widths': `<map version="tango"><topic central="true" text="C" id="1" textWidth="40">
    <topic id="2" text="Px" order="0" textWidth="120px"/><topic id="3" text="Low" order="1" textWidth="39"/>
    <topic id="4" text="High" order="2" textWidth="1001"/><topic id="5" text="Max" order="3" textWidth="1000"/>
    <topic id="6" text="Not a number" order="4" textWidth="auto"/><topic id="7" text="Empty" order="5" textWidth=""/>
    <topic id="8" text="Decimal" order="6" textWidth="99.9" connColor="#abc" metadata="{}"/></topic></map>`,
  'rare-sticky-notes': `<map version="tango"><topic central="true" text="C" id="1"/>
    <sticky text="No id" position="1,2"/><sticky id="5" text="Repeated" position="NaN,3"/>
    <sticky id="5" text="Repeated too" position="-7"/><sticky id="-3" position="4.9,-5.9px"/>
    <sticky id="1" text="" bgColor="" position=" 8, 9 "><text>Plain text</text><other/></sticky>
    <sticky id="2x" text="Both" bgColor="#abc"><text><![CDATA[Not this]]></text></sticky>
    <sticky id="9"><text>  </text></sticky><sticky id="7"><text><![CDATA[a]]>b<![CDATA[
c]]></text></sticky><unknown id="3"/></map>`,
  'rare-pela': `<map name="x" version="pela"><topic central="true" text="C"><topic text="A" order="0"
    position="-200,30"><topic text="A1" order="1"/><topic text="A2" order="0"/></topic>
    <topic text="B" order="1" position="200,-30"/><topic text="D" order="4"/>
    <topic text="E" position="-190,90"/></topic><topic text="Alone" position="300,300"/></map>`,
};

describe('The contract with the Java copy of the map', () => {
  beforeEach(() => {
    (['log', 'warn', 'error'] as const).forEach((level) =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
  });

  afterEach(() => {
    INodeModel.setIdSlot();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const samples = fs
    .readdirSync(SAMPLES)
    .filter((name) => name.endsWith('.wxml'))
    .map((name): [string, string] => [
      path.basename(name, '.wxml'),
      fs.readFileSync(path.join(SAMPLES, name), 'utf-8'),
    ]);
  const cases = [...samples, ...Object.entries(RARE), ...COMMANDS];

  it.each(cases)(
    '%s',
    async (name, source) => {
      const file = path.join(CONTRACTS, `${name}.json`);
      if (isUpdate) {
        fs.mkdirSync(CONTRACTS, { recursive: true });
        const contract = name.startsWith('commands-')
          ? await buildCommands(source)
          : await build(source, source.length);
        fs.writeFileSync(file, `${JSON.stringify(contract)}\n`);
      }
      const { start, steps } = JSON.parse(fs.readFileSync(file, 'utf-8')) as Contract;
      forgetIds();
      let mindmap = normalized(parse(source));
      expect(serialize(mindmap)).toEqual(start);

      // Whatever ids this page gave, and has to give: the API does not know.
      INodeModel.setIdSlot(3, 16);
      (INodeModel as unknown as { _nextUuid: number })._nextUuid = 500;
      expect(serialize(normalized(parse(source)))).toEqual(start);

      steps.forEach(({ actions, result }) => {
        mindmap = playActions(mindmap, actions);
        expect(serialize(mindmap)).toEqual(result);
        // Loaded again, it is the same.
        expect(serialize(normalized(parse(result)))).toEqual(result);
      });
    },
    60000,
  );
});
