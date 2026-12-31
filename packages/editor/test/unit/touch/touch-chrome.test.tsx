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

/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { EditorRenderMode, Topic, WidgetBuilder } from '@wisemapping/mindplot';
import type Editor from '../../../src/classes/model/editor';
import type MapInfo from '../../../src/classes/model/map-info';
import Capability from '../../../src/classes/action/capability';
import AppBar from '../../../src/components/app-bar';
import MoreMenu from '../../../src/components/touch/more-menu';
import { WidgetPopover } from '../../../src/components/widgetPopover';
import { DraftsContext } from '../../../src/contexts/DraftsContext';
import { Providers } from '../cov-core/helpers';

jest.mock('@wisemapping/mindplot', () => ({
  isTouchDevice: () => true,
  isMacPlatform: () => false,
  $notify: jest.fn(),
}));

jest.mock('../../../src/utils/analytics', () => ({
  trackAppBarAction: jest.fn(),
  trackEditorInteraction: jest.fn(),
  trackEditorPanelAction: jest.fn(),
  trackCanvasAction: jest.fn(),
}));

const sheetGone = () =>
  waitFor(() => expect(screen.queryByTestId('bottom-sheet')).not.toBeInTheDocument());

afterEach(() => jest.clearAllMocks());

describe('The app bar on a touch screen', () => {
  const show = (mode: EditorRenderMode = 'edition-owner') => {
    const designer = {
      addEvent: jest.fn(),
      removeEvent: jest.fn(),
      getMindmap: () => ({ getTheme: () => 'prism' }),
      getLayout: () => 'mindmap',
    };
    const model = {
      isMapLoadded: () => true,
      getDesigner: () => designer,
      getSaveState: () => 'saved',
      getSaveProblem: () => undefined,
      subscribeSaveState: () => () => undefined,
    } as unknown as Editor;
    const updateStarred = jest.fn(() => Promise.resolve());
    const mapInfo = {
      getTitle: () => 'My Map',
      isStarred: () => Promise.resolve(false),
      updateStarred,
      getCreatorFullName: () => 'Ada',
      getZoom: () => 1,
      getId: () => '1',
    } as unknown as MapInfo;
    const onAction = jest.fn();
    render(
      <Providers>
        <AppBar
          model={model}
          mapInfo={mapInfo}
          capability={new Capability(mode)}
          onAction={onAction}
          renderHelp={() => <p>help panel</p>}
        />
      </Providers>,
    );
    return { onAction, updateStarred };
  };
  const openMore = async () => {
    fireEvent.click(screen.getByTestId('app-bar-more-button'));
    return within(await screen.findByRole('menu'));
  };

  it('shares, and stars the map, from its More menu', async () => {
    const { onAction, updateStarred } = show();

    fireEvent.click((await openMore()).getByRole('menuitem', { name: /^Share/ }));
    expect(onAction).toHaveBeenCalledWith('share');
    await sheetGone();

    fireEvent.click((await openMore()).getByRole('menuitem', { name: /^Starred/ }));
    expect(updateStarred).toHaveBeenCalledWith(true);
    await sheetGone();
  });

  it('opens a panel in the place of the menu, which is back the next time', async () => {
    show();
    fireEvent.click((await openMore()).getByRole('menuitem', { name: /^Help/ }));
    expect(screen.getByText('help panel')).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByTestId('bottom-sheet'), { key: 'Escape' });
    await sheetGone();
    expect((await openMore()).getByRole('menuitem', { name: /^Help/ })).toBeInTheDocument();
  });

  it('does not offer what a viewer can not do', async () => {
    show('viewonly-private');
    const menu = await openMore();
    expect(menu.queryByRole('menuitem', { name: /^Share/ })).not.toBeInTheDocument();
  });
});

describe('MoreMenu', () => {
  const action = { icon: <i />, tooltip: 'Print', onClick: jest.fn() };

  it('has no button when none of its tools is shown', () => {
    render(
      <Providers>
        <MoreMenu actions={[{ ...action, visible: false }]} />
      </Providers>,
    );
    expect(screen.queryByTestId('app-bar-more-button')).not.toBeInTheDocument();
  });

  it('names a tool by its label, and disables the ones that can not be used', () => {
    render(
      <Providers>
        <MoreMenu
          actions={[
            { ...action, icon: () => <i data-testid="drawn" />, ariaLabel: 'Print the map' },
            { ...action, tooltip: 'Export', disabled: () => true },
          ]}
        />
      </Providers>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitem', { name: 'Print the map' })).toContainElement(
      screen.getByTestId('drawn'),
    );
    expect(screen.getByRole('menuitem', { name: 'Export' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('The note of a topic, opened from its icon', () => {
  const show = () => {
    let handler: (event: string, topic?: Topic) => void = () => undefined;
    const widgets = {
      addHander: (next: typeof handler) => {
        handler = next;
      },
      buidEditorForNote: () => <p>note editor</p>,
    } as unknown as WidgetBuilder;
    const drafts = {
      setDraft: jest.fn(),
      dropDraft: jest.fn(),
      acceptDrafts: jest.fn(),
      discardDrafts: jest.fn(),
    };
    render(
      <Providers>
        <DraftsContext value={drafts as never}>
          <WidgetPopover widgetManager={widgets} />
        </DraftsContext>
      </Providers>,
    );
    const topic = {
      closeEditors: jest.fn(),
      getOuterShape: () => ({ getNode: () => document.body }),
    } as unknown as Topic;
    act(() => handler('note', topic));
    expect(within(screen.getByTestId('bottom-sheet')).getByText('note editor')).toBeInTheDocument();
    return drafts;
  };

  it('keeps what is typed with a press outside of the sheet', async () => {
    const drafts = show();
    fireEvent.click(document.querySelector('.MuiBackdrop-root')!);
    expect(drafts.acceptDrafts).toHaveBeenCalledTimes(1);
    expect(drafts.discardDrafts).not.toHaveBeenCalled();
    await sheetGone();
  });

  it('drops it with Escape', async () => {
    const drafts = show();
    fireEvent.keyDown(screen.getByTestId('bottom-sheet'), { key: 'Escape' });
    expect(drafts.discardDrafts).toHaveBeenCalledTimes(1);
    expect(drafts.acceptDrafts).not.toHaveBeenCalled();
    await sheetGone();
  });
});
