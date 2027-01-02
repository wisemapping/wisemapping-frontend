# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

Yarn 4 + Lerna monorepo (workspaces under `packages/*`), Node `>=24`. Versioning is `independent` per package. The four packages form a layered stack — changes lower in the stack must be rebuilt before consumers pick them up:

- `packages/web2d` — thin SVG abstraction layer; foundation for rendering.
- `packages/mindplot` — vanilla ES6/TS canvas library that renders and edits mind maps. Depends on `web2d`. No React.
- `packages/editor` — React component wrapper around `mindplot`. Built with Vite as a UMD+ESM library (`dist/editor.{es,umd}.js`). MUI v9 + Emotion.
- `packages/webapp` — the React application (Vite, react-router 7, MUI v9, react-query). Consumes `@wisemapping/editor`. Talks to the backend at `wisemapping-open-source` (separate repo); base API URL is configured via `API_URL` env var.

Each package declares every dependency its code, configs and scripts use (ESLint plugins, Jest presets and environments, Babel presets, `@types/*` named in its tsconfig `types`, CLIs in its scripts), even when another package declares it too: Yarn installs one copy, and nothing relies on hoisting. The root declares only what the root uses (its ESLint config and Vercel functions, lerna, husky, lint-staged, prettier, `scripts/`).

Top-level extras:

- `middleware.ts` — Vercel Edge middleware that intercepts `/c/maps/:id/public` and proxies/handles 410 (deleted map) responses against `API_URL`; an old link with the number of a map goes on to its hash.
- `api/sitemap.ts` — Vercel serverless sitemap.
- `vercel.json` — deploy config; the webapp is the deployable unit.

## Common commands

Run from repo root unless noted. `lerna run X` fans out to every package; use `--scope @wisemapping/<pkg>` to target one.

```sh
nvm use
yarn install

yarn build                                       # build all packages
yarn lint                                        # eslint across all packages
yarn lint:fix
yarn test                                        # all tests (unit + integration)
yarn test:unit
yarn test:integration

# Single package
yarn workspace @wisemapping/mindplot test:unit
yarn workspace @wisemapping/editor build
yarn workspace @wisemapping/webapp dev          # vite dev server on :3000

# Playgrounds (browsable examples for lib packages)
yarn playground --scope @wisemapping/web2d
yarn playground --scope @wisemapping/mindplot

# Single Jest test file (mindplot/editor)
cd packages/mindplot && yarn jest test/unit/path/to/file.test.ts
```

Every package's integration tests run on Playwright (see Playwright tests below), against a static build that its `playwright.config.ts` builds and serves itself: Storybook for `web2d`, `mindplot` and the `editor` (which also has its playground, `test/playground`), and the app itself for the `webapp` (with the mock client). Ports: web2d 6106, mindplot 6107, editor playground 8081 + storybook 6008, webapp 3000.

## Types: strictness, `undefined` and `null`

Every package (and its Playwright and Storybook type checks) extends `tsconfig.strict.json` (root): `strict` plus `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature` (a key from an index signature is read `obj['key']`), `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`. Change the checks there, for all packages at once; a package's own tsconfig only adds what is specific to it (web2d: `verbatimModuleSyntax`, `isolatedDeclarations`). An unused parameter that a signature needs is prefixed with `_`.

**`undefined` is "absent"; `null` only where something outside our code defines it.**

- Our own types, parameters, fields and return values express absence with `undefined`: optional properties and parameters (`name?: string`), "not found" / "not set" results (`findTopic(id): Topic | undefined`), fields not set yet, a value cleared. Not `null`, and not both (`T | null | undefined`).
- `null` stays where an API we do not own defines it, and is converted at that boundary (`?? undefined`) before it enters our model: DOM APIs (`getAttribute`, `querySelector`, `parentElement`), `JSON.parse` and backend payloads that send `null`, third-party APIs that take or return `null`. React keeps its own: element refs (`useRef<HTMLDivElement>(null)`) and a component rendering nothing (`return null`).
- With `exactOptionalPropertyTypes`, an optional property written `undefined` on purpose (cleared, or copied from a value that may be missing) is typed `?: T | undefined`; otherwise leave the key out.
- Checks match the type: `x === undefined` / `x !== undefined`, `x ?? fallback`, `x?.y`; `=== null` only on a boundary value typed `| null`. No loose `== null` / `!= null`: a value is never both.

