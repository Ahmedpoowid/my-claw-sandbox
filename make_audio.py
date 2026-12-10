"""Sound effects made in code (pops, ticks, a whoosh at the reset), mixed under the voice.
Writes audio/mix.wav. Cue times are the same word times the film uses."""
import json, os
import numpy as np
import soundfile as sf

ROOT = os.path.dirname(os.path.abspath(__file__))
SR = 24000
vo, _ = sf.read(os.path.join(ROOT, "audio/vo.wav"), dtype="float32")
vo_js = open(os.path.join(ROOT, "data/vo.js")).read()
VO = json.loads(vo_js[vo_js.index("{"): vo_js.rindex("}") + 1])
SENT = VO["sentences"]

def word_time(k, word):
    for w in SENT[k]["words"]:
        if word in "".join(c for c in w["w"].lower() if c.isalpha()):
            return w["s"]
    return SENT[k]["s"]

def pop(f0=520.0, dur=0.12):
    n = int(dur * SR); t = np.arange(n) / SR
    f = f0 * (1 + 2.5 * np.exp(-t * 40))          # pitch drops fast: a "pop"
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28)).astype(np.float32) * 0.5

def tick(dur=0.08):
    n = int(dur * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 60)).astype(np.float32) * 0.25

def whoosh(dur=1.2):
    n = int(dur * SR); rng = np.random.default_rng(3)
    env = np.sin(np.linspace(0, np.pi, n)) ** 2
    return (rng.standard_normal(n) * env).astype(np.float32) * 0.12

def thump(dur=0.25):
    n = int(dur * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 90 * t) * np.exp(-t * 14)).astype(np.float32) * 0.6

fx = np.zeros(len(vo), dtype=np.float32)
def place(clip, t):
    i = int(t * SR)
    end = min(len(fx), i + len(clip))
    fx[i:end] += clip[: end - i]

for key, w in [("sand", 5, ), ]:
    pass
cues = [(5, "sand"), (10, "humidity"), (15, "shell"), (20, "shallow"), (27, "heat")]
for k, w in cues:
    place(pop(), word_time(k, w))
for k in range(23, 30):
    place(tick(), SENT[k]["s"])
place(thump(), SENT[30]["s"])
reset = VO["duration"] - 1.2
place(whoosh(), reset - 0.4)
place(pop(180.0, 0.3), reset)

mix = vo + fx[: len(vo)]
mix = np.clip(mix, -1, 1)
os.makedirs(os.path.join(ROOT, "audio"), exist_ok=True)
sf.write(os.path.join(ROOT, "audio/mix.wav"), mix, SR)
print("mix written", round(len(mix) / SR, 2), "s")
