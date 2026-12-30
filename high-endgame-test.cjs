'use strict'
// Offline tests only. Use the installed file format, synthetic EE2 quotes and
// a temporary documents folder. No game process, user configuration or network.
const assert=require('node:assert/strict')
const os=require('node:os'),path=require('node:path'),fs=require('node:fs')
const high=require('./high-endgame.cjs'),loot=require('./loot.js'),prefs=require('./preferences.js')
const read=file=>fs.readFileSync(file,'utf8')
const base=high.template(read(path.join(__dirname,high.FILE)))
const source=base.text
const league='Example Trade',realm='pc-ggg'
const config=()=>({realm,leagueId:league})
const rates=Object.fromEntries(base.names.map((name,i)=>[name,[.0001,.0005,.002,.01,.02,.03,.08,.5,1,5,12][i%11]]))
Object.assign(rates,{'Chaos Orb':.02,'Exalted Orb':.0005,'Divine Orb':1,'Liquid Disgust':.007,
 'Breach Splinter':.004,'Simulacrum Splinter':.002,'Adaptive Catalyst':.008,'Refined Necrotic Catalyst':.5})
const toQuotes=()=>base.names.map(name=>rates[name]??null)
const prices=toQuotes()
const priced=high.generate(base,prices)
assert.equal(priced.count,base.names.length)
assert.equal((read(path.join(__dirname,high.FILE)).match(/^(?:Show|Hide)\b/gm)||[]).length,259)
assert(!/Config Start|Config End|freeRulesTop|poesessid|\\users\\/i.test(source))
assert(source.includes('UnidentifiedItemTier <= 4')&&source.includes('UnidentifiedItemTier >= 5'))
assert(source.includes('WaystoneTier >= 16')&&source.includes('WaystoneTier >= 15'))
assert(source.includes('WaystoneTier <= 14')&&source.includes('Class == "Expedition Logbook"'))
assert(priced.text.startsWith(source.slice(0,base.offset)))
assert(priced.text.endsWith(source.slice(base.offset)))
assert(!base.names.some(n=>['Gold','Verisium','Mirror of Kalandra',"Hinekora's Lock",'Breachstone','Waystone','Simulacrum','Breach Splinter','Simulacrum Splinter'].includes(n)))
const overrides=text=>text.slice(base.offset,text.indexOf(source.slice(base.offset,base.offset+55)))
function index(text){
 const map=new Map()
 for(const block of overrides(text).split('\n\n').slice(1).filter(b=>b.trim())){
   const [action,tier]=block.split('\n')[0].split(' # Compass ')
   const min=Number(block.match(/StackSize >= (\d+)/)?.[1]||1)
   const cls=block.match(/Class == "([^"]+)"/)[1]
   assert(['Show','Hide'].includes(action))
   assert(cls==='Stackable Currency'||min===1)
   assert(min>=1&&min<=2147483647)
   assert(block.split('\n').every(l=>l.length<=1024))
   for(const [,n] of block.match(/^  BaseType == (.*)$/m)[1].matchAll(/"([^"]+)"/g)){
     assert.equal(cls,base.items.get(n))
     if(!map.has(n))map.set(n,[])
     map.get(n).push({action,min,tier})
   }
 }
 return map
}
const ix=index(priced.text)
let tested=0
for(const name of base.names){
 const price=rates[name]
 const need=Math.ceil(.02/price)
 const sizes=base.items.get(name)==='Omen'?[1]:[1,2,3,5,10,20,25,Math.max(1,need-1),need,need+1,300]
 for(const size of sizes){
   const rule=ix.get(name).find(r=>size>=r.min)
   assert.equal(rule.action,price*size>=.02-1e-14?'Show':'Hide',name+' x'+size)
   tested++
 }
}
assert.equal(ix.get('Chaos Orb').find(r=>r.min===1).tier,'E')
assert.equal(ix.get('Divine Orb').find(r=>r.min===1).tier,'B')
assert.equal(ix.get('Divine Orb').find(r=>r.min===10).tier,'S')
assert.equal(ix.get('Exalted Orb')[0].min,40)
const missing=[...prices]
missing[base.names.indexOf('Adaptive Catalyst')]=null
assert(!index(high.generate(base,missing).text).has('Adaptive Catalyst'))
for(const invalid of [[],null,Array(prices.length).fill(null),[...prices,1]])assert.equal(high.generate(base,invalid),null)
for(const invalid of [NaN,'0',0,-1,Infinity,'1\nHide',null]){
 const bad=[...prices];bad[base.names.indexOf('Chaos Orb')]=invalid
 assert.equal(high.generate(base,bad),null)
}
console.log('Passed',tested,'stack checks, alert tiers, protected drops, quote validation and unpriced fallback')

