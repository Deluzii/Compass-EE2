// Pure item evaluation. Prices come only from EE2's own completed listing searches.
(function (root) {
'use strict'
const rolls = {
 '35% inc. rare monsters': /number of rare monsters/i,
 '15% monster effectiveness': /^monsters have .*increased effectiveness/i,
 '+2 rares on stabilisation': /additional rare monsters? when stabilised/i,
 '20% rare Breach effectiveness': /effectiveness of rare breach/i,
 '+1 random map modifier': /additional random modifier/i,
 '40% Waystone quantity': /quantity of waystones found in map/i,
 '12% item rarity': /rarity of items found in map/i,
 '40% inc. magic monsters': /increased magic monsters/i,
 '+1 Shrine': /additional shrine/i, '+2 Shrines': /additional shrine/i,
 '+1 Strongbox': /additional strongbox/i, '+2 Strongboxes': /additional strongbox/i,
 '7% pack size': /increased pack size in map/i,
 '30% boss Waystone quantity': /waystones dropped by map bosses/i,
 '20% boss item quantity': /quantity of items dropped by map bosses/i,
 '20% monster rarity': /increased monster rarity/i,
 '60% boss item rarity': /rarity of items dropped by map bosses/i,
 '18% experience': /experience gain in map/i,
 '15% Breach pack size': /breaches .*pack size/i, '30% Delirium pack size': /delirium monsters .*pack size/i,
 '5s fog pause per rare kill': /pauses the delirium mirror timer/i,
 '+1 Rogue Exile': /additional rogue exile/i,
 '20% inc. Depths chance': /lead to an abyssal depths/i,
 '30% inc. Abyssal mod chance': /chance for abyssal monsters.*abyssal modifiers/i,
 '+3 rares from Abysses': /rare monsters are spawned from abysses/i,
 '2x pit reward chance': /pits .*twice as likely/i,
 '+1 Summoning Circle': /additional summoning circle/i,
 '40% chance for +4 Abysses': /chance to contain four additional abysses/i,
 '+2 Essences': /additional essence/i, '+1 Essence': /additional essence/i,
 '+3 rare chests': /additional rare chest/i,
 '+2 Azmeri Spirits': /additional azmeri spirit/i,
 '100% inc. Azmeri Spirit chance': /chance to contain azmeri spirit/i,
 '30% inc. Abyss monsters': /abysses .*spawn .*increased monsters/i,
 '12% effectiveness per pit (cap 100%)': /effectiveness for each closed pit/i,
 '30% inc. Desecrated currency chance': /chance for desecrated currency/i,
 '25% Logbook quantity from Runics': /quantity of expedition logbooks/i,
 '40% chance to duplicate Runics': /duplicate runic monsters/i,
 '25% inc. Runic markers': /number of runic monster markers/i,
 '35% inc. Expedition rares': /number of rare expedition monsters/i,
 '30% inc. unique boss chance': /more likely to spawn unique bosses/i,
 '26% inc. Mirror Shards': /increased mirror shards/i,
 '30% larger Splinter stacks': /stack size of simulacrum/i,
 '30% slower fog dissipation': /fog .*dissipates .*slower/i,
 '30% inc. Fracturing Mirrors': /increased fracturing mirrors/i,
 '60% Wombgift quantity': /quantity of wombgifts/i,
 '30% chance of +1 Wombgift level': /wombgifts .*level higher/i,
 '60% Hiveblood quantity': /quantity of hiveblood/i,
 '50% inc. Vruun chance': /chance to contain vruun/i,
 '+3 Favour rerolls': /allow rerolling favours/i, '70% inc. Omen chance': /chance to be omens/i,
 '30% lower reroll cost': /rerolling favours at .*reduced tribute/i,
 '30% inc. Tribute': /grant .*increased tribute/i,
 '30% lower deferral cost': /deferring favours .*reduced tribute/i,
 '60% inc. rare Beacon chest chance': /beacon chests are rare/i,
 '10% extra Crystal chance': /additional crystal from vaal/i,
 '+1 pack around Beacons': /^(?:1|an?) extra packs? of monsters around vaal/i,
 '25% chance for a Beacon unique': /add a vaal beacon unique/i,
 '+1 rare mod on uniques': /unique monsters have .*additional rare modifier/i
}
const gear=/^(?:Helmet|Body Armour|Gloves|Boots|Belt|Amulet|Ring|Quiver|Bow|Sceptre|Wand|Staff|Warstaff|Dagger|Rune Dagger|(?:One|Two) Hand (?:Axe|Mace|Sword)|Crossbow|Focus|Spear|Flail|Buckler|Shield|Claw|Quarterstaff|Talisman)$/i
function inspect(item) {
 const raw=item.rawText || ''
 const rarity=raw.match(/^Rarity:\s*(\w+)/im)?.[1] || item.rarity
 const base=item.info?.refName || item.baseType || ''
 const name=String(item.name||base||'Item').slice(0,80)
 const type=item.category
 const tablet=String(base+'\n'+raw).match(/\b(Abyss|Breach|Expedition|Delirium|Irradiated|Overseer|Temple|Ritual) Tablet\b/i)?.[1]
 const kind=tablet?'tablet':/^(?:Map|Waystone)$/.test(type)||/^Waystone \(Tier /im.test(raw)?'map':gear.test(type)?'gear':'other'
 return {kind,tablet,base,name,raw,rarity,type,unknown:!!item.isUnidentified || /^Unidentified\s*$/im.test(raw)}
}
function tabletScore(info,goal) {
 const text=info.raw.split(/\r?\n/).map(x=>x.trim().replace(/\([\d.+-]+[-–—][\d.+-]+\)/g,''))
 const options=goal.rows.filter(r=>r.base.toLowerCase()===info.tablet?.toLowerCase())
 const unique=options.find(r=>r.unique && info.raw.includes(r.unique))
 if (unique) return {score:100,hits:[unique.fixed],miss:[],title:unique.unique,exact:true}
 const candidates=options.filter(r=>!r.unique && info.rarity!=='Unique').map(row=>{
   const wanted=[row.s[0],row.p[0],row.s[1],row.p[1]].filter(Boolean)
   const hits=[],miss=[],weights=[35,30,20,15]
   let score=0
   wanted.forEach((label,i)=>{
     const line=text.find(x=>rolls[label]?.test(x))
     if (!line) {miss.push(label);return}
     hits.push(label)
     const top=Number(label.match(/\d+/)?.[0]) || 1
     const actual=Number(line.match(/\d+/)?.[0] || 1)
     const fraction=/twice as likely/i.test(line)?1:Math.min(1,actual/top)
     score+=weights[i]*(0.65+0.35*fraction)
   })
   return {score:Math.round(score),hits,miss,title:row.base+' · '+hits.length+'/'+wanted.length+' target rolls'}
 })
 return candidates.sort((a,b)=>b.score-a.score)[0] ||
 {score:0,hits:[],miss:[],title:'Off plan · look for '+[...new Set(goal.rows.map(x=>x.unique||x.base))].join(', ')}
}
// English Waystone headers are separate search lines. Each quoted expression
// is required, with the choice of secondary rewards inside one expression.
const breachDefault=String.raw`"tier 1[5-9]\)" "iveness: \+(2[5-9]|[3-9]\d|\d{3})%" "(size: \+(1[5-9]|[2-9]\d|\d{3})|m rarity: \+([3-9]\d|\d{3})|er rarity: \+(2[5-9]|[3-9]\d|\d{3}))%" "!unidentified|maximum player res|deal no damage|less movement and skill speed|temporal chains"`
const breachMaps={text:breachDefault,defaultText:breachDefault,key:'',limit:250,enabled:true}
function breachError(text) {
 if(typeof text!=='string'||!text.trim())return 'Enter a stash search.'
 if(text.length>breachMaps.limit)return 'Shorten the search to '+breachMaps.limit+' characters.'
 if(/[\x00-\x1f\x7f\u2028\u2029]/.test(text))return 'Use one line without tabs or line breaks.'
 // Let the game interpret its search syntax. Skip escaped characters when counting quotes.
 if((text.replace(/\\./g,'').match(/"/g)||[]).length%2)return 'Close the double quote.'
 return ''
}
function breachShortcuts(shortcuts) {
 // EE2 rebuilds this list on startup and when its keybinds change. Do not
 // change the user's stash widgets or displace an existing shortcut.
 breachMaps.key=''
 if(!breachMaps.enabled||breachError(breachMaps.text))return shortcuts
 const same=shortcuts.find(s=>s.action?.type==='stash-search'&&s.action.text===breachMaps.text)
 breachMaps.key=same?.shortcut||''
 if(same||shortcuts.some(s=>s.shortcut?.trim().toUpperCase()==='F3'))return shortcuts
 breachMaps.key='F3'
 return [...shortcuts,{shortcut:breachMaps.key,action:{type:'stash-search',text:breachMaps.text}}]
}
function mapCheck(raw,p) {
 const m=p?.metrics, issues=[]
 const test=(re,label,why,danger=false)=>{if(re.test(raw)) issues.push({label,why,danger})}
 const guard=m?Math.min(m.fire,m.cold,m.lightning):null
 const resist=m?'Fire '+m.fire+'% · cold '+m.cold+'% · lightning '+m.lightning+'%':'Check your elemental resistances'
 test(/maximum player resistances/i,'Lower resistance ceiling',resist,true)
 test(/monster damage penetrates/i,'Elemental penetration',resist,guard!=null && guard<75)
 test(/less recovery rate of life/i,'Reduced recovery',m?Math.round(m.life)+' life · '+Math.round(m.es)+' ES': 'Life and energy shield recover more slowly',!!m&&m.es>m.life)
 test(/mana siphoning/i,'Mana drain',m?Math.round(m.cost)+' mana per use · '+Math.round(m.mana)+' unreserved. Avoid ground patches.':'Avoid ground patches',!!m&&m.cost>0 && m.mana<8*m.cost)
 test(/deal no damage for/i,'Damage downtime','Breaks continuous damage and leech',true)
 test(/less movement and skill speed/i,'Stacking slowdown','Repeated skill use slows attacks and movement',true)
 test(/less cooldown recovery/i,'Longer cooldowns',p?.cooldown?'Selected cooldown '+p.cooldown.toFixed(2)+'s':'Check movement and trigger skills')
 test(/reduced extra damage from critical/i,'Crit damage reduced',Number.isFinite(m?.crit)?'Selected skill '+m.crit.toFixed(1)+'% crit':'Check your critical strike chance',!!m&&m.crit>25)
 test(/critical hit chance|critical damage bonus/i,'Enemy critical strikes',m?'PoB physical max hit '+Math.round(m.phys):'Check your maximum hit taken')
 test(/elemental weakness/i,'Elemental Weakness',resist,guard!=null && guard<75)
 test(/temporal chains|enfeeble/i,'Player curse','May reduce clear speed')
 test(/marked for death/i,'Marked for Death','Watch for increased damage after kills',true)
 for(const [id,key] of [['fire','fire'],['cold','cold'],['lightning','lightning']]){
   if(m&&m[key]<75)test(new RegExp('damage as extra '+id,'i'),'Extra '+id+' damage','PoB shows '+m[key]+'% '+id+' resistance',true)
 }
 return issues.sort((a,b)=>Number(b.danger)-Number(a.danger))
}
const groups=[
 ['skill levels',/level.*(?:skill|spell|gem)|(?:skill|gem).*level/i,102],
 ['movement',/movement speed/i,96], ['spirit',/spirit/i,90],
 ['damage per second',/(?:total|physical|elemental).*dps|damage per second/i,89],
 ['crit',/critical (?:hit|strike|damage)/i,82],['speed',/attack speed|cast speed|attacks per second/i,80],
 ['life',/maximum life/i,77],['resists',/total.*resist|elemental resistance/i,85],
 ['chaos resist',/chaos resistance/i,74],['defence',/energy shield|evasion rating|armour/i,72],
 ['resists',/resistance/i,69],['damage',/damage|adds .* to /i,67],['rarity',/rarity of items/i,61],
 ['attributes',/strength|dexterity|intelligence|attributes/i,58],['mana',/maximum mana/i,53]
]
function rank(stats,info,goal) {
 const scored=[]
 for (const [i,s] of stats.entries()) {
   if(s.hidden || s.not || !s.tradeId?.length || s.editorAdded) continue
   const label=(s.text || s.statRef || '').replace(/\s+/g,' ').trim()
   const text=label+' '+s.statRef
   const group=groups.find(g=>g[1].test(text))
   const wanted=info.kind==='tablet' && goal?.rows.some(r=>r.base===info.tablet &&
     [...(r.p||[]),...(r.s||[])].some(x=>rolls[x]?.test(label)||rolls[x]?.test(s.statRef)))
   let key=wanted?'tablet'+i:group?.[0]
   let weight=wanted?115:group?.[2]
   if (!key && info.kind==='tablet') {key='extra'+i;weight=48}
   if (!key || /requirements|empty (?:prefix|suffix)|item level/i.test(text)) continue
   const v=Math.abs(s.roll?.value||0)
   const tier=s.roll?.goodness
   const bonus=Number.isFinite(tier)?Math.max(0,Math.min(12,tier*12)):0
   if(key==='movement' && v>=30) weight+=22
   if(key==='life' && v>=100 || key==='resists' && v>=65 || key==='skill levels' && v>=3) weight+=14
   if(key==='life' && v && v<50 || key==='resists' && v && v<20) weight-=28
   scored.push({i,key,weight:weight+bonus,label})
 }
 const seen=new Set()
 return scored.sort((a,b)=>b.weight-a.weight).filter(v=>!seen.has(v.key) && seen.add(v.key))
}
function verdict(info,ranked,comparison,options={}) {
 const review=reason=>({label:'REVIEW',reason})
 const keep=reason=>({label:'KEEP',reason})
 if(info.unknown) return review('Identify the item to check its rolls.')
 if(options.veiled) return review('Hidden modifiers can change its value.')
 if(options.pending) return review('Checking your equipped gear in PoB…')
 const before=comparison?.before
 const rows=Array.isArray(comparison?.rows)?comparison.rows:[]
 // Compare each slot separately. A gain in one slot must never mask a cost in that slot.
 let caution=''
 for(const row of rows){
   const after=row.after
   if(!before||!after)continue
   const changes=['dps','ehp','phys'].map(k=>before[k]>0&&Number.isFinite(after[k])?after[k]/before[k]-1:0)
   const best=Math.max(...changes)
   if(row.warnings?.length){caution=caution||'Check the PoB requirements below.';continue}
   if(best<=.01)continue
   const metric=['DPS','EHP','physical max hit'][changes.indexOf(best)]
   const gain=row.slot+' · +'+(best*100).toFixed(1)+'% '+metric
   const drop=['fire','cold','lightning','chaos'].find(k=>after[k]<before[k])
   if(drop||changes.some(v=>v<-.01)){
     caution=gain+(drop?', less '+drop+' resist':', with a trade-off')
     continue
   }
   return keep(gain+' in PoB')
 }
 if(caution)return review(caution)
 if(info.rarity==='Unique') return review('Unique item. Check its rolls and listings.')
 const strong=ranked.filter(r=>r.weight>=75)
 const ilvl=Number(info.raw.match(/Item Level: (\d+)/i)?.[1]||0)
 if(strong.length>=3||strong.some(r=>r.weight>=100)&&strong.length>=2)
   return keep('Price together · '+strong.slice(0,3).map(s=>s.key).join(' + '))
 if(info.rarity!=='Rare'&&ilvl>=80&&!/^(?:Corrupted|Mirrored)/im.test(info.raw))return review('Possible crafting base · item level '+ilvl)
 if(!ranked.length)return review('No recognised pricing stats. Check manually.')
 if(strong.length>0 || ranked.length>=3)return review('Compare listings with similar '+ranked[0].key+'.')
 if(!rows.length||!before||options.failed)return review('No confirmed PoB comparison. Check value.')
 return {label:'SELL?',reason:'Weak stat match and no clear upgrade. Check listings.'}
}
// Read only the active EE2 results. Do not combine currencies or multiply ordinary
// gear listings by the stock a seller has available.
const bulkCurrencies={xchgStable:'divine',xchgChaos:'chaos',xchgExalted:'exalted'}
function unitId(value){
 const key=String(value||'').trim().toLowerCase()
 if(/^(g|p)\. (chaos|regal|exalted|transmute|aug)$/.test(key)){
   const [grade,name]=key.split('. ')
   return (grade==='g'?'greater-':'perfect-')+name
 }
 return /^[a-z][a-z0-9_-]{0,44}$/.test(key)&&!Object.hasOwn(Object.prototype,key)?key:''
}
function market(list,{bulk='',stack=1,fixed=false,broadened=false}={}){
 const buckets=new Map()
 for(const [idx,row] of (list||[]).entries()){
   if(!row||row.isMine||row.gone||row.accountStatus==='afk'||(row.accountStatus==='offline'&&!row.isInstantBuyout))continue
   const currency=unitId(bulk?bulkCurrencies[bulk]:row.priceCurrency)
   if(bulk && (!(row.itemAmount>0)||row.stock<row.itemAmount))continue
   const amount=bulk?row.exchangeAmount/row.itemAmount:row.priceAmount
   if(!currency||!Number.isFinite(amount)||amount<=0||amount>1e10)continue
   const seller=String(row.accountName||row.ign||row.id||('listing'+idx)).toLowerCase()
   if(!buckets.has(currency))buckets.set(currency,new Map())
   const b=buckets.get(currency)
   if(!b.has(seller)||amount<b.get(seller))b.set(seller,amount)
 }
 const dominant=[...buckets].sort((a,b)=>b[1].size-a[1].size)[0]
 if(!dominant)return {n:0}
 const [currency,bucket]=dominant
 const sample=[...bucket.values()].sort((a,b)=>a-b)
 const n=sample.length
 const quantity=bulk&&Number.isInteger(stack)&&stack>=1&&stack<=100000?stack:1
 const center=v=>(v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2
 const mid=center(sample)
 if(n<3)return {currency,n,low:sample[0],high:sample[n-1],quantity}
 // Remove prices far from the median only when enough independent offers remain.
 const trimmed=sample.filter(v=>v>=mid/4&&v<=mid*4)
 const bids=trimmed.length>=3?trimmed:sample
 const price=center(bids)
 const low=bids[Math.floor((bids.length-1)*.25)], high=bids[Math.ceil((bids.length-1)*.75)]
 const round=v=>v<1?Number(v.toPrecision(3)):v<10?Number(v.toFixed(2)):Number(v.toFixed(1))
 const split=high>low*2.5||sample[Math.ceil((n-1)*.75)]>sample[Math.floor((n-1)*.25)]*2.5
 const reason=fixed?'Possible price manipulation':split?'Wide price spread':broadened?'Broader filters':bids.length<5?'Small sample':n!==bids.length?'Outliers excluded':''
 return {currency,n:bids.length,quantity,unit:round(price),amount:round(price*quantity),quick:round(low*quantity),
   low,high,reason,bulk:!!bulk,uncertain:fixed||split}
}
function median(list) {
 const q=market(list)
 return q.amount?q:null
}
function summary(session,now=Date.now()){
 const elapsed=(session.elapsed||0)+(session.since?Math.max(0,now-session.since):0)
 const totals={}
 for(const r of session.entries){
   const t=totals[r.currency] ||= {cost:0,loot:0}
   t[r.kind]+=r.amount
 }
 return {elapsed,rows:Object.entries(totals).map(([currency,t])=>({currency,...t,net:t.loot-t.cost,rate:elapsed>=60000?(t.loot-t.cost)*3600000/elapsed:null}))}
}
const api={inspect,tabletScore,mapCheck,rank,verdict,median,market,summary,rolls,breachMaps,breachShortcuts,breachError}
if(typeof module!=='undefined')module.exports=api
else root.CompassAdvisor=api
})(globalThis)
