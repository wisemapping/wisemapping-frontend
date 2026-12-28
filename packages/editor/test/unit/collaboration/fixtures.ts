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

import type { Collaboration, Participant } from '../../../src/types/Collaboration';

export const person = (name: string, more: Partial<Participant> = {}): Participant => ({
  id: name.toLowerCase(),
  name,
  color: 0,
  canEdit: true,
  editing: false,
  ...more,
});

export const collaborationOf = (more: Partial<Collaboration> = {}): Collaboration => ({
  people: [person('Ana Diaz', { id: 'ana', editing: true }), person('Bruno', { color: 1 })],
  me: 'bruno',
  status: 'viewing',
  shared: false,
  seat: 'held',
  editorName: 'Ana Diaz',
  becameEditor: false,
  startEditing: undefined,
  loadLatest: jest.fn(),
  sendCursor: jest.fn(),
  subscribeCursors: () => () => undefined,
  sendActivity: jest.fn(),
  subscribeActivity: () => () => undefined,
  workOn: jest.fn(),
  subscribeLocks: () => () => undefined,
  subscribeRefusals: () => () => undefined,
  ...more,
});
