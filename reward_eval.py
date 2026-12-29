"""Offline campaign comparisons. The child owns its PoB build and all Lua state."""
import json
from pathlib import Path
import re
import subprocess
import sys
import threading

HERE=Path(__file__).resolve().parent
# Only current campaign decisions. Match options by full effect, never by
# position in the game's dialog or by PoB's (sometimes outdated) area name.
QUESTS={
    'G2_6':('Medallion',{
        'charges':'30% increased Charm Charges Gained +1 Charm Slot',
        'duration':'30% increased Charm Effect Duration +1 Charm Slot'}),
    'G3_4':('Venom Draught',{
        'stone':'25% increased Stun Threshold',
        'veil':'30% increased Elemental Ailment Threshold',
        'clarity':'25% increased Mana Regeneration Rate'}),
    'G4_3_1':('Tribal Medicine',{
        'kaom':'30% increased Global Armour, Evasion and Energy Shield',
        'rakiata':'+15% of Armour also applies to Elemental Damage Gain Deflection Rating equal to 12% of Evasion Rating 12% faster start of Energy Shield Recharge'}),
    'Tawhoa':("Tawhoa's Test",{'dex':'+5 to Dexterity','lightning':'+5% to Lightning Resistance'}),
    'Tasalio':("Tasalio's Test",{'int':'+5 to Intelligence','cold':'+5% to Cold Resistance'}),
    'Ngamahu':("Ngamahu's Test",{'str':'+5 to Strength','fire':'+5% to Fire Resistance'}),
    'G4_5_1':('Goddess of Justice',{
        'life':'30% increased Life Recovery from Flasks',
        'mana':'30% increased Mana Recovery from Flasks'})
}
SWAPPABLE={'G2_6','G4_5_1'}
TATTOOS={'Tawhoa':('Dex','Lightning'),'Tasalio':('Int','Cold'),'Ngamahu':('Str','Fire')}

def normalized(text):
    return ' '.join(text.lower().split())

def recorded(tree,nodes,reward_ids):
    """Resolve actual quest modifiers without exporting character or item data."""
    overrides=tree.get('skill_overrides')
    if not nodes or not isinstance(overrides,dict):return {}
    result={}
    for node,group in reward_ids.items():
        if group not in QUESTS or str(node) not in nodes:continue
        override=overrides.get(str(node))
        if not isinstance(override,dict):continue
        stats=override.get('stats')
        if not isinstance(stats,list) or not all(isinstance(s,str) for s in stats):continue
        # PoE wraps terms in [internal id|display text] or [display text].
        clean=re.sub(r'\[(?:[^\]\|]*\|)?([^\]]+)\]',r'\1',' '.join(stats))
        def canonical(s):
            s=normalized(s).replace('global ','').replace('+','')
            return sorted(re.findall(r'[a-z]+|\d+%?',s))
        for cid,effect in QUESTS[group][1].items():
            if canonical(clean)==canonical(effect):result[group]=cid
    return result

def mana_shortfall(s):
    # This estimates sustained use of the main skill, not a burst rotation.
    spent=max(s.get('ManaPerSecondCost',0),s.get('ManaCost',0)*s.get('Speed',0))
    restored=s.get('ManaRegenRecovery',s.get('ManaRegen',0))+s.get('ManaLeechGainRate',0)
    return max(0,spent+s.get('ManaDegen',0)-restored)

