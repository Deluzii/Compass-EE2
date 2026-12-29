'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto')
const os=require('node:os'),path=require('node:path')
const u=require('./updates.cjs'),sign=require('./share/sign.cjs')
async function test(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'Compass release test '))
 try{
   const pair=crypto.generateKeyPairSync('ed25519')
   const publicKey=pair.publicKey.export({type:'spki',format:'der'}).toString('base64')
   const files={[u.FULL]:Buffer.from('Full package'),[u.PATCH]:Buffer.from('Small package')}
   for(const [name,body] of Object.entries(files))fs.writeFileSync(path.join(home,name),body)
   const runtime='b'.repeat(64)
   const meta=sign(pair.privateKey,'1.32.10',home,runtime)
   const bad=JSON.parse(meta)
   bad.signed=bad.signed.replace('1.32.10','2.1.1')
   assert.throws(()=>u.verify(meta))
   assert.throws(()=>u.verify(JSON.stringify(bad),publicKey))
   assert.throws(()=>u.verify(Buffer.alloc(20000),publicKey))
   assert.throws(()=>u.newer('1.32.10/..','1.32.0'))
   assert.throws(()=>u.download('https://example.org/release',500))
   let seen=[]
   const get=async url=>{
     seen.push(url)
     if(url===u.BASE+'latest/download/'+u.INDEX)return meta
     assert(url.startsWith(u.BASE+'download/v1.32.10/'))
     return files[url.split('/').at(-1)]
   }
   const app=opts=>u.create({home,version:'1.32.9',runtime,get,publicKey,notify:()=>{},...opts})
   let client=app({})
   client.configure(false)
   await client.check()
   assert.equal(seen.length,0)
   assert.match((await client.check(true)).message,/available/)
   assert.equal(seen.length,1)
   assert(!client.close())
   for(const version of ['1.32.10','1.33.0']){
     client=app({version});client.configure(true)
     assert.match((await client.check()).message,/Up to date/)
     assert(!client.close())
   }
   for(const fetch of [async()=>{throw Error('offline')},async()=>Buffer.from(JSON.stringify(bad)),
        async url=>url.endsWith('.zip')?Buffer.alloc(files[u.PATCH].length):meta]){
     client=app({get:fetch});client.configure(true)
     assert.match((await client.check()).message,/Could not verify/)
     assert(!client.close())
   }
   client=app({});client.configure(true)
   assert.match((await client.check()).message,/is ready/)
   assert.equal(client.close().name,u.PATCH)
   client=app({});client.configure(true)
   assert.match(client.state().message,/is ready/)
   client.configure(false);assert(!client.close())
   client=app({});client.configure(true)
   fs.appendFileSync(path.join(home,'updates','pending.zip'),'x')
   assert(!client.close())
   client=app({runtime:'d'.repeat(64)});client.configure(true)
   await client.check()
   assert.equal(client.close().name,u.FULL)
   client=app({version:'1.32.10'});client.configure(true)
   assert(!client.close())
   console.log('Passed signatures, version ordering, disabled and offline checks, tamper rejection, cached updates and runtime changes.')
 }finally{
   const target=fs.realpathSync(home)
   assert.equal(path.dirname(target),fs.realpathSync(os.tmpdir()))
   assert(path.basename(target).startsWith('Compass release test '))
   fs.rmSync(target,{recursive:true,force:true})
 }
}
test().catch(e=>{console.error(e);process.exitCode=1})
