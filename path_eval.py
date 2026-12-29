"""PoB main-tree recommendations. No game input or screen reads."""
from collections import deque
import json
import math
from pathlib import Path
import subprocess
import sys
import threading

HOME=Path(__file__).resolve().parent

def routes(route,taken):
    """One shortest still-connected path to each remaining planned node.

    Explore from every boundary together. On equal distance the saved route
    order breaks the tie. A campaign fork is not a prerequisite of its sibling.
    """
    table={n['id']:n for n in route['path']}
    roots=set(taken).intersection(table)|{route['start']['id']}
    queue=deque()
    seen=set(roots)
    for k,node in table.items():
        if k not in seen and roots.intersection(node['links']):
            queue.append([k])
            seen.add(k)
    while queue:
        path=queue.popleft()
        yield path
        for nxt in sorted(table[path[-1]]['links']):
            if nxt in table and nxt not in seen:
                queue.append(path+[nxt])
                seen.add(nxt)

def rank(paths,stats):
    """Balanced relative gains per point. Evaluate prefixes and whole branches."""
    baseline=stats['base']
    def change(row,key):
        a,b=baseline.get(key,0),row.get(key,0)
        if a<=0:return 0.0
        return math.log(max(1e-6,b/a))
    def pct(v):return round(100*math.expm1(v),2)
    best=None
    for path,values in zip(paths,stats['scores'],strict=True):
        if not values:continue
        damage=change(values,'damage')
        ehp=change(values,'ehp')
        # Avoid valuing evasion alone as protection from a lethal hit.
        hits=[change(values,k) for k in ('Physical','Cold','Fire','Lightning','Chaos') if baseline.get(k,0)>0]
        sustained=.70*ehp+.30*sum(hits)/len(hits) if hits else ehp
        if baseline.get('ehp',0)<=0 and hits:sustained=sum(hits)/len(hits)
        # A purely linear Strength chain should not win on rounding error.
        score=(damage+sustained)/(2*len(path))
        if not math.isfinite(score) or score<=1e-7:continue
        key=(round(score,8),-len(path))
        if not best or key>best[0]:
            best=(key,dict(path=path,damage=pct(damage),ehp=pct(ehp),
                           skill=stats['skill'],ignite=stats['ignite'],level=stats['level'],
                           tested=len(paths)))
    return best[1] if best else None

def prepare(route,snapshot,revision,plan_xml):
    """Only the saved plan and spent point IDs enter the scoring worker."""
    if not route or snapshot is None or not plan_xml or not plan_xml.lstrip().startswith('<'):return
    taken=snapshot[0]
    paths=list(routes(route,taken))
    if not paths:return
    missing=[n['id'] for n in route['path'] if n['id'] not in taken]
    return revision,plan_xml,dict(paths=paths,missing=missing,start=route['start']['id'])

class Engine:
    """Single private PoB runtime reused across allocations and refunds."""
    def __init__(self):
        lib=HOME/'engine'
        if not lib.is_dir():lib=HOME.parent/'Optimizer'
        sys.path.insert(0,str(lib))
        from pob import Runtime
        self.rt=Runtime()
        self.rt.run((HOME/'path_eval.lua').read_text(encoding='utf8'))

    def run(self,q):
        if 'build' in q:
            self.rt.run('return loadPlan(...)',q['build'])
        result=json.loads(self.rt.run('return scorePaths(...)',json.dumps(q['inputs'])))
        return rank(q['inputs']['paths'],result)

    def close(self):self.rt.shutdown()

def serve():
    engine=Engine()
    try:
        for raw in sys.stdin.buffer:
            try:
                result={'winner':engine.run(json.loads(raw))}
                print(json.dumps(result,allow_nan=False),flush=True)
            except Exception:
                print('{"error":true}',flush=True)
    finally:engine.close()

class Job:
    """At most one running evaluation and one newer request. Ignore stale results."""
    def __init__(self):
        self.cv=threading.Condition()
        self.pending=self.key=self.thread=self.process=self.result=None
        self.closed=False
        self.serial=0

    def submit(self,key,payload):
        with self.cv:
            if self.key==key:return
            self.serial+=1
            self.key=key
            self.result={'state':'pending'} if payload else None
            self.pending=(self.serial,payload) if payload else None
            if payload and not self.thread:
                self.thread=threading.Thread(target=self._run,daemon=True)
                self.thread.start()
            self.cv.notify_all()

    def snapshot(self):
        with self.cv:return self.serial,self.result

    def close(self):
        with self.cv:
            self.closed=True
            self.pending=self.key=self.result=None
            self.serial+=1
            self.cv.notify_all()
            if self.process:self._stop(self.process)

    @staticmethod
    def _stop(proc):
        try:proc.kill()
        except OSError:pass

    def _run(self):
        loaded=proc=None
        while True:
            with self.cv:
                self.cv.wait_for(lambda:self.closed or self.pending is not None)
                if self.closed:return
                token,(version,source,inputs)=self.pending
                self.pending=None
            result={'state':'unavailable'}
            timer=None
            try:
                if not proc or proc.poll() is not None:
                    with self.cv:
                        if self.closed:return
                        proc=subprocess.Popen([sys.executable,'-B','-I','-u',str(HOME/'path_eval.py'),'--worker'],
                            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                            creationflags=subprocess.CREATE_NO_WINDOW,cwd=HOME)
                        self.process=proc
                        loaded=None
                packet={'inputs':inputs}
                if version!=loaded:packet['build']=source
                timer=threading.Timer(45,self._stop,args=(proc,))
                timer.daemon=True
                timer.start()
                proc.stdin.write(json.dumps(packet).encode('utf8')+b'\n')
                proc.stdin.flush()
                reply=json.loads(proc.stdout.readline())
                if 'winner' in reply:
                    loaded=version
                    result={'state':'ready','winner':reply['winner']}
                else:loaded=None
            except (ValueError,RuntimeError,OSError,TypeError):
                if proc:self._stop(proc)
                loaded=None
            finally:
                if timer:timer.cancel()
            with self.cv:
                if token==self.serial and not self.closed:
                    self.result=result
                    self.serial+=1
                    self.cv.notify_all()

if __name__=='__main__' and sys.argv[1:]==['--worker']:serve()
