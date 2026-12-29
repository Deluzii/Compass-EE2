"""Register one passive tree view using colored attribute centers and the PoB layout.

Colored nodes seed possible positions. A winning camera must independently
explain a neighborhood of ordinary passive icons.
"""
def centers(rgb):
    import numpy as np
    from scipy import ndimage as nd
    r,g,b=rgb.transpose(2,0,1).astype(np.int16)
    blue=(b>126)&(b>g+43)&(b>r+40)
    red=(r>168)&(r>g+39)&(r>b+32)&(b>57)
    green=(g>112)&(g>r+26)&(g>b+21)
    labels,_=nd.label(red|green|blue,np.ones((3,3)))
    height,width=rgb.shape[:2]
    candidates=[]
    for i,(ys,xs) in enumerate(nd.find_objects(labels),1):
        w=xs.stop-xs.start
        h=ys.stop-ys.start
        if min(w,h)<3 or max(w,h)>52 or min(w,h)<.62*max(w,h):continue
        x,y=(xs.start+xs.stop)*.5,(ys.start+ys.stop)*.5
        if not (.03*width<x<.97*width and .055*height<y<.88*height):continue
        peak=rgb[int(y),int(x)].max()
        if peak<154 or (labels[ys,xs]==i).sum()<w*h*.52:continue
        candidates.append((x,y,(w+h)*.25,int(peak)))
    candidates.sort(key=lambda c:-c[3])
    return np.array(candidates[:32],dtype=float).reshape(-1,4)

def icons(rgb):
    import numpy as np
    from scipy import ndimage as nd
    # Two luminance levels isolate small circles across zooms. Eroding the
    # mask first disconnects icons from their thin neighboring strands.
    gray=rgb.sum(axis=2,dtype=np.int16)
    points=[]
    for level in (34,54):
        labels,_=nd.label(nd.minimum_filter(gray>level*3,3))
        for ys,xs in nd.find_objects(labels):
            w=xs.stop-xs.start+2
            h=ys.stop-ys.start+2
            if max(w,h)>95 or min(w,h)<4 or min(w,h)<.76*max(w,h):continue
            points.append(((xs.start+xs.stop)*.5,(ys.start+ys.stop)*.5))
    return np.array(points).reshape(-1,2)

def candidates(markers,anchors):
    import numpy as np
    from scipy.spatial import cKDTree
    # At high magnification one filled attribute can be the only one on
    # screen. Estimate scale from its radius and verify against ordinary
    # icons before accepting the camera.
    if len(markers)==1:
        x,y,r,peak=markers[0]
        if r<4 or peak<175:return
        scales=np.linspace(.83,1.18,49)*r/24
        which=np.repeat(np.arange(len(anchors)),len(scales))
        scales=np.tile(scales,len(anchors))
        return scales,[x,y]-anchors[which]*scales[:,None],which
    # No rotation. A pair fixes the scale and translation. Radius and angle
    # agreement prune repeated motifs before comparing the rest of the tree.
    i,j=np.triu_indices(len(markers),1)
    delta=markers[j,:2]-markers[i,:2]
    length=np.linalg.norm(delta,axis=1)
    ok=(length>35)&(np.abs(markers[i,2]-markers[j,2])<.32*markers[i,2]+.5)
    i,j,delta,length=i[ok],j[ok],delta[ok],length[ok]
    if not len(i):return
    a,b=np.where(~np.eye(len(anchors),dtype=bool))
    vector=anchors[b]-anchors[a]
    dist=np.maximum(1,np.linalg.norm(vector,axis=1))
    matches=cKDTree(vector/dist[:,None]).query_ball_point(delta/length[:,None],2.5/length+.005)
    observed=np.repeat(np.arange(len(i)),[len(v) for v in matches])
    if not len(observed):return
    planned=np.concatenate(matches).astype(int)
    zoom=length[observed]/dist[planned]
    radii=(markers[i[observed],2]+markers[j[observed],2])*.5
    ok=(zoom>.035)&(zoom<1.1)&(np.abs(radii-24*zoom)<.25*radii+.55)
    observed,planned,zoom=observed[ok],planned[ok],zoom[ok]
    if not len(zoom):return
    screen=markers[i[observed],:2]+markers[j[observed],:2]
    model=anchors[a[planned]]+anchors[b[planned]]
    return zoom,(screen-model*zoom[:,None])*.5,a[planned]

def refine(model,screen):
    mid=model.mean(axis=0)
    center=screen.mean(axis=0)
    relative=model-mid
    scale=(relative*(screen-center)).sum()/max(1,(relative**2).sum())
    return scale,center-scale*mid

def align(rgb,route,coords):
    import numpy as np
    from scipy.spatial import cKDTree
    if len(route.get('landmarks',[]))<100:return
    attributes=[i for i,n in enumerate(route['path']) if n['name'] in ('Attribute','Dexterity','Strength','Intelligence')]
    if len(attributes)<2:return
    anchors=coords[attributes]
    markers=centers(rgb)
    if not len(markers):return
    seeds=candidates(markers,anchors)
    if seeds is None:return
    scales,offsets,indices=seeds
    if len(scales)>8000:return
    observations=icons(rgb)
    if len(observations)<20:return
    height,width=rgb.shape[:2]
    finder=cKDTree(observations)
    cloud=np.asarray(route['landmarks'],dtype=float)
    nearby=cKDTree(cloud).query(anchors,k=min(len(cloud),112))[1]
    def score(z,ofs,refs):
        xy=refs*z[:,None,None]+ofs[:,None,:]
        tolerance=(1.5+z*10)[:,None]
        gap,which=finder.query(xy,distance_upper_bound=tolerance.max())
        good=(gap<tolerance)&(xy[:,:,0]>width*.015)&(xy[:,:,0]<width*.985)
        good&=(xy[:,:,1]>height*.06)&(xy[:,:,1]<height*.91)
        merit=(np.maximum(1-gap/tolerance*.85,0)*good).sum(axis=1)
        return merit,good,which
    # Bound the working set even with chat, effects or HUD icons present.
    fits=[]
    for start in range(0,len(scales),480):
        batch=slice(start,start+480)
        refs=cloud[nearby[indices[batch]]]
        merit,good,which=score(scales[batch],offsets[batch],refs)
        for k in np.argsort(-merit)[:16]:
            if good[k].sum()<12:continue
            s,o=refine(refs[k,good[k]],observations[which[k,good[k]]])
            if s>0:fits.append((merit[k],s,o))
    if not fits:return
    models=[]
    for _,s,o in sorted(fits,key=lambda a:-a[0])[:32]:
        if any(abs(s-z)<.003*z and np.linalg.norm(o-t)<s*20 for z,t in models):continue
        models.append((s,o))
    scales,offsets=map(np.array,zip(*models))
    merit,good,which=score(scales,offsets,cloud[None,:,:])
    win=merit.argmax()
    if merit[win]<15 or good[win].sum()<22:return
    for other in np.where(merit>=merit[win]*.84)[0]:
        if abs(scales[win]-scales[other])>scales[win]*.015 or np.linalg.norm(offsets[win]-offsets[other])>scales[win]*80:return
    s,o=refine(cloud[good[win]],observations[which[win,good[win]]])
    gap,idx=cKDTree(markers[:,:2]).query(anchors*s+o)
    lit={attributes[k] for k in np.where((gap<max(1.8,s*14))&(np.abs(markers[idx,2]-s*24)<s*9+.4))[0]}
    if len(lit)<min(2,len(markers)):return
    return coords*s+o,s,lit
