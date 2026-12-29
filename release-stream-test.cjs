'use strict'
// No external services or production signing credentials are needed for these tests.
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs')
const os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events')
const {setImmediate:flush}=require('node:timers/promises')
const {subscribe,TOPIC,CHANNEL,STREAM}=require('./release-stream.cjs')
const {announce,post}=require('./share/announce.cjs')
const u=require('./updates.cjs'),sign=require('./share/sign.cjs')
const socket=()=>Object.assign(new EventEmitter(),{
 setEncoding(){},resume(){},destroy(){this.destroyed=true}
})
function clock(){
 const jobs=[]
 return {
   schedule(fn,ms){const t={fn,ms};jobs.push(t);return t},
   last:()=>jobs.at(-1),
   run(ms){const job=jobs.at(-1);assert.equal(job.ms,ms);job.fn()}
 }
}
function stream(){
 const messages=[],states=[],time=clock()
 let req,res
 const get=(url,opts,reply)=>{
   assert.equal(url,STREAM)
   assert.deepEqual(Object.keys(opts.headers).sort(),['Accept','User-Agent'])
   req=socket()
   req.reply=status=>{
     res=socket()
     res.statusCode=status
     res.headers={'content-type':'application/x-ndjson; charset=utf-8'}
     reply(res)
   }
   return req
 }
 const stop=subscribe(m=>messages.push(m),v=>states.push(v),{get,schedule:time.schedule,random:()=>0})
 const line=(event,extra)=>JSON.stringify({topic:TOPIC,event,...extra})+'\n'
 req.reply(200)
 res.emit('data',line('open')+'oops\n'+line('message',{topic:'elsewhere',message:'wrong'})+
   line('message',{message:'skip',attachment:{}})+line('message',{message:'x'.repeat(4097)}))
 const valid=line('message',{message:'hello'})
 res.emit('data',valid.slice(0,8))
 res.emit('data',valid.slice(8)+line('keepalive'))
 assert.deepEqual(messages,['hello'])
 assert.deepEqual(states,['connected'])
 assert.equal(time.last().ms,125000)
 res.emit('data','x'.repeat(16385))
 assert(req.destroyed&&res.destroyed)
 assert.equal(states.at(-1),'offline')
 time.run(5000)
 req.reply(429)
 time.run(300000)
 req.reply(200)
 res.emit('data',line('open'))
 time.run(125000)
 assert(req.destroyed)
 time.run(10000)
 req.reply(200)
 res.emit('data',line('open'))
 assert.equal(states.at(-1),'connected')
 stop()
 res.emit('data',valid)
 assert.deepEqual(messages,['hello'])
 assert(req.destroyed&&res.destroyed)
}
async function test(home){
 stream()
 const pair=crypto.generateKeyPairSync('ed25519')
 const publicKey=pair.publicKey.export({type:'spki',format:'der'}).toString('base64')
 const runtime='c'.repeat(64),version='1.32.0'
 for(const name of [u.PATCH,u.FULL])fs.writeFileSync(path.join(home,name),name)
 const release=v=>sign(pair.privateKey,v,home,runtime)
 const current=release(version),next=release('1.32.1'),after=release('1.32.2')
 await assert.rejects(announce(next,'1.32.1',()=>assert.fail()),/signature/)
 await post(next,(url,opts,reply)=>{
   assert.equal(url,CHANNEL)
   assert.equal(opts.method,'POST')
   assert.equal(opts.headers['X-Firebase'],'no')
   assert(!Object.keys(opts.headers).some(h=>/token|auth|cookie/i.test(h)))
   const req=socket()
   req.end=body=>{
     assert.deepEqual(body,next)
     const res=socket()
     res.statusCode=200;reply(res)
     res.emit('data',JSON.stringify({topic:TOPIC,event:'message',message:String(body)}))
     res.emit('end')
   }
   return req
 })
 const time=clock(),urls=[]
 let receive,report,stops=0,signals=0,latest=current
 const listen=(rx,state)=>{receive=rx;report=state;report('connected');return ()=>{stops++}}
 const get=async url=>{
   urls.push(url)
   if(url===u.BASE+'latest/download/'+u.INDEX)return latest
   return Buffer.from(u.PATCH)
 }
 const client=u.create({home,runtime,version,publicKey,get,notify:()=>{},listen,
   schedule:time.schedule,onSignal:()=>signals++})
 client.configure(true,true)
 assert.equal(client.state().live,'connected')
 assert(time.last().ms>590000&&time.last().ms<=600000)
 report('offline')
 assert(time.last().ms>110000&&time.last().ms<=120000)
 report('connected')
 for(const data of ['https://example.org',current,release('1.31.0'),String(next).replace('1.32.1','1.32.9')])receive(String(data))
 assert.equal(urls.length,0)
 // A valid push during startup must survive a stale GitHub response.
 let finish
 latest=new Promise(resolve=>{finish=resolve})
 const pending=client.check()
 receive(String(next));receive(String(next))
 assert.equal(urls.length,1)
 finish(current)
 await pending
 latest=current
 time.run(0);await flush()
 assert(!client.state().readyVersion)
 latest=next
 time.run(5000);await flush()
 assert.equal(client.state().readyVersion,'1.32.1')
 assert.equal(urls.at(-1),u.BASE+'download/v1.32.1/'+u.PATCH)
 assert.equal(signals,1)
 const count=urls.length
 receive(String(next))
 const stale=receive
 client.configure(true,false)
 assert.equal(client.state().live,'off')
 assert.equal(stops,1)
 stale(String(after))
 assert.equal(urls.length,count)
 client.configure(true,true)
 stale(String(after))
 assert.equal(urls.length,count)
 client.configure(false,true)
 receive(String(after))
 await client.check()
 assert.equal(urls.length,count)
 assert.equal(stops,2)
 assert(!client.state().readyVersion)
 client.configure(true,false)
 assert.equal(client.state().readyVersion,'1.32.1')
 latest=after
 time.run(time.last().ms);await flush()
 assert.equal(client.close().version,'1.32.2')
 assert.equal(signals,1)
 console.log('Passed live stream, reconnect, publication, signature, duplicate, in-flight, fallback and opt-out checks.')
}
const home=fs.mkdtempSync(path.join(os.tmpdir(),'Compass live test '))
test(home).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 const target=fs.realpathSync(home)
 assert.equal(path.dirname(target),fs.realpathSync(os.tmpdir()))
 assert(path.basename(target).startsWith('Compass live test '))
 fs.rmSync(target,{recursive:true,force:true})
})
