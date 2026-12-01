"""Synthesize the lesson sound effects and a soft background music loop.

Usage:  python scripts/sfx.py

Writes public/sfx/*.wav. Everything is generated from scratch (no samples),
so there are no licensing questions.
"""
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "public" / "sfx"
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(sec * SR)) / SR


def env(n, attack, release, curve=4.0):
    """Attack/exponential-release envelope over n samples (times in seconds)."""
    a = max(1, int(attack * SR))
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a) ** 2
    rest = n - a
    e[a:] = np.exp(-curve * np.linspace(0, 1, rest) * (rest / SR) / max(release, 1e-3))
    return e


def bandpass(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], btype="band", fs=SR, output="sos"), x)


def lowpass(x, f):
    return sosfilt(butter(2, f, btype="low", fs=SR, output="sos"), x)


def save(name, x, gain=0.9):
    x = x / (np.max(np.abs(x)) + 1e-9) * gain
    fade = int(0.004 * SR)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    stereo = np.stack([x, x], axis=1)
    wavfile.write(OUT / f"{name}.wav", SR, (stereo * 32767).astype(np.int16))
    print(f"{name:8s} {len(x) / SR:5.2f}s")


def sweep_noise(sec, f0, f1, peak):
    """Noise through a moving band-pass: the classic whoosh."""
    n = int(sec * SR)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    blocks = 48
    for i in range(blocks):
        s, e = i * n // blocks, (i + 1) * n // blocks
        f = f0 * (f1 / f0) ** (i / (blocks - 1))
        out[s:e] = bandpass(noise[max(0, s - 2000):e], f * 0.6, min(f * 1.6, SR / 2 - 100))[-(e - s):]
    tt = np.linspace(0, 1, n)
    shape = np.exp(-((tt - peak) ** 2) / 0.045)
    return out * shape


def tone(freqs, sec, decay, attack=0.004):
    tt = t(sec)
    x = sum(a * np.sin(2 * np.pi * f * tt) for f, a in freqs)
    return x * env(len(tt), attack, decay)


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    # soft whoosh between beats
    save("whoosh", sweep_noise(0.45, 500, 3500, 0.55), 0.5)
    # bigger swoosh between scenes (with a low thump)
    sw = sweep_noise(0.7, 250, 5000, 0.45)
    thump = tone([(70, 1.0), (140, 0.3)], 0.7, 0.18) * (t(0.7) > 0.28)
    save("swoosh", sw + 0.5 * np.roll(thump, 0), 0.6)
    # bubbly pop for items appearing
    tt = t(0.16)
    f = 380 + 900 * np.exp(-tt * 30)
    save("pop", np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(tt), 0.002, 0.05), 0.55)
    # light tick (counters, meter)
    save("tick", bandpass(rng.standard_normal(int(0.05 * SR)), 2500, 7000) * env(int(0.05 * SR), 0.001, 0.012), 0.35)
    # coin: two bright partials, second note higher
    c1 = tone([(1568, 1), (3136, 0.35), (4704, 0.12)], 0.12, 0.05)
    c2 = tone([(2093, 1), (4186, 0.35), (6279, 0.1)], 0.5, 0.18)
    save("coin", np.concatenate([c1, c2]), 0.45)
    # ding when a big number lands
    save("ding", tone([(1046.5, 1), (2093, 0.4), (3140, 0.15), (1050.5, 0.5)], 1.4, 0.55), 0.45)
    # alert: two short low buzzes
    tt = t(0.14)
    buzz = (np.sign(np.sin(2 * np.pi * 220 * tt)) * 0.5 + np.sin(2 * np.pi * 110 * tt)) * env(len(tt), 0.003, 0.06)
    buzz = lowpass(buzz, 1800)
    save("alert", np.concatenate([buzz, np.zeros(int(0.06 * SR)), buzz]), 0.45)
    # chime: rising major arpeggio for calls to action
    notes = [523.25, 659.25, 783.99, 1046.5]
    total = np.zeros(int(1.6 * SR))
    for i, fr in enumerate(notes):
        s = int(i * 0.09 * SR)
        nt = tone([(fr, 1), (fr * 2, 0.3), (fr * 3, 0.08)], 1.6 - i * 0.09, 0.5)
        total[s:s + len(nt)] += nt
    save("chime", total, 0.5)

    # background music: warm, slow chord pad + soft pluck, seamless 16 s loop
    bpm, beats = 90, 24
    sec = beats * 60 / bpm  # 16 s
    n = int(sec * SR)
    music = np.zeros(n)
    chords = [  # Am7 – Fmaj7 – C – G6 (root, third, fifth, seventh) in Hz
        [110.0, 220.0, 261.63, 329.63, 392.0],
        [87.31, 174.61, 220.0, 261.63, 329.63],
        [65.41, 130.81, 196.0, 261.63, 329.63],
        [98.0, 196.0, 246.94, 293.66, 329.63],
    ]
    bar = n // 4
    for i, ch in enumerate(chords):
        tt = np.arange(bar) / SR
        pad = sum(np.sin(2 * np.pi * f * tt + np.sin(2 * np.pi * 0.3 * tt) * 0.3) * (0.6 if j else 0.9) for j, f in enumerate(ch))
        pad += 0.25 * sum(np.sin(2 * np.pi * f * 2.003 * tt) for f in ch[1:])
        e = np.minimum(1, tt / 0.6) * np.minimum(1, (tt[-1] - tt) / 0.6 + 0.0)
        music[i * bar:(i + 1) * bar] += lowpass(pad, 1400) * e
        # soft pluck arpeggio on eighth notes
        step = int(60 / bpm / 2 * SR)
        for k in range(bar // step):
            fr = ch[1:][k % 4] * 2
            pl = tone([(fr, 1), (fr * 2, 0.2)], 0.5, 0.18)
            s = i * bar + k * step
            seg = pl[: max(0, min(len(pl), n - s))]
            music[s:s + len(seg)] += 0.35 * seg
    # gentle kick on each beat, very low
    step = int(60 / bpm * SR)
    kick = tone([(55, 1)], 0.3, 0.09)
    for k in range(beats):
        s = k * step
        music[s:s + len(kick)] += 0.5 * kick[: n - s]
    save("music", lowpass(music, 3000), 0.8)


if __name__ == "__main__":
    main()
