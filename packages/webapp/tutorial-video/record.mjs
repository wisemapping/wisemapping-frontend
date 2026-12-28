/**
 * Records a video, the tutorial or the one in introduction/: it drives the real webapp (built with the mock client) with real
 * mouse and keyboard input inside stage.html, which adds the captions, the pointer, the key caps
 * and the zoom. The dialogue that voice.py reads aloud sets the pace, and is mixed in at the end.
 *
 *   node tutorial-video/record.mjs [--video=tutorial|introduction] [--only=style,share]
 *                                  [--layout=below|side] [--locale=en|es] [--out=<folder>] [--app=<built webapp>]
 *
 * Needs ffmpeg, uv and Google Chrome. See README.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';

const here = import.meta.dirname;
const options = Object.fromEntries(
  process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=')),
);
const layout = options.layout ?? 'below';
const out = path.resolve(options.out ?? path.join(here, 'out'));
const appDir = path.resolve(options.app ?? path.join(out, 'app'));
const locale = options.locale ?? 'en';
const readJson = (...parts) => JSON.parse(readFileSync(path.join(here, ...parts), 'utf8'));
// The tutorial is in this folder, and any other video in its own.
const video = options.video ?? 'tutorial';
const folder = video === 'tutorial' ? '.' : video;
const { chapters } = await import(`./${folder}/chapters.mjs`);
const { buildMaps, title: mapTitle, titles = {} } = await import(`./${folder}/maps.mjs`);
const captions = readJson(folder, `captions.${locale}.json`);
const dialogue = readJson(folder, `dialogue.${locale}.json`);
const clips = path.join(out, folder, `${layout}-${locale}`);
// The maps list is the same in every video.
const mapWords = { ...readJson(`captions.${locale}.json`).map, ...captions.map };

const VOICE_GAP = 250;
const voiceOf = (chapter, cue, who) =>
  path.join(here, 'out', 'voice', folder, locale, `${chapter}-${cue}-${who}.wav`);

/** The words of the map: written in English in the chapters. */
const word = (text) => {
  const translated = mapWords[text];
  if (translated === undefined) {
    throw new Error(`captions.${locale}.json has no "${text}" in its map`);
  }
  return translated;
};
const maps = buildMaps(word);

/** The app's own text for an English label, from the files it is translated with. */
const messages = ['../../editor/lang', '../lang'].flatMap((folder) => {
  const translated = readJson(folder, `${locale}.json`);
  return Object.entries(readJson(folder, 'en.json')).map(([id, { defaultMessage }]) => [
    defaultMessage,
    translated[id]?.defaultMessage ?? defaultMessage,
  ]);
});
const label = (english) => {
  const found = messages.find(([text]) => text === english);
  if (!found) {
    throw new Error(`The app has no text "${english}"`);
  }
  return found[1];
};
const names = ['intro', ...Object.keys(chapters), 'outro'];
/** The number shown: a chapter with `sameStep` goes on with the one before. */
const stepOf = (name) =>
  names.slice(1, names.indexOf(name) + 1).filter((other) => !chapters[other].sameStep).length;
const only = options.only?.split(',') ?? names;
const PARALLEL = Number(options.parallel ?? 3);
const FPS = 30;
const FADE = 0.35;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- The app -----------------------------------------------------------------------------------