## Map layouts (mindplot)

A layout (`mindmap`, `tree`, `list`, `timeline`, `fishbone`) is one class that extends `AbstractLayout`, in a folder with its name in `packages/mindplot/src/components/layout/`, with all its own code. Nothing outside asks which layout a map has, the editor included. `AbstractLayout` does not compile until the layout has all of its layers:

- **`sorters`**: where the topics go: always the two together, the one of the central topic and the one of the rest (`LayoutSorters`).
- **`strategy`**: what the canvas asks of it, a `LayoutStrategy`: where the lines join the topics, which line is drawn and how it bends, the collapse button, the drop search and the drag shadow, the arrow keys, the add buttons, and the sides the children read in (`childrenBySide`: a topic moves up and down within its side, and the outline reads one side after the other). Only `mindmap/sides.ts` knows that the parity of a main topic's order is its side.
- **`renumber`** and **`layout`**: the orders of a map that comes from another layout, and the pass that places the topics. `ContiguousLayout` has both for the layouts whose main topics are a single sequence: all but the mind map.

The folders have the same classes, without the name of the layout: `Layout`, `Strategy`, its drop search, and `Sorter`, or `CentralSorter` and `TopicSorter` when the two are different. Who imports one from outside gives it the name (`import FishboneLayout from './fishbone/Layout'`).

The timeline and the fishbone share `layout/spine/`: main topics in turns over and under a line that comes out of the central one, each with its branch as a list. What several layouts use is in `layout/` and `layout/strategy/`.

`LAYOUTS` (`layout/layouts.ts`) is a `Record` keyed by the layout type, as `LAYOUT_ORIENTATION` is, so a type without its layout does not compile. Something new that differs by layout is a member of the strategy, not an `if` on the layout in `Topic`, `TopicConnection` or `DragTopic`. A new layout also needs the lines it bends in another way in web2d (`types.ts`, the line geometry), its option in the editor's layout selector, and its value in the API: `mindmap.xsd`, `MapLayout` and `MindmapReader`, released first.

## The preview of a map (mindplot)

`createMapPreview(xml, options)` (`packages/mindplot/src/components/preview/mapPreview.ts`) gives a small, simplified SVG of a map from its XML, without a canvas. Outside the editor, import it by path and not from the barrel, and show the SVG in an `<img>`. A map that is too big, or that can not be read, comes back as `skipped`.

The box of a link to a map (the tooltip of its icon, in `WidgetBuilder`, and the link panel of the editor) shows it. The host gives the XML with `fetchLinkedMap`, from `GET /maps/{id}/document/preview`: the same format without what is not drawn, which the API removes in `MapPreviewDocument.java`. When the preview starts to draw something else, or deeper than two levels, keep it there too and release the API first.

The map list of the webapp shows it too, in both of its views (`classes/map-picture/`), the thumbnails, which it opens with, and the rows of the list: only for the maps on the screen, two requests at a time, and once for each version of a map, as its XML stays in `sessionStorage` until the tab closes or the user signs out.

It draws the sticky notes too, sized and coloured by `stickyNoteLook`, as on the canvas.

It only owns the size of the text and how the SVG is written. The loader, the themes, the layout and the geometry of the lines are those of the editor, so they take what they need of a topic as a narrow type (`StyledTopic`, `ConnectedTopic`) and not as `Topic`, and what both draw lives in modules without the canvas (`LineType`, `connectionWidth`, `topicBox`, `boundaryBox`, `shape/shapeArc`, `layout/layoutInput`). `test/unit/preview/preview-matches-editor.test.ts` puts the same maps through both, and `preview-imports.test.ts` fails when the preview reaches the canvas.

## The width of a topic (mindplot)

A topic is as wide as its longest line, unless somebody gave its text a width (`textWidth`, limits in `textWidth.ts`): then the text wraps at it, and the height follows. It is of the text and not of the topic, so an icon or another shape does not change the lines. Wrapping never adds line breaks to the text of the map: `wrapLine` (web2d) works out the lines, for the canvas and for the preview, and the text editor takes the same width.

