"""Map the selected PoB plan to a single user-requested passive-tree frame."""
from collections import deque
import json
import math
import time

# Coordinates, names and chosen attribute effects all come from PoB's loaded specs.
# Include ordinary travel nodes as well as the notables in the compact guide.
ROUTE = r'''
local sync=...
local sets=sync=="all" and b.treeTab.specList or {b.spec}
local result={}
for i,spec in ipairs(sets) do
    local list={}
    for id,n in pairs(spec.allocNodes or {}) do
        if type(id)=="number" and n.x and n.y and
           not n.isProxy and not n.isOnlyImage and not n.isQuestReward and n.type~="AscendClassStart" then
            local links={}
            for _,next in ipairs(n.linked or {}) do
                if next.id and spec.allocNodes[next.id] then links[#links+1]=next.id end
            end
            list[#list+1]={id=id,x=n.x,y=n.y,kind=n.type,name=ee.clean(n.dn),
                effect=ee.clean((n.sd or {})[1] or ""),links=links,sid=n.stringId,
                asc=not not n.ascendancyName}
        end
    end
    result[i]=list
end
local landmarks={}
for id,n in pairs(sets[#sets].tree.nodes) do
    if type(id)=="number" and n.x and n.y and not n.isProxy and not n.isOnlyImage then
        landmarks[#landmarks+1]={n.x,n.y}
    end
end
return json.encode({specs=result,landmarks=landmarks})
'''

def build_route(runtime, guide):
    if not guide:
        return None
    data=json.loads(runtime.run(ROUTE,'all' if guide['synced'] else 'selected'))
    sets=data['specs']
    if not isinstance(sets,list) or not sets or len(sets)!=len(guide['stages']):
        return None
    # Both views use the last saved tree. The gear/skill checkpoint in
    # guide['index'] can change independently. A standalone build has one set.
    final=sets[-1]
    nodes={n['id']:n for n in final if not n.get('asc') and n['kind']!='AscendClassStart'}
    start=next((k for k,n in nodes.items() if n['kind']=='ClassStart'),None)
    if start is None:
        return None
    # PoB saves a set, not a click order. Earlier checkpoints only prioritize
    # forks. Membership, connections and attribute choices all come from final.
    seen={start}
    path=[]
    for stage,entries in enumerate(sets):
        available={n['id'] for n in entries} & nodes.keys()
        queue=deque([start]+[n['id'] for n in path])
        while queue:
            k=queue.popleft()
            for j in sorted(nodes[k]['links']):
                if j in seen or j not in available or nodes[j]['kind']=='ClassStart':
                    continue
                seen.add(j)
                path.append(dict(nodes[j],parent=k,stage=stage+1,order=len(path)+1))
                queue.append(j)
    if not path:
        return None
    # BFS gives each node a short legal predecessor but interleaves branches.
    # Walk each of those branches through to its end before changing forks,
    # retaining the earlier checkpoint priorities and deterministic numbering.
    children={}
    for n in path:
        children.setdefault((n['stage'],n['parent']),[]).append(n)
    ordered=[]
    for stage in range(1,len(sets)+1):
        for seed in [start]+[n['id'] for n in ordered]:
            stack=list(reversed(children.get((stage,seed),[])))
            while stack:
                n=stack.pop()
                n['order']=len(ordered)+1
                ordered.append(n)
                stack.extend(reversed(children.get((stage,n['id']),[])))
    path=ordered
    # Include ascendancy points in All only. They spend a separate currency.
    endgame={n['id']:n for n in final if n['kind'] not in ('ClassStart','AscendClassStart')}
    edges={key:set() for key in endgame}
    for key,n in endgame.items():
        for other in n['links']:
            if other in edges and other!=key:
                edges[max(key,other)].add(min(key,other))
    layout=[]
    for key,n in sorted(endgame.items()):
        # Each real connection appears once, including forks and loops.
        layout.append(dict(id=key,kind=n['kind'],x=n['x'],y=n['y'],asc=n.get('asc',False),
                           links=sorted(edges[key]),sid=n.get('sid')))
    return dict(path=path,start=nodes[start],stage=len(sets),endgame=layout,landmarks=data['landmarks'],
                level=(guide.get("observed") or {}).get('level'),
                target=guide['stages'][-1]['level'])

