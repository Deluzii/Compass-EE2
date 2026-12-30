const { contextBridge, ipcRenderer } = require('electron')
if(process.isMainFrame) {
 const call=(op,payload)=>ipcRenderer.invoke('compass:ee2',op,payload)
 contextBridge.exposeInMainWorld('compassLocal',{
   load:()=>call('load'),
   ready:()=>call('ready'),
   updateStatus:()=>call('updateStatus'),
   checkUpdate:()=>call('checkUpdate'),
   onUpdate:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:update',(_event,data)=>fn(data))
   },
   guideShown:()=>call('guideShown'),
   treeShown:()=>call('treeShown'),
   treeButton:box=>call('treeButton',box),
   onTreeToggle:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:toggle-path',(_event,node)=>fn(node))
   },
   onPassive:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:passive',(_event,hint)=>fn(hint))
   },
   onArea:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:area',(_event,zone,trail)=>fn(zone,trail))
   },
   onSidebar:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:sidebar',(_event,hidden)=>fn(hidden===true))
   },
   onCompassHidden:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:hidden',(_event,hidden)=>fn(hidden===true))
   },
   onFilter:fn=>{
     if(typeof fn==='function')ipcRenderer.on('compass:filter',(_event,result)=>fn(result))
   },
   marketReady:()=>call('marketReady'),
   highEndgame:prices=>call('highEndgame',prices),
   save:state=>call('save',state),
   list:(player,build)=>call('list',{player,build}),
   spotted:mode=>call('spotted',mode),
   profile:(build,player)=>call('profile',{build,player}),
   preview:(build,revision,stage)=>call('preview',{build,revision,stage}),
   compare:(build,raw,player)=>call('compare',{build,raw,player})
 })
}
