"""Local build guide. Read level-up records and project a single matched set from a save."""
from functools import lru_cache
from pathlib import Path
from xml.etree import ElementTree as ET
import hashlib
import os
import re
import time
import winreg

# Accept the client's system announcement only. Never pass a log line, account
# name, character name, chat text or filesystem path to the overlay.
LEVEL = re.compile(
    rb"^\d{4}/\d\d/\d\d \d\d:\d\d:\d\d [^\r\n]{1,80}\[INFO Client \d+\] : "
    rb"(?P<who>[^:<>@\[\]()#%$\r\n]{1,100}) \((?P<role>[A-Za-z][A-Za-z '\-]{0,36})\) "
    rb"(?:is now|has reached) level (?P<number>[1-9]\d?|100)\.?\r?$"
)
LABEL = re.compile(r"^(?:\d+\s+)?L(?:v|evel)?\.?\s*(\d{1,3})\s*[-|\u00b7:]?\s*(.*)$",re.I)
PARTS = (("Tree", "Spec", "activeSpec"), ("Items", "ItemSet", "activeItemSet"),
         ("Skills", "SkillSet", "activeSkillSet"), ("Config", "ConfigSet", "activeConfigSet"))
EQUIP = re.compile(r"^(?:Helmet|Body Armour|Boots|Gloves|Belt|Amulet|Weapon [12]|Ring [1-3]|Flask [12]|Charm [1-3])$")
SKIP = re.compile(r"^(?:Rarity|LevelReq|Quality|Implicits|Variant|Selected Variant|Has Variant|Prefix|Suffix|Crafted|Item Class|Unique ID|Item Level|Source|League|Hash|Rune|Sockets|Charm Slots|Armour|Evasion|Energy Shield|Radius|Catalyst|CatalystQuality):",re.I)

def log_candidates():
    base = Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"))
    steam = base / "Steam"
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
            steam = Path(winreg.QueryValueEx(key, "SteamPath")[0])
    except OSError:
        pass
    roots = [base/"Grinding Gear Games/Path of Exile 2",
             Path(os.environ.get("ProgramFiles", r"C:\Program Files"))/"Grinding Gear Games/Path of Exile 2",
             steam/"steamapps/common/Path of Exile 2"]
    try:
        libraries = (steam/"steamapps/libraryfolders.vdf").read_text(encoding="utf8")
        for drive in re.findall(r'"path"\s+"([^"]+)"', libraries):
            if re.match(r'^[A-Za-z]:[\\/]', drive):
                roots.append(Path(drive)/"steamapps/common/Path of Exile 2")
    except (OSError, UnicodeError):
        pass
    return list(dict.fromkeys(r/"logs/Client.txt" for r in roots))

# Only full system records are accepted. Chat is prefixed with a colon or
# channel marker, so it can never advance the tree or manufacture a zone.
_PREFIX = rb"^\d{4}/\d\d/\d\d \d\d:\d\d:\d\d \d+ [a-fA-F0-9]+ "
ZONE = re.compile(_PREFIX + rb'\[DEBUG Client \d+\] Generating level (\d{1,3}) area "([^"\r\n]{1,180})" with seed \d+\.?\r?$')
PASSIVE = re.compile(_PREFIX + rb'\[INFO Client \d+\] Successfully (un)?allocated passive skill id: ([a-zA-Z0-9_]+), name: ([^\r\n]{1,220})\r?$')
RESET = re.compile(_PREFIX + rb'\[(?:INFO|DEBUG) Client \d+\] (?:Connecting to login server|Abnormal disconnect|Disconnected from instance|Client shutting down|Entering character selection)')
CLIENT_ID = re.compile(_PREFIX + rb'\[(?:INFO|DEBUG) Client (\d+)\]')
CAMPAIGN = re.compile(rb'G[1-6]_[a-zA-Z0-9_]{1,40}')

