"""Compare an imported character to a plan. No OAuth, network or save writes."""
from collections import Counter
from functools import lru_cache
import hashlib
import json
import re
import time
from xml.etree import ElementTree as ET

import guide
import reward_eval

# PoE 2 campaign quest passives. Books have no individual passive ID.
# These are permanent bonuses, never travel nodes or character skill points.
CAMPAIGN_REWARDS={
    34570:'G1_2',46213:'G1_12',17386:'G1_15',22820:'G2_6',49308:'G2_9_2',
    52660:'G3_4',49123:'G3_6_1',14354:'G3_7',61963:'G4_3_1',9654:'G4_4_1',
    30762:'Tawhoa',61559:'Tasalio',7855:'Ngamahu',64768:'G4_5_1',
    48343:'G5_3_1',55625:'G5_8_2',
}


def key(value):
    return ' '.join(guide.clean(value).replace('’', "'").casefold().split())


def reserved(path):
    return path.suffix.lower()=='.json' or key(path.stem)=='compass character'


@lru_cache(maxsize=64)
def imported_id(path,stamp):
    # PoB saves the imported character's identifier separately from the plan.
    # Do not classify multi-stage guides as character snapshots.
    try:
        if path.is_symlink() or path.stat().st_size>4000000:return ''
        text=path.read_bytes()
        if len(re.findall(rb'<Spec\s',text))>1:return ''
        match=re.search(rb'<Import\s[^>]*\blastCharacterHash="([a-fA-F0-9]{40})"',text)
        return match[1].decode('ascii').lower() if match else ''
    except OSError:
        return ''


def active(xml, section, child, attr):
    parent=xml.find(section)
    if parent is None:return None
    rows=parent.findall(child)
    if not rows:return parent
    selected=parent.get(attr,'1')
    return next((row for i,row in enumerate(rows,1) if
                 (str(i) if section=='Tree' else row.get('id',str(i)))==selected),None)


def display_text(value):
    return re.sub(r'\[([^|\]]+\|)?([^\]]+)\]',r'\2',value).strip()


def equipped_item(item):
    # Send only item labels and displayed modifiers, never raw import objects.
    slot=item.get('inventoryId','')
    slot={'Helm':'Helmet','BodyArmour':'Body Armour','Ring':'Ring 1','Ring2':'Ring 2',
          'Ring3':'Ring 3','Weapon':'Weapon 1','Weapon2':'Weapon 1','Offhand':'Weapon 2',
          'Offhand2':'Weapon 2'}.get(slot,slot)
    base=display_text(item.get('baseType') or item.get('typeLine') or '')[:96]
    if slot=='Flask':
        pos=item.get('x',0)
        if not isinstance(pos,int):pos=0
        slot='Charm '+str(max(1,pos-1)) if 'Charm' in base or pos>=2 else 'Flask '+str(pos+1)
    mods=[]
    for kind in ('implicitMods','explicitMods','craftedMods','runeMods','enchantMods','fracturedMods','desecratedMods'):
        for mod in item.get(kind) or []:
            line=mod.get('description') if isinstance(mod,dict) else mod
            if isinstance(line,str):
                mods.extend(display_text(part)[:190] for part in line.splitlines() if part.strip())
    return dict(slot=slot if guide.EQUIP.fullmatch(slot or '') else '',
                name=(item.get('name') or base)[:105],base=base,mods=mods[:24])


def from_save(text):
    if '<!ENTITY' in text or '<!DOCTYPE' in text:raise ValueError()
    xml=ET.fromstring(text)
    head=xml.find('Build')
    if xml.tag!='PathOfBuilding2' or head is None:raise ValueError()
    imp=xml.find('Import')
    identity=imp.get('lastCharacterHash','').lower() if imp is not None else ''
    skills=guide.groups(active(xml,'Skills','SkillSet','activeSkillSet'))
    items=active(xml,'Items','ItemSet','activeItemSet')
    worn=equipment=None
    if items is not None:
        ids={slot.get('itemId') for slot in items.findall('Slot')
             if slot.get('itemId','0')!='0' and not slot.get('name','').startswith('Socket')}
        names=[]
        parsed={}
        for entry in xml.findall('Items/Item'):
            if entry.get('id') not in ids:continue
            lines=[guide.clean(x) for x in (entry.text or '').splitlines() if x.strip()]
            if len(lines)>=2:
                names.append(lines[1])
                parsed[entry.get('id')]=lines
        if names:worn=names
        if parsed:
            equipment=[]
            for slot in items.findall('Slot'):
                label=slot.get('name','').removesuffix(' Swap')
                lines=parsed.get(slot.get('itemId'))
                if lines and guide.EQUIP.fullmatch(label):equipment.append(guide.item(label,lines))
    tree=active(xml,'Tree','Spec','activeSpec')
    nodes=re.findall(r'\d+',tree.get('nodes','')) if tree is not None else []
    return dict(role=head.get('className'),level=int(head.get('level','0')),
                identity=identity,skills=skills or None,worn=worn,equipment=equipment,nodes=set(nodes) or None)