def compare(group,row):
    """Produce one pick or None. No fallbacks to a named build or fixed reward."""
    base=row['base']
    expected={normalized(v):k for k,v in QUESTS[group][1].items()}
    results={expected.get(normalized(v['option'])):v['stats'] for v in row['variants']}
    if set(results)!=set(expected.values()) or len(row['variants'])!=len(expected):return
    def diff(cid,key):
        return results[cid][key]-base[key]
    def relative(cid,key):
        return diff(cid,key)/max(1,base[key])
    def winner(cid,reason,utility=False):
        return dict(choice=cid,reason=reason,utility=utility)
    # Never replace an explicit choice in the planned configuration with
    # a computed preference. Unknown options do not match the allowlist.
    saved=row.get('saved')
    chosen=expected.get(normalized(saved)) if isinstance(saved,str) else None
    if chosen:return winner(chosen,'Selected in the saved PoB plan')
    if group=='G4_3_1':
        if base['TotalEHP']<=0 or any(o['TotalEHP']<=0 for o in results.values()):return
        key='TotalEHP'
        if abs(results['kaom'][key]-results['rakiata'][key])<.5:
            # EHP can tie under an immunity. Prefer the higher damage ceiling.
            key='Damage'
            if abs(results['kaom'][key]-results['rakiata'][key])<.01:return
        cid=max(results,key=lambda k:results[k][key])
        change=diff(cid,key)
        if change<=0:return
        return winner(cid,'+'+format(change,',.0f')+(' effective HP' if key=='TotalEHP' else ' DPS'))

    if group in TATTOOS:
        attr,element=TATTOOS[group]
        a,r=attr.lower(),element.lower()
        if diff(a,attr)<=0 or diff(r,element+'ResistTotal')<=0:return
        missing=max(0,base['Req'+attr]-base[attr])
        if missing>0:
            return winner(a,'Closes '+str(int(min(missing,diff(a,attr))))+' of your missing '+attr)
        res=diff(r,element+'Resist')
        if res>0:return winner(r,'+'+format(res,'.0f')+'% usable '+element.lower()+' resistance')
        if diff(a,'TotalEHP')>=1:return winner(a,'+'+format(diff(a,'TotalEHP'),',.0f')+' effective HP')
        if diff(a,'Damage')>=1:return winner(a,'+'+format(diff(a,'Damage'),',.0f')+' DPS')
        return winner(a,element+' resistance already capped',True)

    if group=='G3_4':
        if mana_shortfall(base)>0 and mana_shortfall(results['clarity'])<mana_shortfall(base):
            return winner('clarity','Main skill spends more mana than you recover',True)
        gains={}
        if not base['StunImmune'] and base.get('StunAvoidChance',0)<100:
            gains['stone']=relative('stone','StunThreshold')
        immune=base['ElementalAilmentImmune'] or all(base.get(k+'AvoidChance',0)>=100 for k in ('Shock','Freeze','Chill','Ignite'))
        if not immune:
            gains['veil']=relative('veil','AilmentThreshold')
        if gains and max(gains.values())>0:
            cid=max(gains,key=gains.get)
            return winner(cid,'+'+format(gains[cid]*100,'.1f')+'% '+('stun' if cid=='stone' else 'ailment')+' threshold',True)
        if diff('clarity','ManaRegen')>0 and base.get('ManaUnreserved',0)>0:
            return winner('clarity','+'+format(diff('clarity','ManaRegen'),'.1f')+' mana per second',True)
        return

    # Utility comparisons use the measured increase over existing additive
    # bonuses. EHP alone does not describe flask demand or charm uptime.
    def gain(cid,key):
        return diff(cid,key)/max(1,100+base[key])
    if group=='G2_6':
        charges=gain('charges','CharmChargesGained')
        duration=gain('duration','CharmDuration')
        if min(charges,duration)<=0:return
        if charges>=duration:
            return winner('charges','+'+format(charges*100,'.1f')+'% relative charge gain',True)
        return winner('duration','+'+format(duration*100,'.1f')+'% relative charm duration',True)
    if group=='G4_5_1':
        life=gain('life','FlaskLifeRecovery')
        mana=gain('mana','FlaskManaRecovery')
        if min(life,mana)<=0:return
        hp=not base['ChaosInoculation'] and base.get('LifeUnreserved',0)>1 and base.get('LifeFlask1MaxCharges',0)>0
        mp=base.get('ManaUnreserved',0)>0 and base.get('ManaFlask2MaxCharges',0)>0
        if mp and (not hp or mana_shortfall(base)>0):
            return winner('mana','Main skill has a mana deficit' if hp else 'No usable life flask',True)
        if hp:
            return winner('life','Main skill sustains mana' if mp else 'No usable mana flask',True)

