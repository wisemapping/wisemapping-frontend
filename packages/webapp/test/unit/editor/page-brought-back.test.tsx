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
import { render } from '@testing-library/react';
import SharedEditorPage from '../../../src/components/editor-page/SharedEditorPage';
import type { EditorMetadata } from '../../../src/components/editor-page/loader';
import { reloadPage } from '../../../src/utils/redirect';

jest.mock('@wisemapping/editor', () => ({
  __esModule: true,
  EditorLoadingSkeleton: () => null,
}));
jest.mock('../../../src/classes/collaboration/stompRoom', () => ({ connectToRoom: jest.fn() }));
jest.mock('../../../src/utils/redirect', () => ({ reloadPage: jest.fn() }));

const showPage = (persisted: boolean) => {
  const event = new Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
};

test('a page that the browser brings back as it was loads the map again', () => {
  const { unmount } = render(
    <SharedEditorPage
      mapId="7"
      editorMetadata={{ editorMode: 'edition-owner', mapMetadata: {} } as EditorMetadata}
      connect={() => ({
        moveCursor: jest.fn(),
        sendAction: jest.fn(() => true),
        lock: jest.fn(),
        sendActivity: jest.fn(),
        reconnect: jest.fn(),
        claim: jest.fn(),
        leave: () => Promise.resolve(),
      })}
    >
      {() => <div />}
    </SharedEditorPage>,
  );
  showPage(false);
  expect(reloadPage).not.toHaveBeenCalled();
  showPage(true);
  expect(reloadPage).toHaveBeenCalledTimes(1);
  unmount();
  showPage(true);
  expect(reloadPage).toHaveBeenCalledTimes(1);
});
