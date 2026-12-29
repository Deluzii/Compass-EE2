'use strict'
// One public topic for every installation. No device IDs, logins or user settings.
const https=require('node:https')
const TOPIC='compass-ee2-stable-29464259cac55374'
const CHANNEL='https://ntfy.sh/'+TOPIC
const STREAM=CHANNEL+'/json?since=latest'
const MAX_LINE=16384

function subscribe(receive,report,{get=https.get,schedule=setTimeout,random=Math.random}={}){
 let stopped=false,attempt=0,reconnect,disconnect
 function connect(){
   if(stopped)return
   let closed=false,req,res,timeout,opened=false,buffer='',count=0,windowStart=Date.now()
   function arm(delay){
     clearTimeout(timeout)
     timeout=schedule(()=>end(),delay)
     timeout.unref?.()
   }
   function end(){
     if(closed)return
     closed=true
     clearTimeout(timeout)
     res?.destroy()
     req?.destroy()
     if(stopped)return
     report('offline')
     const limited=res?.statusCode===429||res?.statusCode===403
     const delay=limited?300000:Math.min(300000,5000*2**Math.min(attempt++,6))
     reconnect=schedule(connect,Math.round(delay*(1+random()*.2)))
     reconnect.unref?.()
   }
   disconnect=end
   function line(text){
     if(text.length>MAX_LINE)return end()
     if(!text)return
     if(Date.now()-windowStart>60000){count=0;windowStart=Date.now()}
     if(++count>30)return end()
     let event
     try{event=JSON.parse(text)}catch{return}
     if(event?.topic!==TOPIC)return
     if(event.event==='open'||event.event==='keepalive'){
       if(!opened){opened=true;report('connected')}
       if(event.event==='keepalive')attempt=0
       arm(125000)
     }else if(opened&&event.event==='message'&&!event.attachment&&
              typeof event.message==='string'&&event.message.length<=4096){
       // The updater validates the signature before acting on this wake-up.
       receive(event.message)
     }
   }
   arm(20000)
   try{
     req=get(STREAM,{headers:{'User-Agent':'Compass-EE2-Updater','Accept':'application/x-ndjson'}},response=>{
       if(closed){response.destroy();return}
       res=response
       res.on('error',end)
       res.once('close',end)
       res.once('end',end)
       if(res.statusCode!==200||!/^application\/x-ndjson\b/i.test(res.headers['content-type']||''))return end()
       res.setEncoding('utf8')
       res.on('data',chunk=>{
         if(closed)return
         buffer+=chunk
         let at
         while(!closed&&(at=buffer.indexOf('\n'))>=0){
           const row=buffer.slice(0,at)
           buffer=buffer.slice(at+1)
           line(row)
         }
         if(buffer.length>MAX_LINE)end()
       })
     })
     req.on('error',end)
   }catch{end()}
 }
 connect()
 return ()=>{stopped=true;clearTimeout(reconnect);disconnect?.()}
}
module.exports={TOPIC,CHANNEL,STREAM,subscribe}
