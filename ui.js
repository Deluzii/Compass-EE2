(function(){
function views(A,F){
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
 const sign=n=>(n>0?'+':'')+fmt(n)
 const tint=n=>n>0?'good':n<0?'bad':'muted'
 const btn=(id,text,c='',title='')=>`<button type="button" data-action="${id}" class="${c}" title="${esc(title)}">${esc(text)}</button>`
 const box=(name,label,active)=>`<label class="ce-toggle"><input type="checkbox" data-setting="${name}" ${active?'checked':''}>${esc(label)}</label>`
 const field=(name,options,value)=>`<select aria-label="${esc(name)}" data-setting="${name}">${options.map(([k,t])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(t)}</option>`).join('')}</select>`
 const notice=(text,c='muted')=>`<div class="ce-note ${c}">${esc(text)}</div>`
 const header=(text,action)=>`<div class="ce-line"><b>${esc(text)}</b>${action||''}</div>`
 const guide=globalThis.CompassGuide.views({esc,btn,notice,field,section})
 function fit(state){
   const c=state.current
   if(!c||c.item.isVeiled)return null
   return globalThis.CompassGuide.match(c.info,c.report?.profile||state.profile,c.report?.comparison)
 }
 function section(state,id,title,value,body){
   const open=state.expanded===id
   return `<section class="ce-section"><button type="button" data-action="section-${id}" aria-expanded="${open}" aria-controls="ce-options-${id}">
      <b>${esc(title)}</b><span class="ce-trunc">${esc(value)}</span><i aria-hidden="true"></i></button>
      <div class="ce-options" id="ce-options-${id}" ${open?'':'hidden'}>${body}</div></section>`
 }
 function localFilter(state){
   const p=state.prefs,s=state.localFilter||{}
   const toggle=`<label class="ce-preset"><span><strong>High Endgame Local</strong>
     <small>T15+ · Tier 5 gear · 1c stacks · All splinters</small></span>
     <input type="checkbox" role="switch" data-setting="highEndgame" aria-label="Install and update Compass High Endgame Local" ${p.highEndgame?'checked':''}></label>`
   if(!p.highEndgame)return '<div class="ce-filter">'+toggle+'</div>'
   const errors={
     conflict:'File already exists or was edited. Move your copy to a different name to resume.',
     noGame:'Open PoE 2 once to create its settings folder.',
     error:'Could not write the filter. Check access to the PoE 2 folder in Documents.',
     partial:'Incomplete prices. Keeping the last rules.',
     stale:'Waiting for fresh EE2 prices. Keeping the last rules.',
     mismatch:'Match your EE2 league to the saved PoE 2 league to resume updates.'
   }
   const blocked=['conflict','noGame','error'].includes(s.phase)
   const ready=s.phase==='ready'
   const summary=ready?s.count+' priced · '+s.pricedFor+' · '+new Date(s.checked).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):
     errors[s.phase]||(s.phase?'Installed · Waiting for EE2 prices.':'Preparing local filter…')
   return '<div class="ce-filter">'+toggle+notice(summary,ready?'sea':errors[s.phase]?'warn':'muted')+
     (blocked||!s.phase?'':(s.selected?'':notice('Select Compass High Endgame Local in Options → Game → Item Filter.','sea'))+
       notice('Prices update in EE2. Rules apply on the next filter load.')+
       box('filterReminders','Remind me when the rules change',p.filterReminders))+'</div>'
 }
 function setup(state) {
   const {prefs:p,profile:b,goal,sources,source,release:r}=state
   const plans=sources.filter(s=>!s.character||s.id===p.build)
   const missing=p.build&&p.build!=='off'&&!plans.some(s=>s.id===p.build)
   const active=p.build!=='off'&&state.pobAvailable!==false
   const intro=!p.setupDone
   const build=field('build',[['off','No build'],['','Auto · match class, then latest save'],
     ...(missing?[[p.build,'Saved plan unavailable']]:[]),...plans.map(s=>[s.id,s.title+' · '+s.modified])],p.build)
   const farm=field('farm',[['','Follow saved Compass Atlas'],['none','No farming goal'],...F.goals.map(g=>[g.id,g.pool+' / '+g.goal])],p.farm)
   const planStatus=state.pobAvailable===false?notice('PoB 2 was not found. You can play without a plan.'):
     !plans.length?notice('Save a build in PoB 2 and reload to add it.'):
     !active?'':b?notice(source.title+' · L'+b.level+' '+(b.ascend||'')+' · '+b.skill,'sea')+
       (b.metrics.spirit<0?notice('Saved build needs '+(-b.metrics.spirit)+' more Spirit.','warn'):''):
     notice(state.error||'Loading the saved build…')
   const plan='<div class="ce-label">PoB build</div>'+build+planStatus+
     (active?'<div class="ce-label">Compare character</div>'+
       field('player',[['','Auto · matching import'],['off','Off'],...sources.map(s=>[s.id,s.title+' · '+s.modified]),
         ...(p.player&&p.player!=='off'&&!sources.some(s=>s.id===p.player)?[[p.player,'Save unavailable']]:[])],p.player||'')+
       notice('Use a separate PoB import to check gear and gems.'):'')+
     '<div class="ce-label">Atlas goal</div>'+farm+
     (goal.rows.length?notice(goal.pool+' · '+goal.goal,'sea')+notice(goal.why):'')+
     '<div class="ce-row">'+btn('refresh','Reload PoB & Atlas')+(intro?btn('start-compass','Get started','key'):'')+'</div>'
   const guides=(active?box('guideHud','Show build guide',p.guideHud):'')+
     box('routeGuide','Show campaign route',p.routeGuide)+
     box('campaignGuide','Show permanent rewards',p.campaignGuide)+
     (active?box('passiveGuide','Highlight the next passive on P or F7',p.passiveGuide)+
      (p.passiveGuide?box('passivePlus','Check on passive + click',p.passivePlus)+
        box('passiveWheel','Realign after zooming',p.passiveWheel)+
        box('passiveDrag','Realign after dragging',p.passiveDrag)+
        notice('Each enabled gesture can read one local game frame.'):''):'')+
     notice('Campaign tracking uses the English game log.')
   const prices=(active?box('auto','Compare gear with my plan',p.auto):'')+
     box('details','Open details on price checks',p.details)+
     box('marketAuto','Find comparable items',p.marketAuto)+
     box('smart','Select key gear and tablet stats',p.smart)+
     box('broaden','Broaden smart searches below 3 listings',p.broaden)+
     (state.canTune?'<div class="ce-label">EE2 preferences</div>'+
       notice('Show affix tiers, restore copied text, start with fewer filters and replace three Map Check defaults.')+
       btn('tune',p.nativeBackup?'Restore previous EE2 settings':'Apply suggested settings'):'')
   const updates=box('autoUpdates','Install signed updates on EE2 exit',p.autoUpdates!==false)+
     (p.autoUpdates!==false?box('liveUpdates','Live notices via ntfy.sh',p.liveUpdates!==false)+
       (p.liveUpdates===false?notice('GitHub checks every 2 minutes.'):
        notice((r?.live==='connected'?'Connected · GitHub fallback every 10 minutes.':
           r?.live==='offline'?'Reconnecting · GitHub checks every 2 minutes.':'Connecting to live notices…')+
           ' The relay sees your IP address. No build or account details are sent.')):'')+
     notice(r?.message||'Checks GitHub at startup.',r?.readyVersion?'sea':'muted')+
     '<div class="ce-row">'+btn('check-update','Check now')+'</div>'
   const guideCount=[active&&p.guideHud,p.routeGuide,p.campaignGuide,active&&p.passiveGuide].filter(Boolean).length
   const mode=[p.smart&&'Smart',p.marketAuto&&'Market',active&&p.auto&&'PoB'].filter(Boolean).join(' · ')
   return (intro?header('Welcome to Compass','<span class="muted">Optional setup</span>')+plan:
     section(state,'plan','Build & Atlas',active?source?.title||'Auto':goal.rows.length?goal.pool:'No build',plan))+
     '<div class="ce-label">Loot filter</div>'+localFilter(state)+
     '<div class="ce-label">Preferences</div>'+
     section(state,'guides','On-screen guides',guideCount?guideCount+' on':'Off',guides)+
     section(state,'prices','Price checks',mode||'Standard',prices)+
     section(state,'updates','Updates',r?.readyVersion?'v'+r.readyVersion+' ready':p.autoUpdates===false?'Manual':r?.version?'v'+r.version:'Automatic',updates)+
     (r?.readyVersion&&state.expanded!=='updates'?notice(r.message,'sea'):'')+
     '<div class="ce-keys"><span><kbd>F6</kbd> Toggle Compass</span>'+
       (state.filterKey?'<span><kbd>'+esc(state.filterKey)+'</kbd> · Reload filter</span>':p.highEndgame?'<span>/reloaditemfilter</span>':'')+'</div>'
 }
 function breach(state){
   const {key,text,name,original,enabled}=A.breachMaps
   const opts=globalThis.CompassPreferences.searchOptions(F,A)
   if(state.breachDraft!==null)return `<div class="ce-breach-editor">
     <div class="ce-line"><label for="ce-breach-text">Favorite search</label><span id="ce-breach-count"></span></div>
     <select id="ce-search-preset" aria-label="Search preset">
       <option value="">Custom search</option>
       ${opts.map(o=>`<option value="${esc(o.id)}" ${state.breachPreset===o.id?'selected':''}>${esc(o.name)}</option>`).join('')}
     </select>
     <textarea id="ce-breach-text" rows="7" spellcheck="false" autocomplete="off" autocapitalize="off"
       aria-describedby="ce-breach-count ce-breach-error" placeholder="Pick a preset above or type a stash search">${esc(state.breachDraft)}</textarea>
     <div id="ce-breach-error" class="ce-note warn" role="status"></div>
     <label class="ce-toggle"><input type="checkbox" id="ce-search-key" ${state.searchHotkey?'checked':''}>Use F3 when available</label>
     <div class="ce-row">${btn('breach-reset','Restore default')}${btn('breach-cancel','Cancel')}${btn('breach-save','Save','key','Save search (Ctrl + Enter)')}</div>
   </div>`
   if(!text)return `<div class="ce-breach-slot">${btn('breach-edit','+  Set favorite search','ce-breach','Choose a preset or type your own search')}</div>`
   const tip=original?'Identified T15+ Waystones in the open tab. Excludes damage downtime, stacking slow, reduced maximum resistances and Temporal Chains. Check tablet slots before running.\n\n'+text:text
   return `<div class="ce-breach-slot">
     <button type="button" data-action="breach-maps" class="ce-breach" title="${esc(tip)}">
       <span><b>${esc(name)}</b>${key?`<kbd>${esc(key)}</kbd>`:''}</span>
       ${original?`<small>25%+ effectiveness and a pack or rarity bonus</small>`:
         `<small class="ce-search-preview">${esc(text)}</small>`}
     </button>
     ${btn('breach-edit','Edit search','','Edit your favorite stash search')}
   </div>`+(enabled&&!key?notice('EE2 already uses F3. Click the favorite to run it.','warn'):'')
 }
 function stash(state) {
   const order=state.goal.rows.map(r=>r.base)
   const searches=F.searches.map(([n,q],id)=>({id,n,q,match:id>=3&&id<12&&order.some(base=>q.startsWith('"'+base.toLowerCase()+' tablet"'))}))
   if(state.breachDraft!==null)return breach(state)
   const group=state.stashGroup??(order.length?1:0)
   const groups=[['Waystones',0,3],['Tablets',3,12],['Dump tab',12,18]]
   return header('Stash highlights','<span class="muted">Open tab only</span>')+breach(state)+
     '<div class="ce-segments">'+groups.map(([title],k)=>btn('group-'+k,title,group===k?'active':'')).join('')+'</div>'+
     (group===1&&order.length?notice('Highlighted for '+state.goal.pool,'sea'):'')+
     groups.map(([,i,j],k)=>`<div class="ce-grid" ${group===k?'':'hidden'}>${searches.slice(i,j).sort((a,b)=>Number(b.match)-Number(a.match)).map(s=>btn('stash-'+s.id,s.n,s.match?'accent':'',s.q)).join('')}</div>`).join('')
 }
 function ledger(state){
   const session=state.prefs.session, totals=A.summary(session)
   const running=!!session.since
   const seconds=Math.floor(totals.elapsed/1000)
   const history=entries=>entries.map(r=>`<div class="ce-line"><span class="ce-trunc">${esc(r.label)}</span><span class="${r.kind==='loot'?'good':'warn'}">${r.kind==='loot'?'+':'−'}${fmt(r.amount)} ${esc(r.currency)}</span></div>`).join('')
   const clock=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
   return header('Farm session',`<span class="sea">${clock}</span>`)+
    `<div class="ce-row">${btn('timer',running?'Pause':seconds?'Resume':'Start timer','key')}${btn('reset',state.confirm?'Confirm reset':'New session',state.confirm?'warn':'')}</div>`+
    (totals.rows.length?`<table><thead><tr><td>Value</td><td>Loot</td><td>Cost</td><td>Net</td><td>/ hour</td></tr></thead><tbody>${totals.rows.map(r=>`<tr><td>${esc(r.currency)}</td><td>${fmt(r.loot)}</td><td>${fmt(r.cost)}</td><td class="${tint(r.net)}">${sign(r.net)}</td><td>${r.rate==null?'—':fmt(r.rate)}</td></tr>`).join('')}</tbody></table>`:
      notice('Log costs here or add loot from a price check.'))+
    (totals.rows.length?notice('Estimated net per currency.'+(seconds<60?' Hourly rates start at 1 minute.':'')):'')+
    `<div class="ce-label">New entry</div><div class="ce-row"><input data-field="label" maxlength="64" placeholder="Map or item name" value="${esc(state.draft.label)}"></div>`+
    `<div class="ce-row"><input data-field="amount" inputmode="decimal" placeholder="Total value" value="${esc(state.draft.amount)}"><input data-field="currency" maxlength="24" placeholder="Currency" value="${esc(state.draft.currency)}"></div>`+
    `<div class="ce-row">${btn('cost','+ Investment')}${btn('loot','+ Loot','key')}</div>`+
    (session.entries.length?header('Recent entries · '+session.entries.length,btn('undo','Undo last')):'')+
    history(session.entries.slice(-3).reverse())+
    (session.entries.length>3?section(state,'history','Earlier entries',session.entries.length-3,
      state.expanded==='history'?history(session.entries.slice(0,-3).reverse()):''):'')
 }
 function detail(state){
   const c=state.current
   if(!c)return ''
   const {info,ranked}=c
   if(info.unknown)return notice('Identify this item to inspect its rolls.')
   if(info.kind==='tablet'){
      if(!state.goal.rows.length)return notice('Choose a farming goal in Setup for tablet scores. EE2 prices work with any tablet.')
      const t=A.tabletScore(info,state.goal)
      return header(state.goal.goal,`<span class="sea">${t.score}/100</span>`)+
        notice(t.title,'sea')+(t.hits.length?notice('Matched targets · '+t.hits.join(' / '),'good'):'')+
        (t.miss.length?notice('Missing · '+t.miss.join(' / ')):'')+notice('Labels show target rolls. Score weighs the matched modifiers and their rolled values.')
   }
   if(info.kind==='map'){
     const flags=A.mapCheck(info.raw,state.profile)
     return notice(state.profile?state.source.title+' · '+state.profile.skill:'Generic checks · '+(state.error||'loading PoB…'),'sea')+
       (flags.length?flags.map(r=>notice(r.label+' · '+r.why,r.danger?'bad':'warn')).join(''):notice('No configured warning matched. Check other modifiers and combinations.'))
   }
   if(info.kind!=='gear')return notice('Use EE2 listings or enter a total value to log this item.')
   const comp=c.report?.comparison
   let result=guide.rolls(fit(state))+(ranked.length?notice('Pricing stats · '+ranked.slice(0,4).map(x=>x.key).join(' / ')):'')
   if(!comp)return result+notice(c.problem|| (c.loading?'Calculating with PoB…':state.prefs.build==='off'?'Choose a PoB plan in Setup for gear comparisons.':'Compare with your saved PoB build.'))
   const before=comp.before
   result+=notice(c.report.source.title+' · '+c.report.profile.skill+' · '+fmt(before.dps)+' '+(c.report.profile.damageLabel||'DPS'),'sea')
   if(before.spirit<0)result+=notice('Existing Spirit deficit · '+fmt(-before.spirit),'warn')
   if(!comp.rows?.length)return result+notice(comp.note||'No compatible active slot. Check weapon type and selected skill.')
   for(const row of comp.rows){
     result+=header(row.slot,`<span class="muted ce-trunc">${esc(row.old)}</span>`)
     result+='<div class="ce-row">'+[['dps','DPS'],['ehp','EHP'],['phys','Phys hit']].map(([key,title])=>{
       const diff=row.after[key]-before[key]
       return `<span class="${tint(diff)}">${title} ${before[key]?sign(diff/before[key]*100)+'%':sign(diff)}</span>`
     }).join('')+'</div>'
     const diffs=[['life','Life'],['es','ES'],['fire','Fire'],['cold','Cold'],['lightning','Lightning'],['chaos','Chaos'],['mana','Mana'],['spirit','Spirit'],['move','Move']].map(([k,t])=>Math.abs(row.after[k]-before[k])>.01?t+' '+sign(row.after[k]-before[k]):'').filter(Boolean)
     if(diffs.length)result+=notice(diffs.join(' · '))
     if(row.warnings?.length)result+=notice(row.warnings.join(' · '),'warn')
   }
   return result+notice('Active skill and current PoB configuration. Verify skill and resource requirements before equipping.')
 }
 function quote(state) {
   const c=state.current
   const q=c.quote
   return notice(q?.amount?'Check the estimated total before adding.':'Enter the total value for this drop or stack.','sea')+
    `<div class="ce-row"><input data-field="amount" inputmode="decimal" placeholder="Total value" value="${esc(state.draft.amount)}"><input data-field="currency" maxlength="24" placeholder="Currency" value="${esc(state.draft.currency)}"></div>`+
    `<div class="ce-row">${btn('loot','Add loot','key')}${btn('cost','Add cost')}${btn('cancel','Cancel')}</div>`
 }
function marketView(c){
   const quote=c.quote
   const money=n=>esc(Number(n).toLocaleString('en-US',{maximumSignificantDigits:6}))
   if(!quote?.amount){
     if(quote?.n)return notice(`${quote.n} ${quote.currency} ${quote.n===1?'listing':'listings'} · ${money(quote.low)}${quote.high!==quote.low?'–'+money(quote.high):''} each. Need 3 sellers to suggest a price.`,'warn')
     return notice(c.marketNote||'Search EE2 listings for a suggested sale price.')
   }
   const q=quote, unit=esc(q.currency)
   const basis=q.quantity>1?`${money(q.unit)} each × ${q.quantity}`:q.bulk?'Per item':''
   const quick=q.quick<q.amount&&!q.uncertain&&(!q.bulk||q.quick>=1)?`<span class="muted">Quick sale ${money(q.quick)} ${unit}</span>`:''
   return `<div class="ce-market" data-quote="${q.amount}"><div class="ce-line"><b>${q.uncertain?'Median ask':'List for'} <strong>${money(q.amount)} ${unit}</strong></b>${quick}</div>`+
    `<div class="ce-meta">${basis?basis+' · ':''}${q.n} sellers · ${q.alternate?'Other EE2 currency':'EE2 asks'}${q.reason?' · <span class="warn">'+esc(q.reason)+'</span>':''}</div></div>`
 }
 function price(state){
   const c=state.current
   if(!c)return ''
   const i=c.info
   let title='Unidentified · check base',badge=''
   if(!i.unknown && i.kind==='tablet'&&!state.goal.rows.length){
     title=i.tablet+' Tablet'
   } else if(!i.unknown && i.kind==='tablet'){
     const r=A.tabletScore(i,state.goal)
     title=r.title
     badge=r.score+'/100'
   } else if(!i.unknown && i.kind==='map'){
     const issues=A.mapCheck(i.raw,state.profile)
     title=issues.length?issues[0].label:'No configured warning'
     badge=issues.length?issues.length+' flags':'Review'
   } else if(i.kind==='other')title=c.vm.tradeAPI==='bulk'?'Currency exchange':'Market check'
   let summary=`<div class="ce-line"><span class="ce-logo">COMPASS</span><span class="ce-trunc ${i.kind==='map'&&badge!=='Review'?'warn':''}">${esc(title)}</span><span class="sea">${esc(badge)}</span></div>`
   if(i.kind==='gear'){
     const m=fit(state),comp=c.report?.comparison
     const compatible=m&&comp&&Array.isArray(comp.rows)?{...comp,rows:comp.rows.filter(r=>r.slot===m.target.slot)}:comp
     const v=guide.verdict(m,c.report?.profile||state.profile)||A.verdict(i,c.ranked,compatible,{
       pending:c.loading||(!c.report&&!c.problem&&state.profile&&state.prefs.auto),failed:!!c.problem,veiled:c.item.isVeiled
     })
     if(m&&m.count>=2&&v.label==='SELL?'){v.label='REVIEW';v.reason='Matches '+m.count+' planned rolls for '+m.target.slot}
     const tone=v.label==='KEEP'?'keep':v.label==='SELL?'?'sell':'review'
     summary=`<div class="ce-decision" role="status"><span class="ce-logo">COMPASS</span><span class="ce-verdict ce-${tone}">${v.label}</span><span class="ce-reason">${esc(v.reason)}</span></div>`
   }
   const tools=[btn('details',c.open?'Less':'Details')]
   if(i.kind==='gear'&&!i.unknown&&state.prefs.build!=='off'&&state.pobAvailable!==false)tools.push(btn('compare',c.loading?'Calculating…':'PoB','accent'))
   if(c.smart)tools.push(btn('filters',c.native?'Smart':c.broader?'Reset':'EE2', '', 'Toggle original or smart filters'))
   tools.push(btn('entry',c.logged?'Logged ✓':'+ Log','key'))
   return summary+guide.strip(fit(state),c.report?.profile||state.profile)+marketView(c)+`<div class="ce-row">${tools.join('')}</div>`+
    (c.broader?notice('Few matches · removed one filter for a broader search.','warn'):c.queued?notice('Few matches · waiting for EE2 to allow one wider search.','sea'):'')+
    (c.adding?quote(state):c.open?`<div class="ce-detail">${detail(state)}</div>`:'')+
    (c.problem&&!c.open?notice(c.problem,'warn'):'')
 }
 function menu(state,trade){
   return `<div class="ce-top"><i class="ce-north" aria-hidden="true"></i><span class="ce-logo">COMPASS</span><span class="ce-trunc">${esc(state.tab==='Stash'&&state.goal.rows.length?state.goal.goal:state.release?.version?'v'+state.release.version:'')}</span>${btn('close','×','','Close Compass')}</div>`+
   `<nav>${['Build','Stash','Loot','Profit','Setup'].map(k=>btn(k,k,state.tab===k?'active':'')).join('')}</nav><div class="ce-body">${state.tab==="Build"?guide.panel(state,trade):state.tab==='Loot'?state.loot?.panel()||notice('Loading currency reader…'):state.tab==='Profit'?ledger(state):state.tab==='Setup'?setup(state):stash(state)}</div>`
 }
 return {price,menu,notice,field,esc,btn,guide,section}
}
(function integrate(){
'use strict'
const A=globalThis.CompassAdvisor,F=globalThis.CompassFarms,P=globalThis.CompassPreferences,bridge=globalThis.compassLocal
if(!A||!F||!bridge)return
const view=views(A,F)
const fresh=()=>({elapsed:0,since:0,entries:[]})
const state={prefs:{...P.load(),session:fresh()},
  goal:P.neutral,sources:[],profile:null,source:null,atlas:'',tab:'Build',open:false,current:null,
  preview:null,stageLoading:null,levelTab:'Upcoming',areaLevel:null,
  draft:{label:'',amount:'',currency:'exalted'},breachDraft:null,error:'',msg:'',confirm:false}
let host,config,save,push,limits,menu,price,noticeTimer,seq=0,ready=false,saveQueue=Promise.resolve(),control
function safe(fn){try{return fn()}catch(ex){console.warn('Compass',ex.message)}}
let guideHud,visible=true,game=true,focused=false,watchKey='',watching=false,rendered='',confirmed=false
let campaignHud
let filterNotice,filterKind,filterTimer,filterSince,filterLeft=0
let updateNotice,updateTimer,announcedVersion=''
function drawUpdateNotice(){
 const v=state.release?.readyVersion
 const root=document.getElementById('overlay-window')
 const canShow=v&&state.prefs.autoUpdates!==false&&root&&visible&&game&&!focused&&!state.open&&
   !state.passiveShown&&!state.compassHidden&&!filterLeft&&!document.querySelector('#price-window')?.getClientRects().length
 if(!canShow||updateNotice?.dataset.version!==v){
   updateNotice?.remove()
   updateNotice=null
   clearTimeout(updateTimer)
 }
 if(!canShow||v===announcedVersion)return
 announcedVersion=v
 updateNotice=document.createElement('aside')
 updateNotice.id='ce-update-notice'
 updateNotice.dataset.version=v
 updateNotice.setAttribute('role','status')
 updateNotice.textContent='Compass v'+v+' ready · Installs when EE2 closes'
 root.appendChild(updateNotice)
 updateTimer=setTimeout(()=>{updateNotice?.remove();updateNotice=null},8500)
}
function filterKey(){
 return config()?.commands?.find(c=>c.text==='/reloaditemfilter'&&c.send&&c.hotkey)?.hotkey||''
}
function filterEvent(kind){
 if(!['updated','sent','clear'].includes(kind))return
 clearTimeout(filterTimer)
 filterTimer=null
 filterNotice?.remove()
 filterNotice=null
 filterKind=kind
 state.filterPending=kind==='updated'
 filterLeft=state.filterPending?12000:kind==='sent'?1900:0
 drawFilterNotice()
 drawUpdateNotice()
 if(state.open&&state.tab==='Loot')paint()
}
function drawFilterNotice(){
 if(!filterLeft)return
 const root=document.getElementById('overlay-window')
 const canShow=root&&visible&&game&&!focused&&!state.open&&!state.passiveShown&&!state.compassHidden&&
   !document.querySelector('#price-window')?.getClientRects().length
 if(!canShow){
   if(filterTimer){
     clearTimeout(filterTimer)
     filterTimer=null
     filterLeft=filterKind==='sent'?0:Math.max(0,filterLeft-(performance.now()-filterSince))
   }
   filterNotice?.remove()
   filterNotice=null
   return
 }
 const key=state.filterKey=filterKey()
 if(!filterNotice?.isConnected||filterNotice.dataset.key!==key){
   filterNotice?.remove()
   filterNotice=document.createElement('aside')
   filterNotice.id='ce-filter-notice'
   filterNotice.setAttribute('role','status')
   filterNotice.dataset.key=key
   filterNotice.textContent=filterKind==='sent'?'Reload command sent':'Loot filter updated'
   if(state.filterPending){
     const shortcut=document.createElement('kbd')
     shortcut.textContent=key||'/reloaditemfilter'
     filterNotice.append(shortcut,key?'Reload':'')
   }
   root.appendChild(filterNotice)
 }
 if(!filterTimer){
   filterSince=performance.now()
   filterTimer=setTimeout(()=>{
     filterLeft=0
     filterTimer=null
     filterNotice?.remove()
     filterNotice=null
     drawUpdateNotice()
   },filterLeft)
 }
}
function drawGuide(){
 drawFilterNotice()
 drawUpdateNotice()
 drawBuildGuide()
 const show=visible&&game&&!focused&&!state.open&&!state.passiveShown&&state.prefs.campaignGuide!==false&&
   !document.querySelector('#price-window')?.getClientRects().length
 const html=show&&globalThis.CompassCampaign?.render(state.area,view.esc,state.profile?.guide,state.profile?.player,state.prefs)
 if(!html){if(campaignHud)campaignHud.hidden=true;return}
 const root=document.getElementById('overlay-window')
 if(!root)return
 if(!campaignHud?.isConnected){
   campaignHud=document.createElement('aside')
   campaignHud.id='ce-campaign'
   campaignHud.setAttribute('aria-live','polite')
   root.appendChild(campaignHud)
 }
 if(campaignHud.dataset.view!==html){campaignHud.innerHTML=html;campaignHud.dataset.view=html}
 const anchor=guideHud?.getClientRects().length?guideHud:document.getElementById('ce-loot-hud')
 campaignHud.hidden=false
 const bottom=anchor?.getClientRects().length?anchor.getBoundingClientRect().bottom:0
 campaignHud.style.top=bottom?Math.ceil(bottom+8)+'px':'18vh'
}
function drawBuildGuide(){
 const shouldShow=visible&&game&&!focused&&!state.open&&!state.passiveShown&&
   !document.querySelector('#price-window')?.getClientRects().length
 const build=shouldShow&&state.prefs.guideHud&&state.profile?.guide?view.guide.hud(state):''
 const route=shouldShow?globalThis.CompassRoute?.hud(state,view.esc)||'':''
 const html=build+route
 if(!html){if(guideHud)guideHud.hidden=true;return}
 const overlay=document.getElementById('overlay-window')
 if(!overlay)return
 if(!guideHud?.isConnected){
   guideHud=document.createElement('aside')
   guideHud.id='ce-build-hud'
   overlay.appendChild(guideHud)
 }
 if(guideHud.dataset.view!==html){guideHud.innerHTML=html;guideHud.dataset.view=html}
 guideHud.hidden=!html
 const loot=document.getElementById('ce-loot-hud')
 const y=loot?.getClientRects().length?loot.getBoundingClientRect().bottom+9:0
 guideHud.style.top=y?'min('+Math.ceil(y)+'px, 56vh)':'18vh'
 if(build&&!confirmed&&guideHud.getClientRects().length&&guideHud.textContent){
    confirmed=true
    bridge.guideShown?.().catch(()=>{})
 }
}
let planKey=''
async function listSources(){
 const result=await bridge.list(state.prefs.player||'',state.prefs.build)
 state.pobAvailable=result.pobAvailable
 const area=Number.isInteger(result.areaLevel)?result.areaLevel:null
 if(state.autoState!==result.autoState||state.areaLevel!==area){
   state.areaLevel=area
   state.autoState=result.autoState
   if(state.open&&state.tab==='Build')paint()
   else drawGuide()
 }
 return result
}
function signatureOf(list,planOnly=false){
 const k=state.prefs.build||list.auto
 const b=list.builds?.find(t=>t.id===k)
 return JSON.stringify([k,b?.revision||b?.modified,list.logged?.character,list.logged?.level,list.atlas,list.workerEpoch,list.pobAvailable,list.builds?.map(s=>s.id),planOnly?null:[list.player,list.rewardRevision,list.pathRevision]])
}
async function follow(){
 if(!ready||watching||!visible||(!game&&!focused))return
 watching=true
 try{
    const epoch=seq
    const list=await listSources()
    if(epoch!==seq||watchKey===signatureOf(list))return
    // A refreshed character must not tear down the active passive marker,
    // drop an in-progress price check or reset the selected build panel.
    const source=list.builds?.find(b=>b.id===(state.prefs.build||list.auto))
    const sameTree=state.passiveShown&&list.player?.verified&&source?.revision&&
      source.id===state.source?.id&&source.revision===state.source?.revision
    if(state.profile&&(sameTree||planKey===signatureOf(list,true))){
      const updated=await bridge.profile(state.prefs.build,state.prefs.player||'')
      if(epoch!==seq)return
      if(updated.profile&&(sameTree||updated.profile.guide?.index===state.profile.guide?.index)&&updated.source?.id===state.source?.id){
        if(updated.profile.guide?.index!==state.profile.guide?.index)closePreview()
        state.profile=updated.profile
        state.sources=list.builds||[]
        watchKey=signatureOf(list)
        planKey=signatureOf(list,true)
        if(state.open&&state.tab==='Build')paint()
        else drawGuide()
        return
      }
    }
    await refresh(list)
 }catch{}finally{watching=false}
}
// Only the Build panel reads preview. Keep the HUD, price checks, passive
// marker and campaign rewards bound to the automatically selected profile.
let previewToken=0
function closePreview(){
 previewToken++
 state.preview=null
 state.stageLoading=null
}
async function browseStage(step){
 const g=state.profile?.guide,src=state.source
 if(!g?.synced||!src)return
 const index=step===0?g.index:(state.preview?.guide.index??g.index)+step
 if(index===g.index){closePreview();paint();return}
 if(!g.stages[index]||state.stageLoading!=null)return
 const token=++previewToken
 state.stageLoading=index
 state.msg=''
 paint()
 try{
   const reply=await bridge.preview(src.id,src.revision,index)
   if(token!==previewToken||!state.open||state.source?.id!==src.id||
      state.source.revision!==src.revision||state.profile?.guide?.index!==g.index)return
   if(reply?.profile?.guide?.index===index)state.preview=reply.profile
   else show(reply?.error||'Unable to preview this stage.')
 }catch{if(token===previewToken)show('Unable to preview this stage.')}
 finally{if(token===previewToken){state.stageLoading=null;paint()}}
}
function checkBreachDraft(field){
 state.breachDraft=field.value
 const error=A.breachError(field.value)
 const count=menu.querySelector('#ce-breach-count')
 count.textContent=field.value.length+' / '+A.breachMaps.limit
 count.classList.toggle('warn',!!error)
 field.setAttribute('aria-invalid',String(!!error))
 menu.querySelector('#ce-breach-error').textContent=error
 menu.querySelector('[data-action="breach-save"]').disabled=!!error
}
function editBreach(text){
 state.breachDraft=text
 paint()
 const field=menu.querySelector('#ce-breach-text')
 field.value=text
 checkBreachDraft(field)
 field.focus()
 field.select()
}
function resetFavorite(){
 const opt=P.searchOptions(F,A).find(o=>o.id===state.breachPreset)
 editBreach(opt?.text||'')
}
function applyBreach(){
 Object.assign(A.breachMaps,P.search(state.prefs,F,A))
 // Refresh the native hotkey list, without dispatching a search or changing EE2 widgets.
 push?.()
}
function paint(){
 drawGuide()
 state.loot?.draw()
 if(!state.open||state.tab!=='Stash')state.breachDraft=null
 if(menu&&menu.isConnected){
   menu.hidden=!state.open
   // Preserve the selection, caret and undo history during background updates.
   if(state.open&&!(state.breachDraft!==null&&menu.querySelector('#ce-breach-text'))){
    const page=state.tab+'-'+state.guideTab+'-'+(state.preview?.guide.index??state.profile?.guide?.index??0)+'-'+(state.bonusAct||0)+
      (state.guideTab==='Route'?'-'+(state.routeAct||0)+'-'+state.area:'')+
      (state.guideTab==='Levels'?'-'+state.levelTab+'-'+state.profile?.guide?.observed?.level:'')
    const at=page===rendered?menu.querySelector('.ce-body')?.scrollTop||0:0
    rendered=page
    let trade
    if(state.tab==='Build'&&state.guideTab==='Gear'){
      const cfg=config()
      if(cfg?.realm==='pc-ggg'&&typeof cfg.leagueId==='string'){
        trade={league:cfg.leagueId.trim(),listing:config('price-check')?.listingType}
      }
    }
    state.filterKey=filterKey()
    menu.innerHTML=view.menu(state,trade)+view.notice(state.msg,'warn')
    menu.querySelector('.ce-body').scrollTop=at
    if(state.breachDraft!==null)checkBreachDraft(menu.querySelector('#ce-breach-text'))
   }
 }
 if(price&&price.isConnected){
   const at=price.querySelector('.ce-detail')?.scrollTop||0
   price.innerHTML=view.price(state)+(state.msg?view.notice(state.msg,'warn'):'')
   const el=price.querySelector('.ce-detail')
   if(el)el.scrollTop=at
   price.hidden=!state.current
 }
}
function show(msg){
 state.msg=msg
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>{state.msg='';paint()},3700)
 paint()
}
function persist(){
 const snapshot=JSON.parse(JSON.stringify(state.prefs))
 saveQueue=saveQueue.then(()=>bridge.save(snapshot)).catch(()=>show('Unable to save Compass settings.'))
}
function selectGoal(){
 state.goal=P.goal(state.prefs,state.atlas,F.goals)
}
async function refresh(snapshot){
 const id=++seq
 closePreview()
 state.passive?.clear()
 state.lastPassive=null
 state.error='';state.profile=null;state.source=null
 try{
   const c=state.current
   if(c){c.report=null;c.problem='';c.loading=false}
   const result=snapshot||await listSources()
   if(id!==seq)return
   watchKey=signatureOf(result)
   planKey=signatureOf(result,true)
   state.sources=result.builds||[]
   state.atlas=result.atlas||''
   selectGoal()
   paint()
   const p=await bridge.profile(state.prefs.build,state.prefs.player||'')
   if(id!==seq)return
   state.profile=p.profile;state.source=p.source;state.error=p.error||''
   if(p.error)watchKey=''
   if(c&&c===state.current&&state.prefs.auto&&p.profile)void compare(c)
 }catch{if(id===seq)state.error='Could not load the PoB build.'}
 if(id===seq)paint()
}
async function compare(c){
 if(c.loading||c.info.kind!=='gear'||c.info.unknown||state.prefs.build==='off'||state.pobAvailable===false)return
 c.loading=true;c.problem='';paint()
 const selected=state.prefs.build,epoch=seq
 try{
   const response=await bridge.compare(selected,c.info.raw,state.prefs.player||'')
   if(epoch!==seq||c!==state.current || state.prefs.build!==selected)return
   if(response.error)c.problem=response.error
   else{
     c.report=response
     if(response.source?.id!==state.source?.id||response.source?.revision!==state.source?.revision||
        response.profile?.guide?.index!==state.profile?.guide?.index)closePreview()
     state.profile=response.profile;state.source=response.source
   }
 }catch{if(epoch===seq)c.problem='Comparison unavailable. Reload PoB in Compass setup.'}
 finally{if(epoch===seq){c.loading=false;if(c===state.current)paint()}}
}
function signature(vm){
 return JSON.stringify([vm.itemStats.map(x=>[x.statRef,x.disabled,x.roll?.min,x.roll?.max,x.option?.value]),vm.itemFilters])
}
function filters(c,mode){
 const vm=c.vm, stats=vm.itemStats
 if(stats!==c.stats||c!==state.current||vm.item!==c.item)return
 const count=Math.min(c.ranked.length,3)-(mode==='broad'?1:0)
 const keep=c.ranked.slice(0,count).map(x=>x.i)
 c.native=mode==='native';c.broader=mode==='broad'
 stats.forEach((x,i)=>{
   if(!x.hidden&&!x.not&&x.tradeId?.length&&!x.editorAdded)x.disabled=c.native?c.original[i]:!keep.includes(i)
 })
 c.signature=signature(vm)
}
function beginMarket(c){
 const vm=c.vm
 if(!state.prefs.marketAuto||!ready||vm.doSearch||c.info.unknown||c.item.isVeiled)return
 const prefs=config('price-check')
 if(!(vm.advancedCheck?prefs?.lockedInitialSearch:prefs?.smartInitialSearch))return
 const count=vm.itemStats.filter(s=>!s.disabled&&!s.hidden&&!s.not&&s.tradeId?.length).length
 const valid=c.info.kind==='gear'||c.info.kind==='tablet'||c.info.kind==='map'
 if(!valid||!count)return
 const saved=signature(vm)
 const stop=Date.now()+10000
 c.marketNote='Preparing a price check…'
 const run=()=>{
   if(c!==state.current||vm.item!==c.item||vm.doSearch||c.adding||c.native||signature(vm)!==saved||
      !price?.getClientRects().length||!state.prefs.marketAuto||c.userSearched){
     if(c===state.current&&!vm.doSearch){c.marketNote='';paint()}
     return
   }
   if(Date.now()>stop){c.marketNote='EE2 cooldown · use Search when ready.';paint();return}
   if([...limits.SEARCH,...limits.FETCH].some(r=>r.isFullyUtilized||r.queue.value>0)){
     if(c.marketNote!=='Waiting for EE2’s cooldown…'){c.marketNote='Waiting for EE2’s cooldown…';paint()}
     setTimeout(run,400);return
   }
   vm.doSearch=true
 }
 setTimeout(run,350)
}
function updateMarket(vm,c){
 const svc=vm.tradeService
 c.quote=null
 if(!vm.doSearch)c.marketNote=''
 else if(svc?.error)c.marketNote='Price unavailable · check EE2’s search message.'
 else if(!svc)c.marketNote='Checking listings…'
 else {
   const bulk=vm.tradeAPI==='bulk'
   const rows=bulk?svc.selectedResults:svc.groupedResults
   const loaded=bulk?svc.result?.[svc.selectedCurr]?.listed?.value:svc.list
   const stack=Number(c.item.stackSize?.value||c.info.raw.match(/Stack Size:\s*([\d,]+)\s*\//i)?.[1]?.replaceAll(',','')||1)
   let results=loaded&&Array.isArray(rows)?A.market(rows,{bulk:bulk?svc.selectedCurr:'',stack,
      fixed:!!svc.isLikelyPriceFixed,broadened:c.broader}):null
   if(bulk&&svc.result&&!results?.amount){
     // The active currency may be empty. Read only already loaded books so this
     // fallback cannot trigger another exchange request.
     const fallback=['xchgChaos','xchgExalted','xchgStable'].filter(k=>k!==svc.selectedCurr)
       .map(k=>A.market(svc.result[k]?.listed?.value?.listed,{bulk:k,stack}))
       .filter(q=>q.amount).sort((a,b)=>b.n-a.n)[0]
     if(fallback)results={...fallback,alternate:true}
   }
   if(!bulk&&results?.amount&&c.info.kind==='gear'&&c.info.rarity!=='Unique'&&
      vm.itemStats.filter(s=>!s.disabled&&!s.hidden&&!s.not&&s.tradeId?.length).length<2){
     results={...results,uncertain:true,reason:'Too few stat filters'}
   }
   c.quote=results
   c.marketNote=loaded?.total===0?'No matching listings.':!loaded||!rows?.some(Boolean)?'Checking listings…':'No comparable asks in these results.'
 }
 if(!c.adding)paint()
}
function onListings(vm){
 const c=state.current
 if(!c||c.vm!==vm||vm.item!==c.item)return
 if(vm.doSearch)c.userSearched=true
 updateMarket(vm,c)
 if(!vm.doSearch)return
 const svc=vm.tradeService
 if(!svc||svc.error||!svc.list)return
 const total=svc.list.total
 if(c.smart&&!c.native&&!c.broader&&!c.queued&&!c.widened&&state.prefs.broaden&&Number.isInteger(total)&&total<3&&
   c.ranked.length>=2 && vm.itemStats===c.stats&&signature(vm)===c.signature){
   c.queued=true;paint()
   const expires=Date.now()+16000
   const list=svc.list
   const retry=async()=>{
     if(state.current!==c || vm.tradeService!==svc ||vm.item!==c.item||!vm.doSearch||c.native||
         !state.prefs.broaden||!price?.getClientRects().length||svc.error||signature(vm)!==c.signature||
         svc.list!==list||Date.now()>expires||c.adding||!c.queued){
       c.queued=false
       if(c===state.current)paint()
       return
     }
     if([...limits.SEARCH,...limits.FETCH].some(r=>r.isFullyUtilized||r.queue.value>0)){
       setTimeout(retry,300)
       return
     }
     c.queued=false
     const active=vm.itemStats.filter(x=>!x.hidden&&!x.disabled&&!x.not)
     if(active.length<2)return
     c.quote=null;c.widened=true
     filters(c,'broad')
     await vm.$nextTick()
     if(c===state.current&&vm.item===c.item&&signature(vm)===c.signature&&price?.getClientRects().length){
       vm.doSearch=true
       paint()
     }
   }
   setTimeout(retry,700)
 }
}
function mountPrice(){
 const box=document.getElementById('price-window')
 if(!box)return
 if(!price?.isConnected || price.parentNode!==box){
   price=element('section','ce ce-price')
   price.id='compass-price'
   box.insertBefore(price,box.children[1]||null)
 }
}
function checked(vm){
 const item=vm.item
 if(!item || !Array.isArray(vm.itemStats))return
 const info=A.inspect(item),stats=vm.itemStats
 const ranked=A.rank(stats,info,state.goal)
 const c=state.current={info,item,ranked,vm,stats,open:state.prefs.details,original:stats.map(x=>x.disabled),
    smart:ready&&state.prefs.smart&&!info.unknown&&!item.isVeiled&&ranked.length>=2&&
    ((info.kind==='gear'&&info.rarity==='Rare')||(info.kind==='tablet'&&info.rarity!=='Unique'))}
 if(c.smart)filters(c,'smart')
 state.open=false;state.msg=''
 mountPrice()
 if(price){
   price.scrollTop=0
   const previousDetail=price.querySelector('.ce-detail')
   if(previousDetail)previousDetail.scrollTop=0
 }
 paint()
 beginMarket(c)
 if(state.prefs.auto&&ready&&info.kind==='gear'&&!info.unknown)
   setTimeout(()=>{if(c===state.current&&price?.getClientRects().length)compare(c)},140)
 if(info.kind==='tablet'||info.kind==='map'){
    const selected=state.prefs.build
    listSources().then(data=>{
      if(state.current!==c)return
      state.atlas=data.atlas;state.sources=data.builds||[]
      selectGoal();paint()
      const build=state.sources.find(x=>x.id===(selected||data.auto))||(!selected&&state.sources[0])
      if(info.kind==='map'&&(state.source?.id!==build?.id||state.source?.modified!==build?.modified))refresh()
    }).catch(()=>{})
 }
}
function toggleNative(){
 const p=state.prefs
 const cfg=config(),pc=config('price-check'),maps=config('item-check').maps
 if(!pc||!maps||!save||!push)return
 if(!p.nativeBackup){
   p.nativeBackup={clipboard:cfg.restoreClipboard,tier:pc.alwaysShowTier,all:pc.defaultAllSelected,
     rules:JSON.parse(JSON.stringify(maps.selectedStats))}
   cfg.restoreClipboard=true;pc.alwaysShowTier=true;pc.defaultAllSelected=false
   const old=['Monsters reflect #% of Physical Damage','Monsters reflect #% of Elemental Damage','Area contains two Unique Bosses']
   maps.selectedStats=maps.selectedStats.filter(x=>!old.includes(x.matcher))
   for(const matcher of ['Players have #% less Recovery Rate of Life and Energy Shield','Area has patches of Mana Siphoning Ground',
     'Monster Damage Penetrates #% Elemental Resistances','Players and their Minions deal no damage for 3 out of every 10 seconds']){
     if(!maps.selectedStats.some(x=>x.matcher===matcher))maps.selectedStats.push({matcher,decision:'w--'})
   }
 }else{
   const b=p.nativeBackup
   cfg.restoreClipboard=b.clipboard;pc.alwaysShowTier=b.tier;pc.defaultAllSelected=b.all;maps.selectedStats=b.rules
   delete p.nativeBackup
 }
 save();push();persist();show('EE2 preferences updated.')
}
function logEntry(kind){
 const p=state.prefs,session=p.session,d=state.draft
 const amount=Number(d.amount),unit=d.currency.trim().toLowerCase()
 if(!Number.isFinite(amount)||amount<=0||amount>1e10||!/^[a-z][a-z0-9_-]{0,23}$/.test(unit)||['constructor','prototype'].includes(unit))
    return show('Enter a positive value and a currency, e.g. exalted.')
 if(session.entries.length>=1000)return show('Start a new session to log more items.')
 const currency=({ex:'exalted',div:'divine',c:'chaos'})[unit]||unit
 if(!session.since&&!session.elapsed)session.since=Date.now()
 session.entries.push({kind,currency,amount,label:(d.label.trim()|| (kind==='cost'?'Investment':'Loot')).slice(0,64)})
 state.draft={label:'',amount:'',currency}
 if(state.current?.adding){state.current.adding=false;state.current.logged=true}
 persist();show('Recorded '+amount+' '+currency+' · '+kind)
}
function click(id){
 const c=state.current,p=state.prefs,session=p.session
 if(id!=='reset')state.confirm=false
 if(id.startsWith('section-')){
   const key=id.slice(8)
   state.expanded=state.expanded===key?null:key
   paint()
   menu.querySelector('[data-action="'+id+'"]')?.focus({preventScroll:true})
   return
 }
 if(/^group-[0-2]$/.test(id)){state.stashGroup=Number(id.slice(-1));paint();return}
 if(id.startsWith('loot-'))return state.loot?.click(id)
 if(id.startsWith('book-')){
   if(globalThis.CompassCampaign?.togglePoint(state,id.slice(5))){persist();paint()}
   return
 }
 if(id==='stage-next'||id==='stage-prev'||id==='stage-live')return void browseStage(id==='stage-next'?1:id==='stage-prev'?-1:0)
 if(id==='guide-Bonuses'||id==='guide-Route'||id==='guide-Levels'||id==='toggle'||id==='close'||['Stash','Loot','Profit','Setup'].includes(id))closePreview()
 if(/^levels-(Upcoming|Available|Supports)$/.test(id)){
   closePreview()
   state.levelTab=id.slice(7);state.guideTab='Levels'
 }
 else if(id.startsWith('guide-')){state.guideTab=id.slice(6);state.bonusAct=0;state.routeAct=0;if(id==='guide-Levels')state.levelTab='Upcoming'}
 else if(/^route-[1-6]$/.test(id)){state.routeAct=Number(id.slice(-1))}
 else if(/^bonus-[1-6]$/.test(id)){state.bonusAct=Number(id.slice(-1))}
 else if(['Build','Stash','Loot','Profit','Setup'].includes(id)){
   state.expanded=id==='Setup'&&state.tab==='Build'&&!state.profile?.guide?'plan':null
   state.tab=id;state.msg=''
 }
 else if(id==='toggle'||id==='close'){
   state.open=id==='toggle'&&!state.open;state.msg=''
   state.breachDraft=null
   if(state.open){
      state.draft={label:'',amount:'',currency:state.draft.currency}
      listSources().then(r=>{state.atlas=r.atlas;state.sources=r.builds||[];selectGoal();paint()}).catch(()=>{})
   }
 }
 else if(id==='check-update'){
   bridge.checkUpdate?.().then(updateStatus).catch(()=>show('GitHub check unavailable.'))
   return
 }
 else if(id==='start-compass'){
   p.setupDone=true
   state.tab=p.build==='off'||state.pobAvailable===false?'Stash':'Build'
   persist()
 }
 else if(id==='breach-edit'){
   state.breachPreset=A.breachMaps.preset
   state.searchHotkey=p.searchHotkey
   return editBreach(A.breachMaps.text)
 }
 else if(id==='breach-reset')return resetFavorite()
 else if(id==='breach-cancel')state.breachDraft=null
 else if(id==='breach-save'){
   const text=state.breachDraft
   if(A.breachError(text))return
   p.searchPreset=state.breachPreset
   p.searchHotkey=state.searchHotkey
   if(text===P.searchOptions(F,A).find(o=>o.id===p.searchPreset)?.text)delete p.breachSearch
   else p.breachSearch=text
   applyBreach()
   state.breachDraft=null
   persist()
 }
 else if(id==='breach-maps'||id.startsWith('stash-')){
   const text=id==='breach-maps'?A.breachMaps.text:F.searches[Number(id.slice(6))]?.[1]
   if(text)host.sendEvent({name:'CLIENT->MAIN::user-action',payload:{action:'stash-search',text}})
   state.open=false
 }
 else if(id==='refresh')refresh()
 else if(id==='tune')toggleNative()
 else if(id==='timer'){
    if(session.since){session.elapsed+=Math.max(0,Date.now()-session.since);session.since=0}
    else session.since=Date.now()
    persist()
 }else if(id==='reset'){
    if(state.confirm){p.session=fresh();state.confirm=false;persist()}
    else state.confirm=true
 }else if(id==='undo'){session.entries.pop();persist()}
 else if(id==='loot'||id==='cost')return logEntry(id)
 else if(c){
   if(id==='details'){c.open=!c.open;c.adding=false}
   if(id==='compare'){c.open=true;c.adding=false;compare(c)}
   if(id==='filters'){
     if(c.vm.itemStats!==c.stats)return show('Preset changed. Check the item again to reset.')
     filters(c,c.native||c.broader?'smart':'native')
   }
   if(id==='entry'){
     const q=c.quote
     state.draft={label:c.info.name,amount:q?.amount&&!q.uncertain?String(q.amount):'',currency:q?.currency||'exalted'}
     c.adding=true
   }
   if(id==='cancel')c.adding=false
 }
 paint()
}
function element(tag,cls){
 const el=document.createElement(tag)
 el.className=cls
 el.addEventListener('click',evt=>{
   evt.stopPropagation()
   const action=evt.target.closest('[data-action]')?.dataset.action
   if(action)safe(()=>click(action))
 })
 el.addEventListener('input',e=>{
   if(e.target.id==='ce-breach-text')return checkBreachDraft(e.target)
   if(e.target.dataset.field)state.draft[e.target.dataset.field]=e.target.value
   if(e.target.dataset.field==='lootQuery')state.loot?.filterPicker(e.target)
 })
 el.addEventListener('change',e=>{
   if(e.target.id==='ce-search-preset'){
     state.breachPreset=e.target.value
     if(state.breachPreset)resetFavorite()
     return
   }
   if(e.target.id==='ce-search-key'){state.searchHotkey=e.target.checked;return}
   const s=e.target.dataset.setting
   if(!s)return
   state.prefs[s]=e.target.type==='checkbox'?e.target.checked:e.target.value
   if(s==='farm')delete state.prefs.legacyGoal
   persist()
   if(s==='highEndgame'){
     state.localFilter=null
     saveQueue.then(()=>state.loot?.filterChanged())
   }
   if(s==='build'||s==='player'||s==='farm'){selectGoal();refresh()}
   if(s==='lootMode'||s==='lootScope')state.loot?.changed()
   paint()
 })
 return el
}
function controls() {
 const id=config('menu')?.wmId
 const target=document.querySelector('#widget-'+id+' .widget-default-style > div')
 if(!target||!target.isConnected)return false
 if(!control?.isConnected){
   control=element('button','ce-switch')
   control.textContent='Compass'
   control.dataset.action='toggle'
   control.title='Build guide, farming, session profit and PoB settings · F6 to hide or show Compass'
   target.appendChild(control)
   menu=element('section','ce ce-menu')
   menu.hidden=true;menu.id='compass-menu'
   document.querySelector('#overlay-window').appendChild(menu)
   bridge.ready?.().catch(()=>{})
   paint()
 }
 return true
}
function updateStatus(data){
 if(!data||data.message===state.release?.message&&data.version===state.release?.version&&
    data.readyVersion===state.release?.readyVersion&&data.live===state.release?.live)return
 state.release=data
 drawUpdateNotice()
 if(state.open&&state.tab==='Setup')paint()
}
async function init(){
 try{
   bridge.onFilter?.(kind=>safe(()=>filterEvent(kind)))
   bridge.onSidebar?.(hidden=>document.documentElement.classList.toggle('ce-clear-left',hidden))
   bridge.onCompassHidden?.(hidden=>{
     state.compassHidden=hidden
     document.documentElement.classList.toggle('ce-compass-hidden',hidden)
     if(hidden){
       state.open=false
       state.confirm=false
       if(menu)menu.hidden=true
     }
     state.passive?.syncButton()
     safe(drawGuide)
   })
   bridge.onArea?.((area,trail)=>{
     state.area=area
     state.areaTrail=Array.isArray(trail)?trail:[]
     state.bonusAct=0
     state.routeAct=0
     safe(state.open&&state.tab==='Build'&&['Bonuses','Route'].includes(state.guideTab)?paint:drawGuide)
   })
   bridge.onUpdate?.(updateStatus)
   const pref=await bridge.load()
   bridge.updateStatus?.().then(updateStatus).catch(()=>{})
   Object.assign(state.prefs,P.load(pref))
   Object.assign(A.breachMaps,P.search(state.prefs,F,A))
   if(!state.prefs.setupDone)state.tab='Setup'
   else if(state.prefs.build==='off')state.tab='Stash'
   state.passive=globalThis.CompassPassive?.connect({state,bridge,host,view,drawGuide,persist})
   ready=true
   if(globalThis.CompassLoot)state.loot=globalThis.CompassLoot.connect({state,bridge,paint,persist,host,config,view})
   if(state.current)checked(state.current.vm)
   void refresh().then(()=>{
     if(state.prefs.setupDone&&!state.profile?.guide&&!state.open)state.tab='Stash'
   }).catch(()=>{state.error='Could not load the PoB build.'})
 }catch{
   state.error='Unable to read Compass settings.'
 }
}
function connect(app,bus,getConfig,rateLimits,saveConfig,pushConfig){
 limits=rateLimits
 host=bus;config=getConfig;save=saveConfig;push=pushConfig
 state.canTune=!!(save&&push)
 app.mixin({
   mounted(){
     if(this.$options.name==='CheckedItem')safe(()=>{
       checked(this)
       this.$watch(()=>this.item,()=>safe(()=>checked(this)),{flush:'post'})
       this.$watch(()=>{const t=this.tradeService
         return [this.doSearch,t,t?.error,t?.list,t?.groupedResults,t?.selectedCurr,t?.selectedResults,t?.isLikelyPriceFixed]
       },()=>safe(()=>onListings(this)),{flush:'post'})
     })
   },
   beforeUnmount(){
     if(this===state.current?.vm){state.current=null;paint()}
   }
 })
 host.onEvent('MAIN->OVERLAY::focus-change',evt=>{
   game=!!evt.game;focused=!!evt.overlay
   if(game&&!focused)void follow()
   if(!evt.overlay){state.open=false;state.confirm=false;if(menu)menu.hidden=true}
   safe(drawGuide)
 })
 host.onEvent('MAIN->OVERLAY::visibility',evt=>{visible=!!evt.isVisible;if(!visible){state.open=false;if(menu)menu.hidden=true}safe(drawGuide)})
 host.onEvent('MAIN->CLIENT::item-text',()=>{state.open=false;if(menu)menu.hidden=true})
 window.addEventListener('keydown',e=>{
   if(state.open&&state.breachDraft!==null){
     if(e.key==='Escape'||(e.key==='Enter'&&e.ctrlKey&&!e.isComposing)){
       e.stopPropagation();e.preventDefault()
       click(e.key==='Escape'?'breach-cancel':'breach-save')
       return
     }
     if(e.target.id==='ce-breach-text')e.stopPropagation()
   }
   if(e.key==='Escape'&&state.open){state.open=false;paint();e.stopPropagation()}
 },true)
 let attempts=0
 const timer=setInterval(()=>{if(safe(controls)||++attempts>=40)clearInterval(timer)},100)
 setInterval(follow,4500)
 setInterval(()=>{
   safe(drawGuide)
   if(!control?.isConnected)safe(controls)
   if(!state.open)return
   if(!control?.getClientRects().length){state.open=false;paint();return}
   if(state.tab==='Profit'&&state.prefs.session.since&&!menu.contains(document.activeElement))paint()
 },1000)
 return init()
}
globalThis.EE2Compass={connect:(...args)=>safe(()=>connect(...args))}
})()
})()