def instruction(n):
    if n['name'] in ('Dexterity','Intelligence','Strength','Attribute') and n['effect']:
        return n['effect']
    return n['name']

def direction(a,b):
    dx,dy=b["x"]-a["x"],b["y"]-a["y"]
    if .13*abs(dy) < abs(dx) < .41*abs(dy):
        return ('Down' if dy>0 else 'Up')+' and slightly '+('right' if dx>0 else 'left')
    degrees=math.degrees(math.atan2(dy,dx))
    return ('Right','Down-right','Down','Down-left','Left','Up-left','Up','Up-right')[round(degrees/45)%8]

def progress(route,info,data,activity):
    """Combine a verified PoB snapshot with newer local changes on this character."""
    if not (route and info and info.get('verified') and data and data.get('nodes')):
        return None
    if activity.identity and activity.identity!=data['identity']:return None
    nodes=route['endgame']
    by_sid={n['sid']:n['id'] for n in nodes if n.get('sid')}
    taken={n['id'] for n in nodes if str(n['id']) in data['nodes']}
    stamp=int(info['revision'])//10**9
    level=data['level']
    recent=[]
    for sid,(added,when,at_level) in activity.changes.items():
        key=by_sid.get(sid)
        if key is None:continue
        # GGG can serve the previous character for a while after a level or
        # respec. Respect fresh log changes even if that file was just written.
        if at_level>level or when>=stamp or (at_level==level and when>=stamp-150):
            if added:taken.add(key)
            else:taken.discard(key)
        if added and key in taken:recent.append(key)
    return frozenset(taken),tuple(recent)

def next_index(route,taken,recent):
    # Select only an unallocated, adjacent point in the final main tree.
    # Another linked node can be a valid source on a loop.
    start=route['start']['id']
    order={key:i+1 for i,key in enumerate(recent)}
    candidates=[]
    for i,n in enumerate(route['path']):
        if n['id'] in taken:continue
        parents=[key for key in n['links'] if key==start or key in taken]
        if not parents:continue
        parent=max(parents,key=lambda key:(order.get(key,0),key==n['parent'],-key))
        candidates.append((n['stage'],-order.get(parent,0),i,parent))
    # Only accept a score for the exact set of currently allocated points.
    # Legality and the real predecessor are checked again here, even on loops.
    result=route.get('ranking') or {}
    win=result.get('winner')
    if win and set(route.get('rankedFor') or ())==taken:
        first=win['path'][0]
        for _,_,index,parent in candidates:
            if route['path'][index]['id']==first:return index,parent
    if not candidates:return None,None
    return min(candidates)[2:]

def summary(route,snapshot):
    if snapshot is None:return None
    taken,recent=snapshot
    bits=''.join('1' if n['id'] in taken else '0' for n in route['path'])
    index,parent=next_index(route,taken,recent)
    return dict(allocated=bits,done=bits.count('1'),total=len(bits),
                next=card(route,index,parent) if index is not None else None)

def card(route, index, parent=None):
    path=route['path']
    n=path[index]
    table={r['id']:r for r in [route['start']]+path}
    source=n['parent'] if parent is None else parent
    prev=table[source]
    # Only include graph neighbours. A later step can start on another branch.
    following=[k for k in path[index+1:] if k['parent']==n['id']]
    after=following[0] if following else None
    branch={n['id']}
    goal=None
    for point in path[index:]:
        if point is not n and point['parent'] not in branch:continue
        branch.add(point['id'])
        if point['kind'] in ('Notable','Keystone'):
            goal=point
            break
    extra={}
    result=route.get('ranking') or {}
    win=result.get('winner')
    if win and win['path'][0]==n['id'] and all(k in table for k in win['path']):
        selection=win['path']
        after=table[selection[1]] if len(selection)>1 else None
        goal=table[selection[-1]]
        extra['estimate']=dict(win,points=len(selection),destination=instruction(goal))
    elif result.get('state')=='pending':
        extra['calculating']=True
    return dict(id=n['id'],step=n['order'],total=len(path),stage=route['stage'],
                target=route['target'],label=instruction(n),detail=n['effect'] if n['name']==instruction(n) else '',
                previous=instruction(prev),direction=direction(prev,n),
                after=instruction(after) if after else '',turn=direction(n,after) if after else '',
                goal=instruction(goal) if goal and goal!=n else '',**extra)

