'use strict'
// Broadcast only public, signed release metadata after the draft becomes live.
// This step needs neither GitHub credentials nor the signing key.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https')
const {setTimeout:wait}=require('node:timers/promises')
const {CHANNEL,TOPIC}=require('../release-stream.cjs')
const {INDEX,verify}=require('../updates.cjs')

function post(bytes,request=https.request){
 return new Promise((resolve,reject)=>{
   const req=request(CHANNEL,{
     method:'POST',signal:AbortSignal.timeout(12000),
     headers:{'Content-Type':'text/plain; charset=utf-8','Content-Length':bytes.length,
       'User-Agent':'Compass-EE2-Releases','X-Firebase':'no'}
   },res=>{
     res.on('error',reject)
     if(res.statusCode!==200){
       res.resume()
       reject(Error('Relay HTTP '+res.statusCode));return
     }
     let response=''
     res.setEncoding('utf8')
     res.on('data',chunk=>{
       response+=chunk
       if(response.length>16384){res.destroy();reject(Error('Unexpected relay response'))}
     })
     res.on('end',()=>{
       try{
         const ack=JSON.parse(response)
         if(ack.topic!==TOPIC||ack.event!=='message'||ack.message!==bytes.toString('utf8'))throw Error('Relay did not confirm the notice')
         resolve()
       }catch(error){reject(error)}
     })
   })
   req.on('error',reject)
   req.end(bytes)
 })
}
async function announce(bytes,version,send=post){
 const info=verify(bytes)
 if(info.version!==version||bytes.length>4096)throw Error('Unexpected release notice')
 for(const delay of [0,3000,12000]){
   if(delay)await wait(delay)
   try{
     await send(bytes)
     console.log('Live notice accepted for Compass v'+info.version)
     return
   }catch(error){
     if(delay===12000||error.message.includes('HTTP 4'))throw error
   }
 }
}
if(require.main===module){
 const data=fs.readFileSync(path.join(process.argv[2],INDEX))
 announce(data,process.env.COMPASS_RELEASE_VERSION).catch(()=>{
   console.error('::warning::Live notice failed. Clients will use the GitHub fallback.')
   process.exitCode=1
 })
}
module.exports={post,announce}
