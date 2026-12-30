'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const os=require('node:os'),crypto=require('node:crypto')
const high=require('./high-endgame.cjs'),skin=require('./uber-plus.cjs'),data=require('./uber-plus.json')
const source=fs.readFileSync(path.join(__dirname,high.FILE),'utf8').replace(/\r\n/g,'\n')
const base=high.template(source)
const rules=text=>text.match(/^(?:Show|Hide)\b[^\n]*(?:\n[ \t]+[^\n]+)*/gm)
const label=b=>b.split('\n')[0]
const fields=b=>b.split('\n').slice(1).map(s=>s.trim()).filter(s=>!/^(?:Set|Play|Minimap|Disable)/.test(s))
const normal=b=>fields(b).filter(s=>!s.startsWith('BaseType == ')).sort()
const types=b=>Array.from((fields(b).find(s=>s.startsWith('BaseType == '))||'').matchAll(/"([^"]+)"/g),m=>m[1])
const effect=b=>b.split('\n').slice(1).map(s=>s.trim()).filter(s=>/^(?:Set|Play|Minimap|Disable)/.test(s))
const min=b=>Number(b.match(/StackSize >= (\d+)/)?.[1]||1)
const match=(list,name,size=1)=>list.find(b=>types(b).includes(name)&&min(b)<=size)

