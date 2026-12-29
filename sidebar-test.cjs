'use strict'
// Synthetic observations only. This does not attach to the game or send input.
const {EventEmitter}=require('node:events')
const assert=require('node:assert/strict')
const {setTimeout:pause}=require('node:timers/promises')
const {connect}=require('./sidebar.cjs')
async function run(){
 const keys=new EventEmitter(),game=new EventEmitter(),events=[]
 const codes={G:34,C:46,I:23,Escape:1,Space:57,P:25,Enter:28,NumpadEnter:3612,F6:64}
 game.isActive=true
 game.bounds={x:0,y:0,width:1920,height:1080}
 Object.defineProperty(game,'uiSidebarWidth',{get:()=>Math.round(game.bounds.height*666/1080)})
 let input=true,edits=0,overlay=false,toggles=0
 const sidebar=connect({keys,codes,game,active:()=>game.isActive&&input,publish:value=>events.push(value),edited:()=>edits++,
   overlayFocused:()=>overlay,toggleCompass:()=>toggles++})
 function key(name,flags={}){
   const e={keycode:codes[name],...flags}
   keys.emit('keydown',e)
   keys.emit('keydown',e)
   keys.emit('keyup',e)
 }
 const move=(x,y)=>keys.emit('mousemove',{x,y})
 const click=(x,y,button=1,dx=0)=>{
   keys.emit('mousedown',{x,y,button})
   keys.emit('mouseup',{x:x+dx,y,button})
 }
 function focus(active){
   game.isActive=active
   game.emit('active-change',active)
 }
 sidebar.sync()
 key('F6')
 assert.equal(toggles,1) // a long press should toggle exactly once
 for(const mod of ['shiftKey','altKey','ctrlKey','metaKey'])key('F6',{[mod]:true})
 key('Enter');key('F6');key('Escape')
 focus(false);key('F6')
 assert.equal(toggles,1)
 overlay=true;key('F6');overlay=false
 assert.equal(toggles,2)
 focus(true)
 focus(false);key('G');move(112,215);focus(true)
 input=false;key('G');input=true
 for(const mod of ['altKey','shiftKey','metaKey','ctrlKey'])key('G',{[mod]:true})
 key('Enter');key('G');key('Space');key('Enter')
 key('C',{ctrlKey:true});key('Escape')
 assert.equal(edits,0)
 key('C');key('C')
 key('I');key('Escape')
 key('I');click(1291,68)
 assert.equal(edits,3)
 assert.deepEqual(events,[false])
 for(const end of ['G','Escape','Space','P']){
   events.length=0
   key('G')
   move(960,510)
   key('Space',{shiftKey:true})
   key('Enter');key('G');key('Escape')
   focus(false);key('Space');focus(true)
   assert.deepEqual(events,[true])
   key(end)
   assert.deepEqual(events,[true,false])
 }
 assert.equal(edits,7)
 for(const [width,height,x,y,cx,cy] of [
   [1920,1080,0,0,629,68],[1280,720,0,0,419,45],
   [2560,1440,-2560,120,-1721,211],[3840,2160,0,0,1258,136]]){
   game.bounds={x,y,width,height}
   events.length=0
   key('G')
   click(cx,cy,2);click(cx,cy,1,-100);click(cx-100,cy)
   assert.deepEqual(events,[true])
   click(cx,cy)
   assert.deepEqual(events,[true,false])
 }
 game.bounds={x:0,y:0,width:1920,height:1080}
 events.length=0
 move(175,200);move(700,200)
 await pause(200)
 assert.deepEqual(events,[])
 move(156,210);move(422,361)
 await pause(200)
 assert.deepEqual(events,[true])
 move(720,540)
 assert.deepEqual(events,[true,false])
 move(223,417);key('G');move(729,600)
 await pause(200)
 sidebar.sync()
 assert.deepEqual(events,[true,false,true,true])
 sidebar.close()
 move(228,423);focus(false);focus(true)
 await pause(200)
 assert.deepEqual(events,[true,false,true,true,false])
 move(123,216)
 sidebar.dispose()
 key('F6')
 assert.equal(toggles,2)
 await pause(200)
 assert.equal(events.length,5)
 assert.deepEqual(keys.eventNames(),[])
 assert.deepEqual(game.eventNames(),[])
 console.log('Passed Skills shortcuts, chat, held keys, focus, EE2 shortcuts, close button at four resolutions, hover fallback, cancellation and cleanup.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
