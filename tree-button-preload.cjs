'use strict'
const {ipcRenderer}=require('electron')
window.addEventListener('DOMContentLoaded',()=>{
  const button=document.querySelector('button')
  button.addEventListener('click',()=>ipcRenderer.send('compass:path-click'))
  ipcRenderer.on('compass:path-mode',(_,all,width,height)=>{
    button.style.width=width+'px'
    button.style.height=height+'px'
    button.setAttribute('aria-pressed',String(all===true))
    button.title=all?'Show only the next passive':'Show the endgame PoB tree'
  })
})
