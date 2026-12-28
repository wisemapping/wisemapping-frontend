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
import { createContext } from 'react';
import type Editor from '../classes/model/editor';

/**
 * What is typed in the panels over the map: a panel registers its draft (see useDraft), and the
 * frame it opens in accepts it or discards it. Undefined where there is no map to put it on.
 */
export const DraftsContext = createContext<
  Pick<Editor, 'addDraft' | 'acceptDrafts' | 'discardDrafts'> | undefined
>(undefined);