def from_import(text):
    obj=json.loads(text).get('character')
    if not obj or obj.get('realm','poe2')!='poe2':raise ValueError()
    # PoB also writes the character list to this file during selection.
    if not any(field in obj for field in ('skills','equipment','passives')):raise ValueError()
    name=obj.get('name')
    identity=hashlib.sha1(name.encode(),usedforsecurity=False).hexdigest() if name else ''
    role=re.sub(r'\d+[a-z]?$', '',obj.get('class',''))
    def label(gem):
        line=gem.get('typeLine') or gem.get('baseType') or gem.get('name') or ''
        return display_text(line)[:85]
    def level(gem):
        for prop in gem.get('properties') or []:
            if prop.get('type')!=5 and prop.get('name')!='Level':continue
            try:value=str(prop['values'][0][0])
            except (TypeError,KeyError,IndexError):continue
            match=re.match(r'^(\d{1,2})\b',value)
            if match:return int(match[1])
    skills=None
    if isinstance(obj.get('skills'),list):
        skills=[]
        for skill in obj['skills'][:64]:
            entries=[skill]+(skill.get('socketedItems') or [])[:12]
            gems=[label(s) for s in entries]
            if not all(gems):
                skills=None
                break
            capacity=len(skill['gemSockets']) if isinstance(skill.get('gemSockets'),list) else None
            skills.append(dict(gems=gems,capacity=capacity,levels=[level(s) for s in entries]))
    gear=obj.get('equipment')
    worn=[item.get('name','') for item in gear[:64]] if isinstance(gear,list) else None
    equipment=[equipped_item(item) for item in gear[:64]] if isinstance(gear,list) else None
    tree=obj.get('passives') or {}
    nodes=None
    if isinstance(tree.get('hashes'),list):
        nodes={str(n) for n in tree['hashes']}
        for ids in (tree.get('specialisations') or {}).values():
            if isinstance(ids,list):nodes.update(map(str,ids))
    # A local, opaque key keeps hand-checked rewards separate, even when
    # a character name is reused. Do not forward the game ID or name.
    char_id=obj.get('id')
    book_key=hashlib.sha256(('Compass +2 v1/'+char_id).encode()).hexdigest()[:24] if isinstance(char_id,str) and char_id else None
    return dict(role=role,level=int(obj.get('level',0)),identity=identity,bookKey=book_key,
                skills=skills,worn=worn,equipment=equipment,nodes=nodes,
                choices=reward_eval.recorded(tree,nodes,CAMPAIGN_REWARDS))


@lru_cache(maxsize=6)
def read(path,stamp):
    if path.is_symlink() or path.stat().st_size>4000000:raise ValueError()
    raw=path.read_bytes()
    text=raw.decode('utf-8-sig').strip()
    data=from_import(text) if path.suffix.lower()=='.json' else from_save(text)
    if path.suffix.lower()=='.json':
        data['digest']=hashlib.sha256(raw).hexdigest()
    if path.stat().st_mtime_ns!=stamp or not 1<=data['level']<=100:raise ValueError()
    if not isinstance(data['role'],str) or not data['role']:raise ValueError()
    if any(not isinstance(n,str) for n in data['worn'] or []):raise ValueError()
    return data


