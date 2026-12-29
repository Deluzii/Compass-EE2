"""Local, read-only PoB calculations. Uses only the supervisor's stdio pipes."""
import os
import sys
import re
import json
import hashlib
from pathlib import Path
import datetime
import winreg

HOME = Path(__file__).resolve().parent
sys.path.insert(0, str(HOME))
import guide
import passive
import character
import reward_eval
import path_eval

LIB = HOME / 'engine'
if not LIB.is_dir():
    LIB = HOME.parent / 'Optimizer'
sys.path.insert(0, str(LIB))
from pob import POB, Runtime

def folders():
    roots=[Path.home()/'Documents', Path.home()/'OneDrive'/'Documents', Path.home()/'OneDrive'/'Documentos']
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders') as key:
            roots.insert(0, Path(os.path.expandvars(winreg.QueryValueEx(key, 'Personal')[0])))
    except OSError:
        pass
    return list(dict.fromkeys([d/'Path of Building (PoE2)' for d in roots]+[POB]))

def atlas():
    for folder in folders():
        p=folder/'Compass-Atlas-v1.txt'
        if not p.is_file() or p.is_symlink() or p.stat().st_size>16384:
            continue
        try:
            parts=p.read_text(encoding='utf-8-sig').strip().split('/')
            if parts[0]=='CompassAtlas1':
                idx=int(parts[1])
                if 1<=idx<=len(parts)-2:
                    return f'{idx}:{int(parts[idx+1].split(",")[0])}'
        except (ValueError,IndexError,OSError):
            pass
    return ''

def builds():
    available={}
    for folder in folders():
        candidates=list((folder/'Builds').rglob('*.xml'))
        if folder==POB:
            candidates.append(POB/'poe_api_response.json')
        for p in candidates:
            try:
                if p.is_symlink() or not p.is_file() or p.stat().st_size>4000000:
                    continue
                if p.suffix=='.xml':
                    with p.open('rb') as h:
                        if b'<PathOfBuilding2' not in h.read(1024):
                            continue
                key=hashlib.sha256(str(p.resolve()).casefold().encode()).hexdigest()[:24]
                stamp=p.stat().st_mtime_ns
                available[key]=(p,stamp,dict(id=key,revision=str(stamp),title='Last PoB import' if p.suffix=='.json' else p.stem,
                    character=character.reserved(p),
                    modified=datetime.datetime.fromtimestamp(stamp/1e9).strftime('%d %b %H:%M')))
            except OSError:
                continue
    return dict(sorted(available.items(),key=lambda kv:kv[1][1],reverse=True))

def catalog():
    rt=Runtime()
    try:
        return json.loads(rt.run('''
        local function module(file) return dofile(root.."/native/"..file..".lua") end
        local old=LoadModule
        LoadModule=function(path) return module(path:match("[^/]+$")) end
        local plan=module("AtlasPlan")
        local tablets=module("CompassTablets")
        LoadModule=old
        local book=plan.fresh()
        local rows={}
        for i,p in ipairs(plan.pools) do
            book.index=i
            for j,g in ipairs(p.goals) do
                book[i].goal=j
                local a=tablets.forGoal(book,4,4)
                if a then
                    rows[#rows+1]={id=i..":"..j,pool=a.pool,goal=a.goal,rows=a.rows,why=a.why}
                end
            end
        end
        return json.encode(rows)
        '''))
    finally:
        rt.shutdown()

