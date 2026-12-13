"""Rebuild the OFL subset from Noto Sans SC 2.04 (fontTools)."""
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
target = root / 'public/fonts/feed-sc.woff'
font = TTFont(sys.argv[1], recalcTimestamp=False)
assert font['name'].getDebugName(1) == 'Noto Sans SC'
assert font['name'].getDebugName(5).startswith('Version 2.04;')
assert font['name'].getDebugName(0) in (root / 'public/fonts/OFL.txt').read_text(encoding='utf-8')
text = ''.join(str(x) for row in json.loads((root / 'src/data/captures.json').read_text(encoding='utf-8-sig')) for x in row)
needed = set(map(ord, text + '已完成合计¥我‹···粉丝◆%'))
points = set(TTFont(target).getBestCmap()) | needed
for path in (root / 'src').rglob('*'):
    if path.suffix in ('.ts', '.vue', '.json'):
        points.update(ord(c) for c in path.read_text(encoding='utf-8') if ord(c) >= 32)
options = subset.Options()
options.name_IDs = ['*']
worker = subset.Subsetter(options)
worker.populate(unicodes=points)
worker.subset(font)
assert not needed - set(font.getBestCmap()), needed - set(font.getBestCmap())
font.flavor = 'woff'
font.save(target)