def capture(pressed):
    """One foreground game-client read per manual gesture. Never save or send pixels."""
    import ctypes as C
    from ctypes import wintypes as W
    from PIL import ImageGrab
    user=C.WinDLL("user32",use_last_error=True)
    user.GetForegroundWindow.restype=W.HWND
    user.SetThreadDpiAwarenessContext.restype=C.c_void_p
    old=user.SetThreadDpiAwarenessContext(C.c_void_p(-4))
    try:
        window=user.GetForegroundWindow()
        if not window:
            return
        title=C.create_unicode_buffer(160)
        rect=W.RECT()
        pos=W.POINT(0,0)
        if not user.GetWindowTextW(W.HWND(window),title,len(title)) or title.value!='Path of Exile 2':
            return
        if not user.GetClientRect(W.HWND(window),C.byref(rect)) or not user.ClientToScreen(W.HWND(window),C.byref(pos)):
            return
        if rect.right<640 or rect.bottom<360 or rect.right*rect.bottom>35000000:
            return
        if not 0<=time.time()*1000-pressed<=1800 or window!=user.GetForegroundWindow():
            return
        frame=ImageGrab.grab(bbox=(pos.x,pos.y,pos.x+rect.right,pos.y+rect.bottom),all_screens=True)
        if window==user.GetForegroundWindow():
            return frame
    finally:
        if old:user.SetThreadDpiAwarenessContext(C.c_void_p(old))

