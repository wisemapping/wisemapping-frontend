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
import type { SwitchValueDirection } from '../value-stepper';

/** A value of the selection, or of the map, that a panel reads and sets. */
interface NodeProperty<Type> {
  getValue: () => Type;
  setValue: (value: Type) => void;
  /** The topic whose value it is, when it is one that a single person writes at a time. */
  topicId?: () => number | undefined;
}

/**
 * A value that a panel does not set but steps: bold on and off, or the next or the previous font
 * size of a short list.
 */
export interface SteppedProperty<Type> {
  getValue: () => Type;
  switchValue: (direction?: SwitchValueDirection) => void;
}

export default NodeProperty;
