"""Build the packaged notification sounds and subset an OFL-licensed Noto Sans SC."""
from argparse import ArgumentParser
from array import array
from math import exp, pi, sin
from pathlib import Path
from random import Random
import wave
from fontTools import subset
from fontTools.ttLib import TTFont

parser = ArgumentParser()
parser.add_argument('font', type=Path)
parser.add_argument('ofl', type=Path, help='Text containing the complete SIL Open Font License 1.1')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
fonts, audio = root/'public/fonts', root/'public/audio'
fonts.mkdir(parents=True, exist_ok=True)
audio.mkdir(parents=True, exist_ok=True)

font = TTFont(args.font)
license_text = args.ofl.read_text(encoding='utf-8')
body = license_text[license_text.index('SIL OPEN FONT LICENSE Version 1.1'):]
assert 'DISCLAIMER' in body and 'SIL Open Font License' in font['name'].getDebugName(13)
(fonts/'OFL.txt').write_text(font['name'].getDebugName(0)+'\n\n'+body,encoding='utf-8')
glyphs = ''.join(chr(code) for code in range(32,127)) + ''.join(
    file.read_text(encoding='utf-8') for file in (root/'src').rglob('*') if file.suffix in ('.ts','.vue','.json'))
options = subset.Options()
options.name_IDs += [0,13,14]
sub = subset.Subsetter(options=options)
sub.populate(text=glyphs)
sub.subset(font)
font.flavor='woff'
font.save(fonts/'feed-sc.woff')

rate = 22050
noise = Random(72)
for name, tones in {'reply':[(510,.07)], 'send':[(360,.045),(645,.09)], 'refresh':[(0,.12)],
                    'purchase':[(785,.08),(1047,.16)], 'break':[(440,.05),(330,.05),(180,.14)],
                    'scan':[(75,.10),(0,.055),(80,.13)], 'warning':[(248,.15),(194,.21)]}.items():
    samples = array('h')
    previous = 0
    for hz, duration in tones:
        for idx in range(int(duration*rate)):
            t = idx/rate
            envelope = min(1,t/.009)*exp(-t*2/duration)*min(1,(duration-t)/.015)
            previous = previous*.65 + noise.uniform(-1,1)*.35
            tone = sin(2*pi*hz*t)
            if name == 'refresh': tone = previous * 1.7
            if name == 'break': tone = .55*tone + .45*previous
            if name == 'purchase': tone = .7*tone + .3*sin(2*pi*hz*2.7*t)
            samples.append(int(8600*envelope*tone))
    with wave.open(str(audio/(name+'.wav')),'wb') as out:
        out.setparams((1,2,rate,0,'NONE','not compressed'))
        out.writeframes(samples.tobytes())
