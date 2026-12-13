"""Render all room and interaction cues from oscillators, without samples."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import wave

audio = Path(__file__).resolve().parents[1] / 'public' / 'audio'
rate = 22050
phrases = {
    'reply': [(624, .072)],
    'send': [(542, .047), (814, .09)],
    'refresh': [(494, .056), (660, .078)],
    'purchase': [(660, .07), (831, .07), (988, .115)],
    'break': [(622, .066), (466, .076), (311, .12)],
    'scan': [(330, .12), (0, .032), (415, .15)],
    'warning': [(233, .14), (0, .055), (233, .18)],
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
            elif name in ('flagged','break','warning'):
                tone = .75 * tone + .25 * sin(3 * phase)
            envelope = min(1, t / .009, (length - t) / .018) * exp(-1.8 * t / length)
            pcm.append(round(11800 * envelope * tone))
    with wave.open(str(audio / (name + '.wav')), 'wb') as clip:
        clip.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        clip.writeframes(pcm.tobytes())
