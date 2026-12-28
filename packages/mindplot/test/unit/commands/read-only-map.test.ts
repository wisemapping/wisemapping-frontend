import { buildDesigner } from './designer-harness';

const MAP = [
  '<map name="read" version="tango"><topic id="0" central="true" text="Central">',
  '<topic id="1" text="A" position="200,0" order="0">',
  '<topic id="2" text="A1" position="350,0" order="0"/></topic>',
  '</topic></map>',
].join('');

describe('A map that is only viewed', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('takes no change, whatever asks for it, but its branches collapse', async () => {
    const { designer, topic, save } = await buildDesigner(MAP, undefined, 'viewonly-private');
    const before = save();
    const done = jest.fn();
    const dispatcher = designer.getActionDispatcher();
    dispatcher.addEvent('actionDone', done);

    dispatcher.changeTextToTopic([1], 'Other');
    dispatcher.changeBackgroundColorToTopic([1], '#ff0000');
    dispatcher.deleteEntities([2], []);
    topic(1).setNoteValue('<p>note</p>');
    expect(save()).toBe(before);

    dispatcher.shrinkBranch([1], true);
    expect(topic(2).isVisible()).toBe(false);
    expect(done).not.toHaveBeenCalled();
  });
});