class Activity:
    """Tail the local client log. Keep current-session allocations in memory."""
    def __init__(self, files=None):
        self.files=files if files is not None else log_candidates()
        self.source=None
        self.offset=0
        self.area=''
        self.area_level=None
        self.trail=[]
        self.allocated=set()
        self.client=None
        self.level=None
        self.identity=None
        self.changes={}
        self.version=0

    def reset_points(self):
        self.area=''
        self.trail.clear()
        self.area_level=None
        self.allocated.clear()
        self.changes.clear()
        self.identity=None
        self.version+=1
        self.client=None
        self.level=None

    def read(self):
        changed=False
        actions=[]
        try:
            f=max((a for a in self.files if a.is_file() and not a.is_symlink()),
                  key=lambda a:a.stat().st_mtime_ns,default=None)
            if f is None:
                self.source=None
                self.area=''
                self.reset_points()
                return True,[]
            st=f.stat()
            source=f,st.st_ino
            initial=source!=self.source or self.offset>st.st_size or st.st_size-self.offset>4*1024*1024
            if initial:
                self.reset_points()
                self.offset=max(0,st.st_size-4*1024*1024)
                self.area=''
                self.source=source
                changed=True
            if self.offset==st.st_size:return changed,[]
            with f.open('rb') as stream:
                stream.seek(self.offset)
                chunk=stream.read(st.st_size-self.offset)
            end=chunk.rfind(b'\n')+1
            self.offset+=end
            for row in chunk[:end].splitlines():
                if len(row)>520:continue
                if RESET.match(row):
                    self.reset_points()
                    self.area=''
                    changed=True
                    actions.clear()
                    continue
                # Allocations span zones, but never different game clients.
                # Only use client system events, never text from chat.
                if not (b'Generating level ' in row or b'allocated passive skill id:' in row or b' level ' in row):continue
                client=CLIENT_ID.match(row)
                if not client:continue
                if self.client is not None and self.client!=client[1]:
                    self.reset_points()
                    actions.clear()
                    changed=True
                self.client=client[1]
                if b'Generating level ' in row:
                    m=ZONE.fullmatch(row)
                    if m:
                        self.area=m[2].decode('ascii') if CAMPAIGN.fullmatch(m[2]) else ''
                        self.area_level=int(m[1]) if 1<=int(m[1])<=100 else None
                        # Only campaign IDs from the system log. A visit is not a quest flag.
                        if self.area and (not self.trail or self.trail[-1]!=self.area):
                            if self.area=='G1_1':self.trail.clear()
                            self.trail.append(self.area)
                            del self.trail[:-96]
                        changed=True
                        actions.clear()
                elif b'allocated passive skill id:' in row:
                    m=PASSIVE.fullmatch(row)
                    if m:
                        sid=m[2].decode('ascii')
                        if m[1]:self.allocated.discard(sid)
                        else:self.allocated.add(sid)
                        # Keep the last action per node, including refunds.
                        # The client uses local time, as does the PoB file mtime.
                        try:
                            stamp=int(time.mktime(time.strptime(row[:19].decode('ascii'),'%Y/%m/%d %H:%M:%S')))
                        except (ValueError,OverflowError,OSError):
                            stamp=0
                        self.changes.pop(sid,None)
                        self.changes[sid]=(not m[1],stamp,self.level or 0)
                        self.version+=1
                        if not initial:actions.append((sid,not m[1]))
                else:
                    m=LEVEL.fullmatch(row)
                    if m:
                        who=hashlib.sha1(m['who'],usedforsecurity=False).hexdigest()
                        if self.level is not None and (int(m['number'])<=self.level or self.identity!=who):
                            self.trail[:]=[self.area] if self.area else []
                            self.allocated.clear()
                            self.changes.clear()
                            self.version+=1
                            actions.clear()
                            changed=True
                        self.identity=who
                        self.level=int(m['number'])
        except OSError:
            self.area=''
            self.source=None
            self.reset_points()
            return True,[]
        return changed,actions

class Levels:
    def __init__(self, files=None):
        self.files = files if files is not None else log_candidates()
        self.offset, self.source, self.last, self.identity = 0, None, None, None

    def read(self):
        try:
            f = max((a for a in self.files if a.is_file() and not a.is_symlink()),
                    key=lambda a:a.stat().st_mtime_ns, default=None)
            if not f:
                return None
            st = f.stat()
            ident = (f, st.st_ino)
            if self.source != ident or self.offset > st.st_size:
                self.source, self.offset, self.last, self.identity = ident, 0, None, None
            if st.st_size == self.offset:
                return self.last
            # Seek back only as far as needed at startup. Re-read a partial
            # final record on the next poll rather than inferring a level.
            with f.open('rb') as stream:
                end = st.st_size
                floor = max(self.offset, end - 32*1024*1024)
                step = 256*1024
                while end > floor:
                    start = max(floor, end-step)
                    stream.seek(start)
                    buf = stream.read(end-start)
                    if end == st.st_size:
                        cut = buf.rfind(b'\n')+1
                        self.offset = start + cut
                        buf = buf[:cut]
                    for row in reversed(buf.split(b'\n')):
                        if len(row)>400 or b' level ' not in row:
                            continue
                        match = LEVEL.fullmatch(row)
                        if match:
                            # Match PoB's lastCharacterHash locally. Neither the name
                            # nor its identifier is part of the renderer response.
                            self.identity = hashlib.sha1(match['who'],usedforsecurity=False).hexdigest()
                            self.last = dict(character=match['role'].decode('ascii'),level=int(match['number']))
                            return self.last
                    if start==floor:break
                    end=start+400
                    step=min(step*2,2*1024*1024)
            return self.last
        except OSError:
            return None

