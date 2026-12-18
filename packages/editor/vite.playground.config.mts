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
import { cpSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import editorConfig from './vite.config.mts';

/**
 * A static build of the playground (test/playground), which the Playwright specs run against:
 * `vite build -c vite.playground.config.mts`, then `vite preview -c vite.playground.config.mts`.
 * It takes the dev server's config (the playground root and the aliases to the sources) and
 * builds every playground page.
 */
const root = path.resolve(import.meta.dirname, 'test/playground');
const outDir = path.resolve(import.meta.dirname, 'playground-dist');

const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return pages(file);
    }
    return entry.name.endsWith('.html') ? [file] : [];
  });

/** The pages fetch their maps at run time (/map-render/samples/<id>.wxml): copy them as they are. */
const copySamples = (): Plugin => ({
  name: 'copy-playground-samples',
  closeBundle() {
    cpSync(path.join(root, 'map-render/samples'), path.join(outDir, 'map-render/samples'), {
      recursive: true,
    });
  },
});

export default defineConfig((env) => {
  const dev = (
    typeof editorConfig === 'function' ? editorConfig({ ...env, command: 'serve' }) : editorConfig
  ) as UserConfig;
  return {
    ...dev,
    plugins: [...(dev.plugins ?? []), copySamples()],
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: { input: pages(root) },
    },
  };
});
