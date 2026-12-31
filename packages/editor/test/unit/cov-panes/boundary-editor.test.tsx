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
import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen } from '@testing-library/react';
import { StrokeStyle } from '@wisemapping/mindplot';
import BoundaryEditor from '../../../src/components/action-widget/pane/boundary-editor';
import { property, renderPane } from './helpers';

const open = (text?: string) => {
  const models = {
    styleModel: property<StrokeStyle | undefined>(undefined),
    colorModel: property<string | undefined>(undefined),
    textModel: property<string | undefined>(text),
  };
  const closeModal = jest.fn();
  renderPane(<BoundaryEditor closeModal={closeModal} {...models} />);
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Boundary Text' });
  return { ...models, closeModal, field };
};

describe('BoundaryEditor', () => {
  it('sets the line and the colour, also when there is no boundary yet', () => {
    const { styleModel, colorModel } = open();
    for (const label of ['None', 'Solid', 'Dashed', 'Dotted']) {
      fireEvent.click(screen.getByRole('button', { name: label }));
    }
    expect(styleModel.setValue.mock.calls).toEqual([
      [undefined],
      [StrokeStyle.SOLID],
      [StrokeStyle.DASHED],
      [StrokeStyle.DOTTED],
    ]);
    fireEvent.click(screen.getByRole('button', { name: '#0000ff' }));
    fireEvent.click(screen.getByRole('button', { name: 'Default color' }));
    expect(colorModel.setValue.mock.calls).toEqual([['#0000ff'], [undefined]]);
  });

  it.each([
    ['Enter', (field: HTMLElement) => fireEvent.keyDown(field, { key: 'Enter' })],
    ['Escape', (field: HTMLElement) => fireEvent.keyDown(field, { key: 'Escape' })],
    ['leaving the field', (field: HTMLElement) => fireEvent.blur(field)],
  ])('sets the text once, with %s', (_, finish) => {
    const { textModel, field } = open();
    fireEvent.change(field, { target: { value: 'First' } });
    fireEvent.change(field, { target: { value: ' First phase ' } });
    expect(textModel.setValue).not.toHaveBeenCalled();
    finish(field);
    fireEvent.blur(field);
    expect(textModel.setValue.mock.calls).toEqual([['First phase']]);
  });

  it('takes the text off when it is emptied, and leaves alone one that is not changed', () => {
    const { textModel, field } = open('Group');
    expect(field.value).toBe('Group');
    fireEvent.blur(field);
    expect(textModel.setValue).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.blur(field);
    expect(textModel.setValue.mock.calls).toEqual([[undefined]]);
  });

  it('closes from the close button', () => {
    const { closeModal } = open();
    fireEvent.click(screen.getByTestId('CloseIcon').closest('button') as HTMLElement);
    expect(closeModal).toHaveBeenCalledTimes(1);
  });
});
