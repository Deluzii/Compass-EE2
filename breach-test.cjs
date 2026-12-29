// Offline stand-in for the English stash's quoted AND terms and line-local regexes.
const assert=require('node:assert/strict')
const {breachMaps,breachShortcuts,breachError}=require('./advisor')
const text=breachMaps.text
assert.equal(text,breachMaps.defaultText)
assert(text.length<=250)
for(const q of [text,'breach','"tier 1[56]" "!temporal chains"',String.raw`"a\"b"`,'m'.repeat(250)]){
 assert.equal(breachError(q),'')
}
for(const q of [null,undefined,{},42,'','   ','"tier 1[56]','m'.repeat(251),'a\tb','a\rb','a\nb','a\0b']){
 assert(breachError(q))
}
const terms=[...text.matchAll(/"(!?)([^"]+)"/g)]
assert.equal(terms.map(m=>m[0]).join(' '),text)
const tests=terms.map(([,neg,pat])=>({neg:!!neg,re:new RegExp(pat,'i')}))
function highlighted(raw){
 const lines=raw.split(/\r?\n/)
 return tests.every(({neg,re})=>neg!==lines.some(l=>re.test(l)))
}
function map(effect,pack,item,monster,tier=15){
 const lines=['Item Class: Waystones','Rarity: Rare','Waystone (Tier '+tier+')','--------','Revives Available: 0 (augmented)']
 for(const [key,n] of [['Item Rarity',item],['Pack Size',pack],['Monster Rarity',monster],['Monster Effectiveness',effect]]){
   if(n)lines.push(key+': +'+n+'% (augmented)')
 }
 return lines.join('\r\n')
}
let count=0
for(const e of [0,2,20,24,25,29,30,44,97,100,120])
 for(const p of [0,1,14,15,20,38,100])
  for(const i of [0,8,25,29,30,40,100])
   for(const m of [0,8,24,25,50,125]){
     const sample=map(e,p,i,m)
     assert.equal(highlighted(sample),e>=25&&(p>=15||i>=30||m>=25),sample)
     count++
   }
assert(highlighted(map(44,9,37,23)))
assert(highlighted(map(25,15,0,0,16)))
assert(!highlighted(map(44,9,37,23,14)))
assert(!highlighted(map(44,9,37,23).replace('Waystone (Tier 15)','Breach Tablet')))
for(const mod of ['Unidentified','-8% maximum Player Resistances','Players and their Minions deal no damage for 3 out of every 10 seconds','Players have 3% less Movement and Skill Speed for each time they have used a Skill Recently','Players are periodically Cursed with Temporal Chains']){
 assert(!highlighted(map(60,20,40,55)+'\n'+mod),mod)
}
const stock=[{shortcut:'F4',action:{type:'paste-in-chat',text:'/reloaditemfilter'}}]
const keys=breachShortcuts(stock)
assert.equal(stock.length,1)
assert.deepEqual(keys,[...stock,{shortcut:'F3',action:{type:'stash-search',text}}])
assert.deepEqual(breachShortcuts(keys),keys)
const conflict=[...stock,{shortcut:'F3',action:{type:'copy-item'}}]
assert.equal(breachShortcuts(conflict),conflict)
assert.equal(breachMaps.key,'')
const custom=[...stock,{shortcut:'F10',action:{type:'stash-search',text}}]
assert.equal(breachShortcuts(custom),custom)
assert.equal(breachMaps.key,'F10')
breachMaps.text='breach splinter'
assert.equal(breachShortcuts(custom).at(-1).action.text,'breach splinter')
assert.equal(breachMaps.key,'F3')
assert.equal(breachShortcuts(conflict),conflict)
assert.equal(breachMaps.defaultText,text)
console.log('Passed',count,'reward combinations, tiers, exclusions, custom text, duplicate binding and conflict handling.')