class Activity:
    """Local play indicator for PoB. No names, paths, credentials or commands."""
    def __init__(self,home):
        self.home=home
        self.last=None
        self.written=0

    def update(self,q,logged,info,data):
        try:
            if (self.home/'pob-auto.txt').read_bytes()!=b'PoB character auto v1':return None
            now=int(time.time())
            eligible=data and data.get('digest') and logged and info and info.get('verified')
            if q.get('playing') and eligible:
                payload=(logged['level'],q.get('edit',0),int(info['revision'])//10**9,data['digest'])
                if payload!=self.last or now-self.written>=10:
                    tmp=self.home/'player-activity.tmp'
                    tmp.write_bytes(('play1 %d %d %d %d %s'%((now,)+payload)).encode('ascii'))
                    tmp.replace(self.home/'player-activity.txt')
                    self.last,self.written=payload,now
            elif self.last:
                (self.home/'player-activity.txt').write_bytes(b'paused')
                self.last=None
            if not eligible:return 'manual'
            with (self.home/'pob-sync.txt').open('rb') as f:
                status=re.fullmatch(rb'sync1 (\d+) (ready|idle|signin|retry|checking|cooldown|mismatch) \d+',f.read(90))
            if status and 0<=now-int(status[1])<45:return status[2].decode('ascii')
            return 'waiting'
        except FileNotFoundError:
            return 'waiting' if self.last else None
        except (OSError,ValueError,TypeError):
            return None


def resolve(files,requested,source,logged,identity):
    # A newer import must never displace the target it is being checked against.
    plans={k:v for k,v in files.items() if k!=source and not reserved(v[0])}
    imports=set()
    if not source and identity and logged:
        eligible=[k for k,(file,mtime,_) in plans.items()
                  if key(logged['character']) in guide.classes(file,mtime)]
        if len(eligible)>1:
            imports={k for k in eligible if k!=requested and imported_id(*plans[k][:2])==identity}
            if len(imports)==len(eligible):imports.clear()
            for k in imports:plans.pop(k)
    if requested in files:plans[requested]=files[requested]
    target,observed=guide.resolve(plans,requested,logged)
    if source=='off' or target not in files:return target,observed,None,None
    if target==source:return target,observed,dict(state='same'),None
    path,stamp,_=files[target]
    roles=guide.classes(path,stamp)
    choices=[source] if source else [k for k,v in files.items() if k!=target and (reserved(v[0]) or k in imports)]
    fallback=None
    for candidate in choices:
        if candidate not in files:continue
        file,revision,meta=files[candidate]
        info=dict(source=meta['title'],modified=meta['modified'],revision=meta['revision'])
        try:
            data=read(file,revision)
        except (OSError,ValueError,ET.ParseError,AttributeError,KeyError,TypeError,RecursionError,OverflowError):
            fallback=fallback or dict(info,state='unavailable')
            continue
        info.update(role=data['role'][:40],level=data['level'])
        same=identity and data['identity'] and identity==data['identity']
        if key(data['role']) not in roles or (observed and identity and data['identity'] and not same):
            fallback=fallback or dict(info,state='other')
            continue
        if not observed or (same and data['level']>observed['level']):
            observed=dict(character=data['role'],level=data['level'],imported=True)
        info.update(state='ok',older=data['level']<observed['level'],verified=bool(same))
        return target,observed,info,data
    return target,observed,fallback or dict(state='empty'),None


def tier(name):
    name=key(name)
    base,_,suffix=name.rpartition(' ')
    return (base,len(suffix)) if base and suffix in ('i','ii','iii') else (name,0)


def links(planned,group):
    """Match sockets on this skill. Resolve other skills after reserving their links."""
    actual=list(group['gems'][1:])
    answer=[]
    for name in planned:
        base,want=tier(name)
        candidates=[g for g in actual if tier(g)[0]==base]
        if candidates:
            gem=max(candidates,key=lambda g:(key(g)==key(name),tier(g)[1]))
            actual.remove(gem)
            have=tier(gem)[1]
            state='linked' if have==want else 'higher' if have>want else 'upgrade'
            answer.append(dict(name=name,state=state,actual=gem))
        else:
            answer.append(dict(name=name,state='missing'))
    return answer


def skill_check(plan,groups,future=(),checkpoint=False):
    remaining=list(groups)
    spare={id(g):list(g['gems'][1:]) for g in groups}
    result={}
    for row in plan:
        name,*supports=row['gems']
        options=[]
        for group in remaining:
            if key(group['gems'][0])!=key(name):continue
            checks=links(supports,group)
            rank=sum({'linked':4,'higher':3,'upgrade':1}.get(c['state'],0) for c in checks)
            options.append((rank,group,checks))
        if not options:
            skill=dict(found=False)
            if checkpoint:skill['supports']=[dict(name=n,state='missing') for n in supports]
            result[str(row['index'])]=skill
            continue
        _,used,checks=max(options,key=lambda v:v[0])
        remaining.remove(used)
        skill=dict(found=True,supports=checks,capacity=used.get('capacity'))
        # A complete later set on the same skill can supersede leveling links.
        # Never infer an upgrade from one matching support or change the stage.
        for step in future:
            if skill.get('ahead'):break
            for other in step['groups']:
                active_name,*later=other['gems']
                if key(name)!=key(active_name) or not later or len(later)!=len(used['gems'])-1:continue
                advanced=links(later,used)
                if (len(later)>len(supports) or any(c['state'] not in ('linked','higher') for c in checks)) and all(
                        c['state'] in ('linked','higher') for c in advanced):
                    skill.update(ahead=step['start'],supports=advanced)
                    break
        for check in skill['supports']:
            if 'actual' in check:spare[id(used)].remove(check['actual'])
        result[str(row['index'])]=skill
    # Use the same tier and copy rules for the live HUD and every preview.
    # A support on another skill is owned, but does not satisfy this link.
    for skill in result.values():
        checks=skill.get('supports',[])
        sources=set()
        for check in checks:
            if check['state'] in ('linked','higher'):continue
            base,want=tier(check['name'])
            def usable(s):
                name,rank=tier(s)
                return name==base and rank>=want
            candidates=[(tier(s)[1],i,s) for i,g in enumerate(groups) for s in spare[id(g)] if usable(s)]
            if candidates:
                _,i,gem=min(candidates)
                spare[id(groups[i])].remove(gem)
                check.update(state='elsewhere',where=groups[i]['gems'][0],actual=gem)
                sources.add(i)
            elif check['state']=='missing' and any(usable(s) for g in groups for s in g['gems'][1:]):
                check.update(state='extra',where=None)
        if skill['found'] and len(checks)>1 and len(sources)==1 and all(c['state']=='elsewhere' for c in checks):
            skill['linksOn']=checks[0]['where']
    return result


def report(plan,info,data):
    if not plan or not data:return info
    stage=plan['stages'][plan['index']]
    result=dict(info)
    if info.get('verified') and data.get('bookKey'):result['bookKey']=data['bookKey']
    # Keep checkpoint comparisons on the *current import*. Cached PoB previews
    # hold only planned data, so an open preview reflects every new import.
    if data.get('equipment') is not None:result['equipment']=data['equipment']
    if data['skills'] is not None:
        levels={}
        for group in data['skills']:
            for name,level in zip(group['gems'],group.get('levels',[])):
                levels[name]=max(level or 0,levels.get(name,0))
            for name in group['gems']:levels.setdefault(name,0)
        result['gemLevels']=levels
        result['stageSkills']=[skill_check(step['groups'],data['skills'],checkpoint=True)
                               for step in plan['stages']]
    if data['skills'] is not None:
        later=plan['stages'][plan['index']+1:] if plan.get('synced') else []
        result['skills']=skill_check(stage['groups'],data['skills'],later)
    if data['worn'] is not None:
        # Count names across equipped slots. Swapped rings and weapon sets count.
        counts=Counter(map(key,data['worn']))
        gear={}
        for entry in stage['gear']:
            if entry['rarity'] not in ('unique','relic'):continue
            item=key(entry['name'])
            status='equipped' if counts[item] else 'later' if entry['level']>data['level'] else 'missing'
            if counts[item]:counts[item]-=1
            gear[entry['slot']]=status
        result['gear']=gear
    if data['nodes'] is not None:
        result['passives']={str(n['id']):str(n['id']) in data['nodes'] for n in plan['allPassives']}
        if info.get('verified') and data['nodes']:
            claimed=[area for i,area in CAMPAIGN_REWARDS.items() if str(i) in data['nodes']]
            # Older XML saves can discard quest nodes on import. Do not infer
            # a missing buff from a save that carries no quest information.
            if claimed or data.get('digest'):result['rewards']=claimed
    return result