async function run(root){
 const folder=path.join(root,'My Games','Path of Exile 2')
 const file=path.join(folder,high.FILE),cfg=path.join(folder,'poe2_production_Config.ini')
 const other=path.join(folder,'Other.filter')
 let now=Date.now()
 const create=()=>high.create({home:root,documents:root,now:()=>now})
 const service=create()
 for(const old of [undefined,{setupDone:true},{lootMode:'map'}]){
   const p=prefs.load(old)
   assert.equal(p.highEndgame,false)
   service.configure(p)
   assert.equal(service.check().phase,'off')
 }
 const p=prefs.load({highEndgame:true})
 service.configure(p)
 assert.equal(service.check().phase,'noGame')
 assert(!fs.existsSync(folder))
 fs.mkdirSync(folder,{recursive:true})
 const initial='league_selected='+league+'\r\nitem_filter=Other.filter\r\n'
 fs.writeFileSync(cfg,initial)
 fs.writeFileSync(other,'Manual file')
 fs.writeFileSync(file,'Someone else owns this file')
 assert.equal(service.check().phase,'conflict')
 assert.equal(read(file),'Someone else owns this file')
 fs.unlinkSync(file)
 assert.equal(service.check().selected,false)
 assert.equal(read(file),source)
 assert.equal(read(cfg),initial)
 assert.equal(service.quiet(file),true)
 assert.equal(service.quiet(other),false)
 assert.equal(read(other),'Manual file')
 fs.writeFileSync(cfg,initial.replace('Other.filter',high.FILE))
 assert.equal(service.check().selected,true)
 const events=[]
 const watcher=require('./filter.cjs').create({local:root,documents:root,quiet:service.quiet,send:event=>events.push(event)})
 watcher.start();watcher.sync()
 try{
   const packet={time:now,league,realm,quotes:prices}
   for(const [change,expected] of [[{realm:'wrong'},'mismatch'],[{league:'Standard'},'mismatch'],
      [{time:now-3600001},'stale'],[{time:now+1},'stale'],[{quotes:[]},'partial']]){
     assert.equal(service.check({...packet,...change}).phase,expected)
     assert.equal(read(file),source)
   }
   const state={prefs:p}
   let checks=0,submissions=0
   const sync=loot.filterSync({state,paint:()=>{},config,bridge:{
     highEndgame:async data=>{checks++;if(data)submissions++;return service.check(data)}
   }})
   loot.bindPrices(({name})=>({primaryValue:rates[name]}),()=>{})
   loot.received(league,'divine')
   const book=loot.market(config())
   now=book.time
   await sync.tick(book,now)
   assert.equal(state.localFilter.phase,'ready')
   assert.equal(read(file),priced.text)
   assert.equal(read(path.join(root,'high-endgame.previous.filter')),source)
   watcher.check()
   assert.deepEqual(events,[])
   await sync.tick(book,now+1000)
   assert.equal(checks,2)
   assert.equal(submissions,1)
   const stamp=fs.statSync(file).mtimeMs
   now+=5000
   const again=create()
   again.configure(p)
   assert.equal(again.check({...packet,time:now}).phase,'ready')
   assert.equal(fs.statSync(file).mtimeMs,stamp)
   assert.equal(again.check({...packet,time:now,quotes:prices.map((q,i)=>i%6===0?null:q)}).phase,'partial')
   assert.equal(read(file),priced.text)
   again.configure({...p,filterReminders:true})
   assert.equal(again.quiet(file),false)
   assert.equal(service.check({...packet,time:now,quotes:missing}).phase,'ready')
   assert.equal(read(path.join(root,'high-endgame.previous.filter')),priced.text)
   assert(!index(read(file)).has('Adaptive Catalyst'))
   fs.writeFileSync(file,'# My personal edit\n'+read(file))
   const mine=read(file)
   assert.equal(service.check({...packet,time:now}).phase,'conflict')
   assert.equal(read(file),mine)
   service.configure({})
   assert.equal(service.check(packet).phase,'off')
   assert.equal(read(file),mine)
   assert.equal(read(other),'Manual file')
   assert.equal(read(cfg),initial.replace('Other.filter',high.FILE))
 }finally{watcher.dispose()}
 console.log('Passed installation, opt-out, startup, price bridge, repeats, backup, quiet updates, wrong league and edit protection')
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'Compass-Filter-'))
run(root).catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{
 const dir=fs.realpathSync(root)
 assert.equal(path.dirname(dir),fs.realpathSync(os.tmpdir()))
 assert(path.basename(dir).startsWith('Compass-Filter-'))
 fs.rmSync(dir,{recursive:true,force:true})
})
