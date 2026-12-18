# WiseMapping Frond End

WiseMapping Front End constitutes an integral component of the MindMap Open Source Project, which commenced its journey in 2010. However, until 2021, substantial architectural updates were sparse. In 2021, a pivotal initiative was undertaken to instigate significant transformations, aimed at revitalizing both the visual aesthetics and underlying technological framework of the project.

Within this repository, WiseMapping Front End encapsulates all user interface-related elements, comprising three principal modules:

- Web2D: A lightweight abstraction layer over SVG, facilitating chart rendering with elegance and efficiency.
- Mindplot: Comprising pure vanilla ES6 classes, this module assumes responsibility for rendering mind maps and facilitating seamless editing functionalities.
- Editor: REACT component wrapper on mindplot
- Webapp: A REACT application that serves as the cornerstone of the entire mind map editing experience, orchestrating a fluid and intuitive user interaction paradigm.

For those interested in delving deeper into the implementation details, the corresponding backend repository can be accessed at https://github.com/wisemapping/wisemapping-open-source.

## Getting started

Make sure you have NodeJs installed (version compatible with `package.json` engine), and yarn installed (`npm i -g yarn`).

```sh
nvm use
yarn install
```

Please refer to each package's Readme.md for anything specific to the package.

If you want to contribute, please check out [CONTRIBUTING.md](./CONTRIBUTING.md).

## Useful scripts

Each package might provide the following scripts. You can run these for all packages by running it from the root folder. Alternatively you can run it for a specific package by passing the `--scope` option.

### build

> Production builds

`yarn build`

## playground

> start a devServer with some browsable examples

`yarn playground --scope @wisemapping/web2d`
`yarn playground --scope @wisemapping/mindplot`

## test

> run all the tests

`yarn test`

> run only integration tests

`yarn test:integration`

> run only unit tests

`yarn test:unit`

The integration tests run on [Playwright](https://playwright.dev). Each package's `playwright.config.ts` builds what it tests (Storybook, the editor playground or the webapp), serves it on a fixed port (web2d 6106, mindplot 6107, editor playground 8081 and Storybook 6008, webapp 3000) and runs the specs in the installed Chrome. The HTML report is in `packages/<package>/playwright/report`.

## Image Snapshot Testing

The web2d, mindplot and editor specs compare page screenshots with committed baselines through Playwright's [`toHaveScreenshot`](https://playwright.dev/docs/test-snapshots). This is a relatively cheap way of identifying behavior changes. The baselines live in `packages/<package>/playwright/snapshots`; when a comparison fails, the expected, actual and diff images are in `playwright/test-results` and the HTML report. If the change is intentional, update the baseline and include it in the commit.

Colors, fonts and anti-aliasing differ between operating systems, so the baselines are rendered natively on macOS (headless Chrome) and only macOS matches them. The comparison runs with every `yarn test` (`test:integration` compares in verify mode).

Run snapshot tests: `yarn workspace @wisemapping/editor test:visual` (also `@wisemapping/web2d` and `@wisemapping/mindplot`)  
If anything changed, and the change was intentional, update the snapshots, review the changed images and commit them to source control.  
Update snapshots: `yarn workspace @wisemapping/editor test:visual:update`

# Members

## Founder

- Paulo Veiga <pveiga@wisemapping.com>

## Past Individual Contributors

- Ezequiel Bergamaschi <ezequielbergamaschi@gmail.com>

## License

The source code is Licensed under the WiseMapping Open License, Version 1.0 (the “License”);
You may obtain a copy of the License at: [https://github.com/wisemapping/wisemapping-open-source/blob/develop/LICENSE.md](https://github.com/wisemapping/wisemapping-open-source/blob/develop/LICENSE.md)
