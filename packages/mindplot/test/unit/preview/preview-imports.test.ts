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
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from '@jest/globals';

/*
 * The preview is for pages that do not show the editor: reaching the canvas would put it all in
 * their bundle. This walks its imports, as the bundler does, without the type-only ones.
 */
const SRC = path.resolve(__dirname, '../../../src');
const ENTRY = path.join(SRC, 'components/preview/mapPreview.ts');
const IMPORT = /^(?:import|export)\s+(?!type\b)(?:[^;'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;

const reachable = (): { files: string[]; packages: string[] } => {
  const files = new Set([ENTRY]);
  const packages = new Set<string>();
  // A Set visits what is added to it while it is walked.
  files.forEach((file) => {
    if (!file.endsWith('.ts')) return;
    for (const [, specifier = ''] of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (!specifier.startsWith('.')) {
        packages.add(specifier);
      } else {
        const base = path.resolve(path.dirname(file), specifier);
        const found = [base, `${base}.ts`].find((candidate) => fs.existsSync(candidate));
        expect({ specifier, found }).toEqual({ specifier, found: expect.any(String) });
        files.add(found!);
      }
    }
  });
  return { files: [...files].map((file) => path.relative(SRC, file)), packages: [...packages] };
};

describe('the imports of the preview', () => {
  const { files, packages } = reachable();

  it('reach the loader, the themes and the layouts', () => {
    expect(files).toEqual(
      expect.arrayContaining([
        'components/persistence/XMLSerializerTango.ts',
        'components/theme/ThemeFactory.ts',
        'components/layout/LayoutManager.ts',
      ]),
    );
  });

  it.each([
    'index',
    ...['Designer', 'Canvas', 'Topic', 'TopicConnection', 'NodeGraph', 'Relationship'].map(
      (name) => `components/${name}`,
    ),
  ])('do not reach %s', (module) => {
    expect(files).not.toContain(`${module}.ts`);
  });

  it('need no other package than web2d and lodash', () => {
    expect(packages.filter((name) => !name.startsWith('lodash'))).toEqual(['@wisemapping/web2d']);
  });
});
