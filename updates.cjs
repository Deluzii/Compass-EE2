'use strict'
// The renderer can request a check. It cannot supply a URL, key, path or command.
const crypto=require('node:crypto'),fs=require('node:fs'),https=require('node:https'),path=require('node:path')
const REPO='Deluzii/Compass-EE2'
const PUBLIC_KEY='MCowBQYDK2VwAyEAjpkX1vjvwFaVTqP3YieuAOukJIXQT7nH8E+9k9j2KGo='
const BASE='https://github.com/'+REPO+'/releases/'
const INDEX='Compass-EE2-release.json',FULL='Compass-EE2-Windows.zip',PATCH='Compass-EE2-update.zip'
const hosts=new Set(['github.com','objects.githubusercontent.com','release-assets.githubusercontent.com','github-releases.githubusercontent.com'])
const hash=data=>crypto.createHash('sha256').update(data).digest('hex')
function newer(a,b){
 const parse=v=>{
   if(typeof v!=='string'||!/^(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/.test(v))throw Error('Bad version')
   return v.split('.').map(Number)
 }
 const x=parse(a),y=parse(b)
 return (x[0]-y[0]||x[1]-y[1]||x[2]-y[2])>0
}
function verify(bytes,publicKey=PUBLIC_KEY){
 if(bytes.length>16384)throw Error('Oversize release metadata')
 const {signed,signature}=JSON.parse(bytes)
 const key=crypto.createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'})
 if(typeof signed!=='string'||typeof signature!=='string'||key.asymmetricKeyType!=='ed25519'||
    !crypto.verify(null,Buffer.from(signed),key,Buffer.from(signature,'base64')))throw Error('Invalid release signature')
 const info=JSON.parse(signed)
 if(info.schema!==1||info.project!==REPO||!newer(info.version,'0.0.0')||!/^[a-f0-9]{64}$/.test(info.runtime))throw Error('Wrong release')
 for(const name of [PATCH,FULL]){
   const file=info.files[name]
   if(!file||!/^[a-f0-9]{64}$/.test(file.sha256)||!Number.isSafeInteger(file.size)||
      file.size<1||file.size>(name===PATCH?12:100)*1024*1024)throw Error('Invalid release size or digest')
 }
 return info
}
function download(uri,limit,redirects=4){
 const url=new URL(uri)
 if(!hosts.has(url.hostname)||url.protocol!=='https:'||url.username||url.password||url.port||redirects<0)throw Error('Unexpected release host')
 return new Promise((resolve,reject)=>{
   const req=https.get(url,{headers:{'User-Agent':'Compass-EE2-Updater'},signal:AbortSignal.timeout(limit>16384?120000:20000)},res=>{
     res.on('error',reject)
     if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
       res.resume()
       try{resolve(download(new URL(res.headers.location,url),limit,redirects-1))}catch(e){reject(e)}
       return
     }
     if(res.statusCode!==200||Number(res.headers['content-length'])>limit){
       res.destroy();reject(Error('GitHub download unavailable'));return
     }
     const parts=[]
     let size=0
     res.on('data',chunk=>{
       size+=chunk.length
       if(size>limit){res.destroy();reject(Error('Release exceeds limit'));return}
       parts.push(chunk)
     })
     res.on('end',()=>resolve(Buffer.concat(parts)))
   })
   req.on('error',reject)
 })
}
function create({home,version,runtime,notify,get=download,publicKey=PUBLIC_KEY}){
 const dir=path.join(home,'updates')
 let enabled,queued=null,busy=false,timer,first,epoch=0
 let state={version,message:'Waiting for a release check.'}
 const tell=message=>{state={version,message};notify(state)}
 function write(name,buf){
   fs.mkdirSync(dir,{recursive:true})
   const file=path.join(dir,name)
   fs.writeFileSync(file+'.tmp',buf)
   fs.renameSync(file+'.tmp',file)
 }
 function select(info){
   const name=info.runtime===runtime?PATCH:FULL
   return {name,version:info.version,...info.files[name]}
 }
 function cached(asset){
   try{
     const file=path.join(dir,'pending.zip')
     return fs.statSync(file).size===asset.size&&hash(fs.readFileSync(file))===asset.sha256
   }catch{return false}
 }
 function ready(asset){
   queued=asset
   tell('v'+asset.version+' is ready. Quit EE2 from the tray to install it.')
 }
 function resume(){
   try{
     const file=path.join(dir,'release.json')
     if(fs.statSync(file).size>16384)return
     const info=verify(fs.readFileSync(file),publicKey)
     if(!newer(info.version,version))return
     const asset=select(info)
     if(cached(asset))ready(asset)
   }catch{} // A missing, outdated or partial download is never applied.
 }
 async function check(manual=false){
   if(busy||(!manual&&!enabled))return state
   busy=true
   const id=epoch
   try{
     if(!queued)tell('Checking GitHub…')
     const bytes=await get(BASE+'latest/download/'+INDEX,16384)
     if(id!==epoch)return state
     const info=verify(bytes,publicKey)
     if(!newer(info.version,version)){
       if(!queued)tell('Up to date.')
     }else if(!enabled){
       tell('v'+info.version+' is available. Enable updates to install it.')
     }else if(!queued||newer(info.version,queued.version)){
       const asset=select(info)
       tell('Downloading v'+asset.version+'…')
       const payload=await get(BASE+'download/v'+asset.version+'/'+asset.name,asset.size)
       if(id!==epoch||!enabled)return state
       if(payload.length!==asset.size||hash(payload)!==asset.sha256)throw Error('Bad package digest')
       write('pending.zip',payload)
       write('release.json',bytes)
       ready(asset)
     }else ready(queued)
   }catch{
     if(id===epoch){
       if(queued&&cached(queued))ready(queued)
       else{queued=null;tell('Could not verify an update. Keeping this version.')}
     }
   }finally{busy=false}
   return state
 }
 function configure(on){
   if(enabled===on)return
   enabled=on;epoch++
   clearInterval(timer);clearTimeout(first)
   if(!enabled){queued=null;tell('Automatic updates are off.');return}
   resume()
   first=setTimeout(()=>void check(),2500)
   timer=setInterval(()=>void check(),6*60*60*1000)
   first.unref();timer.unref()
 }
 function close(){
   epoch++
   clearInterval(timer);clearTimeout(first)
   return enabled&&queued&&cached(queued)?queued:null
 }
 return {configure,check,close,state:()=>state}
}
module.exports={REPO,INDEX,FULL,PATCH,PUBLIC_KEY,BASE,create,download,hash,newer,verify}
