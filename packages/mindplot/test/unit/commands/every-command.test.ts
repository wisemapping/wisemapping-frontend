/*
 * Every command of the ActionDispatcher, with several topics selected and on each layout: after it,
 * after its undo and after its redo, the canvas, the map that is edited and the saved one are the
 * same (see command-invariants.ts). The snapshots have what each command changes of the saved map
 * and what is selected then. None of it depends on how a command does it.
 */
import isEqual from 'lodash/isEqual';
import INodeModel from '../../../src/components/model/INodeModel';
import { EVERY_CASE, relationship, SEVERAL } from '../designer/command-cases';
import {
  checkStep,
  editedXml,
  everythingMap,
  expectDrawn,
  expectSameMap,
  LAYOUTS,
  type Outcome,
} from '../designer/command-invariants';
import { randomEdit, randomFrom, randomStickyNoteEdit } from '../designer/random-edits';
import { buildDesigner } from './designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

describe('Every command', () => {
  const errors: unknown[][] = [];

  beforeEach(() => {
    errors.length = 0;
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args);
    });
    INodeModel.setIdSlot(3, 16);
  });

  afterEach(() => {
    INodeModel.setIdSlot();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
    expect(errors).toEqual([]);
  });

  it.each(EVERY_CASE)('$command: $name', async ({ run }) => {
    const outcomes: { layouts: string[]; outcome: Outcome }[] = [];
    for (const layout of LAYOUTS) {
      const map = await buildDesigner(everythingMap(layout));
      // What a person selects before they choose what to do.
      SEVERAL.slice(0, 4).forEach((id) => map.topic(id).setOnFocus(true));
      relationship(map, 3, 5).setOnFocus(true);
      const outcome = await checkStep(map, () => run(map));
      // Written once for the layouts where it is the same.
      const same = outcomes.find((other) => isEqual(other.outcome, outcome));
      if (same) {
        same.layouts.push(layout);
      } else {
        outcomes.push({ layouts: [layout], outcome });
      }
      map.designer.dispose();
    }
    expect(
      Object.fromEntries(outcomes.map(({ layouts, outcome }) => [layouts.join(', '), outcome])),
    ).toMatchSnapshot();
  });

  // One step after another, of any kind, and all the way back and forth. What is drawn is compared
  // every few steps: it takes a new canvas each time.
  it.each(LAYOUTS.flatMap((layout) => [1, 2, 3].map((seed) => ({ layout, seed }))))(
    'many changes, on the layout $layout ($seed)',
    async ({ layout, seed }) => {
      const map = await buildDesigner(everythingMap(layout));
      const random = randomFrom(seed);
      const randomOfNotes = randomFrom(seed);
      const start = editedXml(map);
      let checked = 0;
      const check = async () => {
        expectSameMap(map);
        checked += 1;
        if (checked % 8 === 0) {
          await expectDrawn(map);
        }
      };
      let steps = 0;
      map.designer.addEvent('modelUpdate', ({ undoSteps }) => {
        steps = undoSteps;
      });
      for (let i = 0; i < 40; i += 1) {
        randomEdit(map, random);
        if (i % 3 === 0) {
          randomStickyNoteEdit(map, randomOfNotes);
        }
        await check();
      }
      const end = editedXml(map);
      const count = steps;
      expect(count).toBeGreaterThan(20);

      while (steps > 0) {
        map.designer.undo();
        await check();
      }
      await expectDrawn(map);
      expect(editedXml(map)).toEqual(start);

      while (steps < count) {
        map.designer.redo();
        await check();
      }
      await expectDrawn(map);
      expect(editedXml(map)).toEqual(end);
    },
    30000,
  );
});