def clean(value):
    return re.sub(r'\^(?:x[\da-fA-F]{6}|\d)|\{[^{}]*\}', '', value or '').strip()

@lru_cache(maxsize=100)
def classes(path, stamp):
    if path.suffix.lower() != '.xml':
        return ()
    try:
        with path.open("rb") as stream:
            header = stream.read(32768)
        match = re.search(rb'<Build\s[^>]*>', header)
        if not match: return ()
        attrs = dict(re.findall(rb'\b(className|ascendClassName)="([^"]*)"',match[0]))
        return tuple(s.decode('utf8').casefold() for s in attrs.values() if s and s!=b'None')
    except (OSError, UnicodeError):
        return ()

def resolve(files, requested, logged):
    key = requested or next(iter(files), '')
    if logged:
        role = logged['character'].casefold()
        if not requested:
            key = next((k for k,(path,t,_) in files.items() if role in classes(path,t)),key)
        if key in files:
            path, stamp, _ = files[key]
            if role in classes(path, stamp):
                return key, logged
    return key, None

def item(slot, raw_lines):
    lines=[clean(x) for x in raw_lines]
    rarity = lines[0].partition(':')[2].strip().lower()
    named = rarity in ('unique','rare','relic')
    base = lines[2 if named else 1] if len(lines)>2 else lines[1]
    mods,sources,level,implicits = [],[],0,0
    start=3 if named else 2
    for original,line in zip(raw_lines[start:],lines[start:]):
        if re.fullmatch(r'LevelReq:\s*\d+',line):
            level=int(line.split(':')[1])
        elif re.fullmatch(r'Implicits:\s*\d+',line):
            implicits=int(line.split(':')[1])
        elif line and not SKIP.search(line) and not line.startswith(('http:','https:')):
            # PoB counts augments among the implicit lines. Keep their actual
            # type before clean() removes the annotations used by the UI.
            tag=re.search(r'\{(rune|enchant|implicit|fractured|desecrated|crafted)\}',original,re.I)
            source=tag[1].lower() if tag else ('implicit' if len(mods)<implicits else 'explicit')
            sources.append('skill' if line.startswith('Grants Skill:') else source)
            mods.append(line[:190])
    return dict(name=lines[1][:105],slot=slot,base=base[:96],rarity=rarity,mods=mods[:22],
                modSources=sources[:22],implicits=min(implicits,len(mods),22),level=level)

def groups(node):
    rows=[]
    if node is not None:
        for i,g in enumerate(node.findall('Skill'),1):
            if g.get('enabled')=='false':continue
            active=[o for o in g.findall('Gem') if o.get('nameSpec') and o.get('enabled')!='false'][:12]
            gems=[clean(o.get('nameSpec'))[:85] for o in active]
            if gems:
                levels=[int(o.get('level')) if re.fullmatch(r'\d{1,2}',o.get('level','')) else None for o in active]
                rows.append(dict(index=i,gems=gems,levels=levels,label=clean(g.get('label'))[:88]))
    return rows[:36]

