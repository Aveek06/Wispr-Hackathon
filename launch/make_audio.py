"""Synthesizes the launch video's soundtrack: music and sound effects as one piece, on one beat grid.

120 BPM, so a beat is 0.5s and every cut in video.html lands on a beat. The track is built with a fixed seed,
so every run gives the same file. Usage: python launch/make_audio.py out.wav
"""
import os
import sys
import wave

import numpy as np

SR = 44100
DUR = 24.5
BEAT = 0.5
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N)
R = np.zeros(N)

# A minor, F, C, G: one chord per two-second bar (root for the bass, triad for pads and plucks)
CHORDS = [
    (110.00, [220.00, 261.63, 329.63]),
    (87.31, [174.61, 220.00, 261.63]),
    (130.81, [261.63, 329.63, 392.00]),
    (98.00, [196.00, 246.94, 293.66]),
]


def chord_at(t):
    return CHORDS[int(t // 2) % 4]


def tt(d):
    return np.arange(int(SR * d)) / SR


def place(sig, t0, gain=1.0, pan=0.0):
    i0 = int(round(t0 * SR))
    if i0 >= N or i0 < 0:
        return
    s = sig[: N - i0] * gain
    a = (pan + 1) * np.pi / 4
    L[i0:i0 + len(s)] += s * np.cos(a)
    R[i0:i0 + len(s)] += s * np.sin(a)


def lowpass(x, hz):
    X = np.fft.rfft(x)
    X[np.fft.rfftfreq(len(x), 1 / SR) > hz] = 0
    return np.fft.irfft(X, len(x))


def highpass(x, hz):
    X = np.fft.rfft(x)
    X[np.fft.rfftfreq(len(x), 1 / SR) < hz] = 0
    return np.fft.irfft(X, len(x))


def kick():
    x = tt(0.35)
    f = 42 + 120 * np.exp(-x * 22)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 8.5)
    click = rng.standard_normal(len(x)) * np.exp(-x * 400) * 0.15
    return body + click


def hat():
    x = tt(0.09)
    return highpass(rng.standard_normal(len(x)), 6000) * np.exp(-x * 70) * 0.5


def clap():
    x = tt(0.22)
    n = highpass(lowpass(rng.standard_normal(len(x)), 4000), 900)
    env = np.exp(-x * 22) + 0.7 * np.exp(-np.clip(x - 0.012, 0, None) * 50) * (x > 0.012)
    return n * env * 0.5


def bass(f, d=0.42):
    x = tt(d)
    s = sum(np.sin(2 * np.pi * f * k * x) / k for k in range(1, 5))
    return s * np.minimum(1, x / 0.006) * np.exp(-x * 3.2) * 0.5


def pad(freqs, d=2.0):
    x = tt(d)
    s = np.zeros_like(x)
    for f in freqs:
        for det in (-0.004, 0.0, 0.004):
            s += np.sin(2 * np.pi * f * (1 + det) * x) * 0.33
    env = np.minimum(1, x / 0.5) * np.minimum(1, (d - x) / 0.5)
    return lowpass(s, 1800) * env * 0.4


def pluck(f, d=0.45):
    x = tt(d)
    s = np.sin(2 * np.pi * f * x) + 0.5 * np.sin(4 * np.pi * f * x) + 0.22 * np.sin(6 * np.pi * f * x)
    return s * np.minimum(1, x / 0.003) * np.exp(-x * 7.5) * 0.5


def bell(f, d=1.8):
    x = tt(d)
    s = np.zeros_like(x)
    for ratio, amp, k in ((1, 1.0, 2.6), (2.76, 0.5, 3.4), (5.4, 0.25, 5.0), (8.93, 0.12, 7.0)):
        s += amp * np.sin(2 * np.pi * f * ratio * x) * np.exp(-x * k)
    return s * 0.5


def riser(d):
    x = tt(d)
    f = 300 * np.exp(np.log(3200 / 300) * x / d)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * (x / d) ** 2 * 0.25
    noise = highpass(rng.standard_normal(len(x)), 1500) * (x / d) ** 2.5 * 0.35
    return (tone + noise) * np.minimum(1, (d - x) / 0.03)


def thud():
    x = tt(1.0)
    f = 38 + 40 * np.exp(-x * 14)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 4.2)
    n = lowpass(rng.standard_normal(len(x)), 500) * np.exp(-x * 30) * 0.5
    return body + n


def click(f=3200):
    x = tt(0.03)
    return (np.sin(2 * np.pi * f * x) * 0.6 + highpass(rng.standard_normal(len(x)), 2500) * 0.4) * np.exp(-x * 160)