class Track:
    """Keep only the fitted node coordinates, never the captured frame."""
    def __init__(self,pressed=0,allocated=(),snapshot=None):
        self.pressed=pressed
        self.recent=frozenset(allocated)
        self.snapshot=snapshot
        self.hint=None
        self.indices={}

    def begin(self,route,lit,visible,positions,edge,projected=None):
        self.path=route['path']
        self.route=route
        self.indices={n['sid']:i for i,n in enumerate(self.path) if n.get('sid')}
        by_id={n['id']:i for i,n in enumerate(self.path)}
        final=route.get('endgame',[])
        self.end_indices=[by_id.get(n['id']) for n in final]
        self.extra_indices={n['sid']:i for i,n in enumerate(final) if n.get('sid') and n['id'] not in by_id}
        self.extra_lit=set()
        self.parents={i:by_id.get(n['parent']) for i,n in enumerate(self.path)}
        self.lit=lit
        # Only trust same-session history after an observed link corroborates
        # it. This keeps a previously allocated offscreen fork from repeating.
        known={self.indices[sid] for sid in self.recent if sid in self.indices}
        self.matched_history=bool(known & self.lit)
        if self.snapshot is not None:
            self.load_snapshot()
        elif self.matched_history:
            self.lit.update(known)
            self.extra_lit.update(self.extra_indices[sid] for sid in self.recent if sid in self.extra_indices)
        if self.snapshot is None:self.include_required(by_id)
        self.visible=visible
        self.positions=positions
        self.edge=edge
        self.projected=projected or {}
        self.hint=self.current()
        return self.hint

    def load_snapshot(self):
        taken,_=self.snapshot
        self.lit={i for i,n in enumerate(self.path) if n['id'] in taken}
        self.extra_lit={i for i,n in enumerate(self.route.get('endgame',[])) if n['id'] in taken}

    def sync(self,snapshot,force=False):
        if not force and snapshot==self.snapshot:return
        self.snapshot=snapshot
        if snapshot is not None and self.hint:
            self.load_snapshot()
            self.hint=self.current(confirmed=True)

    def include_required(self,by_id):
        # A late node can be on screen with the start far outside the view.
        # Include a prerequisite only if removing it disconnects a confirmed
        # node from the class start. An unrelated loop must not disable this.
        start=len(self.path)
        lookup={**by_id,self.route['start']['id']:start}
        edges=[set() for _ in lookup]
        for i,n in enumerate(self.path):
            for key in n['links']:
                if key in lookup:
                    j=lookup[key]
                    edges[i].add(j)
                    edges[j].add(i)
        for i in range(len(self.path)):
            if i in self.lit:continue
            reached={start}
            queue=[start]
            while queue:
                for other in edges[queue.pop()]:
                    if other!=i and other not in reached:
                        reached.add(other)
                        queue.append(other)
            if not self.lit.issubset(reached):
                self.lit.add(i)

    def current(self,confirmed=False):
        hint=self.next_node(confirmed)
        if hint:
            # Keep the allocation state even when a side branch changes
            # without changing the next suggested node.
            hint['allocated']=''.join('1' if i in self.lit else '0' for i in range(len(self.path)))
            # Endgame order is independent of the leveling order, even when
            # the same node has a different chosen attribute at endgame.
            hint['endgameAllocated']=''.join('1' if j in self.lit or i in self.extra_lit else '0'
                                             for i,j in enumerate(self.end_indices))
        return hint

    def next_node(self,confirmed=False):
        offscreen=None
        if self.snapshot is not None and len(self.lit)<len(self.path):
            i,parent=next_index(self.route,*self.snapshot)
            if i is None:return None
            # Images establish the viewport only. A dim node, offscreen fork
            # or overlapping planner stroke cannot change the selected skill.
            pos=self.projected.get(i) or self.positions.get(i)
            if not pos:return None
            return dict(card(self.route,i,parent),**pos)
        for i in range(len(self.path)):
            if i in self.lit:continue
            parent=self.parents[i]
            if parent is not None and parent not in self.lit:continue
            # After an allocation, a newly reachable node can be outside the
            # original frame. Its PoB coordinates travel with the same view.
            if (confirmed or (self.matched_history and i not in self.visible)) and i in self.projected:
                return dict(card(self.route,i),**self.projected[i])
            if parent is not None and parent not in self.visible:continue
            if i in self.positions:
                return dict(card(self.route,i),**self.positions[i])
            if i in self.edge and offscreen is None:
                offscreen=dict(card(self.route,i),offscreen=True,**self.projected.get(i,{}))
        if len(self.lit)==len(self.path):
            # Keep the full overlay anchored after the main path is finished.
            i=len(self.path)-1
            return dict(complete=True,id=self.path[i]['id'],step=i+1,stage=self.route['stage'],
                        total=len(self.path),target=self.route['target'],**self.projected.get(i,{}))
        return offscreen

    def changed(self,events):
        update=False
        for sid,allocated in events:
            index=self.indices.get(sid)
            if index is None and sid in self.extra_indices:
                i=self.extra_indices[sid]
                if (i in self.extra_lit)!=allocated:
                    if allocated:self.extra_lit.add(i)
                    else:self.extra_lit.discard(i)
                    update=True
                continue
            if index is None or (index in self.lit)==allocated:continue
            if allocated:self.lit.add(index)
            else:self.lit.discard(index)
            update=True
        if update:self.hint=self.current(confirmed=True)
        return self.hint

def on_press(route, pressed,track=None):
    if not route or not isinstance(pressed,int) or not 0<=time.time()*1000-pressed<=1800:
        return None
    frame=capture(pressed)
    if frame is None:return None
    try:
        return locate(frame,route,track)
    finally:
        frame.close()

