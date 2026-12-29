// The guide consumes the already parsed EE2 item. No hotkeys, clipboard or game input.
;(function(root){
'use strict'
const fold=text=>String(text||'').replace(/[’‘]/g,"'").trim().toLowerCase()
const unique=item=>['unique','relic'].includes(item.rarity)
const kind={
 'body armour':'Body Armour','helmet':'Helmet','gloves':'Gloves','boots':'Boots',
 'belt':'Belt','amulet':'Amulet','ring':'Ring','shield':'Weapon 2','focus':'Weapon 2',
 'quiver':'Weapon 2','buckler':'Weapon 2'
}
function mod(line){
 const text=fold(line).replace(/\((?:implicit|enchant|rune|crafted|fractured|desecrated|augmented|scourge|[+-]?\d+\.?\d*[-–—][+-]?\d+\.?\d*)\)/g,'')
  .replace(/\s+/g,' ').trim()
 if(!text||/^([{}\-]|item |rarity:|requirements|level:|sockets:|quality:|[a-z]+: \d+)/.test(text))return
 const numbers=text.match(/[+-]?\d+(?:\.\d+)?/g)
 if(!numbers)return
 return {key:text.replace(/[+-]?\d+(?:\.\d+)?/g,'#'),values:numbers}
}
// Match the source as well as the words. The same stat on a ring implicit,
// a rune, and a regular affix needs three different trade IDs.
function tradeRoll(t,i,catalog){
 const text=fold(t.mods[i]).replace(/\s+/g,' ').replace(/−/g,'-')
   .replace(/\([+-]?\d+(?:\.\d+)?[-–][+-]?\d+(?:\.\d+)?\)/g,'')
   .replace(/^grants skill: level (\d+) spirit of ngamahu$/,'grants skill: level $1 spirits of ngamahu')
 const source=text.startsWith('grants skill:')?'skill':
   t.modSources?.[i]||(i<(t.implicits||0)?'implicit':'explicit')
 const category=catalog.bases?.[t.base]||t.slot?.replace(/ \d+$/,'')||''
 const categories=[category]
 if(['Gloves','Helmet','Boots','Body Armour','Shield','Buckler','Focus','Targe'].includes(category))categories.push('ARMOUR')
 else if(t.slot?.startsWith('Weapon ')&&category!=='Quiver')categories.push('WEAPON')
 if(unique(t))categories.push('Unique')
 categories.push('')
 function lookup(template,value){
   for(const kind of categories){
     const spec=catalog.rolls?.[source+'|'+kind+'|'+template]
     if(spec)return {id:spec.id,bound:spec.bound,value:value==null?null:spec.negate?-value:value}
   }
 }
 // Keep numeric constants in the template (e.g. per 1% Chance to Block).
 // A damage range uses its midpoint, just as EE2 and PoB do.
 const fixed=lookup(text,null)
 if(fixed)return fixed
 for(const m of text.matchAll(/[+-]?\d+(?:\.\d+)?(?: to [+-]?\d+(?:\.\d+)?)?/g)){
   const [low,high]=m[0].split(' to ').map(Number)
   const range=high!=null
   const template=text.slice(0,m.index)+(range?'# to #':'#')+text.slice(m.index+m[0].length)
   const roll=lookup(template,range?(low+high)/2:low)
   if(roll)return roll
 }
}
// Only user-clicked anchors submit queries. Keep the same item, league and
// listing preference when switching from the strict to the broader search.
function tradeSearch(t,trade,catalog=root.CompassTradeStats||{}){
 const league=trade?.league?.trim()
 if(!league||league==='.'||league==='..'||/[\x00-\x1f/\\]/.test(league)||!t.base)return
 const status=['available','securable','online','any'].includes(trade.listing)?trade.listing:'available'
 const named=unique(t),rare=t.rarity==='rare'
 const target={status:{option:status},type:t.base,filters:{}}
 if(named){
   if(!t.name)return
   target.name=t.name
 }else target.filters.type_filters={filters:{rarity:{option:rare?'rare':'nonunique'}}}
 const prefix='https://www.pathofexile.com/trade2/search/poe2/'+encodeURIComponent(league)+'?q='
 const url=(filters=[],min=0)=>{
   const stats=[min?{type:'count',value:{min},filters}:{type:'and',filters}]
   return prefix+encodeURIComponent(JSON.stringify({query:{...target,stats},sort:{price:'asc'}}))
 }
 const totals=new Map(),skipped=[]
 for(const [i,line] of (t.mods||[]).entries()){
   if(!/\d/.test(line))continue
   const roll=tradeRoll(t,i,catalog)
   if(!roll||roll.value!=null&&!Number.isFinite(roll.value)){skipped.push(line);continue}
   // Identical rune or split modifier lines contribute to a single trade roll.
   const prior=totals.get(roll.id)
   if(prior?.value!=null)roll.value=Number((prior.value+(roll.value||0)).toFixed(6))
   totals.set(roll.id,roll)
 }
 const filters=Array.from(totals.values(),({id,bound,value})=>{
   if(value==null)return {id}
   return {id,value:bound==='exact'?{min:value,max:value}:{[bound]:value}}
 })
 const base=url()
 if(!filters.length)return skipped.length?{broader:base,count:0,skipped}:{url:base,count:0,skipped}
 const explicit=filters.filter(f=>f.id.startsWith('explicit.'))
 const relaxed=rare&&explicit.length>2
 return {url:url(filters),count:filters.length,skipped,
   broader:relaxed?url(explicit,2):base,
   broaderLabel:relaxed?'Any 2 explicit rolls':named?'Name and base only':'Base only',
   baseOnly:relaxed?base:null}
}
function scoreRolls(lines,required=0){
 const hits=new Map()
 for(const line of lines){
    const v=mod(line)
    if(v){
      if(!hits.has(v.key))hits.set(v.key,[])
      hits.get(v.key).push(v.values)
    }
 }
 return t=>{
    const consumed=new Map()
    const rolls=t.mods.map(line=>({line,v:mod(line)})).filter(e=>e.v)
      .map(({line,v})=>{
         const n=consumed.get(v.key)||0
         consumed.set(v.key,n+1)
         return {line,actual:hits.get(v.key)?.[n]?.join('–')}
      })
    return {target:t,rolls,count:rolls.filter(m=>m.actual).length,required}
 }
}
function match(info,profile,comparison){
 const g=profile?.guide
 if(!g||!info||info.kind!=='gear'||info.unknown)return null
 const level=g.observed?.level
 const stage=g.stages[g.index], raw=info.raw||''
 const lines=raw.split(/\r?\n/)
 const isUnique=/^(unique|relic)$/i.test(info.rarity)
 const name=fold(lines.find((x,i)=>i>0&&/^Rarity: (Unique|Relic)\s*$/i.test(lines[i-1]))||info.name)
 const className=raw.match(/^Item Class: (.+)$/im)?.[1]?.trim().replace(/s$/i,'')
 const slot=kind[fold(info.type)]||kind[fold(className)]
 const valid=new Set((comparison?.rows||[]).map(r=>r.slot))
 const slots=stage.gear.filter(t=>slot==='Ring'?t.slot.startsWith('Ring '):slot?t.slot===slot:valid.has(t.slot))
 const required=Number(raw.match(/^(?:Level:\s*|Requires Level )(\d+)\b/im)?.[1]||0)
 const scored=scoreRolls(lines,required)
 if(isUnique){
    for(let i=g.index;i<g.stages.length;i++){
       const candidate=g.stages[i].gear.find(t=>unique(t)&&fold(t.name)===name)
       if(candidate){
          const when=Math.max(candidate.level,required,g.stages[i].start)
          return {...scored(candidate),exact:true,when,upcoming:i!==g.index||!!(level&&when>level)}
       }
    }
 }
 const options=slots.filter(t=>!unique(t)).map(scored)
 if(options.length){
    options.sort((a,b)=>b.count-a.count)
    return {...options[0],protected:slots.filter(unique).map(t=>t.name)}
 }
 if(slots.length)return {locked:true,target:slots[0],protected:slots.map(t=>t.name),required}
 return null
}
function findStage(g){
 const stage=g.stages[g.index],next=g.stages[g.index+1]
 const level=g.observed?.level||stage.level
 const milestone=stage.gear.filter(t=>unique(t)&&t.level>level).sort((a,b)=>a.level-b.level)[0]
 const goal=milestone&&(!next||milestone.level<next.start)?{level:milestone.level,name:milestone.name}:
       next?{level:next.start,name:next.label}:null
 const main=stage.groups[0]||{gems:[]}
 return {stage,next,level,goal,main}
}
const linked=s=>s.state==='linked'||s.state==='higher'
function checkpointGear(targets,equipment){
 if(!equipment)return
 const pool=equipment.slice(),result={}
 const family=s=>s.replace(/^(Ring|Charm|Flask) \d+$/,'$1')
 const flexible=t=>t.rarity==='rare'
 function assign(t,i,exact){
   const item=i>=0?pool.splice(i,1)[0]:null
   const stats=flexible(t)?scoreRolls(item?.mods||[])(t):null
   result[t.slot]={item,stats,exact}
 }
 // Reserve named targets before comparing interchangeable rings and charms.
 for(const t of targets){
   if(flexible(t))continue
   const i=pool.findIndex(a=>unique(t)?fold(a.name)===fold(t.name):
     fold(a.base)===fold(t.base)&&family(a.slot)===family(t.slot))
   if(i>=0)assign(t,i,true)
 }
 for(const t of targets){
   if(result[t.slot])continue
   let i=pool.findIndex(a=>a.slot===t.slot)
   if(i<0)i=pool.findIndex(a=>family(a.slot)===family(t.slot))
   assign(t,i,false)
 }
 return result
}
function checkpoint(g,player){
 if(player?.state!=='ok')return player
 const stage=g.stages[g.index],links=player.stageSkills?.[g.index]
 const gear=checkpointGear(stage.gear,player.equipment)
 const skills=links&&{}
 if(links)for(const v of stage.groups){
   const skill=links[v.index]
   if(!skill)continue
   const grant=!skill.found&&stage.gear.find(t=>t.mods.some(line=>{
     const m=line.match(/^Grants Skill:\s*(?:Level \d+ )?(.+)$/i)
     return m&&fold(m[1])===fold(v.gems[0])
   }))
   skills[v.index]=grant?{...skill,grant}:skill
 }
 return {...player,skills,gear,passives:undefined}
}
function stageChecks(g,player){
 if(player?.state!=='ok')return null
 const stage=g.stages[g.index],issues=[],totals=[]
 const {gear,skills}=player
 const count=(label,tab,values)=>totals.push([label,values?values.filter(Boolean).length+'/'+values.length:'—',tab])
 const uniques=stage.gear.filter(unique)
 count('Uniques','Gear',gear&&uniques.map(t=>gear[t.slot].exact))
 for(const t of uniques)if(gear&&!gear[t.slot].exact){
   const unlock=t.level>player.level?' · Lv '+t.level:''
   issues.push(['Need · '+t.slot+unlock,t.name,'Gear'])
 }
 const groups=skills&&Object.values(skills)
 count('Skills','Skills',groups?.map(s=>s.found))
 count('Links','Skills',groups?.flatMap(s=>s.supports.map(linked)))
 for(const group of stage.groups){
   const s=skills?.[group.index]
   if(s&&!s.found)issues.push([s.grant?'From '+s.grant.slot.toLowerCase():'Missing skill',group.gems[0],'Skills'])
   if(s?.linksOn)issues.push([group.gems[0],'Links on '+s.linksOn,'Skills'])
 }
 const gaps=stage.groups.filter(v=>!skills?.[v.index]?.linksOn&&skills?.[v.index]?.supports.some(s=>!linked(s)))
 if(gaps.length)issues.push(['Needs links',gaps.map(v=>v.gems[0]).join(' · '),'Skills'])
 const other=stage.gear.filter(t=>!unique(t)&&gear&&!gear[t.slot].exact&&!gear[t.slot].stats)
 if(other.length)issues.push(['Flasks & charms',other.map(t=>t.base).join(' · '),'Gear'])
 return {issues,totals,ahead:[]}
}
// Normal uncut support gem drops follow area level. These breakpoints are
// independent of character level and do not restrict using an existing gem.
// https://www.poe2wiki.net/wiki/Uncut_Support_Gem
const supportAreas=[0,4,16,33,45,55]
const areaTier=area=>supportAreas.reduce((t,n,i)=>area>=n?i:t,0)
const levelCache=new WeakMap()
function levelPlan(profile){
 const g=profile?.guide,level=g?.observed?.level,req=profile?.requirements
 if(!level||!req?.gems)return null
 const player=profile.player?.state==='ok'?profile.player:null
 const cached=levelCache.get(profile)
 if(cached?.level===level&&cached.player===player)return cached
 const items=[],supports=[],seen=new Set(),ranks=new Map()
 const add=(id,event)=>{
   if(!event.level||seen.has(id))return
   seen.add(id)
   items.push(event)
 }
 for(let i=g.index;i<g.stages.length;i++){
   const stage=g.stages[i],at=stage.start
   const worn=checkpointGear(stage.gear,player?.equipment)
   const copies=new Map()
   for(const t of stage.gear){
     const r=req.items?.[t.itemId],rare=t.rarity==='rare',name=unique(t)?t.name:t.base
     const count=(copies.get(name)||0)+1
     copies.set(name,count)
     const check=worn?.[t.slot]
     if(check?.exact||rare&&fold(check?.item?.base)===fold(t.base))continue
     const min=rare?r?.base:Math.max(t.level||0,r?.level||r?.base||0)
     const skill=t.mods.map(m=>m.match(/^Grants Skill:\s*(?:Level \d+ )?(.+)$/i)?.[1]).find(Boolean)
     add('item:'+name+':'+count,{level:min,name,at,base:t.base,priority:unique(t)?0:rare?3:1,
       detail:t.slot+(rare?' base':'')+(skill?' · '+skill:'')})
   }
   for(const v of stage.groups){
     const main=v.gems[0],check=player?.stageSkills?.[i]?.[v.index]
     for(const [j,name] of v.gems.entries()){
       const gem=req.gems[name]
       if(!gem)continue // Granted skills are listed with the item.
       if(gem.kind==='Support'){
         const link=check?.supports?.[j-1],area=supportAreas[gem.tier]
         const key='support:'+main+':'+name
         if(!area||seen.has(key)||(link&&(linked(link)||link.state==='elsewhere'))||(i===g.index&&player?.skills?.[v.index]?.ahead))continue
         seen.add(key)
         const how=link?.state==='extra'?'Extra copy':
             link?.state==='upgrade'?'Upgrade '+link.actual:''
         supports.push({area,tier:gem.tier,name,at,detail:main+(how?' · '+how:'')})
         continue
       }
       const current=player?.gemLevels?.[name]
       const target=Math.min(20,v.levels?.[j]||gem.tier)
       if(current==null){
         add('gem:'+name,{level:gem.levels?.[gem.tier],name,at,priority:1,
           detail:gem.kind+' gem · Tier '+gem.tier+(j?' · '+main:'')})
       }else if(current>0&&target>current){
         for(let rank=current+1;rank<=target;rank++){
           const min=gem.levels?.[rank]
           if(!min)continue
           const entry={level:min,name:name+' · Lv '+rank,icon:name,at,priority:2,detail:gem.kind+' gem upgrade'}
           // Show only the highest already eligible rank, plus future ranks.
           if(min<=level){
             if(!ranks.has(name)||rank>ranks.get(name).rank)ranks.set(name,{rank,entry})
           }else add('rank:'+name+':'+rank,entry)
         }
       }
     }
   }
 }
 for(const {entry} of ranks.values())items.push(entry)
 items.sort((a,b)=>a.level-b.level||a.priority-b.priority||a.at-b.at)
 supports.sort((a,b)=>a.area-b.area||a.at-b.at)
 const result={level,player,items,supports,now:items.filter(e=>e.level===level),
   later:items.filter(e=>e.level>level),available:items.filter(e=>e.level<=level).reverse()}
 levelCache.set(profile,result)
 return result
}
function levelFocus(plan,area){
 if(!plan)return
 const areaGems=plan.supports.filter(s=>s.area===area)
 const list=plan.now.length?plan.now:areaGems.length?areaGems:plan.later
 if(!list.length)return
 const first=list[0],same=list.filter(e=>e.level===first.level)
 const pair=same.length===2&&same.every(e=>/ (Life|Mana) Flask$/.test(e.name))&&
     same[0].name.split(' ')[0]===same[1].name.split(' ')[0]
 const text=pair?first.name.split(' ')[0]+' flasks':first.name+(same.length>1?' +'+(same.length-1):'')
 return {title:first.area?'Area '+area:plan.now.length?'Now · Lv '+plan.level:'Lv '+first.level,text}
}
function checks(g,player){
 if(player?.state!=='ok')return null
 const {stage}=findStage(g)
 const issues=[],ahead=[],totals=[]
 const count=(name,values)=>totals.push([name,values?values.filter(Boolean).length+'/'+values.length:'—'])
 const links=[]
 for(const group of stage.groups){
   const skill=player.skills?.[group.index],name=group.gems[0]
   if(!skill)continue
   if(!skill.found){
     issues.push(['Missing skill',name,'Skills'])
     links.push(...group.gems.slice(1).map(()=>false))
     continue
   }
   if(skill.ahead)ahead.push([name,'Lv '+skill.ahead+' links'])
   if(skill.linksOn)issues.push([name,'Links on '+skill.linksOn,'Skills'])
   for(const s of skill.supports){
     links.push(linked(s))
     if(!linked(s)&&!skill.linksOn)issues.push([name,s.state==='elsewhere'?'Link '+(s.actual||s.name):
       (s.state==='upgrade'?'Upgrade to ':s.state==='extra'?'Extra copy · ':'Add ')+s.name,'Skills'])
   }
 }
 count('Links',player.skills&&links)
 for(const t of stage.gear)if(player.gear?.[t.slot]==='missing')issues.push([t.slot,t.name,'Gear'])
 count('Uniques',player.gear&&Object.values(player.gear).filter(v=>v!=='later').map(v=>v==='equipped'))
 for(const n of g.allPassives)if(player.passives?.[n.id]===false)issues.push([n.asc?'Ascendancy':'Passive',n.name,'Passives'])
 count('Notables',player.passives&&Object.values(player.passives))
 return {issues,ahead,totals}
}
function views({esc,btn,notice,field}){
 const fmt=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
 const art=(name,base)=>{
   const img=root.CompassIcons?.[name]||root.CompassIcons?.[base]
   return img?`<img alt="" draggable="false" src="/compass/icons/${esc(img)}">`:'<i class="cg-diamond"></i>'
 }
 const row=(a,b)=>`<div class="cg-info"><span>${esc(a)}</span><b>${esc(b)}</b></div>`
 const dot=(name,kind='')=>`<span class="cg-tag ${kind}">${esc(name)}</span>`
 const lvl=n=>'Lv '+n
 const heading=(g,source)=>`<div class="cg-head"><i></i><span>${esc(g.observed?g.observed.character:g.character)} · ${g.observed?.imported?'Import':g.observed?'Auto':'Saved plan'}</span>
   <b>${esc(g.observed?lvl(g.observed.level):lvl(g.stages[g.index].level))}</b></div>`
 const track=g=>g.synced?`<div class="cg-track">${g.stages.map((s,i)=>`<i class="${i<g.index?'done':i===g.index?'now':''}"></i>`).join('')}</div>`:''
 const readout=(a,b)=>`<div><small>${esc(a)}</small><b>${fmt(b)}</b></div>`
 function gearLinks(t,trade){
   const search=tradeSearch(t,trade)
   if(!search)return {links:'',details:'',warn:''}
   const name=(unique(t)?t.name:t.base)+' · '+trade.league
   const anchor=(cls,url,label,tip)=>`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer"
     aria-label="${esc(label+' for '+name+' · '+tip)}" title="${esc(name+' · '+tip)}">${label} <span aria-hidden="true">↗</span></a>`
   const {url,count,broader,baseOnly,skipped}=search
   const broadTip=search.broaderLabel||(unique(t)?'Name and base only':'Base only')
   const note=skipped.length?' · Check '+skipped.length+' manually':''
   const strictTip=(count?'Require all '+count+' PoB filters':'Search this base')+note
   const links=(url?anchor('cg-trade',url,'Trade',strictTip):'')+
     (broader?anchor('cg-wider',broader,'Broader',broadTip):'')
   const info=broader&&count?`<div class="cg-broader"><span>Broader · ${esc(broadTip)}</span>${baseOnly?anchor('',baseOnly,'Base only','Remove all roll filters'):''}</div>`:''
   const warning=skipped.length?`<div class="cg-manual">Check manually${skipped.map(s=>`<p>${esc(s)}</p>`).join('')}</div>`:''
   return {links,details:warning+info,warn:note?`<small class="cg-want">${esc(note.slice(3))}</small>`:''}
 }
 function gearRow(t,level,trade,status,check){
   const {links,details,warn}=gearLinks(t,trade)
   const {item,stats,exact}=check||{}
   const actual=item?.name||item?.base
   if(check)status=exact?'equipped':!item?'empty':stats?.rolls.length?stats.count+'/'+stats.rolls.length+' stats':stats?'review':'needed'
   else if(!status&&t.level>level)status='later'
   const cls=status==='equipped'?'cg-ok':status==='later'?'cg-later':'cg-want'
   const badge=status?`<span class="${cls}"> · ${esc(status[0].toUpperCase()+status.slice(1))}</span>`:''
   const detail=stats?.rolls.length?
     '<small>Target roll · Current value</small>'+stats.rolls.map(r=>row(r.line,r.actual||'—')).join(''):
     esc(unique(t)||check?t.base:t.name)+t.mods.map(m=>`<p>${esc(m)}</p>`).join('')
   return `<details class="cg-target${check?' cg-compared':''}"><summary>
     <span class="cg-art">${art(t.name,t.base)}</span>
     <span><small>${esc(t.slot)}${t.level?' · '+lvl(t.level):''}${badge}</small>
     <b class="${unique(t)?'cg-unique':''}">${esc(unique(t)?t.name:t.base)}</b>
     ${!exact&&actual?`<small>Now · ${esc(actual)}</small>`:''}${warn}</span>
     ${links}<i>›</i></summary>
     <div>${detail}${details}</div></details>`
 }
 function characterCard(p,summary,compact,auto,preview){
   if(!p)return ''
   if(!summary){
     if(compact)return ''
     const reason=p.state==='same'?'Choose a different character save in Setup.':
       p.state==='other'?`Lv ${p.level} ${p.role} belongs to a different character or class. Import the character you’re playing in PoB 2.`:
       'Import your character in a separate PoB 2 build or select a character save in Setup.'
     return notice(reason,'warn')
   }
   const {issues,ahead,totals}=summary
   const live=['checking','ready','idle'].includes(auto)
   const source=live&&p.source==='Last PoB import'?(auto==='checking'?'Refreshing…':'PoB auto'):p.source
   const caption=`<div class="cg-import"><b>${esc(p.role+' · '+lvl(p.level))}</b><span>${esc(source+' · '+p.modified)}</span></div>`
   const note={waiting:'Open a build in PoB 2 for automatic refresh.',signin:'Sign in and import your character again in PoB 2.',
     retry:'PoB is waiting to retry.',cooldown:'Waiting for the GGG cooldown.',mismatch:'Check the selected character in PoB 2.'}
   const status=note[auto]||(p.older?'You’ve leveled since this import.':!p.verified?'Matched by class only.':'')
   if(compact)return caption+(preview&&status?notice(status,'warn'):'')
   const limit=preview?5:3
   return `<section class="cg-check">${caption}
     <div class="cg-counts">${totals.map(([title,value,tab],i)=>`<button type="button" data-action="guide-${tab||['Skills','Gear','Passives'][i]}">
       <b>${esc(value)}</b>${esc(title)}</button>`).join('')}</div>
     ${ahead.map(v=>row(...v)).join('')}
     ${issues.slice(0,limit).map(([title,text,tab])=>row(preview||tab==='Skills'?title:tab==='Passives'?'Need · '+title:'Missing · '+title,text)).join('')}
     ${issues.length>limit?notice('+'+(issues.length-limit)+' more differences in the tabs above.'):''}
     ${preview&&!issues.length&&p.gear&&p.skills?notice('Uniques, skills and supports match. Check rare rolls in Gear.') :''}
     ${status?notice(status,'warn'):''}
     ${totals.some(([,value])=>value==='—')?notice('— means this section was unavailable in the import.'):''}
   </section>`
 }
 function supports(v,skill){
   if(!skill?.supports)return v.gems.slice(1).map(m=>dot(m)).join('')
   if(skill.linksOn)return row('Linked to',skill.linksOn)+skill.supports.map(s=>dot(s.actual,'cg-later')).join('')
   return skill.supports.map(s=>{
     if(linked(s))return dot('✓ '+s.actual,'cg-ok')
     if(s.state==='upgrade')return dot(s.actual+' → '+s.name,'cg-want')
     if(s.state==='elsewhere')return dot((s.actual||s.name)+' · on '+s.where,'cg-want')
     if(s.state==='extra')return dot('Extra copy · '+s.name,'cg-want')
     return dot('Missing · '+s.name,'cg-want')
   }).join('')
 }
 function skillRow(v,i,player){
   const check=player?.skills?.[v.index]
   const total=check?.supports?.length||0,done=check?.supports?.filter(linked).length||0
   const capacity=check?.capacity
   const label=!check?'':check.grant?'From '+check.grant.slot.toLowerCase():!check.found?'Missing skill':check.ahead?lvl(check.ahead)+' links':check.linksOn?total+' equipped':total?done+'/'+total+' linked':'Present'
   return `<section class="cg-group"><div class="cg-title"><span class="cg-art">${art(v.gems[0])}</span>
     <div><small>${esc(v.label||(i?'Skill group':'Main skill'))}</small><b>${esc(v.gems[0])}</b></div>
     ${label?`<small class="cg-result ${check.found&&done===total?'cg-ok':'cg-want'}">${esc(label)}</small>`:''}</div>
     ${check?.grant?notice('Granted by '+check.grant.name+(check.grant.level?' · '+lvl(check.grant.level):'')):''}
     ${supports(v,check)}
     ${check?.ahead?notice('Earlier plan · '+v.gems.slice(1).join(' · ')):''}
     ${Number.isInteger(capacity)&&capacity<total?notice('Support sockets · '+capacity+' of '+total+' needed','warn'):''}</section>`
 }
 function levelPanel(state){
   const plan=levelPlan(state.profile),area=state.areaLevel
   if(!plan)return notice('Waiting for a matching character level and PoB gem data.')
   const {level,player}=plan
   const tab=state.levelTab||'Upcoming',support=tab==='Supports',available=tab==='Available'
   const tier=areaTier(area),where=area?'Area '+area+(tier?' · Tier '+tier:''):'Area unknown'
   const controls=['Upcoming','Available','Supports'].map(k=>btn('levels-'+k,k,k===tab?'accent':'')).join('')
   const head=`<div class="cg-level-head"><strong>${esc('Character · '+lvl(level))}</strong><span>${esc(where)}</span></div>
     <div class="cg-level-tabs">${controls}</div>`
   const info=support?'Uncut support drops by area level. You can use a gem you already have earlier.':
     'Character level requirements. Check attributes, sockets and Spirit before switching.'
   const source=!player?'Plan only · No matching PoB import.':
     player.older?'Last import · '+lvl(player.level)+' · You’ve leveled since then.':
     !player.verified?'Matched by class only.':''
   const groups=new Map()
   const entries=support?plan.supports:available?plan.available:[...plan.now,...plan.later]
   for(const e of entries){
     const key=support?e.area:e.level
     if(!groups.has(key))groups.set(key,[])
     groups.get(key).push(e)
   }
   const section=([n,entries])=>{
     const current=support?tier===entries[0].tier:n===level
     const label=support?'Area '+n+'+ · Tier '+entries[0].tier:lvl(n)
     const badge=current?support?'Current tier':'This level':
       support?area&&n<=area?'In range':'':n>level?'In '+(n-level)+' level'+(n-level===1?'':'s'):''
     return `<section class="cg-level-group${current?' cg-level-now':''}">
       <div class="cg-level-label">${esc(label)}<span>${esc(badge)}</span></div>`+
       entries.map(e=>`<div class="cg-level-item"><span class="cg-art">${art(e.icon||e.name,e.base)}</span>
         <div><b>${esc(e.name)}</b><small>${esc(e.detail)}</small></div>
         ${e.at>level?`<small>Plan · ${lvl(e.at)}</small>`:''}</div>`).join('')+'</section>'
   }
   const rows=[...groups]
   if(support&&area)rows.sort(([a],[b])=>Number(a<=area&&areaTier(a)!==tier)-Number(b<=area&&areaTier(b)!==tier))
   const empty=support?'No remaining support targets with a known tier.':available?
      'No other level-eligible targets found.':'No more level requirements in your remaining plan.'
   return '<section class="cg-panel cg-levels">'+head+notice(info)+(source?notice(source,'warn'):'')+
     (rows.map(section).join('')||notice(empty))+'</section>'
 }
 function passiveLabel(next){
   if(next.calculating)return 'Comparing paths…'
   return next.label
 }
 function hud(state){
   const p=state.profile,g=p?.guide
   if(!g||!state.source)return ''
   const {stage,goal}=findStage(g)
   const passive=g.progress?null:g.passives[0]
   const next=g.progress?.next
   const gap=p.player?.verified&&!p.player.older?checks(g,p.player)?.issues.find(v=>v[2]!=='Passives'):null
   const aim=stage.gear.find(t=>unique(t)&&(!g.observed||t.level<=g.observed.level))
   const unlock=levelFocus(levelPlan(p),state.areaLevel)
   return heading(g,state.source)+`<div class="cg-title"><span class="cg-art">${art(p.skill)}</span><div>
       <small>${esc(g.synced?stage.label:state.source.title)}</small><strong>${esc(p.skill)}</strong></div></div>`+
     track(g)+
     (gap?row(gap[2]==='Gear'?'Missing':gap[0],gap[1]):passive?row(passive.asc?'Trial':'Passive',passive.name):!next&&aim?row(aim.slot,aim.name):'')+
     (next?row('Next passive',passiveLabel(next)):'')+
     (unlock?row(unlock.title,unlock.text):goal?row('At '+lvl(goal.level),goal.name):row(p.damageLabel||'PoB DPS',fmt(p.metrics.dps)))
 }
 function stageButtons(g,preview,loading){
   if(!g.synced||g.stages.length<2)return ''
   const prev=g.stages[g.index-1],next=g.stages[g.index+1],pending=g.stages[loading]
   const back=btn('stage-live','Back to live','','Return to the automatically selected stage')
   return '<div class="cg-browse">'+(pending?
     '<span role="status">Calculating '+esc(lvl(pending.level))+'…</span>'+back:
     (prev?btn('stage-prev','‹ Prev','',lvl(prev.start)+' · '+prev.label):'')+
     (preview?back:'')+
     (next?btn('stage-next','Next stage · '+lvl(next.start)+' ›','accent','Preview '+next.label):''))+'</div>'
 }
 function panel(state,trade){
   const preview=!!state.preview,p=state.preview||state.profile,g=p?.guide,s=state.source
   const subs=['Overview','Route','Levels','Gear','Skills','Passives','Bonuses']
   const tab=state.guideTab||'Overview'
   const tabs=`<div class="cg-tabs">${subs.map(n=>btn('guide-'+n,n,tab===n?'accent':'')).join('')}</div>`
   if(tab==='Route'&&root.CompassRoute)return tabs+root.CompassRoute.panel(state,{esc,btn})
   if(tab==='Bonuses'&&root.CompassCampaign)return tabs+root.CompassCampaign.panel(state,{esc,btn})
   if(tab==='Levels')return tabs+levelPanel(state)
   if(!g)return tabs+notice(state.error||(!p?'Finding your PoB plan…':'Choose a saved XML build in Setup for a leveling guide.'))+
      `<div class="ce-row">${btn('Setup','Choose a plan','key')}</div>`
   const {stage,next,level,goal}=findStage(g)
   const player=preview?checkpoint(g,state.profile?.player):p.player
   const summary=preview?stageChecks(g,player):checks(g,player)
   const unlock=!preview&&tab==='Overview'&&levelFocus(levelPlan(p),state.areaLevel)
   const head=preview?`<div class="cg-head"><span>Stage preview</span><b>${esc(lvl(stage.start)+(next?'–'+(next.start-1):'+'))}</b></div>`:heading(g,s)
   const sum=`<section class="cg-panel"><div class="cg-banner${preview?' cg-preview':''}">${head}
      <div class="cg-title"><span class="cg-art">${art(p.skill)}</span>
      <div><small>${esc(s.title)}</small><strong>${esc(stage.label)}</strong></div></div>${track(g)}
      <div class="cg-caps"><span>PoB · ${lvl(stage.level)} target</span><span>${esc(g.synced?'Stage '+(g.index+1)+' of '+g.stages.length:p.skill)}</span></div>
      ${stageButtons(g,preview,state.stageLoading)}</div>`+
      (!preview&&!g.observed?notice('Showing saved gear. Waiting for a matching level-up in Client.txt.','warn'):'')+
      tabs+(unlock?btn('levels-'+(unlock.title.startsWith('Area')?'Supports':'Upcoming'),
        unlock.title+' · '+unlock.text+'  ›','cg-unlock','See level requirements'):'')+
      characterCard(player,summary,tab!=='Overview',state.autoState,preview)
   const league=tab!=='Gear'?'':trade?.league?notice('Trade · '+trade.league):notice('Select a PC league in EE2 to enable Trade.','warn')
   if(tab==='Gear'&&preview&&summary&&player.gear){
     const rank=t=>player.gear[t.slot].exact?3:unique(t)?0:player.gear[t.slot].stats?1:2
     return sum+league+notice('Trade requires all searchable PoB rolls. Expand to compare.')+
       stage.gear.slice().sort((a,b)=>rank(a)-rank(b)).map(t=>gearRow(t,level,trade,null,player.gear[t.slot])).join('')+'</section>'
   }
   if(tab==='Gear')return sum+league+notice('Trade requires all searchable PoB rolls. No results? Try Broader.')+
      stage.gear.slice().sort((a,b)=>Number(unique(b))-Number(unique(a))||a.level-b.level||
        Number(/^(Flask|Charm)/.test(a.slot))-Number(/^(Flask|Charm)/.test(b.slot))).map(t=>gearRow(t,level,trade,player?.gear?.[t.slot])).join('')+'</section>'
   if(tab==='Skills')return sum+stage.groups.map((v,i)=>skillRow(v,i,player)).join('')+
     (summary?notice('Checks supports linked to each skill. A higher tier counts. Loose gems and stash contents are unknown.'):'')+'</section>'
   if(tab==='Passives'){
     const progress=g.progress,up=progress?.next
     const estimate=up?.estimate
     const percent=n=>(n>0?'+':'')+n.toFixed(1)+'%'
     const gains=estimate?row('PoB '+lvl(estimate.level||up.target)+' · '+estimate.points+(estimate.points===1?' point':' points'),
       percent(estimate.damage)+(estimate.ignite?' ignite':' DPS')+' · '+percent(estimate.ehp)+' EHP'):''
     const upcoming=!progress?'':`<section class="cg-group cg-upcoming">
       ${row('Main tree',progress.done+' / '+progress.total)}
       ${up?.calculating?row('Next passive','Comparing paths…'):
         up?row(estimate?'Next passive':'Saved order',passiveLabel(up))+row('From '+up.previous,up.direction)+(up.goal?row('Towards',up.goal):'')+gains:
         notice(progress.done===progress.total?'Main tree complete':'Check the connection to the saved path.')}
     </section>`
     const passives=(nodes)=>nodes.map(n=>{
       const ok=player?.passives?.[n.id]
       return ok===undefined?dot(n.name,n.asc?'cg-asc':''):dot((ok?'✓ ':'Needed · ')+n.name,ok?'cg-ok':'cg-want')
     }).join('')||notice('No new notables in this stage.')
     const priority=new Map((estimate?.path||[]).map((id,i)=>[id,i]))
     const remaining=(g.route||[]).filter((n,i)=>progress?.allocated?.[i]!=='1')
     if(priority.size)remaining.sort((a,b)=>(priority.get(a.id)??priority.size)-(priority.get(b.id)??priority.size))
     const steps=remaining.map(n=>{
       const last=state.lastPassive
       const match=progress?!up?.calculating&&up?.id===n.id:last?.id===n.id&&last.step===n.step&&last.label===n.name&&last.stage===g.routeStage
       const type=match?'cg-last':n.kind==='Normal'?'':'cg-goal'
       return `<div class="cg-route ${type}"><b>${esc(n.step)}</b><span>${esc(n.name)}${match?(progress?' · Next':' · last marked'):''}</span></div>`
     }).join('')
     return sum+upcoming+`<div class="ce-label">${g.synced?'New at this stage':'Planned notables'}</div>`+passives(g.passives)+
       (g.index>0?'<div class="ce-label">Earlier stages</div>'+passives(g.allPassives.filter(n=>!g.passives.some(m=>m.id===n.id))):'')+
       (preview?notice('The in-game marker follows your live endgame path.'):progress?'':notice(player?.passives?'Showing the last import. Open Passives to check the tree.':'Gold marks ascendancy passives. Open Passives with several lit links visible.'))+
       (steps?'<div class="ce-label">'+(g.synced?'Endgame path':'Saved passive path')+' · '+(progress?(progress.total-progress.done)+' left':g.route.length+' points')+'</div>'+
         notice(estimate?'Full path gains use the saved PoB gear and '+estimate.skill+'.':progress?'PoB import and newer allocations. Ascendancy points are separate.':'Next follows the final main tree. All also shows ascendancy points. Press P with several lit links visible.')+steps:'')+'</section>'
   }
   const primary=stage.groups[0]
   return sum+(summary?`<div class="ce-label">PoB target · ${esc(lvl(stage.level))}</div>`:'')+`<div class="cg-metrics">${readout(p.damageLabel||'DPS',p.metrics.dps)}${readout('Avg. dmg',p.avg)}${readout('Life',p.metrics.life)}${readout('Free spirit',p.metrics.spirit)}</div>`+
    `<section class="cg-group">${row('Main skill',p.skill+(p.skillLevel?' · '+lvl(p.skillLevel):''))}
       ${primary?supports(primary,player?.skills?.[primary.index]):''}
       ${!summary&&g.passives.length?row('Passives',g.passives.slice(0,3).map(t=>t.name).join(' · ')):''}
       ${goal?row('Next · '+lvl(goal.level),goal.name):''}</section>`+
    (next?`<div class="ce-label">${esc(lvl(next.start)+' · '+next.label)}</div>`+
      next.gear.filter(t=>unique(t)&&!stage.gear.some(x=>x.name===t.name)).map(t=>dot(t.name,'cg-asc')).join(''):'')+
    (g.notes?`<div class="ce-label">Stage notes</div><div class="cg-notes">${esc(g.notes)}</div>`:'')+
    notice(preview?'Preview uses saved gear. Price checks follow your live stage.':'Stats use saved gear at the PoB checkpoint. Price checks compare items with that plan.')+'</section>'
 }
 function verdict(m,profile){
   if(!m)return
   if(m.exact)return {label:'KEEP',reason:(m.upcoming?'Save for Lv '+m.when:'PoB match')+' · '+m.target.name}
   if(m.locked)return {label:'REVIEW',reason:'Replacing planned '+m.protected.join(' / ')}
   if(m.required>(profile.guide.observed?.level||profile.level))return {label:'REVIEW',reason:'Requires Lv '+m.required+' · check for later'}
 }
 function strip(m,profile){
   if(!m)return ''
   const p=profile.guide,t=m.target,a=p.stages[p.index]
   const title=m.exact?t.slot+' · '+t.name:m.locked?'Planned · '+m.protected.join(' / '):t.slot+' · '+t.base
   const right=m.exact?(m.upcoming?'At Lv '+m.when:'Matched'):m.locked?'Check swap':m.count+' / '+m.rolls.length+' stats'
   const text=m.rolls?.filter(r=>r.actual).map(r=>r.line.replace(/^[+\d.\-]+%?\s+(?:to |increased )?/i,'')).slice(0,3)
   return `<div class="cg-strip"><div><span>POB · ${lvl(a.level)}</span> <b>${esc(title)}</b> <em>${esc(right)}</em></div>`+
     (m.protected?.length&&!m.locked?`<small>Other slots · ${esc(m.protected.join(' / '))}</small>`:
      text?.length&&!m.exact?`<small>Matching · ${esc(text.join(' / '))}</small>`:'')+'</div>'
 }
 function rolls(m){
   if(!m?.rolls?.length)return ''
   return `<details class="cg-rolls"><summary>Compare target rolls · ${esc(m.target.slot)}</summary>`+
    m.rolls.map(r=>`<div><span>${esc(r.line)}</span><b class="${r.actual?'sea':'muted'}">${esc(r.actual||'—')}</b></div>`).join('')+
    notice('Matching modifier types. Values on the right are the checked item’s rolls.')+'</details>'
 }
 return {hud,panel,verdict,strip,rolls}
}
const api={views,match,findStage,mod,tradeSearch,checks,checkpoint,stageChecks,levelPlan,levelFocus,areaTier}
if(typeof module!=='undefined')module.exports=api
else root.CompassGuide=api
})(globalThis)
