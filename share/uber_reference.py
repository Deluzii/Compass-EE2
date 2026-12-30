"""Maintainer tool. Read the default NeverSink 6 Uber Plus reference once.

Run with a local .filter as the only argument. Only presentation values and
item-to-style names go into the release. Review the JSON diff before shipping.
"""
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
DISPLAY = re.compile(r'(?:Set(?:TextColor|BorderColor|BackgroundColor) \d+ \d+ \d+(?: \d+)?|SetFontSize \d+|PlayAlertSound \d+ \d+|PlayEffect \w+(?: Temp)?|MinimapIcon \d+ \w+ \w+)')

def extract(reference):
    raw = reference.read_text(encoding='utf-8-sig')
    if not re.search(r'# TYPE:\s+6-UBER-PLUS-STRICT',raw) or not re.search(r'# STYLE:\s+DEFAULT',raw):
        raise ValueError('Use NeverSink PoE2 6 Uber Plus, default style')
    version = re.search(r'# (?:VERSION|Version):\s+([\w.]+)',raw)[1]
    snapshot = (ROOT/'Compass High Endgame Local.filter').read_text(encoding='utf-8-sig')
    allowed = set(re.findall(r'"([^"\n]+)"',snapshot))
    tables = {key:{} for key in ('items','uniques','rare','magic')}
    palette = {}
    fragments = set()
    for group in re.split(r'(?m)(?=^(?:Show|Hide)\b)',raw):
        heading = group.splitlines()[0]
        marker = re.search(r'!(\w+)',heading)
        if not marker or not heading.startswith(('Show','Hide')):
            continue
        style = marker[1]
        lines = [' '.join(x.split('#')[0].split()) for x in group.splitlines()[1:]]
        display = [x for x in lines if DISPLAY.fullmatch(x)]
        if not display or style.startswith(('utility_', 'decorator_')):
            continue
        palettes = ('apex_', 'currency_', 'uniques_', 'fragments_', 'gear_jewelrare', 'gold_pilehuge',
                    'maps_', 'exotics_', 'xeno_', 'typebased_', 'itemproperty_aecocraft')
        if not style.startswith(palettes):
            continue
        palette.setdefault(style,display)
        tag = re.search(r'\$type->(\S+)',heading)
        if not tag:
            continue
        tag = tag[1]
        if tag.startswith('ut->') and 'UnidentifiedItemTier >= 5' in lines:
            key = tag.split('->')[1]
            if key not in ('rare','magic') or style != 'exotics_btier':
                continue
        elif tag == 'uniques':
            key = 'uniques'
        elif tag.startswith(('currency','xenotiering','sockets->general','gems->lineage',
                             'specialcurrency->wombgifts','fragments->generic','maplike->special')):
            key = 'items'
        else:
            continue
        for line in lines:
            if line.startswith('BaseType == '):
                for name in re.findall(r'"([^"]+)"',line):
                    if tag == 'fragments->generic' and style=='apex_stier':
                        fragments.add(name)
                    if name in allowed or key in ('magic','rare') or tag=='fragments->generic':
                        tables[key].setdefault(name,style)
    # Maps inherit the size and border from a Continue decorator.
    for style in ['maps_regularhighest','maps_specialb']:
        current = palette[style]
        prefix = [s for s in palette['maps_deco1'] if not any(
            a.split()[0] == s.split()[0] for a in current)]
        palette[style] = prefix + current
    data={'version':version,'palette':palette,'fragments':sorted(fragments)}
    for family,mapping in tables.items():
        data[family] = {style:sorted(name for name,value in mapping.items() if value==style)
                        for style in sorted(set(mapping.values()))}
    return data

if __name__ == '__main__':
    result = extract(Path(sys.argv[1]))
    (ROOT/'uber-plus.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')
