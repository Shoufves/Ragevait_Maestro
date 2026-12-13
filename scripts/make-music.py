"""Render the licensed Quirky Runner edit. See public/NOTICE.txt for rights.

Usage: python scripts/make-music.py path/to/Quirky-Runner.mp3
Requires numpy, miniaudio and lameenc. No third-party drum samples.
"""
import hashlib
import sys
from pathlib import Path

import lameenc
import miniaudio
import numpy as np

original = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(original).hexdigest() == '9bf84d9340cf74056713e7e54ecef1813c4fb49a9b98004b0f34095521823c1b'
audio = miniaudio.decode(original, nchannels=2, sample_rate=36000)
# 128 BPM at 36 kHz, played at 48 kHz: 170 2/3 BPM. First downbeat at 417 ms.
rate, bar = 48000, 67500
source = np.asarray(audio.samples).reshape(-1, 2) / 32768.
start = round(.417 * 36000)
track = source[start:start + 72 * bar].copy()
drums = np.zeros(len(track))
rng = np.random.default_rng(865)
t = np.arange(round(rate * .31)) / rate
tau = 2 * np.pi
noise = rng.normal(size=len(t))
bright = np.diff(noise, prepend=0)
kick = np.sin(tau * (50*t + 2.9*(1-np.exp(-68*t)))) * np.exp(-18*t)
snare = (.72*np.sin(tau*(181*t + .4*(1-np.exp(-90*t)))) * np.exp(-35*t)
         + .36*noise*np.exp(-18*t) + .11*bright*np.exp(-90*t))
hat = .32*bright*np.exp(-76*t)
open_hat = .21*bright*np.exp(-24*t)

for i in range(72):
    offset = i * bar
    section = track[offset:offset+bar]
    quiet = i < 4 or 28 <= i < 32 or 48 <= i < 52 or i >= 70

    def hit(step, sample, volume):
        at = offset + round(step * bar / 16)
        size = min(len(sample), len(drums)-at)
        drums[at:at+size] += volume * sample[:size]

    if i >= 2:
        for step in range(0, 16, 2):
            hit(step, open_hat if step == 14 and i % 2 else hat, .065 if step % 4 == 0 else .11)
    if quiet:
        if i % 2:
            hit(12, snare, .12)
        continue
    # Anchor the sub to the dominant bass note in each bar of the source.
    spectrum = np.abs(np.fft.rfft(section.mean(axis=1)*np.hanning(bar)))
    hz = (55 + np.argmax(spectrum[55:176])) * rate / bar
    if hz > 74:
        hz /= 2
    for step in ([0, 7, 10] if i % 4 == 3 else [0, 10]):
        hit(step, kick, .39 if step != 7 else .24)
    for step in (4, 12):
        hit(step, snare, .29)
    hit(7 if i % 2 else 9, snare, .057)
    if i % 8 == 7:
        for step in (13, 14, 15):
            hit(step, snare, .05 + (step-13)*.055)
    elif i % 2:
        hit(15, hat, .08)
    for step in (1, 6, 11):
        at = offset + round(step * bar / 16)
        sub_t = np.arange(bar//4) / rate
        phase = tau * hz * sub_t
        drums[at:at+len(sub_t)] += (.103*np.sin(phase) + .028*np.sin(phase*2)) * np.sin(np.pi*sub_t/sub_t[-1])**2

mix = np.tanh(.70 * track + drums[:, None])
mix[:240] *= np.linspace(0, 1, 240)[:, None]
mix[-2400:] *= np.linspace(1, 0, 2400)[:, None]
encoder = lameenc.Encoder()
encoder.set_channels(2)
encoder.set_in_sample_rate(rate)
encoder.set_quality(2)
encoder.set_bit_rate(160)
data = encoder.encode(np.round(mix*32767).astype('<i2').tobytes()) + encoder.flush()
out = Path(__file__).resolve().parents[1] / 'public/audio/quirky-runner-dnb.mp3'
out.write_bytes(data)
check = np.asarray(miniaudio.decode(bytes(data), sample_rate=rate).samples) / 32768.
print('seconds', len(check)/(2*rate), 'peak', abs(check).max(), 'rms', np.std(check))
