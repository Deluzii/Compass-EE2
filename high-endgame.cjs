'use strict'
// This module owns only one fixed file in the user's PoE 2 documents folder.
// Rules and names come from the shipped filter. Styling is applied separately.
// The renderer supplies numerical prices, never paths, names or filter text.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const skin=require('./uber-plus.cjs')
const FILE='Compass High Endgame Local.filter'
const INSERT='# Automatic stack promotions end at 20.'
const MARKET='# Compass market tiers | EE2 | minimum stack value 1 Chaos Orb'
const HIDE_SUPPORT='Hide # Compass Tier 5 Uncut Support Gem'
const OLD_SUPPORT=/^Show # E-Tier Uncut Support Gems \(currency\)\n  Class == "Uncut Support Gems"\n  BaseType == "Uncut Support Gem \(Level 5\)"\n(?:  (?:Set|Play|Minimap)[^\n]*\n)*\n/m
const digest=data=>crypto.createHash('sha256').update(data).digest('hex')
const priority=['S','A','B','C','D','E','F']
const protectedDrops=new Set(['Hinekora\'s Lock','Mirror of Kalandra','Mark of Silas',...skin.splinters])
const core=['Chaos Orb','Exalted Orb','Vaal Orb','Orb of Alchemy','Orb of Chance',"Armourer's Scrap"]
const valid=n=>Number.isFinite(n)&&n>0&&n<=1e7

