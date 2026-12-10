"""Make the narration: one clip per sentence with Kokoro (offline voice).

Outputs:
  audio/vo.wav  the full narration (24 kHz mono)
  data/vo.js    sentence and word start/end times, used by the film

Word times are estimated from letter counts inside each sentence, because
Kokoro gives no word timings. Speed is tuned until the total is 105-110 s.
"""
import json, os, re, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICE_DIR = os.environ.get("VOICE_DIR", "/tmp/claude-0/s/783082266256/scratchpad/voice")
VOICE = "am_michael"
SR = 24000
GAP_SENT = 0.17
GAP_BEAT = 0.36
TARGET = (105.0, 110.0)

script = json.load(open(os.path.join(ROOT, "vo/script.json")))
kok = Kokoro(os.path.join(VOICE_DIR, "kokoro-v1.0.onnx"),
             os.path.join(VOICE_DIR, "voices-v1.0.bin"))


def trim(a, thr=0.01):
    idx = np.where(np.abs(a) > thr)[0]
    if len(idx) == 0:
        return a
    return a[idx[0]: idx[-1] + 1]


def build(speed):
    chunks, sents, t = [], [], 0.0
    flat = [(bi, s) for bi, b in enumerate(script["beats"]) for s in b["sentences"]]
    for i, (bi, text) in enumerate(flat):
        a, sr = kok.create(text, voice=VOICE, speed=speed, lang="en-us")
        a = trim(a)
        dur = len(a) / sr
        words = re.findall(r"\S+", text)
        lens = np.array([len(re.sub(r"\W", "", w)) + 1 for w in words], float)
        edges = np.concatenate([[0], np.cumsum(lens)]) / lens.sum()
        wlist = []
        for k, w in enumerate(words):
            wlist.append({"w": w, "s": round(t + edges[k] * dur, 3),
                          "e": round(t + edges[k + 1] * dur, 3)})
        sents.append({"beat": script["beats"][bi]["beat"], "text": text,
                      "s": round(t, 3), "e": round(t + dur, 3), "words": wlist})
        chunks.append(a)
        t += dur
        if i + 1 < len(flat):
            gap = GAP_BEAT if flat[i + 1][0] != bi else GAP_SENT
            chunks.append(np.zeros(int(gap * SR), dtype=np.float32))
            t += gap
    audio = np.concatenate(chunks).astype(np.float32)
    return audio, sents, t


speed = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
for attempt in range(5):
    audio, sents, total = build(speed)
    print(f"speed {speed:.3f} -> {total:.1f} s, {len(sents)} sentences")
    if TARGET[0] <= total <= TARGET[1]:
        break
    speed *= total / 107.5  # aim at the middle of the range
os.makedirs(os.path.join(ROOT, "audio"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
sf.write(os.path.join(ROOT, "audio/vo.wav"), audio, SR)
with open(os.path.join(ROOT, "data/vo.js"), "w") as f:
    f.write("window.VO = " + json.dumps({"duration": round(total, 3),
                                          "speed": round(speed, 3),
                                          "sentences": sents}, indent=1) + ";\n")
print("done", round(total, 2), "s")
