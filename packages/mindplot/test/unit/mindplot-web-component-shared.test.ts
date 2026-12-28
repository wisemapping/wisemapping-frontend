/* A map open in the page that goes from being of one person to be edited by several, and back. */
import MindplotWebComponent from '../../src/components/MindplotWebComponent';
import type { SaveEvents } from '../../src/components/PersistenceManager';
import PersistenceManager from '../../src/components/PersistenceManager';
import type WidgetBuilder from '../../src/components/WidgetBuilder';
import AjaxUtils from '../../src/components/util/AjaxUtils';
import { SAMPLE_MAP } from './commands/designer-harness';

jest.mock('../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

if (!customElements.get('mindplot-shared-component')) {
  customElements.define('mindplot-shared-component', class extends MindplotWebComponent {});
}

/** A server with one map. */
class FakePersistence extends PersistenceManager {
  xml = SAMPLE_MAP;

  sequence: string | undefined;

  version: string | undefined = 'v1';

  readonly saves: string[] = [];

  discardChanges(): void {
    // Not used.
  }

  async loadMapDom(): Promise<Document> {
    return AjaxUtils.parseXML(this.xml);
  }

  saveMapXml(_id: string, xml: Document, _pref?: string, events?: SaveEvents): void {
    this.saves.push(new XMLSerializer().serializeToString(xml));
    events?.onSuccess();
  }

  override getMapVersion() {
    return this.version;
  }

  override setMapVersion(version: string | undefined) {
    this.version = version;
  }

  override getMapSequence() {
    return this.sequence;
  }
}

describe('MindplotWebComponent, with other people', () => {
  let component: MindplotWebComponent;
  let persistence: FakePersistence;

  const text = (id: number) => component.getDesigner().getModel().findTopicById(id)?.getText();
  const setText = (id: number, value: string) =>
    component.getDesigner().getActionDispatcher().changeTextToTopic([id], value);
  const pending = () => component.getPendingActions().map(({ action }) => action.type);

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    persistence = new FakePersistence();
    component = document.createElement('mindplot-shared-component') as MindplotWebComponent;
    component.setAttribute('mode', 'edition-owner');
    document.body.appendChild(component);
    component.buildDesigner(persistence, {} as WidgetBuilder);
    await component.loadMap('sample');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('takes the map of the others, with what was not saved yet on top', async () => {
    setText(1, 'Saved');
    await component.save();
    setText(2, 'Not saved');
    persistence.xml = SAMPLE_MAP.replace('text="A"', 'text="Saved"').replace(
      'text="B"',
      'text="Other"',
    );
    persistence.sequence = '7:3';

    await expect(component.refreshMap('sample')).resolves.toEqual({
      result: 'updated',
      sequence: '7:3',
    });
    expect([text(1), text(2), text(3)]).toEqual(['Saved', 'Not saved', 'Other']);
    const [own] = component.getPendingActions();
    expect(own!.action.changed).toEqual([[2, ['text']]]);
    expect(component.isSaveRequired()).toBe(true);

    // In the database only once the API says so.
    await component.acceptActions([{ ...own!, seq: 4 }]);
    expect(pending()).toEqual([]);
    expect(component.isSaveRequired()).toBe(true);
    component.confirmSaved(4, 'v5');
    expect(component.isSaveRequired()).toBe(false);
    expect(persistence.getMapVersion()).toBe('v5');
  });

  it('saves what changed while the save was being sent too', async () => {
    const sent: SaveEvents[] = [];
    jest.spyOn(persistence, 'saveMapXml').mockImplementation((_id, _xml, _pref, events) => {
      sent.push(events!);
    });
    setText(1, 'First');
    const first = component.save();
    setText(1, 'Second');
    setText(2, 'Second');
    sent[0]!.onSuccess();
    await first;
    expect(pending()).toHaveLength(2);
    expect([text(1), text(2)]).toEqual(['Second', 'Second']);

    const second = component.save();
    sent[1]!.onError({ severity: 'SEVERE', errorType: 'unexpected', message: 'No' });
    await expect(second).rejects.toMatchObject({ message: 'No' });
    expect(pending()).toHaveLength(2);
  });

  it('ends the save when what was saved can not be put aside', async () => {
    setText(1, 'Saved');
    const edited = component.getDesigner().getEditedMap()!;
    jest.spyOn(edited, 'acceptOwn').mockImplementationOnce(() => {
      throw new Error('Broken');
    });
    await expect(component.save()).rejects.toThrow('Broken');
    // Another one can start.
    await component.save();
    expect(pending()).toEqual([]);
  });

  it('goes on from a new version with what was not accepted, unless it is refused', async () => {
    setText(1, 'Pending');
    persistence.xml = SAMPLE_MAP.replace('text="B"', 'text="Restored"');
    await component.refreshMap('sample');
    expect(pending()).toEqual(['changeTextToTopic']);
    expect([text(1), text(3)]).toEqual(['Pending', 'Restored']);

    await component.refuseAction(component.getPendingActions()[0]!.number);
    expect(text(1)).toBe('A');
    expect(component.isSaveRequired()).toBe(false);
  });

  it('stays as it is when the map can not be downloaded or shown', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(persistence, 'loadMapDom').mockRejectedValueOnce(new Error('offline'));
    await expect(component.refreshMap('sample')).resolves.toEqual({ result: 'unreachable' });

    jest
      .spyOn(component.getDesigner(), 'applyRemoteChanges')
      .mockRejectedValueOnce(new Error('No'));
    await expect(component.refreshMap('sample')).resolves.toMatchObject({ result: 'failed' });
  });
});