// Each original Show is retained, split only by its exact basetypes, or
// preceded by narrower copies of that same Show. Hides never get restyled.
for(const raw of rules(source)){
 const next=rules(skin.paint(raw))
 assert(next.every(b=>label(b)===label(raw)))
 if(raw.startsWith('Hide'))assert.deepEqual(next,[raw])
 else if(types(raw).length){
   assert.deepEqual(next.flatMap(types).sort(),types(raw).sort())
   for(const b of next)assert.deepEqual(normal(b),normal(raw))
 }else{
   assert.deepEqual(fields(next.at(-1)),fields(raw))
   for(const b of next){
     for(const term of fields(raw)){
       if(fields(b).includes(term))continue
       assert(term.startsWith('Class == ')&&raw.includes('UnidentifiedItemTier >= 5'))
       const sub=fields(b).find(t=>t.startsWith('Class == '))
       assert(sub&&sub.match(/"[^"]+"/g).every(name=>term.includes(name)))
     }
   }
 }
}
const palette=data.palette
for(const [style,commands] of Object.entries(palette)){
 assert.equal(new Set(commands.map(line=>line.split(' ')[0])).size,commands.length,style)
 for(const c of commands)assert.match(c,/^(?:Set(?:Text|Border|Background)Color(?: \d+){3,4}|SetFontSize \d+|PlayAlertSound \d+ \d+|PlayEffect \w+(?: Temp)?|MinimapIcon \d+ \w+ \w+)$/)
}
const sample=(chaos,ex)=>base.names.map(n=>({'Divine Orb':1,'Chaos Orb':chaos,'Exalted Orb':ex}[n]||0.1))
const first=high.generate(base,sample(.02,.0005)),second=high.generate(base,sample(.01,.0005))
assert(!base.names.some(s=>skin.splinters.includes(s)))
// Reconstruct both previous layouts with the original late Show. The early
// exclusion must win even if an item matches the catch-all for identified items.
const oldGem='Show # E-Tier Uncut Support Gems (currency)\n  Class == "Uncut Support Gems"\n  BaseType == "Uncut Support Gem (Level 5)"'
function priorGemRule(text,styled=true){
 const late='Hide # F-Tier Uncut Skill Gems (currency)'
 return text.replace(/^Hide # Compass Tier 5 Uncut Support Gem\n(?:  .+\n)+\n/m,'')
   .replace(late,(styled?skin.paint(oldGem):oldGem)+'\n\n'+late)
}
assert.equal(base.migrate(priorGemRule(source,false)),base.text)
for(const text of [base.text,first.text,second.text]){
 assert(Buffer.byteLength(text)<512000)
 const list=rules(text)
 const gem=list.filter(b=>types(b).includes('Uncut Support Gem (Level 5)'))
 assert.deepEqual(gem,[list[0]])
 assert.equal(label(gem[0]),'Hide # Compass Tier 5 Uncut Support Gem')
 assert.deepEqual(fields(gem[0]),['Class == "Uncut Support Gems"','BaseType == "Uncut Support Gem (Level 5)"'])
 assert.deepEqual(effect(gem[0]),['SetFontSize 18','DisableDropSound True'])
 assert.equal(base.migrate(priorGemRule(text)),text)
 assert(list.some(b=>b.startsWith('Show')&&b.includes('GemLevel >= 20')&&
   types(b).includes('Uncut Skill Gem')&&types(b).includes('Uncut Spirit Gem')))
 assert(list.some(b=>b.startsWith('Show')&&b.includes('Class == "Support Gems"')))
 for(const name of skin.splinters){
   assert(!list.some(b=>b.startsWith('Hide')&&types(b).includes(name)))
   for(const qty of [1,2,3,4,5,7,8,9,19,20,21,300]){
     const index=qty>=20?1:qty>=8?2:qty>=4?3:qty>=2?4:5
     const b=match(list,name,qty)
     assert.equal(label(b),'Show # Compass splinters')
     assert.deepEqual(effect(b),palette['fragments_splinter'+index])
   }
 }
 for(const [name,key] of [['Divine Orb','apex_stier'],['Chaos Orb','currency_b'],
   ['Exalted Orb','currency_d'],['Mirror of Kalandra','apex_stier'],['Breachlord Sac','apex_stier'],
   ['Lavish Wombgift','currency_c']]){
   const b=match(list.filter(x=>!x.includes('Rarity')),name,name==='Exalted Orb'?50:1)
   assert.deepEqual(effect(b),palette[key],name)
 }
 for(const [tier,key] of [[15,'maps_regularhighest'],[16,'maps_specialb']]){
   const b=list.find(b=>b.includes('WaystoneTier >= '+tier)&&fields(b).length===2)
   assert.deepEqual(effect(b),palette[key])
   assert(effect(b).includes('SetFontSize 42')&&effect(b).includes('PlayAlertSound 5 300'))
 }
}
assert.equal(label(match(rules(first.text),'Exalted Orb',25)),'Hide # Compass F')
assert(label(match(rules(second.text),'Exalted Orb',25)).startsWith('Show'))
assert(palette.apex_stier.includes('SetFontSize 45')&&palette.apex_stier.includes('PlayAlertSound 6 300'))
assert(palette.currency_b.includes('SetBackgroundColor 245 105 90 255'))
assert.equal(base.migrate(source),base.text)
assert.equal(base.migrate(first.text),null)

// An old installation with no current feed must preserve every other cutoff.
const legacy=source.replace('# Automatic stack promotions end at 20.',[
 '# Compass market tiers | EE2 | minimum stack value 1 Chaos Orb','',
 'Show # Compass E','  Class == "Stackable Currency"','  BaseType == "Breach Splinter" "Exalted Orb"','  StackSize >= 32','',
 'Hide # Compass F','  Class == "Stackable Currency"','  BaseType == "Breach Splinter" "Simulacrum Splinter" "Exalted Orb"','  DisableDropSound','',
 '# Automatic stack promotions end at 20.'].join('\n'))
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const home=fs.mkdtempSync(path.join(os.tmpdir(),'Compass-Uber-'))
try{
 const folder=path.join(home,'My Games','Path of Exile 2')
 fs.mkdirSync(folder,{recursive:true})
 const file=path.join(folder,high.FILE),meta=path.join(home,'high-endgame.json')
 fs.writeFileSync(file,legacy)
 fs.writeFileSync(path.join(folder,'poe2_production_Config.ini'),'league_selected=Example\nitem_filter='+high.FILE)
 fs.writeFileSync(meta,JSON.stringify({checked:100,hash:hash(legacy),league:'Example',count:280}))
 const service=high.create({home,documents:home,now:()=>200})
 service.configure({})
 assert.equal(service.check().phase,'off')
 assert.equal(fs.readFileSync(file,'utf8'),legacy)
 service.configure({highEndgame:true})
 assert.equal(service.check().checked,100)
 const upgraded=fs.readFileSync(file,'utf8')
 assert.equal(fs.readFileSync(path.join(home,'high-endgame.previous.filter'),'utf8'),legacy)
 assert.equal(JSON.parse(fs.readFileSync(meta)).hash,hash(upgraded))
 for(const name of skin.splinters)assert.equal(label(match(rules(upgraded),name)),'Show # Compass splinters')
 assert.equal(label(match(rules(upgraded),'Exalted Orb',31)),'Hide # Compass F')
 assert.equal(label(match(rules(upgraded),'Exalted Orb',32)),'Show # Compass E')
 service.check()
 assert.equal(fs.readFileSync(file,'utf8'),upgraded)
 assert.equal(service.check({time:190,realm:'pc-ggg',league:'Example',quotes:sample(.02,.0005)}).phase,'ready')
 assert.equal(fs.readFileSync(file,'utf8'),first.text)
 const v1331=priorGemRule(first.text)
 fs.writeFileSync(file,v1331)
 fs.writeFileSync(meta,JSON.stringify({checked:190,hash:hash(v1331),league:'Example',count:first.count}))
 assert.equal(service.check().checked,190)
 assert.equal(fs.readFileSync(file,'utf8'),first.text)
 assert.equal(fs.readFileSync(path.join(home,'high-endgame.previous.filter'),'utf8'),v1331)
 assert.equal(JSON.parse(fs.readFileSync(meta)).hash,hash(first.text))
 fs.writeFileSync(file,legacy+'# user edit')
 assert.equal(service.check().phase,'conflict')
 assert.equal(fs.readFileSync(file,'utf8'),legacy+'# user edit')
}finally{
 const folder=fs.realpathSync(home)
 assert.equal(path.dirname(folder),fs.realpathSync(os.tmpdir()))
 assert(path.basename(folder).startsWith('Compass-Uber-'))
 fs.rmSync(folder,{recursive:true,force:true})
}
console.log('Passed 259 visibility checks, Uber Plus styles, both splinters at every size, repricing and offline migration')