# A copy of the active build is loaded into the windowless runtime. The PoB editor stays untouched.
INIT = '''
local xml=...
local o=importBuild(xml)
b.characterLevelAutoMode=false
-- Use the copy paired with this overlay even if the PoB editor has no add-ons.
local rotate=assert(loadfile(root.."/native/Rotation.lua"))
local function localModule(name,...)
    if name=="Modules/Compass/CompassGeneration" then
        return assert(loadfile(root.."/native/CompassGeneration.lua"))(...)
    end
    return LoadModule(name,...)
end
local rotation=setfenv(rotate,setmetatable({LoadModule=localModule},{__index=_G}))()
local g=b.skillsTab.socketGroupList[b.mainSocketGroup]
local skill=g and (g.displaySkillList or {})[g.mainActiveSkill or 1]
local useIgnite=skill and skill.activeEffect.grantedEffect.id=="RadiancePlayer"
ee=assert(loadfile(root.."/engine.lua"))({build=b,app=app,recalc=recalc,rotation=rotation,igniteOnly=useIgnite})
local name=skill and skill.activeEffect.grantedEffect.name or ee.selected()
local m=ee.metrics(o,false)
local function num(x) return type(x)=="number" and math.abs(x)<1e9 and x or 0 end
local nodes={}
for id,n in pairs(b.spec.allocNodes or {}) do
    if n.type=="Notable" or n.type=="Keystone" then
        nodes[#nodes+1]={id=id,name=ee.clean(n.dn),asc=not not n.ascendancyName}
    end
end
local flags={level=b.characterLevel,skill=ee.clean(name or "Skill"),ascend=b.spec.curAscendClassName,
    nodes=nodes,skillLevel=skill and skill.activeEffect.level,damageLabel=useIgnite and "Ignite DPS" or "DPS",
    fireMax=num(o.FireResistMax),coldMax=num(o.ColdResistMax),lightningMax=num(o.LightningResistMax),
    manaLeech=num(o.ManaLeechGainRate),esRegen=num(o.EnergyShieldRegen),manaRegen=num(o.ManaRegen),
    cooldown=num(o.Cooldown),avg=num(o.AverageDamage),metrics=m}
return json.encode(flags)
'''
# Read only the targets in this plan from the installed PoB data. Gem Tier
# is the minimum uncut gem, not the player's required character level.
REQUIREMENTS = '''
local names=json.decode(...)
local data=b.data or app.data
local gems,items={},{}
for _,g in pairs(data.gems) do
    local tier=tonumber(g.Tier)
    if names[g.name] and tier and tier>0 then
        local tags=g.tags or {}
        local effect=g.grantedEffect or data.skills[g.grantedEffectId]
        local kind=tags.support and "Support" or tags.persistent and "Spirit" or "Skill"
        local levels={}
        if kind~="Support" and effect and effect.levels then
            for i=tier,math.min(20,g.naturalMaxLevel or 20) do
                local req=effect.levels[i] and effect.levels[i].levelRequirement
                if req then levels[tostring(i)]=math.max(1,req) end
            end
        end
        if not tags.lineage and not tags.lineage_support then
            gems[g.name]={tier=tier,kind=kind,levels=levels}
        end
    end
end
for id,item in pairs(b.itemsTab.items) do
    local base=item.base and item.base.req and item.base.req.level
    local level=item.requirements and item.requirements.level
    if base or level then items[tostring(id)]={base=base,level=level} end
end
return json.encode({gems=gems,items=items})
'''
COMPARE = '''
local raw=...
local scan=ee.analyze({op="gear",gear={raw}})
local response={before=scan.base,rows={},note=scan.notes[1]}
for _,r in ipairs(scan.rows) do
    local slot=r.action.slot
    local id=b.itemsTab.slots[slot].selItemId
    local old=b.itemsTab.items[id]
    local warnings={}
    local function warn(msg) warnings[#warnings+1]=msg end
    if r.dependency then warn(tostring(r.dependency)) end
    local a=r.after
    if r.action.level>b.characterLevel then warn("Requires level "..r.action.level) end
    for _,k in ipairs({"Str","Dex","Int"}) do
        local deficit=(a["need"..k] or 0)-(a[k:lower()] or 0)
        if deficit>math.max(0,(scan.base["need"..k] or 0)-(scan.base[k:lower()] or 0)) then warn("Needs "..math.ceil(deficit).." more "..k) end
    end
    if a.spirit<math.min(0,scan.base.spirit) then warn("Insufficient Spirit") end
    if a.mana-a.cost<math.min(0,scan.base.mana-scan.base.cost) then warn("Insufficient unreserved mana") end
    local obj=new("Item"):Item(raw)
    local unsupported=0
    for _,line in ipairs(obj.modLines or {}) do
        if line.extra or not line.modList then unsupported=unsupported+1 end
    end
    if unsupported>0 then warn(unsupported.." unparsed or partial modifier(s)") end
    response.rows[#response.rows+1]={slot=slot,old=old and ee.clean(old.name) or "Empty",after=a,warnings=warnings}
end
return json.encode(response)
'''
class Worker:
    def __init__(self):
        self.rt=None
        self.loaded=None
        self.live_xml=None
        self.target_xml=None
        self.preview_cache={}
        self.levels=guide.Levels()
        self.activity=guide.Activity()
        self.playerActivity=character.Activity(HOME)
        self.reward_job=reward_eval.Job()
        self.path_job=path_eval.Job()
        self.path_serial=0
        self.track=None
        self.route=None
        self.imported=(None,None)
        self.snapshot=None

    def sync_tree(self):
        self.snapshot=passive.progress(self.route,*self.imported,self.activity)
        payload=key=None
        if self.snapshot is not None and self.target_xml:
            payload=path_eval.prepare(self.route,self.snapshot,self.stage[:2],self.target_xml)
            if payload:key=(self.stage[:2],tuple(payload[2]['missing']))
        self.path_job.submit(key,payload)
        self.poll_paths(force=True)

    def poll_paths(self,force=False):
        serial,result=self.path_job.snapshot()
        if not force and self.path_serial==serial:return
        self.path_serial=serial
        if self.route:
            self.route['ranking']=result
            self.route['rankedFor']=sorted(self.snapshot[0]) if self.snapshot else None
        if self.track:
            if self.snapshot is None and self.track.snapshot is not None:self.track=None
            else:self.track.sync(self.snapshot,force=True)

    def events(self):
        reset,events=self.activity.read()
        if reset:self.track=None
        if reset or events:
            self.sync_tree()
            if self.track and self.track.hint and self.snapshot is None:
                self.track.changed(events)
        else:
            self.poll_paths()
        return reset

    def preview(self,q):
        index=q.get('stage')
        if (not self.loaded or not self.live_xml or self.stage[0]!=q.get('build') or
                str(self.stage[1])!=q.get('revision')):
            return {'error':'Build changed. Reopen the guide to preview this stage.'}
        guide_data=self.profile.get('guide')
        if (not guide_data or not guide_data['synced'] or type(index) is not int or
                not 0<=index<len(guide_data['stages'])):
            return {'error':'This checkpoint is unavailable.'}
        if index not in self.preview_cache:
            raw,plan=guide.plan(self.live_xml,None,preview_index=index)
            # The supervisor serializes all requests. Restore the live calculator
            # before accepting another price check, even on a failed preview.
            try:
                p=json.loads(self.rt.run(INIT,raw))
            except Exception:
                return {'error':'PoB could not calculate this checkpoint.'}
            finally:
                self.rt.run(INIT,self.live_xml)
            guide.notables(plan,p.pop('nodes',[]))
            p['guide']=plan
            if len(self.preview_cache)>=8:
                self.preview_cache.pop(next(iter(self.preview_cache)))
            self.preview_cache[index]=p
        return {'profile':self.preview_cache[index]}

    def process(self,q):
        if q.get('op')=='preview':
            return self.preview(q)
        if q.get('op')=='watch':
            # No capture here. This branch consumes only new game log records.
            self.events()
            result={'area':self.activity.area,'trail':self.activity.trail.copy()}
            if q.get('pressed'):
                result['hint']=self.track.hint if self.track and self.track.pressed==q['pressed'] else None
            return result
        if q.get('op')=='measure':
            # A manual pan, zoom or F7 can request one fit. The previous
            # registered frame stays the reference for future allocations.
            # Never replace a good track with an unrecognized partial view.
            previous=self.track
            if not self.route or not previous or previous.pressed!=q.get('session'):
                return {'expired':True}
            try:
                if self.events() or self.track is None:
                    return {'expired':True}
                node=q.get('node')
                if node and (previous.hint or {}).get('id')!=node:
                    return {'hint':None}
                sample=passive.Track(previous.pressed,self.activity.allocated,self.snapshot)
                found=passive.on_press(self.route,q.get('pressed'),sample)
                if not node:
                    if found:self.track=sample
                    return {'hint':found,'geometry':getattr(sample,'geometry',False)}
                # At high magnification the intended point can be offscreen.
                # Use the same node in both coordinate systems, even if another
                # branch happens to be the first visible candidate.
                idx=previous.hint['step']-1
                if not hasattr(sample,'projected') or idx not in sample.projected:
                    return {'hint':None}
                if idx in sample.lit and not previous.hint.get('complete'):
                    return {'hint':None}
                if self.snapshot is None and idx in sample.visible and idx not in sample.positions:
                    return {'hint':None}
                return {'hint':dict(previous.hint,**sample.projected[idx]),'geometry':getattr(sample,'geometry',False)}
            except Exception:
                return {'unavailable':True}
        if q.get('op')=='passive':
            # Only the main process can submit this event, never the renderer.
            try:
                self.events()
                self.track=passive.Track(q.get('pressed'),self.activity.allocated,self.snapshot)
                if not self.route:return {'hint':None,'unavailable':True}
                hint=passive.on_press(self.route,q.get('pressed'),self.track)
                return {'hint':hint,**({'geometry':True} if getattr(self.track,'geometry',False) else {})}
            except Exception:
                self.track=None
                return {'hint':None,'unavailable':True}
        files=builds()
        logged=self.levels.read()
        key,observed,info,data=character.resolve(files,q.get('build'),q.get('player',''),logged,
                                                self.levels.identity if logged else None)
        if q['op']=='list' or (info and info.get('verified')):
            self.events()
        if info and info.get('verified'):
            info['treeRevision']=self.activity.version
        if q['op']=='list':
            reward_serial,reward_state=self.reward_job.snapshot()
            return {'builds':[v[2] for v in files.values()],'atlas':atlas(),
                    'pobAvailable':(POB/'lua51.dll').is_file() and (POB/'Modules/Calcs.lua').is_file(),
                    'pathRevision':self.path_serial,'pathCalculated':bool(self.route and (self.route.get('ranking') or {}).get('winner')),
                    'rewardRevision':reward_serial,'rewardState':(reward_state or {}).get('state'),
                    'autoState':self.playerActivity.update(q,logged,info,data),
                    'auto':key,'logged':logged,'player':info,'areaLevel':self.activity.area_level}
        if q['op'] not in ('profile','compare'):
            raise ValueError()
        if key not in files:
            self.reward_job.close()
            self.path_job.submit(None,None)
            self.loaded=None
            self.live_xml=None
            self.target_xml=None
            self.preview_cache.clear()
            self.stage=None
            self.track=None
            self.route=None
            self.snapshot=None
            self.imported=(None,None)
            if key=='off':return {'error':'Choose a build in Setup for gear and skill comparisons.'}
            return {'error':'Choose a saved PoB build or import a character in PoB 2.'}
        path,stamp,meta=files[key]
        if not (POB/'lua51.dll').is_file() or not (POB/'Modules/Calcs.lua').is_file():
            return {'error':'PoB 2 was not found. Stash, prices and profit tracking are still available.'}
        if self.rt is None:
            self.rt=Runtime()
        signature=(key,stamp,observed,q.get('player',''),info)
        if self.loaded!=signature:
            self.loaded=None
            raw=path.read_text(encoding='utf-8-sig').strip()
            if '<!ENTITY' in raw or '<!DOCTYPE' in raw:
                raise ValueError()
            raw,plan=guide.plan(raw,observed)
            stage=(key,stamp,plan and plan['index'])
            if getattr(self,'stage',None)!=stage:
                # The displayed endgame tree is unchanged by a gear checkpoint.
                previous=self.route if getattr(self,'stage',None) and self.stage[:2]==stage[:2] else None
                self.stage=None
                self.route=None
                if not previous:self.track=None
                self.profile=json.loads(self.rt.run(INIT,raw))
                self.live_xml=raw
                self.target_xml=guide.target_xml(raw,plan)
                self.preview_cache.clear()
                self.nodes=self.profile.pop('nodes',[])
                if plan:
                    names={name:True for st in plan['stages'] for group in st['groups'] for name in group['gems']}
                    try:
                        self.profile['requirements']=json.loads(self.rt.run(REQUIREMENTS,json.dumps(names)))
                    except Exception:
                        # A data format change must not disable the live guide.
                        self.profile['requirements']={}
                try:
                    self.route=previous or passive.build_route(self.rt,plan)
                except Exception:
                    self.route=None
                self.stage=stage
            guide.notables(plan,self.nodes)
            self.imported=(info,data)
            self.sync_tree()
            if plan and self.route:
                plan['routeStage']=self.route['stage']
                plan['route']=[dict(id=n['id'],step=n['order'],name=passive.instruction(n),
                    stage=n['stage'],kind=n['kind'],x=n['x'],y=n['y'],parent=n['parent'])
                    for n in self.route['path']]
                plan['endgame']=[{k:v for k,v in n.items() if k!='sid'} for n in self.route['endgame']]
            self.profile['guide']=plan
            player=character.report(plan,info,data)
            if self.snapshot is not None and player and 'passives' in player:
                for n in self.route['endgame']:
                    k=str(n['id'])
                    if k in player['passives']:player['passives'][k]=n['id'] in self.snapshot[0]
            self.profile['player']=player
            self.reward_job.schedule(stage,self.live_xml,plan,player,data)
            self.loaded=signature
        if self.profile.get('guide'):
            self.poll_paths()
            if self.route and self.snapshot is not None:
                self.profile['guide']['progress']=passive.summary(self.route,self.snapshot)
            else:self.profile['guide'].pop('progress',None)
            self.profile['guide']['rewardCalc']=self.reward_job.snapshot()[1]
        reply={'profile':self.profile,'source':meta}
        if q['op']=='compare':
            raw=q['raw']
            if not isinstance(raw,str) or len(raw)>24000 or '\x00' in raw or not re.search(r'(?m)^Rarity: (Normal|Magic|Rare|Unique)\s*$',raw):
                return {'error':'Price check an identified English equipment item.'}
            reply['comparison']=json.loads(self.rt.run(COMPARE,raw))
        return reply
    def close(self):
        self.reward_job.close()
        self.path_job.close()
        self.path_job=path_eval.Job()
        self.path_serial=0
        self.live_xml=None
        self.target_xml=None
        self.preview_cache.clear()
        self.track=None
        self.snapshot=None
        self.imported=(None,None)
        if self.rt:
            self.rt.shutdown()
            self.rt=None
            self.loaded=None
            self.stage=None
            self.route=None

if __name__=='__main__':
    if '--catalog' in sys.argv:
        print(json.dumps(catalog()))
    else:
        worker=Worker()
        warm=False
        for line in sys.stdin.buffer:
            try:
                q=json.loads(line)
                result=worker.process(q)
            except Exception as exc:
                if '--test' in sys.argv:
                    raise
                worker.close()
                result={'error':'PoB could not calculate this item or build. Check the selected skill and saved build.'}
            print('EE2:'+json.dumps(result,allow_nan=False),flush=True)
            if not warm and worker.route:
                warm=True
                try:
                    from PIL import ImageGrab
                    from scipy import ndimage, spatial
                except ImportError:
                    pass
        worker.close()
