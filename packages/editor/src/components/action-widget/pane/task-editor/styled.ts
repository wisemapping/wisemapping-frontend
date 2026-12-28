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
import Box from '@mui/material/Box';
import Slider from '@mui/material/Slider';
import ToggleButton from '@mui/material/ToggleButton';
import { styled } from '@mui/material/styles';

export const TaskPanel = styled(Box)(({ theme }) => ({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.5),
  width: 320,
  padding: theme.spacing(1.5),
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: theme.shape.borderRadius,
}));

/** The progress as a bar, which is dragged or clicked. */
export const ProgressBar = styled(Slider)(({ theme }) => ({
  height: theme.spacing(1),
  '& .MuiSlider-thumb': {
    width: theme.spacing(2),
    height: theme.spacing(2),
  },
}));

/** Room for the thumb at both ends of the bar. */
export const SliderFrame = styled(Box)(({ theme }) => ({
  display: 'flex',
  padding: theme.spacing(0, 1),
}));

export const PriorityButton = styled(ToggleButton)(({ theme }) => ({
  flex: 1,
  padding: theme.spacing(0.5, 0),
}));