def plan(text, logged, preview_index=None):
    if not text.startswith('<'):return text,None
    xml=ET.fromstring(text)
    head=xml.find('Build')
    if head is None:raise ValueError("Missing Build")
    base_level=int(head.get('level') or 1)
    options=[]
    for key,child,active in PARTS:
        parent=xml.find(key)
        nodes=parent.findall(child) if parent is not None else []
        options.append(nodes)
    labels=[LABEL.fullmatch(clean(n.get('title'))) for n in options[0]]
    sync=len(labels)>1 and all(labels) and all(len(a)==len(labels) for a in options)
    if sync:
        levels=[int(m[1]) for m in labels]
        sync=levels==sorted(set(levels)) and levels[0]>0 and levels[-1]<=100
        for rows in options[1:]:
            for n,lvl in zip(rows,levels):
                check=LABEL.fullmatch(clean(n.get("title")))
                if check and int(check[1])!=lvl:sync=False
    notes=clean(xml.findtext('Notes'))
    chunks=re.split(r'(?m)^(?=(?:0[1-9]|[1-9]\d)\s{2,}[A-Z])',notes)
    sections={int(t[:2]):t for t in chunks if re.match(r'^\d\d\s{2,}[A-Z]',t)}
    active_items = {}
    for o in xml.findall('Items/Item'):
        lines=[x.strip() for x in (o.text or '').splitlines() if x.strip()]
        if len(lines)>1:active_items[o.get("id")]=lines
    if sync:
        boundaries = levels[:]
        boundaries[0]=1
        for order in range(1,len(levels)):
            note=sections.get(order+1,"").partition("\n")[0]
            m=re.search(r'\bLEVELS?\s+(\d+)\b',note)
            if m and boundaries[order-1]<int(m[1])<=levels[order]:
                boundaries[order]=int(m[1])
        idx=max(0,min(len(labels)-1,int(xml.find('Tree').get('activeSpec','1'))-1))
        if preview_index is not None:
            if type(preview_index) is not int or not 0<=preview_index<len(labels):
                raise ValueError("Unknown checkpoint")
            idx=preview_index
            logged=None
        elif logged:
            idx=max(i for i,n in enumerate(boundaries) if n<=logged['level'])
        sets=list(zip(*options))
        for (tag,_,attr), node in zip(PARTS,sets[idx]):
            xml.find(tag).set(attr,str(idx+1) if tag=='Tree' else node.get('id',str(idx+1)))
        # Compare against the checkpoint, which includes the planned passives and gear.
        head.set('level',str(levels[idx]))
        head.set('characterLevelAutoMode','false')
        text=ET.tostring(xml,encoding='unicode')
    else:
        chosen=[]
        for (key,_,attr),nodes in zip(PARTS,options):
            value=xml.find(key).get(attr,'1') if xml.find(key) is not None else '1'
            chosen.append(next((n for i,n in enumerate(nodes,1) if
                  (str(i) if key=='Tree' else n.get('id',str(i)))==value),nodes[0] if nodes else xml.find(key)))
        idx,levels,boundaries,sets=0,[base_level],[base_level],[chosen]
    stages=[]
    for j,(tree,items,skills,config) in enumerate(sets):
        targets=[]
        for slot in items.findall('Slot') if items is not None else []:
            name=slot.get('name','')
            lines=active_items.get(slot.get('itemId'))
            if EQUIP.fullmatch(name) and lines:
                targets.append(dict(item(name,lines),itemId=slot.get('itemId')))
        stage=dict(start=boundaries[j],level=levels[j],label=(labels[j][2] if sync else 'Saved setup')[:62],
                   gear=targets,groups=groups(skills))
        stages.append(stage)
    main=int(head.get("mainSocketGroup") or 1)
    selected=stages[idx]
    selected["groups"].sort(key=lambda g:g["index"]!=main)
    prior=sets[idx-1][0] if idx else None
    before=set(prior.get('nodes','').split(',')) if prior is not None else set()
    detail=sections.get(idx+1,'') if sync else ''
    detail=detail.partition('\n')[2].split('REFERENCES FOR THIS PLAN')[0].split('BOSSES AND BUDGET')[0].strip()
    return text,dict(stages=stages,index=idx,synced=bool(sync),observed=logged,
                     character=clean(head.get('className')),ascend=clean(head.get('ascendClassName')),
                     notes=detail[:2400],prior=list(before))

def target_xml(xml,guide):
    """Use all the matching final sets of a staged plan, or the saved active sets."""
    if guide and guide['synced'] and guide['index']!=len(guide['stages'])-1:
        return plan(xml,None,len(guide['stages'])-1)[0]
    return xml

def notables(guide,nodes):
    if guide is None:return
    prior = set(guide.pop('prior',[]))
    notes = guide['notes'].casefold()
    def order(n):
        index=notes.find(n['name'].casefold())
        return (index if index>=0 else len(notes),n['name'])
    guide['passives']=sorted([n for n in nodes if str(n['id']) not in prior],key=order)
    guide['allPassives']=sorted(nodes,key=order)