/** Demo data in place of the mock client's test data. Each edit must match, or the build changed. */
const DAY = 86_400_000;
const tag = (id, title, color) => ({ id, title: word(title), color });
const [travel, work, home] = [
  tag(1, 'Travel', '#1976d2'),
  tag(2, 'Work', '#2e7d32'),
  tag(3, 'Home', '#c2410c'),
];
const demoMaps = [
  ['Team roadmap', [work], 'Maya Chen', 1, true],
  ['Weekly meeting notes', [work], 'Alex Rivera', 2, false],
  ['Kitchen renovation', [home], 'Alex Rivera', 5, false],
  ['Book club ideas', [], 'Sam Okafor', 9, true],
  ['Marketing plan', [work], 'Maya Chen', 14, false],
  ['Lisbon weekend', [travel], 'Alex Rivera', 40, false],
  ['Biology exam', [], 'Alex Rivera', 65, false],
].map(([title, labels, person, days, starred], index) => {
  const time = new Date(Date.now() - days * DAY).toISOString();
  return {
    id: String(index + 1).padStart(32, '0'),
    title: word(title),
    labels,
    createdBy: person,
    creationTime: time,
    lastModificationBy: person,
    lastModificationTime: time,
    starred,
    description: '',
    public: false,
    role: 'owner',
  };
});
const people = [
  { name: 'Alex Rivera', email: 'alex@example.com', role: 'owner' },
  { name: 'Maya Chen', email: 'maya@example.com', role: 'editor' },
];
const EDITS = [
  [
    /this\.maps=\[[\s\S]*?\],this\.labels=\[[^\]]*\]/,
    () =>
      `this.maps=${JSON.stringify(demoMaps)},this.labels=${JSON.stringify([travel, work, home])}`,
  ],
  [/\[\{name:"Cosme Editor"[\s\S]*?\}\]/, () => JSON.stringify(people)],
  [
    /firstname:"Costme",lastname:"Fulanito",email:"test@example\.com"/,
    () => 'firstname:"Alex",lastname:"Rivera",email:"alex@example.com"',
  ],
  [/isAdmin:!0/, () => 'isAdmin:!1'],
  [/title:"my map"/, () => 'title:window.tutorialTitle'],
  [/`<map name="[\s\S]*?<\/map>`/, () => 'window.tutorialMap'],
];
const withDemoData = (source) =>
  EDITS.reduce((text, [pattern, replacement]) => {
    if (!pattern.test(text)) {
      throw new Error(`The mock client no longer has ${pattern}`);
    }
    return text.replace(pattern, replacement);
  }, source);

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};
const startServer = () =>
  new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      const { pathname } = new URL(request.url, 'http://localhost');
      let file =
        pathname === '/stage.html' ? path.join(here, 'stage.html') : path.join(appDir, pathname);
      if (pathname.startsWith('/pictures/')) {
        file = path.join(clips, path.basename(pathname));
      }
      if (!existsSync(file) || statSync(file).isDirectory()) {
        file = path.join(appDir, 'index.html');
      }
      const isMock = path.basename(file).startsWith('mock-client-');
      response.writeHead(200, {
        'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      });
      response.end(isMock ? withDemoData(readFileSync(file, 'utf8')) : readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

// --- The director ------------------------------------------------------------------------------

const KEY_NAMES = { Delete: 'Delete', Enter: 'Enter', Tab: 'Tab' };

class Director {
  constructor(page, name) {
    this.page = page;
    this.name = name;
    this.app = page.frameLocator('#app');
    this.canvas = this.app.locator('mindplot-component');
    this.readUntil = 0;
    this.from = 0;
    /** What is said, and when, in seconds from the start of the chapter. */
    this.spoken = [];
  }

  stage(method, ...args) {
    return this.page.evaluate(([m, a]) => window.stage[m](...a), [method, args]);
  }

  open(url) {
    return this.stage('init', layout, url);
  }

  async openEditor() {
    await this.open(`/c/maps/${'1'.padStart(32, '0')}/edit`);
    await this.topic(1).waitFor();
    await this.app.getByLabel('vortex-loading').waitFor({ state: 'detached' });
    await sleep(1200);
  }

  topic(id) {
    return this.canvas.locator(`svg [test-id="${id}"]`);
  }

  /** A topic, by its English text. */
  text(text) {
    return this.canvas.getByText(word(text), { exact: true }).first();
  }

  /** A button, by the start of its English label (some add their shortcut), or by all of it. */
  button(name, exact = false) {
    return this.app.getByRole('button', {
      name: new RegExp(`^${label(name)}${exact ? '$' : ''}`),
    });
  }

  word(text) {
    return word(text);
  }

  label(text) {
    return label(text);
  }

  pause(ms) {
    return sleep(ms);
  }

  /** Starts a line of the dialogue, and returns how long it takes, in milliseconds. */
  speak(key, who) {
    const file = voiceOf(this.name, key, who);
    this.spoken.push({ file, at: (Date.now() - this.from) / 1000 });
    return durationOf(file) * 1000 + VOICE_GAP;
  }

  /**
   * Shows a caption, once the one before it has been read and said. When the newcomer asks
   * something first, the question is on screen until it has been said.
   */
  async say(key) {
    await sleep(Math.max(0, this.readUntil - Date.now()));
    const { ask } = dialogue[this.name][key];
    if (ask) {
      await this.stage('say', ask, '', true);
      await sleep(this.speak(key, 'ask'));
    }
    const [title, body] = captions[this.name][key];
    await this.stage('say', title, body);
    const reading = 1300 + `${title} ${body}`.split(' ').length * 270;
    this.readUntil = Date.now() + Math.max(reading, this.speak(key, 'guide'));
  }

  /** The dialogue of the opening and end cards. */
  async sayCard() {
    await sleep(500);
    for (const who of ['ask', 'guide']) {
      await sleep(this.speak('card', who));
    }
    await sleep(this.name === 'outro' ? 2000 : 300);
  }

  /** The slides of a card: each one stays while it is said, over a picture of the app. */
  async slides(list) {
    for (const [key, slide] of Object.entries(list)) {
      await this.stage('card', slideOf(slide));
      await sleep(350);
      await sleep(Math.max(2600, this.speak(key, 'guide')) + 250);
    }
  }

  async centre(locator, { dx = 0, dy = 0 } = {}) {
    const box = await locator.boundingBox();
    if (!box) {
      throw new Error(`${this.name}: ${locator} is not on screen`);
    }
    return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy };
  }

  async moveTo(locator, ms = 650) {
    await locator.waitFor();
    const { x, y } = await this.centre(locator);
    await this.stage('point', x, y, ms);
    await this.page.mouse.move(x, y, { steps: 3 });
    return { x, y };
  }

  async click(locator, ms) {
    const { x, y } = await this.moveTo(locator, ms);
    await sleep(120);
    await this.stage('ring');
    await this.page.mouse.click(x, y);
    await sleep(350);
  }

  async doubleClick(locator) {
    const { x, y } = await this.moveTo(locator);
    await this.stage('ring');
    await this.page.mouse.dblclick(x, y);
    await sleep(350);
  }

  /** Moves the pointer off what it has just clicked, so that it can be read. */
  async moveAside(dx, dy) {
    const { x, y } = await this.stage('pointer');
    await this.stage('point', x + dx, y + dy, 400);
    await this.page.mouse.move(x + dx, y + dy);
  }

  /** Drags a topic just above another one, so that it becomes its sibling. */
  async dragTopic(text, target) {
    const from = await this.moveTo(this.text(text));
    const box = await this.text(target).boundingBox();
    const to = { x: box.x + box.width / 2, y: box.y - 12 };
    await sleep(200);
    await this.stage('ring');
    await this.page.mouse.down();
    const steps = 28;
    for (let i = 1; i <= steps; i += 1) {
      const x = from.x + ((to.x - from.x) * i) / steps;
      const y = from.y + ((to.y - from.y) * i) / steps;
      await this.stage('point', x, y, 40);
      await this.page.mouse.move(x, y);
    }
    await sleep(500);
    await this.page.mouse.up();
  }

  /** Is `text` drawn above `other`? What a drag is expected to change. */
  async expectAbove(text, other) {
    const top = async (name) => (await this.text(name).boundingBox())?.y ?? NaN;
    await expect.poll(async () => (await top(text)) < (await top(other))).toBe(true);
  }

  type(text) {
    return this.page.keyboard.type(text, { delay: 65 });
  }

  async press(key, shown = KEY_NAMES[key] ?? key) {
    await this.stage('keys', [shown]);
    await sleep(180);
    await this.page.keyboard.press(key);
    await sleep(250);
  }

  async addTopic(key, text) {
    await this.press(key);
    await sleep(350);
    await this.type(word(text));
    await sleep(150);
    await this.press('Enter');
    await sleep(350);
  }

  async closePanel() {
    // The first Escape may only clear the panel's search.
    const open = this.app.locator('.MuiPopover-root:not(.MuiModal-hidden)');
    await expect(async () => {
      await this.page.keyboard.press('Escape');
      await expect(open).toHaveCount(0, { timeout: 600 });
    }).toPass({ timeout: 5_000 });
    await sleep(300);
  }

  async zoom(times, locator, offset) {
    const { x, y } = locator ? await this.centre(locator, offset) : { x: 960, y: 480 };
    await this.stage('zoom', times, x, y);
  }

  async finish() {
    await sleep(Math.max(600, this.readUntil - Date.now()));
  }
}

const cards = {
  intro: ({ title, body }) => `<img src="/logo.svg" alt=""><h1>${title}</h1><p>${body}</p>`,
  outro: ({ title, body, url, keys = [] }) =>
    `<img src="/logo.svg" alt=""><h1>${title}</h1>${url ? `<strong>${url}</strong>` : ''}${keys.length > 0 ? `<ul>${keys.map(([key, does]) => `<li><kbd>${key}</kbd>${does}</li>`).join('')}</ul>` : ''}<p>${body}</p>`,
};
/** A slide with the last picture of another chapter. */
const slideOf = ({ tag, title, body, picture }) =>
  `<div class="slide"><div><kbd>${tag}</kbd><h1>${title}</h1><p>${body}</p></div><img src="/pictures/${picture}.png" alt=""></div>`;
/** A chapter can be a card too, drawn as the last one. */
const cardOf = (name) => cards[name] ?? (chapters[name].card ? cards.outro : undefined);

// --- Recording ---------------------------------------------------------------------------------

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args]);
const clipOf = (name) => path.join(clips, `${name}.mp4`);
/** How a chapter ends: what the slides show. */
const pictureOf = (name) => path.join(clips, `${name}.png`);
const spokenOf = (name) => path.join(clips, `${name}.json`);

