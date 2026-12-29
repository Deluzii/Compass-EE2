(()=>{
 'use strict'
 const validPoint=point=>Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)
 const bound=(value,min,max)=>Math.max(min,Math.min(max,value))
 const svg=(tag,attributes)=>{
   const element=document.createElementNS('http://www.w3.org/2000/svg',tag)
   for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value)
   return element
 }
 // Work in PoB tree units. One transform then moves every marker with the
 // next passive, including nodes that were outside the opening view.
 function routeLayer(nodes,origin,h){
   const layer=svg('svg',{class:'cp-route','aria-hidden':'true'})
   const group=svg('g',{}),edges=svg('g',{}),points=svg('g',{})
   const byId=new Map(nodes.map(n=>[n.id,n]))
   const radius=n=>n.kind==='Normal'?52:82
   const lit=new Set(nodes.filter((_,i)=>h.endgameAllocated?.[i]==='1').map(n=>n.id))
   for(const n of nodes){
     const x=n.x-origin.x,y=n.y-origin.y
     for(const id of n.links){
       const parent=byId.get(id)
       if(!parent)continue
       const dx=parent.x-n.x,dy=parent.y-n.y,d=Math.hypot(dx,dy)
       const a=radius(n)+27,b=radius(parent)+27
       if(d>a+b)edges.append(svg('line',{x1:x+dx*a/d,y1:y+dy*a/d,
         x2:x+dx*(1-b/d),y2:y+dy*(1-b/d),class:lit.has(n.id)&&lit.has(id)?'cp-taken':'cp-plan'}))
     }
     // The active point already has its own bright ring and label.
     if(n.id!==origin.id||h.complete||h.calculating)points.append(svg('circle',{cx:x,cy:y,r:radius(n)+21,
       'data-id':n.id,class:lit.has(n.id)?'cp-taken':'cp-plan'}))
   }
   group.append(edges,points)
   layer.append(group)
   return layer
 }
 function connect({state,bridge,host,drawGuide,persist}){
   let layer,ring,card,activeNode,frame,latest,reported=false
   let route,origin,nodes,last,buttonTimer
   let notice,noticeTimer
   function message(code){
     clearTimeout(noticeTimer)
     notice?.remove()
     notice=null
     if(!code||state.open||state.prefs.passiveGuide===false)return
     const text={miss:'Zoom out to show a few allocated nodes, then press F7',
       aligned:'Tree aligned',retry:'Open Passives and press F7 again'}[code]
     if(!text)return
     notice=document.createElement('div')
     notice.id='ce-tree-message'
     notice.setAttribute('role','status')
     notice.textContent=text
     document.getElementById('overlay-window')?.appendChild(notice)
     noticeTimer=setTimeout(()=>message(''),code==='aligned'?1100:3400)
   }
   const all=()=>state.prefs.passiveAll===true
   function button(rect){
     clearTimeout(buttonTimer)
     bridge.treeButton?.(state.compassHidden?null:rect)?.catch(()=>{})
   }
   function syncButton(){
     if(state.compassHidden)button(null)
     else if(last&&layer?.isConnected)place(last)
   }
   function drawPath(h){
     route?.remove()
     route=null
     if(all()&&origin){
       route=routeLayer(nodes,origin,h)
       layer.prepend(route)
     }
   }
   function clear(){
     message('')
     if(frame!=null)cancelAnimationFrame(frame)
     if(layer)button(null)
     frame=null
     latest=null
     route=origin=nodes=last=null
     layer?.remove()
     layer=ring=card=activeNode=null
     if(state.passiveShown){
       state.passiveShown=false
       drawGuide()
     }
   }
   function place(h){
     if(!layer?.isConnected||!h)return
     last=h
     const w=layer.clientWidth,ht=layer.clientHeight
     const x=validPoint(h.at)?w*h.at[0]:NaN,y=validPoint(h.at)?ht*h.at[1]:NaN
     const scale=h.viewScale*ht/1080
     const canToggle=origin&&Number.isFinite(x+y+scale)&&scale>0&&w>0&&ht>0
     if(route&&canToggle)route.firstElementChild.setAttribute('transform','translate('+x+' '+y+') scale('+scale+')')
     const radius=bound(Math.ceil(ht*(h.radius||0))+5,11,Math.max(15,ht*.12))
     const label=h.calculating?'Comparing paths…':h.complete?'Main tree complete':String(h.label||'').replace(/^\+(\d+) to (Dexterity|Intelligence|Strength)$/i,
        (_,n,stat)=>'+'+n+' '+stat.slice(0,3))
     const ready=!h.complete&&!h.calculating
     const pinned=ready&&x>=0&&x<=w&&y>=0&&y<=ht
     ring.hidden=!pinned
     let left=22,top=ht*.24,note=label
     if(ready&&!pinned&&validPoint(h.at)){
       // Show direction only. Preserve the true point beyond the edge so
       // the ring can return as soon as the player drags it back into view.
       const dx=x-w/2,dy=y-ht/2
       const arrow=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]
       note=arrow+'  '+label
     }else if(ready&&!pinned&&h.offscreen)note=label+' · '+h.direction
     if(card.textContent!==note)card.textContent=note
     const cw=card.offsetWidth,ch=card.offsetHeight
     const bw=54,bh=26,extra=canToggle?bw+4:0,full=cw+extra
     let right=true
     if(pinned){
       Object.assign(ring.style,{left:x+'px',top:y+'px',width:2*radius+'px',height:2*radius+'px'})
       const pad=radius+18
       // Prefer whichever side leaves the next few passives free to click.
       const cost=start=>{
         if(start<10||start+full>w-10)return 1000
         let score=0
         for(const n of nodes||[]){
           if(n.id===origin.id)continue
           const nx=x+(n.x-origin.x)*scale,dy=(n.y-origin.y)*scale
           const r=(n.kind==='Normal'?52:82)*scale+5
           if(Math.abs(dy)<ch/2+r&&nx+r>start&&nx-r<start+full)
             score+=n.links.includes(origin.id)?10:1
         }
         return score
       }
       right=cost(x+pad)<=cost(x-pad-full)
       left=right?x+pad:x-full-pad
       top=y-ch/2
       card.className=right?'cp-note cp-right':'cp-note cp-left'
     }else{
       card.className='cp-note'
       if(ready&&validPoint(h.at)){
         const dx=x-w/2,dy=y-ht/2
         const k=Math.min((w-full-20)/(2*Math.abs(dx)||1),(ht-ch-20)/(2*Math.abs(dy)||1))
         left=(w-full)/2+k*dx
         top=(ht-ch)/2+k*dy
       }
     }
     const boundedY=bound(top,10,ht-ch-10)
     left=bound(left,10,w-full-10)
     card.style.left=(right?left:left+extra)+'px'
     card.style.top=boundedY+'px'
     clearTimeout(buttonTimer)
     if(canToggle){
       const rect={id:h.id,x:(right?left+cw+4:left)/w,y:(boundedY+(ch-bh)/2)/ht,w:bw/w,h:bh/ht,all:all()}
       // Hide the native hit area during motion, then restore it by the label.
       if(h.motion)buttonTimer=setTimeout(()=>button(rect),75)
       else button(rect)
     }else button(null)
     if(pinned){
       card.style.setProperty('--cp-anchor',y-boundedY+'px')
       if(!reported&&ring.getClientRects().length){
         reported=true
         bridge.treeShown?.().catch(()=>{})
       }
     }
   }
   function show(h){
     if(typeof h?.treeMessage==='string'){message(h.treeMessage);return}
     if(!h||state.open||state.prefs.passiveGuide===false){clear();return}
     if(!h.motion)message('')
     if(h.motion){
       if(!layer?.isConnected||h.id!==activeNode)return
       latest=h
       if(frame==null)frame=requestAnimationFrame(()=>{
         frame=null
         place(latest)
       })
       return
     }
     const root=document.getElementById('overlay-window')
     const plan=state.profile?.guide
     const anchor=plan?.route?.find(n=>n.id===h.id&&n.step===h.step&&(h.complete||n.name===h.label))
     if(!root||!plan||!anchor||h.stage!==plan.routeStage||
        (!validPoint(h.at)&&!h.complete&&!h.offscreen)){clear();return}
     if(frame!=null)cancelAnimationFrame(frame)
     latest=frame=null
     if(!layer?.isConnected){
       layer=document.createElement('aside')
       layer.id='ce-passive'
       layer.setAttribute('aria-live','polite')
       ring=document.createElement('i')
       ring.className='cp-ring'
       card=document.createElement('section')
       card.className='cp-note'
       layer.append(ring,card)
       root.appendChild(layer)
     }
     activeNode=h.id
     // The next main-tree point anchors the full endgame overlay.
     const final=plan.endgame
     nodes=validPoint(h.at)&&h.viewScale>0&&plan.route.length===h.total&&
       final?.length&&final.length===h.endgameAllocated?.length&&
       final.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&Array.isArray(n.links))?final:null
     origin=nodes?anchor:null
     drawPath(h)
     state.lastPassive=h.complete||h.calculating?null:{id:h.id,step:h.step,stage:h.stage,label:h.label}
     state.passiveShown=true
     drawGuide()
     place(h)
   }
   bridge.onPassive?.(show)
   bridge.onTreeToggle?.(id=>{
     if(!origin||!layer?.isConnected||activeNode!==id||!last||state.open)return
     state.prefs.passiveAll=!all()
     drawPath(last)
     place({...last,motion:false})
     persist?.()
   })
   host.onEvent('MAIN->OVERLAY::visibility',e=>{if(!e.isVisible)clear()})
   host.onEvent('MAIN->OVERLAY::focus-change',e=>{if(!e.game||e.overlay)clear()})
   host.onEvent('MAIN->CLIENT::item-text',clear)
   window.addEventListener('resize',clear)
   window.addEventListener('keydown',e=>{if(e.key==='Escape')clear()})
   return {clear,syncButton}
 }
 globalThis.CompassPassive={connect}
})()