The handle is `TopicWidthHandle`, the drag `TopicWidthDrag` (one command, on release), and how much the topic grows as its edge moves is `widthPerStep` of the layout's strategy. A double click on the handle, or "Automatic width" in the style panel, takes the width away.

## Where the tasks are summed up (mindplot)

`taskProgressOf` (`model/taskProgress.ts`) works out the progress a topic shows; it is never stored. The map says which topics sum up the tasks under them, with the checkbox of the Task panel (`Mindmap.isTasksToCentral`, the `tasksToCentral` attribute of `<map>`):

- **Off, the default**: only a topic that is a task itself. The others show nothing, and are gone through: the tasks under them count in the nearest task above.
- **On**: every topic with tasks under it, as far as the central one. It can not be turned off for one topic, so the Task switch of those is disabled.

## A change of the map has one path (mindplot)

Every change, of this person or of somebody else, with one tab or with several, goes through the same steps; a command never touches the canvas:

1. A `Command` changes a **copy of the data** (`change(mindmap, canvas)`, `components/commands/`). It reads `canvas` only for what is shown and is not in the map, such as what the theme gives.
2. `DesignerActionRunner` works out the `RemoteAction` from the map before and after (`describeChange`, limited to the `ChangeScope` that `StandaloneActionDispatcher` gives), and adds it to the `EditedMap`. The undo is the action that goes back.
3. `RemoteChanges.apply` draws the difference, with the same code for the actions that come from others.
4. `actionDone` tells it to whoever saves: the browser by REST with one tab, the API with several. Only this step differs.

What is only the view of this person (selection, centring, what a viewer collapses) goes in `prepare` and `finish` of the command. A map that is only viewed takes no change.

## The map model has a copy in Java

While several tabs have a map open, the API (`wisemapping-open-source`) receives each action, plays it on its own copy of the map, and saves the XML. Every browser plays the same actions on its own. They all must end with the same map, so the API's package `com.wisemapping.mindmap.live` (in `wise-api/src/main/java`) is a **1:1 copy of this repo's model, and this repo is the source of truth**: a change starts here and is then copied there, never the other way round.

**When it applies.** You changed one of the files on the left, or what one of them reads, writes or applies:

| Here (`packages/mindplot/src/components/`)                                                                                                                                                                                                                    | In the API (`mindmap/live/`)                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `model/Mindmap.ts`, `model/IMindmap.ts`; `normalized`, `renumber` and `putInOrder` of `remote/RemoteAction.ts`                                                                                                                                                | `LiveMindmap`                                                 |
| `model/NodeModel.ts`, `model/INodeModel.ts`                                                                                                                                                                                                                   | `LiveTopic`                                                   |
| `CONTENT_KEYS` of `model/MindmapDiff.ts`                                                                                                                                                                                                                      | `ContentKey`                                                  |
| `model/CanvasStyleType.ts`, `Mindmap.setCanvasStyle`                                                                                                                                                                                                          | `CanvasStyle`                                                 |
| `model/{Feature,Note,Link,Task,SvgIcon,EmojiIcon}Model.ts`, `model/FeatureModelFactory.ts`, `isMapId` of `model/mapLink.ts`                                                                                                                                   | `LiveFeature`                                                 |
| `model/RelationshipModel.ts`, `relationshipKey` of `model/MindmapDiff.ts`                                                                                                                                                                                     | `LiveRelationship`                                            |
| `model/StickyNoteModel.ts` (`STICKY_NOTE_KEYS`: what of a note a change may say)                                                                                                                                                                              | `LiveStickyNote`, `StickyNoteKey`                             |
| `persistence/XMLSerializerTango.ts` (`loadFromDom`), `Pela2TangoMigrator.ts`, `TopicAttributeTypes.ts`, the limits of `textWidth.ts` and the lists it uses (themes, layouts, shapes, fonts, `LineType`, strokes), `progressOfIcon` of `model/taskProgress.ts` | `MindmapReader`                                               |
| `persistence/XMLSerializerTango.ts` (`toXML`)                                                                                                                                                                                                                 | `MindmapWriter`                                               |
| `persistence/iconToEmoji.json`                                                                                                                                                                                                                                | `src/main/resources/mindmap/iconToEmoji.json` (the same file) |
| `RemoteAction` and `playInto` of `remote/RemoteAction.ts`                                                                                                                                                                                                     | `MapAction`, `ActionPlayer`                                   |
| The commands of `ActionDispatcher.ts`, and what the scopes of `StandaloneActionDispatcher.ts` say each one changes                                                                                                                                            | `ActionType`                                                  |
| `remote/TopicLock.ts`                                                                                                                                                                                                                                         | `collaboration/LiveMap` (`isLocked`, `lock`)                  |