def whoosh(d):
    x = tt(d)
    n = highpass(rng.standard_normal(len(x)), 900)
    return n * np.sin(np.pi * x / d) ** 2 * 0.4


def ring(d):
    x = tt(d)
    s = (np.sin(2 * np.pi * 440 * x) + np.sin(2 * np.pi * 480 * x)) * 0.5
    s *= 0.6 + 0.4 * np.sin(2 * np.pi * 20 * x)
    return s * np.minimum(1, x / 0.01) * np.minimum(1, (d - x) / 0.02)


# ---------- the hook: a phone ringing over a low drone ----------
for a, b in [(0.0, 0.45), (0.6, 1.05), (1.5, 1.95), (2.1, 2.55)]:
    place(ring(b - a), a, 0.33)
place(np.sin(2 * np.pi * 55 * tt(3.1)) * np.minimum(1, tt(3.1) / 0.8) * 0.22, 0.0)
place(riser(1.0), 2.0, 0.5)

# ---------- the groove, from the drop at 3.0 to the outro at 20.0 ----------
t = 3.0
while t < 20.0 - 1e-6:
    root, tri = chord_at(t)
    place(kick(), t, 0.85)
    place(hat(), t + 0.25, 0.3, pan=-0.35 if int(t / BEAT) % 2 else 0.35)
    place(bass(root), t, 0.55)
    place(bass(root * (2 if int(t / BEAT) % 4 == 3 else 1), 0.2), t + 0.25, 0.32)
    if t >= 7.0 and (int(round((t % 2) / BEAT)) in (1, 3)):
        place(clap(), t, 0.5)
    if t >= 17.0:
        place(hat(), t, 0.22, pan=0.25)
    t += BEAT

t = 3.0
while t < 20.0 - 1e-6:
    bar_start = (t // 2) * 2
    if abs(t - bar_start) < 1e-6 or abs(t - 3.0) < 1e-6:
        place(pad(chord_at(t)[1], d=min(2.0, 20.0 - t)), t, 0.28, pan=0.0)
    t += 0.25 if False else 0.5
t = 3.0
step = 0
while t < 20.0 - 1e-6:
    tri = chord_at(t)[1]
    idx = [0, 1, 2, 1, 0, 1, 2, 1][step % 8]
    place(pluck(tri[idx] * 2), t, 0.22, pan=-0.4 if step % 2 else 0.4)
    t += 0.25
    step += 1

# ---------- moments, each on a cut ----------
place(riser(0.9), 6.1, 0.5)
place(thud(), 7.0, 0.95)               # the scam verdict lands
for k, f in enumerate((523.25, 659.25, 783.99)):
    place(bell(f), 11.0 + 0.12 * k, 0.42)   # safe: a calm chime
place(pluck(392.00, 0.6), 12.5, 0.5)       # not sure: two soft falling notes
place(pluck(349.23, 0.6), 12.75, 0.5)
place(whoosh(0.7), 14.55, 0.5)             # the screenshot flies in
place(riser(0.45), 15.55, 0.35)
place(thud(), 16.0, 0.85)
place(thud(), 20.0, 1.0)                   # the outro
for f in (523.25, 659.25, 783.99):
    place(bell(f, 2.6), 20.0, 0.36)
place(pad(CHORDS[2][1], d=4.0), 20.0, 0.3)
place(bell(523.25, 2.2), 22.0, 0.3)

# ---------- small sounds that make the screen feel touched ----------
for at in (3.9, 14.4, 17.6, 18.2):
    place(click(), at, 0.6)
for at in np.arange(6.05, 6.85, 0.04):
    place(click(float(rng.uniform(2200, 4600))), float(at), 0.2)

# ---------- master: soft limit, fade out, peak to -1 dBFS ----------
mix = np.vstack([L, R])
fade = np.ones(N)
tail = int(0.9 * SR)
fade[-tail:] = np.linspace(1, 0, tail)
mix *= fade
mix = np.tanh(1.25 * mix) / np.tanh(1.25)
mix *= 0.89 / np.max(np.abs(mix))

out = sys.argv[1] if len(sys.argv) > 1 else "launch-audio.wav"
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())

peak = 20 * np.log10(np.max(np.abs(mix)))
rms = 20 * np.log10(np.sqrt(np.mean(mix ** 2)))
print(f"wrote {out}: {DUR:.1f}s, peak {peak:.1f} dBFS, rms {rms:.1f} dBFS")
quiet = [s for s in range(int(DUR)) if np.sqrt(np.mean(mix[:, s * SR:(s + 1) * SR] ** 2)) < 0.01]
print("near-silent seconds:", quiet or "none")
