'use strict'
const path=require('node:path')
const {BrowserWindow,screen}=require('electron')

// The game overlay always passes mouse input through. Only the little
// non-activating child window owns clicks. No game input is synthesized.
function create({win,active,status}){
  let child,ready=false,anchor=null,node=0,mode,area,closed=false
  function hide(){
    anchor=null
    if(child&&!child.isDestroyed()&&child.isVisible())child.hide()
  }
  function visible(){
    return !closed&&node&&anchor&&anchor.id===node&&active()&&!win.isDestroyed()&&win.isVisible()
  }
  function render(){
    if(!visible()){hide();return}
    const box=win.getContentBounds()
    const width=Math.round(anchor.w*box.width),height=Math.round(anchor.h*box.height)
    if(width<30||width>106||height<16||height>56){hide();return}
    const rect={x:box.x+Math.round(anchor.x*box.width),y:box.y+Math.round(anchor.y*box.height),width,height}
    if(!child){
      ready=false
      mode=undefined
      const button=new BrowserWindow({...rect,parent:win,show:false,frame:false,thickFrame:false,
        transparent:true,hasShadow:false,skipTaskbar:true,focusable:false,resizable:false,
        maximizable:false,minimizable:false,fullscreenable:false,movable:false,
        webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
          preload:path.join(__dirname,'tree-button-preload.cjs')}})
      child=button
      button.setMenu(null)
      button.setAlwaysOnTop(true,'screen-saver')
      button.webContents.setWindowOpenHandler(()=>({action:'deny'}))
      button.webContents.on('will-navigate',event=>event.preventDefault())
      button.webContents.ipc.on('compass:path-click',event=>{
        if(button!==child||event.senderFrame!==button.webContents.mainFrame||
           !button.isVisible()||!visible())return
        win.webContents.send('compass:toggle-path',node)
        status('treeButtonClicked')
      })
      button.once('closed',()=>{if(button===child){child=null;ready=false}})
      button.loadFile(path.join(__dirname,'tree-button.html')).then(()=>{
        if(button!==child||button.isDestroyed())return
        ready=true
        render()
      }).catch(()=>{if(!button.isDestroyed())button.destroy();status('treeButtonError')})
      return
    }
    if(!ready)return
    child.setBounds(rect)
    // Windows can impose a 39 DIP minimum even on a frameless window.
    // Clip both its drawing and its native hit area to the actual control.
    if(anchor.all!==mode||area?.width!==width||area?.height!==height){
      mode=anchor.all
      child.setShape([{x:0,y:0,width,height}])
      child.webContents.send('compass:path-mode',mode,width,height)
    }
    area=rect
    if(!child.isVisible())child.showInactive()
    status('treeButtonReady')
  }
  function position(r){
    if(!node||!r||r.id!==node||![r.x,r.y,r.w,r.h].every(Number.isFinite)||
       r.x<0||r.y<0||r.w<=0||r.h<=0||r.x+r.w>1||r.y+r.h>1){hide();return}
    anchor={id:node,x:r.x,y:r.y,w:r.w,h:r.h,all:r.all===true}
    try{render()}catch{hide();status('treeButtonError')}
  }
  function hit(e){
    if(!child?.isVisible()||!Number.isFinite(e?.x)||!Number.isFinite(e?.y))return false
    const p=screen.screenToDipPoint({x:e.x,y:e.y}),r=area
    return p.x>=r.x&&p.y>=r.y&&p.x<r.x+r.width&&p.y<r.y+r.height
  }
  function update(h){
    if(!h||h.motion||h.id!==node)hide()
    node=h?.id||0
  }
  function dispose(){
    closed=true
    win.removeListener('hide',hide)
    win.removeListener('move',hide)
    win.removeListener('closed',dispose)
    if(!win.isDestroyed())win.webContents.removeListener('did-start-loading',hide)
    if(child&&!child.isDestroyed())child.destroy()
  }
  win.on('hide',hide)
  win.on('move',hide)
  win.once('closed',dispose)
  win.webContents.on('did-start-loading',hide)
  return {position,update,hit,dispose}
}
module.exports={create}
