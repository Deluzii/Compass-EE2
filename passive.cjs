'use strict'
// A manual opening, zoom, completed drag or F7 can request one local frame.
// The repeating watcher only tails Client.txt. Mouse motion never reads pixels.
const {TreeView}=require('./tree-view.cjs')
function modified(e){return e.ctrlKey||e.altKey||e.shiftKey||e.metaKey}
function inside(e,box){
  return e&&box&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&
    e.x>=box.x&&e.y>=box.y&&e.x<box.x+box.width&&e.y<box.y+box.height
}
function passiveButton(e,bounds){
  if(!e||e.button!==1||modified(e)||!bounds)return false
  const {x,y,width,height}=bounds
  if(![x,y,width,height,e.x,e.y].every(Number.isFinite)||width<640||height<360)return false
  // EE2's game bounds and uIOhook both use physical desktop pixels. The
  // notification row sits beside the flasks and scales with HUD height.
  const scale=height/1080
  const cx=x+583*scale,cy=y+height-85*scale
  return Math.abs(e.x-cx)<=22*scale&&Math.abs(e.y-cy)<=22*scale
}
function connect({keys,codes,game,active,publish,publishArea,request,status,calibration,saveCalibration,overButton,feedback}){
 let enabled=false,campaign=false,held=false,generation=0,pressed=0,shown=null
 let view=null,motion,alignHeld=false
 let timer,poll,busy=false,closed=false,drag=null,lastArea,lastTrail,click=null,clickEnabled=true
 let fitTimer,fitEpoch=0,autoWheel=true,autoDrag=true,opening=false,firstReady=0
 const zoomKeys=new Set()
 function cancelFit(){
   clearTimeout(fitTimer)
   fitTimer=null
   ++fitEpoch
 }
 function schedule(delay=shown?160:1250){
   clearTimeout(poll)
   if(!closed&&(campaign||shown)&&!busy){
     poll=setTimeout(watch,delay)
     poll.unref?.()
   }
 }
 function clear(){
   ++generation
   cancelFit()
   zoomKeys.clear()
   opening=false
   clearTimeout(timer)
   clearTimeout(motion)
   view=null
   motion=null
   pressed=0
   drag=null
   click=null
   if(shown){shown=null;publish(null)}
   feedback?.('')
   schedule()
 }
 function show(hint){
   clearTimeout(motion)
   motion=null
   shown=hint
   publish(view?view.project(hint):hint)
   clearTimeout(timer)
   timer=setTimeout(clear,120000)
   schedule()
 }
 function remember(learned){
   if(!learned)return
   calibration=learned
   saveCalibration?.(learned)
 }
 // A newer gesture supersedes a pending read and any fit still in flight.
 // Keep the current overlay and allocation tracker alive during the match.
 function measure(trigger){
   if(!enabled||!pressed||closed||!active())return
   cancelFit()
   const at=Date.now(),token=fitEpoch,session=pressed
   const fromWheel=trigger==='wheel',fromDrag=trigger==='drag'
   const valid=()=>!closed&&session===pressed&&token===fitEpoch&&enabled&&
     (!fromWheel||autoWheel)&&(!fromDrag||autoDrag)&&active()&&Date.now()-at<1800
   const settle=fromDrag||trigger==='align'?145:280
   fitTimer=setTimeout(async()=>{
     fitTimer=null
     if(!valid()||drag?.started)return
     const original=shown
     try{
       status(fromDrag?'treeDragCheck':fromWheel?'treeWheelCheck':trigger==='page'?'treePageCheck':'treeAlign')
       const r=await request({op:'measure',session,pressed:at,node:original?.id||0})
       if(!valid()||original!==shown||drag?.started)return
       if(r?.expired){clear();if(trigger==='align')feedback?.('retry');return}
       if(!r?.hint){
         status('treeFitMiss')
         if(trigger==='align')feedback?.(r?.unavailable||r?.error?'retry':'miss')
         return
       }
       if(r.geometry)status('treeGeometry')
       if(view&&original?.at){
         const correction=view.align(original,r.hint,fromWheel||trigger==='align')
         if(!correction){if(trigger==='align')feedback?.('miss');return}
         remember(correction.learned)
         // F7 also rebuilds a layer removed by a HUD/profile refresh.
         if(trigger==='align')show(original)
         else moved()
       }else{
         view=new TreeView(r.hint,calibration)
         show(r.hint)
         status('treeMatched')
       }
       status(fromDrag?'treeDragSynced':trigger==='align'?'treeRealigned':'treeZoomSynced')
       if(trigger==='align')feedback?.('aligned')
     }catch{if(valid()){status('treeFitMiss');if(trigger==='align')feedback?.('retry')}}
   },Math.max(settle,firstReady-at+40))
 }
 function moved(){
   if(motion)return
   const token=generation
   motion=setTimeout(()=>{
     motion=null
     if(token!==generation||!view||!shown||!active())return
     publish({...view.project(shown),motion:true})
     clearTimeout(timer)
     timer=setTimeout(clear,120000)
   },8)
 }
 async function watch(){
   if(closed||busy)return
   if(!active()){schedule();return}
   const token=generation
   const reading=shown?pressed:0
   busy=true
   try{
     const result=await request({op:'watch',pressed:reading})
     if(closed||!active()||!result||result.error)return
     const trail=Array.isArray(result.trail)?result.trail:[]
     const routeKey=trail.join(',')
     if(campaign&&typeof result.area==='string'&&(lastArea!==result.area||lastTrail!==routeKey)){
       lastArea=result.area
       lastTrail=routeKey
       publishArea?.(lastArea,trail)
       status('areaReady')
     }
     if(token!==generation||!shown||!reading||!('hint' in result))return
     if(!result.hint){clear();return}
     if(result.hint.id!==shown.id||!!result.hint.complete!==!!shown.complete||
        !!result.hint.calculating!==!!shown.calculating||
        JSON.stringify(result.hint.estimate)!==JSON.stringify(shown.estimate)||
        result.hint.allocated!==shown.allocated||result.hint.endgameAllocated!==shown.endgameAllocated){
       show(result.hint)
       if(!result.hint.calculating)status('treeAdvanced')
     }
   }catch{}finally{busy=false;schedule()}
 }
 function openTree(viaPlus,align=false){
   clear()
   const token=generation
   pressed=Date.now()
   opening=true
   // On opening, PoE can draw the connectors before the icons fade in.
   const delay=align?145:500
   firstReady=pressed+delay
   status(align?'treeAlign':viaPlus?'treePlus':'treeKey')
   timer=setTimeout(async()=>{
     if(token!==generation||!active()){if(token===generation)clear();return}
     try{
       const result=await request({op:'passive',pressed})
       if(token!==generation)return
       opening=false
       if(!active()||Date.now()-pressed>2600){clear();if(active())feedback?.('retry');return}
       status(result?.unavailable?'treeUnavailable':'treeChecked')
       if(!result?.hint){
         status('treeFitMiss')
         feedback?.(result?.unavailable||result?.error?'retry':'miss')
         // A partial opening can show too few links. A deliberate pan or
         // zoom can still acquire the first match for a short time.
         timer=setTimeout(clear,15000)
         return
       }
       if(result.geometry)status('treeGeometry')
       view=new TreeView(result.hint,calibration)
       show(result.hint)
       status('treeMatched')
       if(align){status('treeRealigned');feedback?.('aligned')}
       if(viaPlus)status('treePlusMatched')
     }catch{if(token===generation){clear();feedback?.('retry')}}
   },delay)
 }
 function onDown(e){
   if(e.keycode===codes.Escape){if(pressed||click)clear();return}
   if(codes.F7&&e.keycode===codes.F7){
     if(alignHeld)return
     alignHeld=true
     if(enabled&&!modified(e)&&active()){
       drag=null
       if(pressed&&shown)measure('align')
       else openTree(false,true)
     }
     return
   }
   if((codes.PageUp&&e.keycode===codes.PageUp)||(codes.PageDown&&e.keycode===codes.PageDown)){
     if(enabled&&pressed&&!modified(e)&&active()&&!zoomKeys.has(e.keycode)){
       zoomKeys.add(e.keycode)
       cancelFit()
     }
     return
   }
   if(e.keycode!==codes.P||held)return
   held=true
   if(!enabled||modified(e)||!active())return
   if(pressed&&(shown||opening))clear()
   else openTree(false)
 }
 function onUp(e){
   if(zoomKeys.delete(e.keycode)&&!modified(e))measure('page')
   if(e.keycode===codes.P)held=false
   if(e.keycode===codes.F7)alignHeld=false
 }
 // A normal click on the tree may open the attribute picker. Never issue
 // another request while waiting for the log to confirm an allocation.
 function down(e){
   click=null
   if(!pressed){
     if(enabled&&clickEnabled&&passiveButton(e,game?.bounds)&&active())
        click={x:e.x,y:e.y,at:Date.now()}
     return
   }
   if(!e||!Number.isFinite(e.x)||!Number.isFinite(e.y)){clear();return}
   if(drag||modified(e)||!inside(e,game?.bounds)||!active()||overButton?.(e))return
   if(e.button===1||e.button===2)drag={x:e.x,y:e.y,button:e.button,started:false}
 }
 function move(e){
   if(click&&(!e||Math.hypot(e.x-click.x,e.y-click.y)>7))click=null
   if(!drag)return
   if(!Number.isFinite(e?.x)||!Number.isFinite(e?.y)||modified(e)){drag=null;return}
   const dx=e.x-drag.x,dy=e.y-drag.y
   if(!drag.started&&Math.hypot(dx,dy)<=6)return
   if(!drag.started)cancelFit()
   drag.started=true
   drag.x=e.x;drag.y=e.y
   if(shown?.at&&view?.pan(dx,dy,game?.bounds)){
     status('treePanned')
     moved()
   }
 }
 function up(e){
   if(drag&&e?.button&&drag.button!==e.button)return
   if((click||drag)&&e)move(e)
   // Only a matching button release can finish a pan. The last delta may
   // arrive on mouseup itself. A click or an attribute choice needs no read.
   const start=click,panned=drag?.started&&drag.button===e?.button
   click=null
   drag=null
   if(panned&&autoDrag&&inside(e,game?.bounds))measure('drag')
   if(start&&Date.now()-start.at<=1000&&enabled&&clickEnabled&&!pressed&&
      passiveButton(e,game?.bounds)&&active())openTree(true)
 }
 function wheel(e){
   click=null
   if(!e&&pressed){clear();return}
   if(!enabled||!pressed||!e||modified(e)||e.direction===4||!Number.isInteger(e.rotation)||
      !e.rotation||!active()||drag?.started)return
   const box=game?.bounds
   if(!box||!box.width||!box.height||overButton?.(e))return
   if(Number.isFinite(e.x)&&Number.isFinite(e.y)&&!inside(e,box))return
   if(shown?.at&&view&&view.wheel(e,box)){
     status('treeZoomed')
     moved()
   }
   if(autoWheel)measure('wheel')
   else cancelFit()
 }
 const handlers={keydown:onDown,keyup:onUp,mousedown:down,mousemove:move,mouseup:up,wheel}
 for(const [name,fn] of Object.entries(handlers))keys.on(name,fn)
 function onFocus(inGame){if(!inGame)clear();else schedule(10)}
 game?.on('active-change',onFocus)
 function release(){
   closed=true
   clear()
   game?.removeListener('active-change',onFocus)
   for(const [name,fn] of Object.entries(handlers))keys.removeListener(name,fn)
 }
 release.enable=(value,area=false,initial=false,icon=true,wheelCheck=true,dragCheck=true)=>{
   enabled=!!value
   if((autoWheel&&!wheelCheck)||(autoDrag&&!dragCheck))cancelFit()
   autoWheel=!!wheelCheck
   autoDrag=!!dragCheck
   if(enabled&&autoWheel)status('treeAutoZoom')
   if(enabled&&autoDrag)status('treeAutoDrag')
   clickEnabled=!!icon
   if(!clickEnabled)click=null
   if(!enabled)clear()
   else status('treeEnabled')
   if(initial||campaign!==!!area){
     lastArea=undefined
     campaign=!!area
     if(!campaign)publishArea?.('')
     schedule(20)
   }
 }
 release.clear=clear
 return release
}
module.exports={connect,passiveButton}