**The rules of the copy:**

1. **Same result, character by character.** For the same map and the same actions, both write the same XML: same attributes, in the same order, with the same escapes. The order of the attributes is that of `toXML`.
2. **Same steps, in the same order.** `ActionPlayer.play` follows `playInto` step by step. Do not reorder, merge or "improve" a step on one side only: with two people editing, the order is what decides the result.
3. **The same tolerance.** What the loader ignores (an unknown theme, a corrupted position, a second task), Java ignores too, with the same default; what makes it fail makes Java fail (`UnsupportedMapException`, and the map is then edited by one person at a time). Numbers are read as `parseInt` and `Number` do, not as `Long.parseLong` does.
4. **Nothing from outside.** Playing an action depends only on the map and the action, and the id given to a topic that comes without one, or with a repeated one, only on the document: no clock, no random, no language, no order of a `HashMap`, no canvas (sizes and positions the layout works out).
5. **An action says results, not gestures.** "Topic 5 is bold", never "toggle bold"; it is named by its type, and `ActionType` lists all that the type may change. The API refuses an action that changes anything else.
6. **What a missing thing means is part of the rule.** A topic, a parent or a relationship that somebody else deleted is skipped in the same step on both sides.
7. **`undefined` here is `null` there**, and an absent property is a key that is not in the topic's content. An empty string is not the same as an absent one where the serializer tells them apart.
8. **One place for each thing.** Each Java class names in its javadoc the TypeScript it copies. Keep that, and the same names for the same things, so that both can be read side by side.

Known difference: only the browser turns the full url of a map of its own server into a link by id (`ownMapIdOfUrl`; for now only for the number of an old map), as the API does not know that address.

**How to bring a change to the API.** Follow this as a prompt:

> The model of the map changed in `wisemapping-frontend`. Bring the change to its Java copy in `wisemapping-open-source`.
>
> 1. Take the diff of the files in the table above since the last sync. For each one, open the Java class of its row, and list what changes: a property, an attribute of the XML, a value of a list, a check of the loader, a step of `playInto`, a command.
> 2. Make the same change in the Java class, following the rules of the copy. A new property of a topic goes in `ContentKey`, `MindmapReader`, `MindmapWriter` (in its place among the attributes) and the `ActionType` of the command that changes it. A new feature goes in `LiveFeature`. A new command goes in `ActionType`, with only what it changes.
> 3. Make the shared cases cover it: add it to `randomEdit` (of a sticky note, `randomStickyNoteEdit`) in `packages/mindplot/test/unit/designer/random-edits.ts`, a new command also to `command-cases.ts` there, and, when it is about old or damaged maps, to `RARE` in `java-contract.test.ts`. A case that would pass without the change does not cover it.
> 4. Write the cases again with `yarn workspace @wisemapping/mindplot contract:update`, and look at the diff of `packages/mindplot/test/contract/`: the results may only change in what the change is about.
> 5. Copy those files, unchanged, to `wise-api/src/test/resources/mindmap-contract/`, and `iconToEmoji.json` to its place if it changed.
> 6. In the API, run `cd wise-api && mvn test -Dtest=MindmapContractTest`, and fix the Java code until it passes. Never edit a case, nor an expected result, to make it pass.
> 7. If the change also needs `wise-api/src/main/resources/mindmap.xsd` or the validators, do it too. Commit in both repos, and release the API first: it refuses an action that it does not know.