/** The clips to write once nothing is being recorded: ffmpeg would hold up the other chapters. */
const encode = [];

const record = async (browser, base, name) => {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    locale: locale === 'en' ? 'en-US' : locale,
    colorScheme: 'light',
  });
  await context.addCookies([{ name: 'jwt-auth-token', value: 'tutorial', url: base }]);
  await context.addInitScript(
    ([map, title, language]) => {
      window.tutorialMap = map;
      window.tutorialTitle = title;
      localStorage.setItem('locale', language);
      localStorage.setItem('guidedTour.maps', 'done');
      localStorage.setItem('guidedTour.editor', 'done');
    },
    [maps[name], word(titles[name] ?? mapTitle), locale],
  );
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  page.on('pageerror', (error) => console.warn(`${name}: ${error.message}`));
  await page.goto(`${base}/stage.html`);
  const director = new Director(page, name);
  rmSync(path.join(clips, `${name}-failed.png`), { force: true });
  const frames = path.join(clips, `${name}-frames`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  try {
    const card = cardOf(name);
    if (card) {
      await director.stage('card', card(captions[name]));
    } else {
      await chapters[name].setup(director);
      await director.stage('step', stepOf(name));
    }
    // Only the weights in use are loaded, so a card could be recorded before its own arrive.
    await page.evaluate(() =>
      Promise.all([500, 700, 800].map((weight) => document.fonts.load(`${weight} 40px Figtree`))),
    );
    const shots = [];
    await page.screencast.start({
      size: { width: 1920, height: 1080 },
      quality: 95,
      onFrame: ({ data, timestamp }) => {
        const file = path.join(frames, `${String(shots.length).padStart(5, '0')}.jpg`);
        writeFileSync(file, data);
        shots.push({ file, timestamp });
      },
    });
    const from = Date.now();
    director.from = from;
    if (card) {
      await director.sayCard();
      await director.slides(captions[name].slides ?? {});
    } else {
      await chapters[name].run(director);
      await director.finish();
    }
    const seconds = (Date.now() - from) / 1000;
    await page.screencast.stop();
    if (!card) {
      await page.locator('#window').screenshot({ path: pictureOf(name) });
    }
    // A frame comes only when the page changes: each one lasts until the next.
    const start = shots[0].timestamp;
    const scale = shots.at(-1).timestamp - start > seconds * 10 ? 1000 : 1;
    const at = shots.map(({ timestamp }) => (timestamp - start) / scale);
    const list = shots.map(
      ({ file }, i) =>
        `file '${file}'\nduration ${Math.max(0.001, (at[i + 1] ?? Math.max(seconds, at[i] + 0.1)) - at[i]).toFixed(4)}`,
    );
    writeFileSync(
      path.join(frames, 'list.txt'),
      `${list.join('\n')}\nfile '${shots.at(-1).file}'\n`,
    );
    encode.push(() => {
      ffmpeg(
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        path.join(frames, 'list.txt'),
        '-t',
        seconds.toFixed(3),
        '-vf',
        `fps=${FPS},scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        '14',
        clipOf(name),
      );
      rmSync(frames, { recursive: true, force: true });
    });
    writeFileSync(spokenOf(name), JSON.stringify(director.spoken));
    console.log(`${name}: ${seconds.toFixed(1)} s, ${shots.length} frames`);
  } catch (error) {
    await page.screenshot({ path: path.join(clips, `${name}-failed.png`) });
    throw new Error(`${name}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
};

const durationOf = (file) =>
  Number(
    execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
      { encoding: 'utf8' },
    ),
  );

/** Joins the chapters with a short cross-fade, and writes the chapter times. */
const join = () => {
  const missing = names.filter((name) => !existsSync(clipOf(name)) || !existsSync(spokenOf(name)));
  if (missing.length > 0) {
    console.log(`Not joined, still to record: ${missing.join(', ')}`);
    return;
  }
  let offset = 0;
  let last = '[0:v]';
  const times = [[0, names[0]]];
  const fades = names.slice(1).map((name, i) => {
    offset += durationOf(clipOf(names[i])) - FADE;
    times.push([offset, name]);
    const next = `[v${i}]`;
    const fade = `${last}[${i + 1}:v]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(3)}${next}`;
    last = next;
    return fade;
  });
  const lines = times.flatMap(([start, name]) =>
    JSON.parse(readFileSync(spokenOf(name), 'utf8')).map(({ file, at }) => ({
      file,
      at: start + at,
    })),
  );
  const voices = lines.map(
    ({ at }, i) => `[${names.length + i}:a]adelay=${Math.round(at * 1000)}:all=1[a${i}]`,
  );
  const length = offset + durationOf(clipOf(names.at(-1)));
  const mix = `${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad=whole_dur=${length.toFixed(3)}[voice]`;
  const file = path.join(
    out,
    `wisemapping-${video}-${locale}${layout === 'below' ? '' : `-${layout}`}.mp4`,
  );
  ffmpeg(
    ...[...names.map(clipOf), ...lines.map(({ file }) => file)].flatMap((file) => ['-i', file]),
    '-filter_complex',
    [...fades, ...voices, mix].join(';'),
    '-map',
    last,
    '-map',
    '[voice]',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-movflags',
    '+faststart',
    file,
  );
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  console.log(times.map(([s, name]) => `${clock(s)} ${name}`).join('\n'));
  console.log(`${file} (${clock(durationOf(file))})`);
};

if (!existsSync(path.join(appDir, 'index.html'))) {
  execFileSync(
    'yarn',
    ['vite', 'build', '--outDir', appDir, '--emptyOutDir', '--logLevel', 'error'],
    {
      cwd: path.dirname(here),
      stdio: 'inherit',
      env: { ...process.env, APP_CONFIG_TYPE: '' },
    },
  );
}
// It only reads the lines that changed.
execFileSync('uv', ['run', '--quiet', path.join(here, 'voice.py'), folder, locale], {
  stdio: 'inherit',
});
mkdirSync(clips, { recursive: true });
const server = await startServer();
const browser = await chromium.launch({ channel: 'chrome' });
const queue = names.filter((name) => only.includes(name));
const withSlides = queue.filter((name) => captions[name].slides);
const failures = [];
const recordAll = (list) =>
  Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let name = list.shift(); name; name = list.shift()) {
        await record(browser, `http://127.0.0.1:${server.address().port}`, name).catch((error) =>
          failures.push(error.message),
        );
      }
    }),
  );
await recordAll(queue.filter((name) => !withSlides.includes(name)));
// The slides show pictures of the other chapters.
await recordAll(withSlides);
await browser.close();
server.close();
encode.forEach((write) => write());
if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  join();
}
