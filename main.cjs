// Only the local EE2 overlay may use this bridge. No network listener or renderer-provided paths.
const {app,ipcMain}=require('electron')
const {spawn}=require('node:child_process')
const fs=require('node:fs'), path=require('node:path'), readline=require('node:readline')
const home=path.join(process.env.LOCALAPPDATA,'Compass-EE2')
const {python,runtime}=JSON.parse(fs.readFileSync(path.join(home,'runtime.json'),'utf8'))
const stateFile=path.join(home,'settings.json')
// A local health indication for diagnosing a restore. Contains no item or build data.
const health={version:app.getVersion(),pid:process.pid,loaded:false,controls:false,pob:false}
function status(key){
 if(key&&health[key])return
 if(key)health[key]=true
 try{fs.writeFileSync(path.join(home,'status.json'),JSON.stringify(health))}catch{}
}
const issue={error:'PoB unavailable. Check the Compass installation and saved build.'}
let child, idle, timer, backlog=[], attached, armed=false, workerEpoch=0
function finish(p,reply){clearTimeout(timer);p.resolve(reply);pump()}
function stop(){
 clearTimeout(timer);clearTimeout(idle)
 const old=child;child=null
 if(old)old.kill()
 for(const p of backlog.splice(0))p.resolve(issue)
}
function pump(){
 clearTimeout(idle)
 if(!backlog.length){idle=setTimeout(stop,4*60*1000);idle.unref();return}
 if(!child){
   const w=spawn(python,['-I','-B','-u',path.join(home,'bridge.py')],{windowsHide:true,cwd:home,stdio:['pipe','pipe','ignore']})
   child=w
   ++workerEpoch
   for(const trigger of ['error','exit'])w.on(trigger,()=>{if(w===child)stop()})
   w.stdin.on('error',()=>{if(w===child)stop()})
   readline.createInterface({input:w.stdout}).on('line',line=>{
     if(w!==child||!line.startsWith('EE2:')||!backlog.length)return
     try{const reply=JSON.parse(line.slice(4));finish(backlog.shift(),reply)}catch{stop()}
   })
 }
 timer=setTimeout(stop,60000)
 child.stdin.write(JSON.stringify(backlog[0].q)+'\n')
}
function request(q){
 if(backlog.length>6)return Promise.resolve({error:'Previous comparison still running. Try again.'})
 return new Promise(resolve=>{backlog.push({q,resolve});if(backlog.length===1)pump()})
}
function preferences(op,data) {
 if(op==='load'){
   status('loaded')
   if(!fs.existsSync(stateFile))return {}
   return JSON.parse(fs.readFileSync(stateFile,'utf8'))
 }
 const text=JSON.stringify(data)
 if(!data||typeof data!=='object'||text.length>512000)throw Error('Invalid settings')
 fs.writeFileSync(stateFile+'.tmp',text,'utf8')
 fs.renameSync(stateFile+'.tmp',stateFile)
 return true
}
// No images, arbitrary OCR text, paths or game input cross the renderer bridge.
let eye,waiting,readerTimer,lastScan=0
function readerStop(){
 clearTimeout(readerTimer)
 const old=eye;eye=null
 if(old)old.kill()
 if(waiting){waiting({state:'unavailable'});waiting=null}
}
function spotted(mode){
 if(mode==='off'){readerStop();return {state:'off'}}
 if(!['game','map'].includes(mode)||waiting||Date.now()-lastScan<300)return {state:'busy'}
 lastScan=Date.now()
 if(!eye){
   const w=spawn(path.join(home,'LootReader.exe'),[],{windowsHide:true,cwd:home,stdio:['pipe','pipe','ignore']})
   eye=w
   for(const reason of ['error','exit'])w.on(reason,()=>{if(eye===w)readerStop()})
   w.stdin.on('error',()=>{if(eye===w)readerStop()})
   readline.createInterface({input:w.stdout}).on('line',line=>{
     if(eye!==w||!waiting)return
     try{
       const result=JSON.parse(line)
       if(result.zone)result.zone=require('node:crypto').createHash('sha256').update(result.zone).digest('hex').slice(0,16)
       if(result.state==='reading')status('lootReading')
       if(['inactive','other','reading','unknown'].includes(result.state))status('lootReady')
       clearTimeout(readerTimer)
       readerTimer=setTimeout(readerStop,20000)
       const resolve=waiting;waiting=null;resolve(result)
     }catch{readerStop()}
   })
 }
 return new Promise(resolve=>{
   waiting=resolve
   clearTimeout(readerTimer)
   readerTimer=setTimeout(readerStop,6000)
   eye.stdin.write(mode+'\n')
 })
}
let releaseTree,pathButton,sidebar,filterWatch
// Temporary UI state only. Keep the guide, loot and tree preferences intact.
let compassHidden=false
function attach(win,url,game,passThrough){
 if(!/^http:\/\/localhost:\d+\/index\.html$/.test(url))return
 status()
 attached={win,url}
 releaseTree?.()
 filterWatch?.dispose()
 sidebar?.dispose()
 pathButton?.dispose()
 const active=()=>!!game?.isActive&&passThrough()&&!win.isDestroyed()&&win.webContents.getURL()===url
 const button=pathButton=require('./tree-button.cjs').create({win,active:()=>!compassHidden&&active(),status})
 const {uIOhook,UiohookKey}=require('uiohook-napi')
 let lastEdit=0
 const localOverlay=()=>!win.isDestroyed()&&win.webContents.getURL()===url
 const updates=require('./updates.cjs').create({home,runtime,version:require('./install.json').version,
   onSignal:()=>status('releaseSignal'),
   notify:data=>{
     if(localOverlay())win.webContents.send('compass:update',data)
     if(data.message==='Up to date.')status('updatesCurrent')
     if(data.live==='connected')status('releaseConnected')
     if(data.readyVersion)status('updateReady')
   }})
 app.once('will-quit',()=>{
   const job=updates.close()
   // The official EE2 updater takes precedence. A queued release survives a restart.
   if(armed||!job||attached?.win!==win)return
   try{
     const helper=spawn(path.join(path.dirname(python),'pythonw.exe'),
       ['-I','-B',path.join(home,'install.py'),'upgrade',job.version,job.sha256,String(job.size)],
       {windowsHide:true,detached:true,stdio:'ignore',cwd:home})
     helper.on('error',()=>{});helper.unref()
   }catch{}
 })
 const high=require('./high-endgame.cjs').create({home,documents:app.getPath('documents')})
 const filter=filterWatch=require('./filter.cjs').create({
   local:process.env.LOCALAPPDATA,documents:app.getPath('documents'),status,
   quiet:high.quiet,
   send:result=>{
     if(!localOverlay())return false
     win.webContents.send('compass:filter',result)
     return true
   }
 })
 function checkKey(){
   if(!game.isActive)return
   const {globalShortcut}=require('electron')
   if(globalShortcut.isRegistered('F4'))status('filterF4Registered')
   if(globalShortcut.isRegistered('F3'))status('stashF3Registered')
 }
 const refocus=on=>{if(on){filter.focus();setImmediate(checkKey)}}
 game.on('active-change',refocus)
 filter.start()
 win.once('closed',()=>{game.removeListener('active-change',refocus);filter.dispose()})
 function syncVisibility(){
   if(localOverlay())win.webContents.send('compass:hidden',compassHidden)
 }
 sidebar=require('./sidebar.cjs').connect({keys:uIOhook,codes:UiohookKey,game,active,
   overlayFocused:()=>localOverlay()&&win.isFocused(),
   toggleCompass:()=>{
     compassHidden=!compassHidden
     if(compassHidden)button.position(null)
     syncVisibility()
   },
   edited:()=>{lastEdit=Math.floor(Date.now()/1000)},
   publish:hidden=>{
     if(localOverlay())win.webContents.send('compass:sidebar',hidden)
   }})
 win.once('closed',sidebar.dispose)
 status('sidebarReady')
 if(Number.isInteger(UiohookKey.F6))status('visibilityReady')
 let currentZone
 const zoomPath=path.join(home,'tree-wheel.json')
 let calibration
 try{calibration=JSON.parse(fs.readFileSync(zoomPath,'utf8'))}catch{}
 releaseTree=require('./passive.cjs').connect({keys:uIOhook,codes:UiohookKey,game,
   calibration,saveCalibration:value=>{
     try{
       fs.writeFileSync(zoomPath+'.tmp',JSON.stringify(value))
       fs.renameSync(zoomPath+'.tmp',zoomPath)
       status('treeCalibrated')
     }catch{}
   },
   active,overButton:button.hit,
   feedback:treeMessage=>{
     if(active())win.webContents.send('compass:passive',{treeMessage})
   },
   publish:hint=>{
     button.update(hint)
     if(!win.isDestroyed()&&win.webContents.getURL()===url)win.webContents.send('compass:passive',hint)
   },
   publishArea:(zone,trail)=>{
     if(currentZone&&zone&&currentZone!==zone)sidebar.close()
     currentZone=zone
     if(!win.isDestroyed()&&win.webContents.getURL()===url)win.webContents.send('compass:area',zone,trail)
   },
   request,status})
 ipcMain.removeHandler('compass:ee2')
 ipcMain.handle('compass:ee2',(event,op,args)=>{
   if(attached.win!==win||win.isDestroyed()||event.sender!==win.webContents||
      event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==url)throw Error('Compass overlay only')
   if(op==='load'||op==='save'){
     const result=preferences(op,args)
     const prefs=require('./preferences.js').load(op==='load'?result:args)
     high.configure(prefs)
     updates.configure(prefs.autoUpdates!==false,prefs.liveUpdates!==false)
     if(op==='load'){sidebar.sync();syncVisibility()}
     releaseTree.enable(prefs.build!=='off'&&prefs.passiveGuide===true,prefs.campaignGuide===true||prefs.routeGuide===true,op==='load',
       prefs.passivePlus!==false,prefs.passiveWheel!==false,prefs.passiveDrag!==false)
     return result
   }
   if(op==='ready'){status('controls');filter.sync();setImmediate(checkKey);return true}
   if(op==='updateStatus')return updates.state()
   if(op==='checkUpdate')return updates.check(true)
   if(op==='guideShown'){status('guideShown');return true}
   if(op==='treeShown'){status('treeShown');return true}
   if(op==='treeButton'){button.position(compassHidden?null:args);return true}
   if(op==='marketReady'){status('marketReady');return true}
   if(op==='highEndgame')return high.check(args)
   if(op==='spotted')return spotted(args)
   const player=args?.player??'',build=args?.build??''
   if(typeof player!=='string'||!/^(off|[0-9a-f]{24})?$/.test(player)||
      typeof build!=='string'||!/^(off|[0-9a-f]{24})?$/.test(build))return issue
   if(op==='list')return request({op,player,build,playing:active(),edit:lastEdit}).then(data=>{
     if(data.autoState==='ready')status('autoImportReady')
     if(data.rewardState==='ready')status('rewardsCalculated')
     if(data.pathCalculated)status('pathsCalculated')
     return {...data,workerEpoch}
   })
   if(op==='preview'){
     const {revision,stage}=args
     if(!build||typeof revision!=='string'||!/^\d{1,24}$/.test(revision)||
        !Number.isSafeInteger(stage)||stage<0||stage>=100)return issue
     return request({op,build,revision,stage})
   }
   if(!['profile','compare'].includes(op))return issue
   if(op==='compare'&&(typeof args.raw!=='string'||args.raw.length>24000))return issue
   return request({op,build,player,raw:op==='compare'?args.raw:undefined}).then(r=>{
     if(r.profile)status('pob')
     if(r.profile?.guide?.observed)status('guideAuto')
     if(r.profile?.guide?.route?.length)status('treeReady')
     if(r.profile?.player)status('playerChecked')
     if(r.profile?.player?.state==='ok')status('playerMatched')
     return r
   })
 })
 app.once('will-quit',stop)
 app.once('will-quit',readerStop)
 app.once('will-quit',releaseTree)
}
// The standard updater is left in charge of downloading, validating and installing the update.
function arm(){
 if(armed)return
 armed=true
 app.once('before-quit',()=>{
   try {
     const helper=spawn(path.join(path.dirname(python),'pythonw.exe'),['-I','-B',path.join(home,'install.py'),'watch',String(process.pid),app.getVersion()],
       {windowsHide:true,detached:true,stdio:'ignore',cwd:home})
     helper.on('error',()=>{});helper.unref()
   } catch {}
 })
}
module.exports={attach,arm,reloadSent:()=>filterWatch?.sent()}
