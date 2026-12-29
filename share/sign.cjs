// Publishing only. No private key is stored in this repository or in the installer.
'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const u=require('../updates.cjs')
function sign(privateKey,version,folder,runtime){
 const files={}
 for(const name of [u.FULL,u.PATCH]){
   const file=fs.readFileSync(path.join(folder,name))
   files[name]={size:file.length,sha256:u.hash(file)}
 }
 const signed=JSON.stringify({schema:1,project:u.REPO,version,runtime,files})
 const signature=crypto.sign(null,Buffer.from(signed),privateKey).toString('base64')
 return Buffer.from(JSON.stringify({signed,signature}))
}
if(require.main===module){
 const [, ,version,folder]=process.argv
 const key=crypto.createPrivateKey({key:Buffer.from(process.env.EE2_SIGNING_KEY||'','base64'),format:'der',type:'pkcs8'})
 const runtime=fs.readFileSync(path.join(__dirname,'..','runtime-id.txt'),'ascii').trim()
 const bytes=sign(key,version,folder,runtime)
 if(u.verify(bytes).version!==version)throw Error('Release verification failed')
 fs.writeFileSync(path.join(folder,u.INDEX),bytes)
 console.log('Verified signed Compass release',version)
}
module.exports=sign
