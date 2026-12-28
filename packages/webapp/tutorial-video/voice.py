# /// script
# requires-python = ">=3.10,<3.15"
# dependencies = ["kokoro-onnx==0.7.0", "soundfile"]
# ///
"""Reads <folder>/dialogue.<locale>.json aloud, into out/voice/<folder>/<locale>/<chapter>-<cue>-<who>.wav.

    uv run voice.py . en es
    uv run voice.py introduction en es

It runs on this computer, with the open Kokoro model (Apache 2.0): the first time it downloads it,
about 350 MB. A line is only read again when its text or its voice changes.
"""

import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).parent
OUT = HERE / "out" / "voice"
MODEL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
VOICES = {
    "en": {"lang": "en-us", "guide": ("af_heart", 1.0), "ask": ("am_michael", 1.05)},
    "es": {"lang": "es-419", "guide": ("ef_dora", 1.0), "ask": ("em_alex", 1.05)},
}
# How a word is said, where the voice would read it wrong.
SAID = {
    "en": {"PDF": "P D F", "Kyoto": "Kioto", "wisemapping": "Wise Mapping"},
    "es": {
        "PDF": "pe de efe",
        "Enter": "énter",
        "clic": "clik",
        "WiseMapping": "guáis máping",
        "wisemapping": "guáis máping",
        "X Mind": "equis máind",
        "Mind Manager": "máind mánayer",
        "Free Mind": "frí máind",
    },
}


def model_file(name: str) -> str:
    file = OUT / "model" / name
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        part = file.with_suffix(".part")
        urllib.request.urlretrieve(MODEL + name, part)
        part.rename(file)
    return str(file)


def trimmed(sound: np.ndarray, rate: int) -> np.ndarray:
    """Without the silence around it, so that the pauses are those of the recorder."""
    loud = np.flatnonzero(np.abs(sound) > 0.01)
    margin = int(rate * 0.04)
    return sound[max(0, loud[0] - margin) : loud[-1] + 3 * margin]


def levelled(sound: np.ndarray) -> np.ndarray:
    """Both voices as loud as each other."""
    gain = 0.08 / np.sqrt(np.mean(sound**2))
    return sound * min(gain, 0.95 / np.abs(sound).max())


kokoro = Kokoro(model_file("kokoro-v1.0.onnx"), model_file("voices-v1.0.bin"))
video = sys.argv[1] if len(sys.argv) > 1 else "."
for locale in sys.argv[2:] or VOICES:
    settings = VOICES[locale]
    folder = OUT / video / locale
    folder.mkdir(parents=True, exist_ok=True)
    done_file = folder / "done.json"
    done = json.loads(done_file.read_text()) if done_file.exists() else {}
    total = 0.0
    for chapter, cues in json.loads((HERE / video / f"dialogue.{locale}.json").read_text()).items():
        for cue, lines in cues.items():
            for who, text in lines.items():
                for written, said in SAID[locale].items():
                    text = text.replace(written, said)
                voice, speed = settings[who]
                name = f"{chapter}-{cue}-{who}"
                file = folder / f"{name}.wav"
                made_from = [text, voice, speed, settings["lang"]]
                if done.get(name) != made_from or not file.exists():
                    sound, rate = kokoro.create(text, voice=voice, speed=speed, lang=settings["lang"])
                    sf.write(file, levelled(trimmed(sound, rate)), rate)
                    done[name] = made_from
                    done_file.write_text(json.dumps(done, ensure_ascii=False, indent=1))
                total += sf.info(file).duration
    print(f"{locale}: {total:.0f} s of voice in {folder}")
