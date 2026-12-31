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
import { type ReactElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { StrokeStyle } from '@wisemapping/mindplot';
import BoundaryEditor from './index';

type StoryProps = {
  closeModal: () => void;
  onStyleChange?: (style: StrokeStyle | undefined) => void;
  onColorChange?: (color: string | undefined) => void;
  onTextChange?: (text: string | undefined) => void;
};

const BoundaryEditorWithActions = ({
  closeModal,
  onStyleChange,
  onColorChange,
  onTextChange,
}: StoryProps): ReactElement => {
  const [style, setStyle] = useState<StrokeStyle | undefined>(StrokeStyle.DASHED);
  const [color, setColor] = useState<string>();
  const [text, setText] = useState<string | undefined>('First phase');
  const change =
    <T,>(set: (value: T) => void, told?: (value: T) => void) =>
    (value: T) => {
      set(value);
      told?.(value);
    };
  return (
    <BoundaryEditor
      closeModal={closeModal}
      styleModel={{ getValue: () => style, setValue: change(setStyle, onStyleChange) }}
      colorModel={{ getValue: () => color, setValue: change(setColor, onColorChange) }}
      textModel={{ getValue: () => text, setValue: change(setText, onTextChange) }}
    />
  );
};

const meta: Meta<typeof BoundaryEditorWithActions> = {
  title: 'Editor/BoundaryEditor',
  component: BoundaryEditorWithActions,
  parameters: { layout: 'centered' },
  argTypes: {
    closeModal: { action: 'closeModal' },
    onStyleChange: { action: 'onStyleChange' },
    onColorChange: { action: 'onColorChange' },
    onTextChange: { action: 'onTextChange' },
  },
};

export default meta;

export const Default: StoryObj<typeof BoundaryEditorWithActions> = {};
