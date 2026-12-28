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
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';

const SUPPORTED_LOCALES = [
  'en',
  'es',
  'fr',
  'de',
  'ru',
  'uk',
  'zh',
  'zh-CN',
  'ja',
  'pt',
  'it',
  'hi',
  'ar',
  'vi',
];
const LOCALIZED_PAGES: Record<string, { priority: string; changefreq: string }> = {
  '/c/login': { priority: '0.8', changefreq: 'monthly' },
  '/c/registration': { priority: '0.8', changefreq: 'monthly' },
  '/c/forgot-password': { priority: '0.7', changefreq: 'monthly' },
};

type SitemapEntry = {
  loc: string;
  lastmod: string | undefined;
  changefreq: string | undefined;
  priority: string | undefined;
  /** The entry's xhtml:link alternates: hreflang to href. */
  alternates: Record<string, string>;
};

/** Parses the sitemap XML with the browser's DOMParser. */
const parseSitemap = (page: Page, xml: string) =>
  page.evaluate((source) => {
    const doc = new DOMParser().parseFromString(source, 'text/xml');
    const urlset = doc.getElementsByTagName('urlset')[0];
    return {
      parseError: doc.querySelector('parsererror') !== null,
      xmlns: urlset?.getAttribute('xmlns') ?? undefined,
      xhtmlns: urlset?.getAttribute('xmlns:xhtml') ?? undefined,
      entries: Array.from(doc.getElementsByTagName('url')).map((url) => {
        const text = (tag: string) => url.getElementsByTagName(tag)[0]?.textContent ?? undefined;
        const alternates: Record<string, string> = {};
        for (const link of Array.from(
          url.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link'),
        )) {
          alternates[link.getAttribute('hreflang') ?? ''] = link.getAttribute('href') ?? '';
        }
        return {
          loc: text('loc') ?? '',
          lastmod: text('lastmod'),
          changefreq: text('changefreq'),
          priority: text('priority'),
          alternates,
        };
      }),
    };
  }, xml);

/** The hreflang of a locale in the alternates: the language, but zh and zh-CN as they are. */
const hreflangOf = (locale: string) =>
  locale === 'zh-CN' || locale === 'zh' ? locale : locale.split('-')[0]!;

test.describe('Sitemap', () => {
  let sitemap: Awaited<ReturnType<typeof parseSitemap>>;
  let baseURL: string;

  test.beforeEach(async ({ request, page, baseURL: base }) => {
    baseURL = base!;
    const response = await request.get('/sitemap.xml', { headers: { Accept: 'application/xml' } });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/xml');
    sitemap = await parseSitemap(page, await response.text());
  });

  const entry = (url: string): SitemapEntry => {
    const found = sitemap.entries.find((candidate) => candidate.loc === url);
    expect(found, `sitemap entry ${url}`).toBeDefined();
    return found!;
  };

  test('is a valid sitemap', () => {
    expect(sitemap.parseError).toBe(false);
    expect(sitemap.xmlns).toBe('http://www.sitemaps.org/schemas/sitemap/0.9');
    expect(sitemap.xhtmlns).toBe('http://www.w3.org/1999/xhtml');
    expect(sitemap.entries.length).toBeGreaterThan(0);
    for (const url of sitemap.entries) {
      expect(url.loc).toMatch(/^https?:\/\//);
      expect(url.changefreq, url.loc).toBeDefined();
      expect(url.priority, url.loc).toBeDefined();
      expect(url.lastmod, url.loc).toMatch(/^\d{4}-\d{2}-\d{2}/);
      expect(Number.isNaN(new Date(url.lastmod!).getTime()), url.loc).toBe(false);
    }
  });

  for (const [path, { priority, changefreq }] of Object.entries(LOCALIZED_PAGES)) {
    test(`lists ${path} in every locale, linked to each other`, () => {
      const plain = entry(`${baseURL}${path}`);
      expect(plain.alternates['x-default']).toBe(`${baseURL}${path}`);
      expect(plain).toMatchObject({ priority, changefreq });
      for (const locale of SUPPORTED_LOCALES) {
        expect(plain.alternates[hreflangOf(locale)], locale).toBe(`${baseURL}/${locale}${path}`);
        const localized = entry(`${baseURL}/${locale}${path}`);
        expect(localized).toMatchObject({ priority, changefreq });
        expect(localized.alternates['x-default'], locale).toBe(`${baseURL}${path}`);
        expect(Object.keys(localized.alternates).length, locale).toBeGreaterThan(
          SUPPORTED_LOCALES.length - 1,
        );
      }
    });
  }
});