# Match the geometry of linked, allocated paths. The tree can be translated
# and zoomed. There is no fixed origin, resolution, node id or pixel target.
def strands(rgb):
    import numpy as np
    from scipy import ndimage
    r,g,b=(c.astype(np.int16) for c in rgb.transpose(2,0,1))
    gold=(r>171)&(g>133)&(b>66)&(r>=g+8)&(r>b+35)&(b*2>r-48)
    labels,_=ndimage.label(gold,np.ones((3,3)))
    lines=[]
    for i,(ys,xs) in enumerate(ndimage.find_objects(labels),1):
        span=max(xs.stop-xs.start,ys.stop-ys.start)
        if span<10 or span>580:continue
        y,x=np.where(labels[ys,xs]==i)
        if len(x)<11 or len(x)>span*max(18,span*.3):continue
        pts=np.column_stack([x+xs.start,y+ys.start])+.5
        centre=pts.mean(axis=0)
        values,vectors=np.linalg.eigh(np.cov(pts.T))
        if values[0]*9>values[1]:continue
        axis=vectors[:,1]
        projected=(pts-centre)@axis
        length=float(np.ptp(projected)+1)
        mid=centre+axis*((projected.max()+projected.min())/2)
        if length>=11:lines.append((length,mid,axis))
    return sorted(lines,key=lambda q:-q[0])[:155],gold

def register(observed,coords,ends,radii):
    import numpy as np
    from scipy.spatial import cKDTree
    if len(observed)<3 or len(ends)<3:return
    lengths=np.array([o[0] for o in observed])
    mids=np.array([o[1] for o in observed])
    axes=np.array([o[2] for o in observed])
    a,b=ends.T
    vectors=coords[b]-coords[a]
    dist=np.linalg.norm(vectors,axis=1)
    dirs=vectors/np.maximum(dist[:,None],1)
    plan_mids=(coords[a]+coords[b])/2
    expected=np.maximum(1,dist-radii[a]-radii[b])
    adjacent=(a[:,None]==b)|(a[:,None]==a)|(b[:,None]==a)|(b[:,None]==b)
    # Two linked edges give a scale and a translation. Validate those using
    # independent edges, rejecting repetitive stretches of straight travel.
    i,j=np.where(np.triu(adjacent,1))
    if not len(i):return
    den=plan_mids[j]-plan_mids[i]
    scale2=np.einsum('ij,ij->i',den,den)
    angle=np.abs(dirs@axes.T)
    queries=[]
    for k in range(min(len(observed),100)):
        near=np.linalg.norm(mids-mids[k],axis=1)
        nearby=np.where((near<1.65*(lengths+lengths[k])) & (near>5))[0]
        choices=np.where(angle[i,k]>.966)[0]
        if not choices.size:continue
        for h in nearby:
            # A long travel section can be nearly straight. Permit vertical
            # links of distinct lengths and check their spacing after fitting.
            parallel=abs(axes[h]@axes[k])>.989
            if parallel and (abs(axes[k,1])<.99 or min(lengths[k],lengths[h])<25):continue
            delta=mids[h]-mids[k]
            ix=choices[angle[j[choices],h]>.966]
            if not ix.size:continue
            sc=den[ix]@delta/np.maximum(1,scale2[ix])
            error=np.linalg.norm(sc[:,None]*den[ix]-delta,axis=1)
            ok=(sc>.021)&(sc<1.1)&(error<near[h]*.125+1.6)
            ok&=np.abs(expected[i[ix]]*sc-lengths[k])<lengths[k]*.37+3
            ok&=np.abs(expected[j[ix]]*sc-lengths[h])<lengths[h]*.37+3
            for q,s in zip(ix[ok],sc[ok]):
                origin=(mids[k]+mids[h] - s*(plan_mids[i[q]]+plan_mids[j[q]]))/2
                queries.append([s,*origin])
        if len(queries)>2600:break
    if not queries:return
    matcher=cKDTree(mids)
    def score(params):
        zoom=params[:,0,None]
        pred=plan_mids[None,:,:]*zoom[:,:,None]+params[:,None,1:]
        gap,which=matcher.query(pred)
        tol=1.7+zoom*37
        match=(gap<tol)&(angle[np.arange(len(a)),which]>.965)
        # Distant clusters can repeat the same angles. Prefer a fit whose
        # link lengths also agree after accounting for the node radii.
        delta=np.abs(expected*zoom-lengths[which])
        match&=delta<lengths[which]*.36+3
        merit=((1-gap/(tol*3)-.5*delta/(lengths[which]+3))*match).sum(axis=1)
        return merit,match,which
    candidates=np.asarray(queries)
    score0,mask,where=score(candidates)
    order=np.argsort(-score0)
    winners=[]
    for q in order[:50]:
        if mask[q].sum()<3:continue
        src=plan_mids[mask[q]]
        dst=mids[where[q][mask[q]]]
        u,v=src.mean(axis=0),dst.mean(axis=0)
        s=((src-u)*(dst-v)).sum()/max(1,((src-u)**2).sum())
        if s<=0:continue
        position=v-s*u
        winners.append([s,*position])
    if not winners:return
    refined=np.array(winners)
    weight,mask,which=score(refined)
    q=weight.argmax()
    if mask[q].sum()<3 or len(set(which[q][mask[q]]))<3:return
    s,x,y=refined[q]
    if np.all(np.abs(dirs[mask[q]]@dirs[mask[q]][0])>.989):
        sizes=expected[mask[q]]*s
        if np.ptp(sizes)<.18*max(sizes):return
        if np.any(np.abs(lengths[which[q][mask[q]]]-sizes)>sizes*.14+1.5):return
    for alt in np.where(weight>=weight[q]-.27)[0]:
        other=refined[alt]
        if abs(other[0]-s)>.035*s or np.linalg.norm(other[1:]-[x,y])>s*150:
            return
    return coords*s+[x,y],s,set(ends[mask[q]].flatten().tolist())

