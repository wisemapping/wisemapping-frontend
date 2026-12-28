# Videos

`record.mjs` records the "Make your first mind map" video in English and Spanish. It drives the real
webapp, built with the mock client, so it needs no backend and shows no real account. When the UI
changes, run it again.

The video in `introduction/` explains what a mind map is, presents WiseMapping and shows it. It has its own
chapters, maps and texts, and the rest is shared: add `--video=introduction` to the commands below.

```sh
cd packages/webapp
node tutorial-video/record.mjs --locale=en
node tutorial-video/record.mjs --locale=es
node tutorial-video/record.mjs --locale=es --only=style,share   # some chapters, then joins them all
```

It needs `ffmpeg`, `uv` and Google Chrome. The first time it downloads the voices (about 350 MB). The videos go to `tutorial-video/out/`, which git ignores. The
app is built there once: delete `out/app` to record the current code.

| File                     | What it has                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `captions.<locale>.json` | The text on screen, and the words of the example map                               |
| `dialogue.<locale>.json` | What is said: a newcomer asks (`ask`), a guide answers (`guide`)                   |
| `voice.py`               | Reads the dialogue aloud on this computer, with the open Kokoro model              |
| `chapters.mjs`           | What happens in each chapter. Labels are in English, looked up in `lang/*.json`    |
| `maps.mjs`               | The map each chapter starts from; chapters record on their own, three at a time    |
| `stage.html`             | The frame around the app: captions, pointer, key caps, zoom, opening and end cards |

For another language, add its `captions.<locale>.json` and `dialogue.<locale>.json`, and its voices in `voice.py`. A chapter fails, with a screenshot in `out/`,
when a step does not have the result it should.

The help menu of the maps list links to the videos on the WiseMapping YouTube channel
(`src/components/maps-page/help-menu`). YouTube cannot replace a video: after uploading a new one,
change its address there.