A change to these files is not finished until `java-contract.test.ts` here and `MindmapContractTest` there pass with the same cases.

## Bundle size

The webapp resolves `@wisemapping/editor`, `mindplot` and `web2d` to their sources (`vite.config.mts` aliases), and the editor and mindplot barrels can not be tree-shaken: one value import of `@wisemapping/editor` or `@wisemapping/mindplot` puts the whole editor (about 1.3 MB) in that chunk. So:

- Outside the editor page, import an editor module by path (`@wisemapping/editor/components/editor-loading-skeleton`, `@wisemapping/editor/theme/dialog`), use `import type` for types, and load anything that needs the editor with `React.lazy` / `import()` (the export and import dialogs do). `test/unit/bundle/entry-imports.test.ts` fails, naming the chain, when the entry or the map list reaches a barrel.
- Large libraries used by one action load on demand: jspdf and html2canvas on PDF export, emoji-picker-react when a picker opens, each locale's messages when it is the user's (English is bundled as the fallback; route loaders preload the user's locale so the first paint is translated).

## Phones and tablets (editor on the web)

`isTouchDevice()` (mindplot: a coarse pointer, or an iPad, which says it is a Mac) decides it, read once as `Capability.isMobile`. The desktop keeps its toolbars and popovers; a touch screen gets its own around the same actions, so an action added for the desktop needs a place there too:

- **One path for the fingers.** `TouchGestures` (mindplot) turns them into the mouse events the canvas already listens to: a finger that rests on a topic (400 ms) drags it, a double tap is a double click, two fingers zoom. A swipe pans. Do not add a touch version of what the mouse does in `Topic` or `DragTopic`.
- **One bar, at the bottom** (`components/touch/map-dock.tsx`), which follows the selection: a topic, several, a relationship, the text being typed, or the map. A tablet has the map tools in the app bar. What does not fit in the app bar goes in its More menu.
- **Panels open in a bottom sheet**, the same panels as the desktop's popovers; one that must look different there uses `@container sheet (...)`.
- What the desktop does only with a key or a modifier has a button: `editSelectedTopic`, `setMultiSelecting`, `startRelationship`, `insertNewLine`.
- `playwright/playground/touch.spec.ts` runs each test on a phone and on a tablet, with touches sent to the browser.

## i18n

`editor` and `webapp` use `react-intl` with FormatJS AST compilation. Source of truth is `lang/en.json`; other locales (es, fr, de, zh, zh-CN, ru, uk, ja, pt, it, hi, ar, vi) are compiled into `src/compiled-lang/` at build time. Workflow:

```sh
yarn workspace @wisemapping/editor i18n:extract   # regenerate en.json from source
yarn workspace @wisemapping/editor i18n:compile   # produce compiled-lang/*.json
```

`i18n:compile` runs automatically as part of `build`. Adding a locale requires editing both `i18n:compile` scripts (editor + webapp) since the language list is hardcoded.

## Styling (Material UI)

`webapp` and `editor` use MUI v9 with its default engine, Emotion. Every style goes through one of these, chosen by scope (MUI's own guidance: [How to customize](https://mui.com/material-ui/customization/how-to-customize/), [Theme components](https://mui.com/material-ui/customization/theme-components/), [Dark mode](https://mui.com/material-ui/customization/dark-mode/)):

| Scope                                                                               | Use                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| One instance, a one-off tweak                                                       | the `sx` prop, with theme tokens (`color: 'text.secondary'`, `mt: 2`, breakpoints)                                                                                                                                                                     |
| A component reused, or styled from props                                            | `styled()` from `@mui/material/styles`, in the folder's `styled.ts`; `shouldForwardProp` keeps style-only props off the DOM                                                                                                                            |
| Every instance of an MUI component, or a look shared by several (dialogs, cards...) | the theme: `components.MuiX.styleOverrides` and `variants` (not `ownerState` callbacks, which MUI deprecated). A look shared by the webapp and the editor is defined once in `packages/editor/src/theme/` and imported by path (see `theme/dialog.ts`) |
| Dark and light                                                                      | theme tokens (`palette.*`); for a style that differs by mode use `theme.applyStyles('dark', {...})`, not `theme.palette.mode ===` in a component. New code does not read the mode                                                                      |

Project rules (our decisions, not MUI's):

- **One mechanism.** MUI documents Emotion's `css` prop and styled-components as valid, but we keep to `sx` and `styled()`. Do not add new `css=` props, `styled-components` (a second CSS-in-JS runtime in the bundle), the `withEmotionStyles` HOC or `useClasses`/`useStyles`; when touching a file that has them, migrate what you touch.
- **Tokens, not literals.** Spacing through `theme.spacing` / the `sx` spacing shorthand, colours through `palette` (no hex in components, apart from brand assets), radii and shadows from the theme. No `style={{}}`.
- **Styles live next to the component** in `styled.ts` (or `style.ts`), not inline in a 100-line JSX; an `sx` with more than a few rules becomes a `styled()` component.
- **Imports by path** (`@mui/material/Button`, `@mui/icons-material/Delete`), never from the package barrel.
- **Current MUI API**: `slotProps` (not `InputProps`/`inputProps`/`InputLabelProps`), `onKeyDown` (not `onKeyPress`), no `defaultProps` on components.

User-visible text always goes through react-intl (see i18n above): no English literals in JSX, `title`/`label`/`placeholder`/`aria-label`/`alt` props, or error messages.

## Image-snapshot tests

The web2d, mindplot and editor Playwright specs compare their screenshots with committed baselines through `toHaveScreenshot` (`storybook.expectScreenshot('name')`, the editor's `mapEditor.expectScreenshot('name')`). Baselines live in `packages/{web2d,mindplot,editor}/playwright/snapshots/<spec>/<name>.png`; a failed comparison leaves the expected, actual and diff images in `playwright/test-results/` and the HTML report (`playwright/report/`), both git-ignored. **Baselines are rendered natively on macOS** (headless Chrome). Fonts and anti-aliasing differ between operating systems, so another OS does not match them.

```sh
yarn workspace @wisemapping/editor test:visual          # verify: fails on a diff or a missing baseline
yarn workspace @wisemapping/editor test:visual:update   # write missing / changed baselines
# same for @wisemapping/web2d and @wisemapping/mindplot
```

- Visual regression is part of the normal run: `test:integration` (and so `yarn test` and the pre-push hook) compares in `verify` mode. `test:visual` runs the same specs with `VISUAL_SNAPSHOTS=verify`; `test:visual:update` with `VISUAL_SNAPSHOTS=update`. The editor's visual suite is its `playground` project; its `storybook` project's smoke specs take no snapshots.
- After an intended visual change, regenerate the affected baselines with `test:visual:update`, review every changed PNG (`git status`, open the old and new image, or the diff in `playwright/test-results/` from the failing verify run) and commit them with the code. `update` only rewrites the baselines that differ; to drop obsolete ones, delete the spec's snapshot folder before updating.
- Threshold (each package's `playwright.config.ts`): a snapshot fails when more than 10 pixels differ, with a per-pixel YIQ tolerance of 0.01, which still flags a darker shade of the same colour. Playwright stops CSS animations and transitions and hides the caret, and compares once two screenshots in a row are the same. The editor's `mapEditor.expectScreenshot` also moves the pointer off the page (a real pointer leaves the last-clicked control in its hover state), waits for the page markup, shadow roots included, to stay the same for 600 ms, hides MUI hover tooltips, click ripples, overlay scrollbars and the saving status (`playwright/screenshot.css`, given as `stylePath`, during the capture only), and paints the third-party emoji-picker grid black (`mask`).
- The specs also fail on the page's `console.error`, `console.warn` and uncaught errors: an automatic Playwright fixture. The editor allows the warnings its pages log on purpose (`ALLOWED_WARNINGS` in `playwright/fixtures.ts`), and a test that provokes one declares it with `pageConsole.expectWarning(text)`, which also fails the test if it is not logged.

## Playwright tests

The integration specs moved from Cypress to Playwright, one package at a time. Each package has its `playwright.config.ts`, its fixtures (`playwright/fixtures.ts`: `storybook` in web2d and mindplot, `mapEditor` and `storybook` in the editor, `app` and the `signedIn` option in the webapp) and its specs, written to Playwright's practices rather than ported from Cypress line by line:

- **The config owns the server.** `webServer` builds a static Storybook (the editor's playground with `vite.playground.config.mts`, the webapp into `dist-e2e`) and serves it with `vite preview` on the package's port, so no `start-server-and-test`. A static build loads each page as plain files, with no on-demand compilation, dependency re-optimization or hot-reload client: the web2d run takes half the time of one against `storybook dev`, and nothing changes under a test. The editor's playground and the webapp are built with React's development bundle (`NODE_ENV=development`), so React's warnings still reach the console check; the webapp's `vite.config.mts` serves `/sitemap.xml` from the preview server too.
- **Fixtures, not helpers or hooks.** A fixture opens a story by id and args (`storybook.open('shapes-arcline--width', { visibility: true })`), waits for it to render, scopes queries to the story (`storybook.root`) and takes the screenshot. The console check is an automatic fixture. Each test gets a fresh page, so tests run in parallel (`fullyParallel`).
- **Web-first assertions, no manual waits.** `toHaveCount`, `toHaveAttribute`, `toHaveText` (with `locator.filter()` to narrow a list) retry until they pass; `expect.poll` only for values computed in the test. No `waitForTimeout`.
- **User-facing locators and real input**, where the markup allows: `getByRole`, `getByTestId`, and `click`, `hover`, `page.keyboard` and `page.mouse` rather than `dispatchEvent` or calling the designer. SVG shapes have no role, so they are located by element (`storybook.root.locator('path')`); mindplot marks its icons with a plain `test-id` attribute (`locator('[test-id="topic-link-icon"]')`, not `getByTestId`). Real input reaches what a user reaches: a MUI popover's backdrop covers the page, so a test closes the panel (Escape) before it clicks the map, where Cypress's `force` clicked through.
- **The installed Chrome** (`channel: 'chrome'`), a 1000x660 viewport, retries and traces on CI only (`trace: 'on-first-retry'`), and the HTML report for screenshot diffs.
- **Linted** with `eslint-plugin-playwright`'s recommended rules (`playwright/**` in the package's ESLint config and lint-staged), and type checked (`tsc -p playwright`, part of `yarn lint`).
- **Pages taller than 16,384 px** (2^14) are compared in bands: Chrome captures at most that height in one screenshot, and a full-page capture past it starts over from the top of the page. `storybook.expectScreenshot` splits such a page into `<name>-1.png`, `<name>-2.png`, ... (mindplot's layout suite is 30,614 px).
- **Stories are fixed, not worked around.** A story that a real interaction breaks gets what it lacks (mindplot's lone-topic story now gives the text editor the designer methods it calls), so the test drives it with real input; a test is never skipped for it.
- **Stable before it lands:** run the specs with `--repeat-each=5`; a migrated suite has no flaky test. Keep the existing baselines when the screenshot is the same page at the same size (web2d's 63 and 15 of mindplot's 16 moved unchanged; mindplot's layout suite became two full-width bands whose first 1,000 px match the old baseline exactly), and regenerate only what really differs.

## Contributing flow

Branch from `develop` (not `main`) using `feature/*` or `bugfix/*`. Husky pre-commit runs `lint-staged` (eslint per package + `prettier --check`) on the staged files; pre-push runs `yarn lint && yarn test`. Don't bypass these — CI runs the same checks.

The pre-commit hook only checks, it does not fix: a lint or formatting error refuses the commit and leaves the index and working tree as they were. Fix them with `yarn lint:fix` (or `cd packages/<pkg> && npx eslint --fix <files>`) and `npx prettier --write <files>`, re-stage and commit again. Being check-only lets it run with `--no-stash`: lint-staged's backup would go to `git stash`, which every worktree of the repo shares, so parallel commits in different worktrees raced on it. `yarn test:precommit` (`scripts/test-precommit-concurrency.sh`) commits concurrently in several worktrees of a scratch repo to prove the hook neither loses changes nor touches `git stash list`.