def locate(frame,route,track=None):
    import numpy as np
    h0,w0=frame.height,frame.width
    shrink=min(1.0,2400/w0,1550/h0)
    if shrink<1:
        frame=frame.resize((round(w0*shrink),round(h0*shrink)),2)
    rgb=np.asarray(frame.convert("RGB"))
    h,w=rgb.shape[:2]
    path=route['path']
    lookup={n['id']:i for i,n in enumerate(path)}
    if len(lookup)<4:return
    coords=np.array([[n['x'],n['y']] for n in path])
    ends=np.array([[lookup[n['parent']],i] for i,n in enumerate(path) if n['parent'] in lookup],dtype=int)
    radii=np.array([52 if n["kind"]=="Normal" else 82 for n in path])
    obs,gold=strands(rgb)
    fit=None
    if track is not None and track.snapshot is not None and len(ends):
        # Gold segments belong to allocated nodes. Prefer that subset for
        # alignment, rather than fitting a similar cluster across the tree.
        taken=track.snapshot[0]
        indices=np.array([n['id'] in taken for n in path],dtype=bool)
        subset=ends[indices[ends].all(axis=1)]
        if 3<=len(subset)<len(ends):
            fit=register(obs,coords,subset,radii)
    if fit is None:fit=register(obs,coords,ends,radii)
    if fit is None:
        # The in-game Build Planner can obscure the illuminated gold links.
        # Reuse this same frame and verify the surrounding passive layout.
        import tree_fit
        fit=tree_fit.align(rgb,route,coords)
        if fit is not None and track is not None:track.geometry=True
    if fit is None:return
    xy,zoom,lit=fit
    # Link ends are trimmed differently on different icons. Refine the scale
    # from the bright coloured centres before projecting many steps ahead.
    anchors=[]
    for i in sorted(lit):
        if path[i]['kind']!='Normal':continue
        x,y=xy[i]
        r=max(3,math.ceil(zoom*radii[i]*.96))
        x0,y0=int(x)-r,int(y)-r
        if x0<0 or y0<0 or x0+2*r>=w or y0+2*r>=h:continue
        patch=rgb[y0:y0+2*r+1,x0:x0+2*r+1].astype(float)
        red,green,blue=patch.transpose(2,0,1)
        mask=((green>red+10)&(green>58))|((blue>red+27)&(blue>86))|((red>green*1.7)&(red>100))
        if not r*r*.16<=mask.sum()<=r*r*1.5:continue
        yy,xx=np.where(mask)
        point=np.array([x0+.5+xx.mean(),y0+.5+yy.mean()])
        if np.linalg.norm(point-xy[i])<r*.72:anchors.append((i,point))
    if len(anchors)>=3:
        u=coords[[i for i,_ in anchors]]
        v=np.array([p for _,p in anchors])
        src,dst=u-u.mean(0),v-v.mean(0)
        slope=(src*dst).sum()/max(1,(src*src).sum())
        error=np.linalg.norm(slope*src-dst,axis=1)
        if abs(slope/zoom-1)<.035 and np.max(error)<max(1.35,zoom*17):
            xy=(coords-u.mean(0))*slope+v.mean(0)
            zoom=slope
    def inside(idx):
        x,y=xy[idx]
        r=zoom*radii[idx]+3
        return r<x<w-r and r<y<h-r
    def bounds(idx,amount):
        x,y=xy[idx]
        r=max(2,amount*zoom*radii[idx])
        return np.s_[max(0,int(y-r)):int(y+r+1), max(0,int(x-r)):int(x+r+1)]
    def lit_line(parent,child):
        start,end=xy[parent],xy[child]
        radius=max(1,round(zoom*18))
        hits=0
        for x,y in (start+(end-start)*p for p in (.25,.38,.5,.62,.75)):
            if not (0<=x<w and 0<=y<h):continue
            if gold[max(0,int(y)-radius):int(y)+radius+1,max(0,int(x)-radius):int(x)+radius+1].any():
                hits+=1
        return hits>=3
    visible={i for i in range(len(path)) if inside(i)}
    positions={}
    edge=set()
    def norm(index):
        x,y=xy[index]
        return [round(float(x/w),6),round(float(y/h),6)]
    for i,n in enumerate(path):
        parent=lookup.get(n['parent'])
        if i not in visible:
            if parent in visible:
                midpoint=(xy[parent]+xy[i])/2
                if 0<midpoint[0]<w and 0<midpoint[1]<h and not lit_line(parent,i):
                    edge.add(i)
            continue
        if i not in lit and parent in lit and parent in visible and lit_line(parent,i):
            lit.add(i)
        if i in lit:
            # Retain the original position for an explicitly confirmed refund.
            positions[i]=dict(at=norm(i),radius=round(float(radii[i]*zoom/h),6))
            continue
        area=rgb[bounds(i,1.1)]
        # Do not pin on empty space, a bright panel, an already glowing node,
        # or an ambiguous registration beyond the visible chain.
        if area.size<12 or area.max()<44 or np.mean(area)>119:continue
        if n['kind']=='Normal' and np.mean(rgb[bounds(i,.79)])>88:continue
        if n['kind']=='Normal':
            patch=bounds(i,.95)
            weights=np.maximum(rgb[patch].mean(axis=2)-38,0)
            if weights.sum()>30:
                yy,xx=np.indices(weights.shape)
                centre=np.array([(xx*weights).sum(),(yy*weights).sum()])/weights.sum()
                position=centre+[patch[1].start+.5,patch[0].start+.5]
                if np.linalg.norm(position-xy[i])<zoom*42:xy[i]=position
        positions[i]=dict(at=norm(i),source=norm(parent) if parent is not None else None,
                          radius=round(float(radii[i]*zoom/h),6))
    # Keep the fitted view, including positions beyond the original frame.
    # Normalized client coordinates are independent of OS display scaling.
    projected={}
    for i,n in enumerate(path):
        parent=lookup.get(n['parent'])
        pos=positions.get(i) or dict(at=norm(i),radius=round(float(radii[i]*zoom/h),6))
        pos['source']=norm(parent) if parent is not None else None
        pos['viewScale']=round(float(zoom*1080/h),7)
        projected[i]=pos
    return (track or Track()).begin(route,lit,visible,positions,edge,projected)
