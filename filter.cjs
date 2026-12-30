'use strict'
// Follow only the selected local filter. A switch establishes a new baseline.
// The optional price updater can confirm which league a managed write was for.
const fs=require('node:fs'),path=require('node:path')
function create({local,documents,send,status=()=>{},quiet=()=>false}){
 const folder=path.join(documents,'My Games','Path of Exile 2')
 const ini=path.join(folder,'poe2_production_Config.ini')
 const report=path.join(local,'PoE2-LootFilter','status.json')
 const options={persistent:false,interval:4000}
 let seen=0,ready=false,pending=0,notified=0,disposed=false,target='',league=''
 function selected(){
   try{
     const cfg=fs.readFileSync(ini,'utf8').replace(/^\uFEFF/,'')
     const name=cfg.match(/^item_filter=([^\r\n]+)$/im)?.[1].trim()||''
     if(!/^[^<>:"/\\|?*\x00-\x1f]{1,180}\.filter$/i.test(name)||name.startsWith('.'))return null
     const file=path.join(folder,name)
     const stat=fs.lstatSync(file)
     if(!stat.isFile()||stat.isSymbolicLink())return null
     return {file,league:cfg.match(/^league_selected=([^\r\n]+)$/im)?.[1].trim()||'',stamp:Math.floor(stat.mtimeMs)}
   }catch{return null}
 }
 function publish(){
   if(!ready||disposed||notified===pending)return
   if(send(pending?'updated':'clear')!==false)notified=pending
 }
 function baseline(next=selected()){
   if(disposed)return
   if(target)fs.unwatchFile(target,check)
   target=next?.file||''
   league=next?.league||''
   seen=next?.stamp||0
   if(target)fs.watchFile(target,options,check)
   pending=0
   publish()
 }
 function check(){
   if(disposed)return
   const next=selected()
   if((next?.file||'')!==target||(next?.league||'')!==league)return baseline(next)
   if(!next||next.stamp<=seen)return
   if(quiet(target)){
     seen=next.stamp
     pending=0
     publish()
     return
   }
   try{
     const m=JSON.parse(fs.readFileSync(report,'utf8'))
     if(Math.abs(Date.parse(m.filterWritten)-next.stamp)<=2&&
        (!['updated','unchanged'].includes(m.status)||m.league!==league))return
   }catch{} // Hand-edited filters have no updater report.
   pending=seen=next.stamp
   status('filterChanged')
   publish()
 }
 function start(){
   baseline()
   fs.watchFile(ini,options,check)
   fs.watchFile(report,options,check)
   status('filterWatchReady')
 }
 function sync(){
   ready=true
   notified=0
   check()
   publish()
 }
 function sent(){
   if(disposed)return
   const next=selected()
   if(next?.file===target)seen=Math.max(seen,next.stamp)
   pending=notified=0
   status('filterReloadSent')
   if(ready)send('sent')
 }
 function dispose(){
   if(disposed)return
   disposed=true
   for(const file of [target,ini,report])if(file)fs.unwatchFile(file,check)
 }
 return {start,check,sync,focus:check,sent,baseline,dispose}
}
module.exports={create}
