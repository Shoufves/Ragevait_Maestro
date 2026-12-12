"""Render the three room outcome cues as small, offline PCM assets."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import wave

audio = Path(__file__).resolve().parents[1] / 'public' / 'audio'
rate = 22050
phrases = {
    'catch': [(659, .075), (988, .14)],
    'cool': [(523, .10), (392, .17)],
    'flagged': [(196, .07), (0, .045), (165, .14)],
    'incoming': [(784, .045), (880, .065)],
    'danger': [(147, .13), (0, .10), (139, .20)],
    'ban': [(247, .12), (196, .13), (123, .36)],
    'signoff': [(494, .10), (392, .16), (330, .28)],
}
for name, phrase in phrases.items():
    pcm = array('h')
    for hz, length in phrase:
        for i in range(round(rate * length)):
            t = i / rate
            phase = 2 * pi * hz * t
            tone = sin(phase)
            if name == 'catch':
                tone = .72 * tone + .28 * sin(2 * phase)
            elif name == 'flagged':
                tone = .75 * tone + .25 * sin(3 * phase)
            envelope = min(1, t / .009, (length - t) / .018) * exp(-1.8 * t / length)
            pcm.append(round(11800 * envelope * tone))
    with wave.open(str(audio / (name + '.wav')), 'wb') as clip:
        clip.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        clip.writeframes(pcm.tobytes())
