'use strict'
// EE2 and uIOhook use desktop pixels. The Skills frame scales with game height.
function region(e,game){
 const b=game.bounds
 if(!b||!b.height||!Number.isFinite(e?.x)||!Number.isFinite(e?.y))return ''
 const x=e.x-b.x,y=e.y-b.y,scale=b.height/1080
 const width=game.uiSidebarWidth||666*scale
 if(x<0||x>=b.width||y<0||y>=b.height)return ''
 if(Math.abs(y-68*scale)<=18*scale&&
    Math.min(Math.abs(x-b.width+37*scale),Math.abs(x-b.width+width-37*scale))<=18*scale)return 'inventory'
 if(x>=width)return ''
 if(Math.abs(x-width+37*scale)<=17*scale&&Math.abs(y-68*scale)<=17*scale)return 'close'
 if(y>=160*scale&&y<=850*scale)return 'rows'
 return ''
}

// Only the combined visibility bit leaves this process. No screenshots or
// simulated inputs, and no changes to the loot reader or saved preferences.
function connect({keys,codes,game,active,publish,edited,overlayFocused,toggleCompass}){
 let skills=false,inventory=false,hover=false,hidden=false,chat=false,closing=false,timer
 const held=new Set()
 const shortcuts=new Set([codes.G,codes.I,codes.C,codes.Escape,codes.Space,codes.Enter,codes.NumpadEnter,codes.P,codes.F6].filter(Number.isInteger))
 function update(){
   const next=skills||hover
   if(hidden===next)return
   hidden=next
   publish(hidden)
 }
 function leave(){
   clearTimeout(timer)
   timer=null
   hover=false
   update()
 }
 function close(signal=false){
   if(signal&&(skills||inventory))edited?.()
   inventory=false
   skills=false
   closing=false
   leave()
 }
 function down(e){
   const key=e.keycode
   if(!shortcuts.has(key)||held.has(key))return
   if(!active()&&!(key===codes.F6&&overlayFocused?.()))return
   held.add(key)
   if(e.altKey||e.metaKey)return
   if(key===codes.Enter||key===codes.NumpadEnter){chat=!chat;return}
   if(chat){if(key===codes.Escape)chat=false;return}
   if(e.ctrlKey||e.shiftKey)return
   if(key===codes.F6){
     toggleCompass?.()
   }else if(key===codes.G){
     if(skills)edited?.()
     skills=!skills
     leave()
   }else if(key===codes.C||key===codes.I){
     if(inventory)edited?.()
     inventory=!inventory
   }else if(key===codes.Escape||key===codes.Space||key===codes.P)close(true)
 }
 function up(e){held.delete(e.keycode)}
 function press(e){
   if(e?.button!==1||!active())return
   chat=false
   const at=region(e,game)
   closing=(at==='close'&&skills||at==='inventory'&&inventory)?at:false
 }
 function release(e){
   if(e?.button!==1)return
   if(closing&&active()&&region(e,game)===closing){
     if(closing==='close'){skills=false;leave()}
     else inventory=false
     edited?.()
   }
   closing=false
 }
 // Mouse-only openings, gem pickup and an already-open panel at EE2 startup.
 // Ignore quick crossings in combat. A move never sends pointer positions.
 function move(e){
   if(skills||!game.isActive)return
   if(region(e,game)!=='rows'){
     if(timer||hover)leave()
     return
   }
   if(hover||timer)return
   timer=setTimeout(()=>{
     timer=null
     if(active()){hover=true;update()}
   },160)
 }
 function focus(inGame){
   if(inGame)return
   held.clear()
   chat=closing=false
   leave()
 }
 const handlers={keydown:down,keyup:up,mousedown:press,mouseup:release,mousemove:move}
 for(const [name,fn] of Object.entries(handlers))keys.on(name,fn)
 game.on('active-change',focus)
 function dispose(){
   clearTimeout(timer)
   game.removeListener('active-change',focus)
   for(const [name,fn] of Object.entries(handlers))keys.removeListener(name,fn)
 }
 return {close,dispose,sync:()=>publish(hidden)}
}
module.exports={connect}