function template(text){
 const tiered=text.split('### Tiered Currency Rules')[1]
 const offset=text.indexOf(INSERT)
 if(offset<0||!tiered||!text.startsWith('# Compass High Endgame Local |'))throw Error('Incomplete local filter')
 const styles={},items=new Map()
 for(const block of tiered.split(/\n\n+/)){
   const cls=block.match(/^  Class == "(Stackable Currency|Omen)"$/m)?.[1]
   const bases=block.match(/^  BaseType == (.+)$/m)?.[1]
   if(!cls||!bases)continue
   for(const [,name] of bases.matchAll(/"([^"]+)"/g)){
     if(protectedDrops.has(name)||/\(Level \d+\)$/.test(name))continue
     items.set(name,cls)
   }
   const label=block.match(/^(Show|Hide) # ([SABCDEF])-Tier Currency \(currency\)$/m)
   if(label)styles[label[2]]=block.split('\n').filter(s=>/^  (?:Play|Minimap|Set|Disable)/.test(s))
 }
 const names=[...items.keys()].sort()
 if(priority.some(t=>!styles[t])||names.length<200||!core.every(k=>items.has(k))||
    !items.has('Divine Orb'))throw Error('Incomplete currency tier list')
 const prefix=skin.paint(text.slice(0,offset))+skin.alwaysShow()
 const suffix=skin.paint(text.slice(offset))
 // Preserve the exact market blocks on a managed 1.33.1 upgrade, including
 // when no new prices are available. 1.33.0 also needs the styling migration.
 function migrate(previous){
   if(OLD_SUPPORT.test(previous)){
     const start=text.indexOf(HIDE_SUPPORT)
     const end=text.indexOf('\n\n',start)
     if(start<0||end<0||!previous.startsWith(text.slice(0,start)))return null
     previous=text.slice(0,end+2)+previous.slice(start).replace(OLD_SUPPORT,'')
     if(previous.startsWith(prefix)&&previous.endsWith(suffix))return previous
   }
   if(!previous.startsWith(text.slice(0,offset))||!previous.endsWith(text.slice(offset)))return null
   const market=previous.slice(offset,previous.length-(text.length-offset))
   if(!market)return prefix+suffix
   if(!market.startsWith(MARKET+'\n'))return null
   const blocks=market.trimEnd().split('\n\n').slice(1)
   const kept=[]
   for(const block of blocks){
     const line=block.match(/^  BaseType == (.+)$/m)
     if(!line||!/^(?:Show|Hide) # Compass [SABCDEF]\n/.test(block))return null
     const rest=Array.from(line[1].matchAll(/"([^"]+)"/g))
       .filter(m=>!skin.splinters.includes(m[1])).map(m=>m[0])
     if(rest.length)kept.push(block.replace(line[0],'  BaseType == '+rest.join(' ')))
   }
   if(!kept.length)return null
   return prefix+skin.paint([MARKET,...kept,''].join('\n\n'))+suffix
 }
 return {text:prefix+suffix,offset:prefix.length,styles,items,names,migrate}
}

// Prices are expressed in Divines by EE2. Rebuild only when a decision or
// display tier changes. Missing quotes fall through to the original rules.
function generate(base,quotes){
 const {text,offset,styles,items,names}=base
 if(!Array.isArray(quotes)||quotes.length!==names.length||quotes.some(n=>n!==null&&!valid(n)))return null
 const price=name=>quotes[names.indexOf(name)]
 const chaos=price('Chaos Orb')
 if(!core.every(name=>valid(price(name)))||chaos>=1||chaos<1e-6||price('Divine Orb')!==1||
    price('Exalted Orb')>=1)return null
 const groups=new Map()
 function add(cls,tier,min,name){
   const key=cls+'|'+tier+'|'+min
   if(!groups.has(key))groups.set(key,{cls,tier,min,list:[]})
   groups.get(key).list.push(name)
 }
 let count=0
 for(const [index,name] of names.entries()){
   const p=quotes[index]
   if(p===null)continue
   const cls=items.get(name)
   // A single exact cutoff, then larger-stack highlights at the public
   // preset's normal breakpoints. Omens are priced individually.
   let min=Math.max(1,Math.ceil(chaos/p))
   if(min>1&&(min-1)*p>=chaos*(1-1e-12))min--
   if(min>2147483647)continue
   if(min>1)add(cls,'F',1,name)
   count++
   if(cls==='Omen'&&min>1)continue
   let last
   for(const qty of cls==='Omen'?[1]:[min,...[3,5,10,20].filter(n=>n>min)]){
     const total=qty*p
     const tier=total>=10?'S':total>=3?'A':total>=1?'B':total>=5*chaos?'C':total>=2*chaos?'D':'E'
     if(tier!==last)add(cls,tier,qty,name)
     last=tier
   }
 }
 if(count<150)return null
 const rules=[MARKET,'']
 const ordered=[...groups.values()].sort((a,b)=>priority.indexOf(a.tier)-priority.indexOf(b.tier)||b.min-a.min)
 for(const {cls,tier,min,list} of ordered){
   for(let i=0;i<list.length;i+=16){
     rules.push((tier==='F'?'Hide':'Show')+' # Compass '+tier,'  Class == "'+cls+'"',
       '  BaseType == '+list.slice(i,i+16).map(n=>'"'+n+'"').join(' '))
     if(min>1)rules.push('  StackSize >= '+min)
     rules.push(...styles[tier],'')
   }
 }
 return {count,text:text.slice(0,offset)+skin.paint(rules.join('\n')+'\n')+text.slice(offset)}
}

function atomic(file,data,prior){
 const tmp=file+'.'+crypto.randomUUID()+'.tmp'
 try{
   fs.writeFileSync(tmp,data,{flag:'wx'})
   if(prior===null){
     // Never replace a coincidentally named file on first install.
     fs.copyFileSync(tmp,file,fs.constants.COPYFILE_EXCL)
   }else{
     if(prior!==undefined&&(!fs.lstatSync(file).isFile()||digest(fs.readFileSync(file))!==prior))
       throw Error('Filter changed')
     fs.renameSync(tmp,file)
   }
 }finally{try{fs.unlinkSync(tmp)}catch{}}
}

function create({home,documents,now=Date.now}){
 const folder=path.join(documents,'My Games','Path of Exile 2')
 const target=path.join(folder,FILE)
 const record=path.join(home,'high-endgame.json')
 const backup=path.join(home,'high-endgame.previous.filter')
 let enabled=false,remind=false,base
 function configure(prefs){
   enabled=prefs.highEndgame===true
   remind=prefs.filterReminders===true
 }
 function quiet(file){
   return enabled&&!remind&&file.toLowerCase()===target.toLowerCase()
 }
 function check(packet){
   if(!enabled)return {phase:'off'}
   try{
     base??=template(fs.readFileSync(path.join(__dirname,FILE),'utf8').replace(/\r\n/g,'\n'))
     const ini=path.join(folder,'poe2_production_Config.ini')
     if(!fs.existsSync(ini))return {phase:'noGame'}
     const cfg=fs.readFileSync(ini,'utf8').replace(/^\uFEFF/,'')
     const league=cfg.match(/^league_selected=([^\r\n]+)$/mi)?.[1].trim()||''
     const selected=cfg.match(/^item_filter=([^\r\n]+)$/mi)?.[1].trim().toLowerCase()===FILE.toLowerCase()
     const info={selected,league,names:base.names}
     const stat=fs.lstatSync(target,{throwIfNoEntry:false})
     if(stat&&(!stat.isFile()||stat.nlink>1||stat.size>512000))return {phase:'conflict'}
     const old=stat?fs.readFileSync(target):null
     const prior=old?digest(old):null
     let meta={}
     try{meta=JSON.parse(fs.readFileSync(record,'utf8'))||{}}catch{}
     if(prior!==meta.hash){
       if(old&&prior!==digest(base.text))return {phase:'conflict'}
       meta={}
     }
     if(!old){
       atomic(target,base.text,null)
       meta={hash:digest(base.text)}
       atomic(record,JSON.stringify(meta))
     }else if(!packet&&(!old.includes(HIDE_SUPPORT)||!old.includes(skin.marker))){
       const upgraded=base.migrate(old.toString('utf8'))
       if(upgraded){
         atomic(backup,old)
         atomic(target,upgraded,prior)
         meta={...meta,hash:digest(upgraded)}
         atomic(record,JSON.stringify(meta))
       }
     }
     const current={...info,pricedFor:meta.league,count:meta.count,checked:meta.checked}
     if(!packet)return {...current,phase:meta.league&&meta.league!==league?'mismatch':'waiting'}
     if(!league||packet.league!==league||packet.realm!=='pc-ggg')return {...current,phase:'mismatch'}
     const age=now()-packet.time
     if(!Number.isSafeInteger(packet.time)||age<0||age>60*60000||
        (meta.league===league&&packet.time<meta.checked))return {...current,phase:'stale'}
     const next=generate(base,packet.quotes)
     if(!next||(meta.league===league&&next.count<meta.count*.9))return {...current,phase:'partial'}
     const hash=digest(next.text)
     if(hash!==meta.hash){
       if(old)atomic(backup,old)
       atomic(target,next.text,meta.hash)
     }
     if(meta.checked!==packet.time||meta.hash!==hash||meta.league!==league)
       atomic(record,JSON.stringify({hash,league,checked:packet.time,count:next.count}))
     return {...info,phase:'ready',count:next.count,pricedFor:league,checked:packet.time}
   }catch{return {phase:'error'}}
 }
 return {configure,check,quiet}
}
module.exports={FILE,template,generate,create}
