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
import { fireEvent, screen } from '@testing-library/react';
import type { LayoutType, ThemeType } from '@wisemapping/mindplot';
import LayoutSelector from '../../../src/components/action-widget/pane/layout-selector';
import ThemeEditor from '../../../src/components/action-widget/pane/theme-editor';
import { property, readOnlyProperty, renderPane } from './helpers';

describe('LayoutSelector', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    // Picking and applying a layout leaves no debug output behind.
    expect(console.log).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it.each([
    ['Tree', 'tree'],
    ['List', 'list'],
  ])('%s: changes the layout when it is accepted, and closes', (name, layout) => {
    const layoutModel = property<LayoutType>('mindmap');
    const closeModal = jest.fn();
    renderPane(<LayoutSelector closeModal={closeModal} layoutModel={layoutModel} />);

    fireEvent.click(screen.getByText(name));
    expect(layoutModel.setValue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(layoutModel.setValue).toHaveBeenCalledTimes(1);
    expect(layoutModel.setValue).toHaveBeenCalledWith(layout);
    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  // A change to the same layout would be a step to undo that does nothing.
  it.each([
    ['Tree', 'tree'],
    ['Mindmap', undefined],
  ])('changes nothing when %s, the current layout, is accepted', (name, current) => {
    const layoutModel = property<LayoutType>(current as LayoutType);
    const closeModal = jest.fn();
    renderPane(<LayoutSelector closeModal={closeModal} layoutModel={layoutModel} />);

    fireEvent.click(screen.getByText(name));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(closeModal).toHaveBeenCalledTimes(1);
    expect(layoutModel.setValue).not.toHaveBeenCalled();
  });

  it('offers each layout as a button that says which one is chosen', () => {
    renderPane(
      <LayoutSelector closeModal={jest.fn()} layoutModel={property<LayoutType>('mindmap')} />,
    );
    const pressed = (name: RegExp) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed(/^Mindmap/)).toBe('true');
    expect(pressed(/^Tree/)).toBe('false');

    expect(pressed(/^List/)).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Tree/ }));
    expect(pressed(/^Mindmap/)).toBe('false');
    expect(pressed(/^Tree/)).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /^List/ }));
    expect(pressed(/^Tree/)).toBe('false');
    expect(pressed(/^List/)).toBe('true');
  });

  it('discards the choice on Cancel', () => {
    const layoutModel = property<LayoutType>('mindmap');
    const closeModal = jest.fn();
    renderPane(<LayoutSelector closeModal={closeModal} layoutModel={layoutModel} />);

    fireEvent.click(screen.getByText('Tree'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(closeModal).toHaveBeenCalledTimes(1);
    expect(layoutModel.setValue).not.toHaveBeenCalled();
  });

  it('just closes when the layout cannot be changed', () => {
    const closeModal = jest.fn();
    renderPane(
      <LayoutSelector
        closeModal={closeModal}
        layoutModel={readOnlyProperty<LayoutType>('mindmap')}
      />,
    );

    fireEvent.click(screen.getByText('Tree'));
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  it('closes like Cancel on Escape', () => {
    const layoutModel = property<LayoutType>('mindmap');
    const closeModal = jest.fn();
    renderPane(<LayoutSelector closeModal={closeModal} layoutModel={layoutModel} />);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(closeModal).toHaveBeenCalledTimes(1);
    expect(layoutModel.setValue).not.toHaveBeenCalled();
  });
});

describe('ThemeEditor', () => {
  const themes = ['Summer', 'Aurora', '80s Retro Night', 'Sunrise', 'Ocean', 'Classic', 'Robot'];

  it('lists every theme', () => {
    renderPane(<ThemeEditor closeModal={jest.fn()} themeModel={property<ThemeType>('classic')} />);

    for (const name of themes) {
      expect(screen.getByText(name)).toBeTruthy();
    }
  });

  it.each([
    ['Summer', 'prism'],
    ['Aurora', 'aurora'],
    ['80s Retro Night', 'retro'],
    ['Sunrise', 'sunrise'],
    ['Ocean', 'ocean'],
    ['Robot', 'robot'],
  ])('applies the %s theme', (name, id) => {
    const themeModel = property<ThemeType>('classic');
    const closeModal = jest.fn();
    renderPane(<ThemeEditor closeModal={closeModal} themeModel={themeModel} />);

    fireEvent.click(screen.getByText(name));
    fireEvent.click(screen.getByRole('button', { name: 'Apply Theme' }));

    expect(themeModel.setValue).toHaveBeenCalledWith(id);
    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  it('offers each theme as a button that says which one is chosen', () => {
    renderPane(<ThemeEditor closeModal={jest.fn()} themeModel={property<ThemeType>('ocean')} />);
    const pressed = (name: RegExp) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed(/^Ocean/)).toBe('true');
    expect(pressed(/^Robot/)).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /^Robot/ }));
    expect(pressed(/^Ocean/)).toBe('false');
    expect(pressed(/^Robot/)).toBe('true');
  });

  it('keeps the current theme when applied without picking another', () => {
    const themeModel = property<ThemeType>('ocean');
    renderPane(<ThemeEditor closeModal={jest.fn()} themeModel={themeModel} />);

    fireEvent.click(screen.getByRole('button', { name: 'Apply Theme' }));

    expect(themeModel.setValue).toHaveBeenCalledWith('ocean');
  });

  it('discards the choice on Cancel and on Escape', () => {
    const themeModel = property<ThemeType>('classic');
    const closeModal = jest.fn();
    renderPane(<ThemeEditor closeModal={closeModal} themeModel={themeModel} />);

    fireEvent.click(screen.getByText('Robot'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(closeModal).toHaveBeenCalledTimes(2);
    expect(themeModel.setValue).not.toHaveBeenCalled();
  });

  it('just closes when the theme cannot be changed', () => {
    const closeModal = jest.fn();
    renderPane(
      <ThemeEditor closeModal={closeModal} themeModel={readOnlyProperty<ThemeType>('classic')} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Apply Theme' }));

    expect(closeModal).toHaveBeenCalledTimes(1);
  });
});