def calculate(plan,live,claims,claimed):
    """Use final sets for permanent choices and current sets for swappable ones."""
    lib=HERE/'engine'
    if not lib.is_dir():lib=HERE.parent/'Optimizer'
    sys.path.insert(0,str(lib))
    from pob import Runtime
    lua=(HERE/'reward_eval.lua').read_text(encoding='utf8')
    inputs={group:normalized(QUESTS[group][1][choice]) for group,choice in claims.items()
            if group in QUESTS and choice in QUESTS[group][1]}
    targets={}
    for group in QUESTS:
        if group not in claimed:
            xml=live if group in SWAPPABLE and live else plan
            targets.setdefault(xml,[]).append(group)
    picks={}
    if not targets:return picks
    runtime=Runtime()
    try:
        for xml,groups in targets.items():
            req={'questions':{v[0]:k for k,v in QUESTS.items()},'claims':inputs,'evaluate':groups}
            result=json.loads(runtime.run(lua,xml,json.dumps(req)))
            for group in groups:
                try:
                    winner=compare(group,result['rows'][group])
                    if winner:
                        picks[group]=dict(winner,level=int(result['level']),stage='current' if group in SWAPPABLE else 'target')
                except (TypeError,KeyError,ValueError,ArithmeticError):
                    # Unsupported PoB options never inherit a previous winner.
                    continue
    finally:
        runtime.shutdown()
    return picks

class Job:
    """One asynchronous comparison at a time. Never block passive or price checks."""
    def __init__(self):
        self.serial=0
        self.key=None
        self.thread=None
        self.result=None
        self.process=None
        self.lock=threading.Lock()

    def _cancel(self):
        if self.process is not None:
            try:self.process.kill()
            except OSError:pass
            self.process=None
        self.key=None
        self.thread=None
        self.result=None
        self.serial+=1

    def close(self):
        with self.lock:
            if self.key is not None:self._cancel()

    def schedule(self,stage,xml,plan,player,data):
        if not plan:
            self.close()
            return
        claimed=sorted(set((player or {}).get('rewards',[])).intersection(QUESTS))
        active=data.get('choices',{}) if data and claimed else {}
        claims={k:v for k,v in active.items() if k in claimed}
        key=(stage,tuple(claimed),tuple(sorted(claims.items())))
        with self.lock:
            if key==self.key:return
            self._cancel()
            self.key=key
            self.result={'state':'pending'}
            try:
                import guide
                final=guide.target_xml(xml,plan)
                payload={'plan':final,'live':xml if final!=xml else None,'claims':claims,'claimed':claimed}
                self.thread=threading.Thread(target=self._run,args=(self.serial,payload),daemon=True)
                self.thread.start()
            except Exception:
                self.result={'state':'unavailable'}

    def _run(self,token,payload):
        result={'state':'unavailable'}
        try:
            cmd=[sys.executable,'-I','-B',str(HERE/'reward_eval.py'),'--evaluate']
            payload=json.dumps(payload,ensure_ascii=False).encode('utf8')
            with self.lock:
                if token!=self.serial:return
                proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,cwd=HERE,creationflags=subprocess.CREATE_NO_WINDOW)
                self.process=proc
            try:
                raw,_=proc.communicate(payload,timeout=55)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.communicate()
                return
            if proc.returncode==0:
                picks=json.loads(raw)
                if isinstance(picks,dict):result={'state':'ready','picks':picks}
        except (OSError,ValueError,RuntimeError,TypeError):
            pass
        finally:
            with self.lock:
                if token==self.serial:
                    self.process=None
                    self.result=result
                    self.serial+=1

    def snapshot(self):
        with self.lock:return self.serial,self.result

if __name__=='__main__' and sys.argv[1:]==['--evaluate']:
    payload=json.loads(sys.stdin.buffer.read())
    print(json.dumps(calculate(**payload),allow_nan=False))
