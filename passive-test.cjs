// No desktop input. Emulate EE2's events to verify per-press behavior.
const {EventEmitter}=require('node:events'),assert=require('node:assert/strict')
const {setTimeout:pause}=require('node:timers/promises')
async function testPlus(){
 const {connect,passiveButton}=require('./passive.cjs')
 const keys=new EventEmitter(),game=new EventEmitter(),codes={P:25,Escape:1}
 const slot={x:583,y:995,button:1}
 for(const [width,height,x,y,cx,cy] of [
   [1920,1080,0,0,583,995],[1280,720,0,0,389,663],[3840,2160,0,0,1166,1990],
   [2560,1440,-2560,120,-1783,1447],[1600,900,120,40,606,869]]){
    const box={x,y,width,height}
    assert(passiveButton({x:cx,y:cy,button:1},box))
    assert(!passiveButton({x:cx+height*.045,y:cy,button:1},box))
 }
 game.bounds={x:0,y:0,width:1920,height:1080}
 let active=true
 const calls=[],pins=[],health=[]
 const release=connect({keys,codes,game,active:()=>active,publish:h=>pins.push(h),
    status:x=>health.push(x),request:async q=>{
      if(q.op==='passive')calls.push(q)
      return {hint:{id:16489,step:6}}
    }})
 const tap=(opts={})=>{
    keys.emit('mousedown',{...slot,...opts})
    keys.emit('mouseup',{...slot,...opts})
 }
 try{
   release.enable(true)
   active=false;tap();active=true
   tap({ctrlKey:true});tap({button:2});tap({button:3});tap({x:632});tap({x:960,y:540})
   keys.emit('mousedown',slot);keys.emit('mousemove',{x:600,y:995});keys.emit('mouseup',slot)
   keys.emit('mousedown',slot);keys.emit('mouseup',{...slot,y:1018})
   await pause(400)
   assert.equal(calls.length,0)
   tap();keys.emit('wheel')
   tap();game.emit('active-change',false)
   release.enable(true,false,false,false)
   tap()
   await pause(410)
   assert.equal(calls.length,0)
   release.enable(true)
   tap()
   keys.emit('mouseup',slot)
   await pause(555)
   assert.equal(calls.length,1)
   assert.deepEqual(Object.keys(calls[0]).sort(),['op','pressed'])
   assert.equal(pins.at(-1).step,6)
   assert(health.includes('treePlusMatched'))
   tap()
   await pause(410)
   assert.equal(calls.length,1)
   keys.emit('keydown',{keycode:codes.P})
   keys.emit('keyup',{keycode:codes.P})
   assert.equal(pins.at(-1),null)
   await pause(400)
   assert.equal(calls.length,1)
 }finally{release()}
 console.log('Passed passive + click, neighbouring button, modifier, focus, drag, wheel, opt-out, no duplicate reads, P close and five display layouts.')
}
async function test(){
 const keys=new EventEmitter(), game=new EventEmitter(), codes={P:25,Escape:1}
 const calls=[],published=[],status=[],areas=[]
 let watchResult={area:'G1_2',hint:{step:6}}
 let active=true,reply,slow=false
 const release=require('./passive.cjs').connect({keys,codes,game,active:()=>active,
   publishArea:z=>areas.push(z),publish:h=>published.push(h),status:s=>status.push(s),request:q=>{
     if(q.op==='watch')return Promise.resolve(watchResult)
     calls.push(q)
     return slow?new Promise(resolve=>reply=resolve):Promise.resolve({hint:{step:6}})
   }})
 const down=opts=>keys.emit('keydown',{keycode:25,...opts})
 const up=()=>keys.emit('keyup',{keycode:25})
 const press=opts=>{down(opts);up()}
 try{
   press()
   release.enable(true)
   active=false;press();active=true
   press({ctrlKey:true});press({shiftKey:true});press({metaKey:true})
   press({altKey:true});keys.emit('keydown',{keycode:42})
   await pause(390)
   assert.equal(calls.length,0)
   down();down();down();up()
   await pause(555)
   assert.equal(calls.length,1)
   assert.equal(calls[0].op,'passive')
   assert(Number.isInteger(calls[0].pressed))
   assert.deepEqual(published,[{step:6}])
   press()
   assert.equal(published.at(-1),null)
   press();keys.emit('wheel')
   press();keys.emit('mousedown')
   press();keys.emit('keydown',{keycode:1})
   press();game.emit('active-change',false)
   press();release.enable(false)
   await pause(385)
   assert.equal(calls.length,1)
   release.enable(true)
   slow=true
   press()
   await pause(555)
   assert.equal(calls.length,2)
   keys.emit('mousedown')
   reply({hint:{step:7}})
   await pause(10)
   assert.deepEqual(published,[{step:6},null])
   slow=false
   press()
   await pause(555)
   assert.deepEqual(published.at(-1),{step:6})
   release.enable(true,true)
   keys.emit('mousedown',{button:1,x:473,y:351})
   keys.emit('mouseup',{button:1,x:474,y:351})
   await pause(75)
   assert.deepEqual(areas,['G1_2'])
   assert.deepEqual(published.at(-1),{step:6})
   watchResult={area:'G1_2',hint:{step:7,id:28556,calculating:true}}
   await pause(230)
   assert.equal(published.at(-1).calculating,true)
   watchResult={area:'G1_2',hint:{step:7,id:28556,estimate:{points:2,damage:10.42}}}
   await pause(220)
   assert.equal(published.at(-1).step,7)
   assert.equal(published.at(-1).estimate.damage,10.42)
   watchResult={area:'G1_2',hint:{step:6,id:16489}}
   await pause(220)
   assert.equal(published.at(-1).step,6)
   assert.equal(calls.length,3)
   keys.emit('mousedown',{x:300,y:250,button:1})
   keys.emit('mousemove',{x:320,y:300})
   keys.emit('mouseup',{x:320,y:300,button:1})
   assert.equal(published.at(-1).step,6)
   keys.emit('keydown',{keycode:codes.Escape})
   assert.equal(published.at(-1),null)
   watchResult={area:'G1_6',hint:null}
   game.emit('active-change',true)
   await pause(65)
   assert.deepEqual(areas,['G1_2','G1_6'])
   press()
   await pause(555)
   assert.equal(published.at(-1).step,6)
   game.emit('active-change',false)
   assert.equal(published.at(-1),null)
 }finally{release()}
 assert.equal(keys.listenerCount('keydown'),0)
 assert.equal(game.listenerCount('active-change'),0)
 console.log('Passed foreground, modifiers, repeat, click, zoom, P close, Escape, disabled, focus loss, stale results and cleanup.')
}
async function recover(){
 const keys=new EventEmitter(),game=new EventEmitter()
 const codes={P:25,Escape:1,F7:65}
 const calls=[],pins=[],feedback=[],health=[]
 const hint={id:9796,step:18,stage:6,viewScale:.108,at:[.48,.55],radius:.006}
 const release=require('./passive.cjs').connect({keys,codes,game,active:()=>true,
   status:x=>health.push(x),publish:h=>pins.push(h),feedback:m=>feedback.push(m),
   request:async q=>{
     if(q.op==='watch')return {hint}
     calls.push(q)
     return calls.length===1?{hint:null}:{hint,geometry:true}
   }})
 function press(keycode){
   keys.emit('keydown',{keycode})
   keys.emit('keydown',{keycode})
   keys.emit('keyup',{keycode})
 }
 try{
   release.enable(true)
   press(codes.P)
   await pause(320)
   assert.equal(calls.length,0)
   await pause(250)
   assert.equal(feedback.at(-1),'miss')
   press(codes.F7)
   await pause(220)
   assert.equal(feedback.at(-1),'aligned')
   assert(health.includes('treeGeometry'))
   assert.equal(pins.at(-1).id,hint.id)
   press(codes.F7)
   await pause(230)
   assert.deepEqual(calls.map(q=>q.op),['passive','passive','measure'])
   assert.equal(calls[2].session,calls[1].pressed)
   assert.equal(pins.length,2)
   assert(!pins.at(-1).motion,'Republish the marker if the renderer lost the old one')
   console.log('Passed opening delay, missed frame feedback, fresh F7, F7 redraw, key repeat and single reads.')
 }finally{release()}
}
Promise.all([test(),testPlus(),recover()]).catch(e=>{console.error(e);process.exitCode=1})
