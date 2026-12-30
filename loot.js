(function loot(root){
'use strict'
const catalog=root.CompassExchange||{ITEM:[],GEM:[]}
const gemNames=new Set(catalog.GEM)
const exchange=[...new Set([...catalog.ITEM,...catalog.GEM])].sort((a,b)=>a.localeCompare(b,'en'))
const quick=['Exalted Orb','Divine Orb','Chaos Orb','Vaal Orb','Greater Exalted Orb','Perfect Exalted Orb','Regal Orb','Mirror of Kalandra']
const fold=text=>text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'')
function choices(search,names){
 const query=fold(search)
 const all=[...new Set([...quick,...names,...exchange])]
 if(!query)return all
 const terms=search.split(/\s+/).map(fold).filter(Boolean)
 return all.filter(x=>terms.every(term=>fold(x).includes(term))).sort((a,b)=>
   Number(fold(b)===query)-Number(fold(a)===query)||Number(fold(b).startsWith(query))-Number(fold(a).startsWith(query)))
}
const interval=()=>({ms:0,counts:{}})
const newTiming=()=>({map:interval(),total:interval()})
const initial=()=>({zone:'',map:{},total:{},recent:[],timing:newTiming()})
// Older sessions have quantities but no usable start time. Their existing loot
// stays in the estimates, outside both hourly calculations.
function timingFor(t){
 if(!t.timing?.map?.counts||!t.timing?.total?.counts)t.timing=newTiming()
 return t.timing
}
function advance(clock,track,reading,now){
 if(!reading){clock.at=null;return 0}
 const timing=timingFor(track)
 const delta=clock.at!=null&&clock.current===timing.map?now-clock.at:0
 clock.current=timing.map;clock.at=now
 // Never interpolate over a suspended renderer or a stalled reader.
 if(!(delta>0&&delta<=5000))return 0
 timing.map.ms+=delta
 timing.total.ms+=delta
 return delta
}
function elapsed(ms){
 const secs=Math.floor(ms/1000)
 return [Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function hourly(run,rates){
 const {value}=estimate(run.counts,rates)
 return run.ms>=1000&&value!==null?value*3600000/run.ms:null
}
function bump(track,name,delta,timed=true){
 if(typeof name!=='string'||!/^[\p{L}0-9' .’():-]{3,85}$/u.test(name)||Object.hasOwn(Object.prototype,name)||!Number.isInteger(delta))return
 const amount=Math.max(-(track.map[name]||0),delta)
 track.map[name]=(track.map[name]||0)+amount
 track.total[name]=(track.total[name]||0)+amount
 const timing=timingFor(track),m=timing.map.counts,s=timing.total.counts
 // A correction can remove an untimed entry. Never subtract from a prior map.
 const credited=amount<0?Math.max(-(m[name]||0),amount):timed?amount:0
 if(credited){
   m[name]=(m[name]||0)+credited
   s[name]=(s[name]||0)+credited
 }
 if(amount>0)track.recent=[name,...track.recent.filter(k=>k!==name)].slice(0,10)
}
function observe(track,seen,frame,now,resuming=false){
 if(frame.state!=='reading')return false
 let changed=false
 if(frame.zone && frame.zone!==track.zone){
   track.zone=frame.zone;track.map={};track.recent=[];seen.clear();changed=true
   timingFor(track).map=interval()
 }
 const labels=frame.labels||{}
 // Count increases in simultaneous stack sizes. A brief OCR miss, UI pause, or
 // moving label is not a fresh drop. Forget a peak only after a sustained absence.
 for(const [name,old] of seen){
   if(!labels[name]){
     // A tooltip can cover a real stack. Don't let it expire and count again.
     if(frame.ignored?.includes(name)){old.absent=null;continue}
     if(old.absent==null)old.absent=now
     if(now-old.absent>=3500)seen.delete(name)
   }
 }
 for(const [name,count] of Object.entries(labels)){
   if(!Number.isInteger(count)||count<=0||count>9999)continue
   const old=seen.get(name)
   // After an EE2 restart, a pile from the same map can still be on screen.
   // Credit only the amount beyond the previous tally on this first reading.
   const prior=resuming&&frame.zone?Math.min(count,track.map[name]||0):0
   const peak=old && (old.absent==null||now-old.absent<3500)?old.peak:prior
   if(count>peak){bump(track,name,count-peak,frame.inMap!==false);changed=true}
   seen.set(name,{peak:Math.max(count,peak),absent:null})
 }
 return changed
}
const total=counts=>Object.values(counts).reduce((s,v)=>s+v,0)
// EE2's unrounded primaryValue is already in Divines. Its display conversion
// depends on the player's settings and would also round cheap currencies.
let lookup,requestPrices,book
function bindPrices(findPriceByQuery,queuePricesFetch){
 lookup=findPriceByQuery
 requestPrices=queuePricesFetch
 book=null
}
function received(league,primary){
 const cache=new Map(),find=lookup
 book=primary==='divine'&&league&&find?{league,time:Date.now(),price(name){
   if(!cache.has(name)){
     let price
     try{price=find({ns:gemNames.has(name)?'GEM':'ITEM',name})?.primaryValue}catch{}
     cache.set(name,Number.isFinite(price)&&price>0?price:null)
   }
   return cache.get(name)
 }}:null
}
function market(cfg,now=Date.now()){
 if(!book||cfg?.realm!=='pc-ggg'||cfg.leagueId!==book.league||now-book.time>120*60000)return null
 return book
}
const stale=(rates,now=Date.now())=>!!rates&&now-rates.time>50*60000
const unit=(name,rates)=>name==='Divine Orb'?1:rates?.price(name)??null
function estimate(counts,rates){
 let value=0,missing=0
 for(const [name,n] of Object.entries(counts)){
   if(!(n>0))continue
   const price=unit(name,rates)
   if(price===null)missing+=n
   else value+=n*price
 }
 return {value:missing&&!value?null:value,missing}
}
function div(value){
 if(value===null)return '—'
 if(value>0&&value<0.001)return '<0.001'
 return String(Number(value.toFixed(3)))
}
// Reuse a successful EE2 price refresh even when OCR, PoB and the Loot tab
// are off. Only the main process knows the destination and writes the file.
function filterSync({state,bridge,paint,config}){
 let running=false,next=0,seen,previousLeague,epoch=0
 function reset(){
   epoch++;next=0;seen=null;state.localFilter=null
 }
 async function tick(rates,now){
   if(!state.prefs.highEndgame||!bridge.highEndgame||running)return
   const cfg=config(),league=cfg?.leagueId
   if(seen===rates&&league===previousLeague&&now<next)return
   const run=epoch
   running=true
   next=now+60000;seen=rates;previousLeague=league
   const current=()=>run===epoch&&state.prefs.highEndgame&&league===config()?.leagueId
   try{
     let result=await bridge.highEndgame()
     if(!current())return
     if(result.phase==='off'){next=0;return}
     if(result.names&&result.league&&league&&result.league!==league){
       result.phase='mismatch'
     }else if(result.names&&rates&&rates.league===league&&cfg.realm==='pc-ggg'){
       if(oldBook(rates,now))result.phase='stale'
       else if(result.checked===rates.time&&result.pricedFor===league)result.phase='ready'
       else result=await bridge.highEndgame({league,time:rates.time,realm:cfg.realm,
         quotes:result.names.map(name=>unit(name,rates))})
     }
     if(!current())return
     const {names,...info}=result
     if(JSON.stringify(info)===JSON.stringify(state.localFilter))return
     state.localFilter=info
   }catch{
     if(!current())return
     state.localFilter={phase:'error'}
   }finally{running=false}
   if(state.open&&state.tab==='Setup')paint()
 }
 return {tick,reset}
}
function oldBook(rates,now){return now-rates.time>60*60000}
function connect({state,bridge,paint,persist,host,config,view}){
 const seen=new Map(),p=state.prefs
 const {esc,btn,notice,field}=view
 if(!p.track?.map||!p.track.total||!Array.isArray(p.track.recent))p.track=initial()
 timingFor(p.track)
 const clock={at:null}
 let unsavedMs=0,resuming=!!p.track.zone&&total(p.track.map)>0
 function pauseClock(){
   clock.at=null
   if(unsavedMs){unsavedMs=0;persist()}
 }
 let element,status='',hidden=false,confirm=false,visible=false
 let nextInterest=Date.now()+15000,previous,wasStale=false,confirmed=false
 const filter=filterSync({state,bridge,paint,config})
 function updatePrices(){
   const now=Date.now(),rates=market(config(),now),old=stale(rates,now)
   if(!confirmed&&rates?.price('Exalted Orb')){
     confirmed=true
     bridge.marketReady?.().catch(()=>{})
   }
   void filter.tick(rates,now)
   // EE2 owns the fetch and its cooldown. The local filter needs no other feed.
   if(now>=nextInterest&&(p.highEndgame||status==='reading'||(state.open&&state.tab==='Loot'))){
     nextInterest=now+10*60000
     requestPrices?.()
   }
   const changed=previous!==rates||old!==wasStale
   previous=rates;wasStale=old
   return changed
 }
 const states={reading:'Watching ground labels',other:'Paused outside maps',unknown:'Waiting for an area message',inactive:'Waiting for the game window',off:'Counter off',ocr:'Windows English OCR unavailable',unavailable:'Reader unavailable'}
 function hudValue(t){
   const rates=market(config()),session=p.lootScope==='total'
   function row(label,counts,style){
     const {value,missing}=estimate(counts,rates)
     return `<div class="${style}">${label} est.<b>${esc(div(value))} div</b></div>`+
       (missing?`<small class="loot-warn">${missing} unpriced</small>`:'')
   }
   const extra=!session&&total(t.total)>total(t.map)
   const run=t.timing.total
   return row(session?'Session':'Map',session?t.total:t.map,'loot-value')+
     (extra?row('Session',t.total,'loot-session'):'')+
     `<div class="loot-hour"><span>Session<time>${elapsed(run.ms)}</time></span><b>${esc(div(hourly(run,rates)))} div/h</b></div>`+
     (stale(rates)?'<small class="loot-warn">Older prices</small>':'')
 }
 function pricePanel(t,rates){
   function card(name,counts,run){
     const {value,missing}=estimate(counts,rates)
     return `<div><span>${name}</span><b>${esc(div(value))} div</b>`+
       `<div class="loot-pace"><strong>${esc(div(hourly(run,rates)))} div/h</strong><time>${elapsed(run.ms)}</time></div>`+
       (missing?`<small>${missing} unpriced</small>`:'')+`</div>`
   }
   const info=rates?`poe.ninja · ${rates.league} · ${stale(rates)?'Older prices · ':''}${new Date(rates.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}`:
     'Waiting for EE2 prices. Only Divines count for now.'
   const {map,total:session}=t.timing
   const earlier=total(t.total)-total(session.counts)
   return `<div class="loot-totals">${card('Map estimate',t.map,map)}${card('Session estimate',t.total,session)}</div>`+
     notice(info,!rates||stale(rates)?'warn':'muted')+
     (earlier>0?notice(`${earlier} untimed items excluded from hourly rates.`):'')
 }
 function valueCell(name,qty,rates){
   const price=unit(name,rates)
   const tip=price===null?'No market quote':`${Number(price.toPrecision(5))} div each`
   return `<td class="loot-div" title="${esc(tip)}">${price===null||!qty?'—':esc(div(price*qty))}</td>`
 }
 function options(items){
   if(!items.length)return '<option value="">No matching items</option>'
   return items.map(k=>`<option ${state.draft.coin===k?'selected':''}>${esc(k)}</option>`).join('')
 }
 function filterPicker(input){
   const box=input.closest('.loot-picker')
   if(!box)return
   const items=choices(input.value,Object.keys(p.track.total))
   const select=box.querySelector('[data-field="coin"]')
   state.draft.coin=items[0]||''
   select.innerHTML=options(items)
   box.querySelector('button').disabled=!items.length
 }
 function picker(names){
   const search=state.draft.lootQuery||'',items=choices(search,names)
   return `<div class="loot-picker">`+
     `<div class="ce-row"><input type="search" autocomplete="off" spellcheck="false" data-field="lootQuery" aria-label="Find exchange item" value="${esc(search)}" placeholder="Find an Omen, gem, rune or currency…"></div>`+
     `<div class="ce-row"><select aria-label="Exchange item to add" data-field="coin">${options(items)}</select>`+
     `<button type="button" class="key" data-action="loot-add" ${items.length?'':'disabled'}>+1</button></div></div>`
 }
 function draw(){
   const active=status==='reading'&&!hidden&&p.lootMode!=='off'&&!state.open&&
     !document.querySelector('#price-window')?.getClientRects().length
   if(!element?.isConnected){
     const overlay=document.getElementById('overlay-window')
     if(!overlay)return
     element=document.createElement('aside')
     element.id='ce-loot-hud'
     overlay.appendChild(element)
   }
   element.hidden=!active
   if(visible!==active){
     visible=active
     if(config().hideOverlayOnBlur && active)host.sendEvent({name:'OVERLAY->MAIN::render-state',payload:{shouldShow:true}})
   }
   if(!active)return
   const t=p.track,counts=p.lootScope==='total'?t.total:t.map
   const keys=[...new Set([...t.recent,...Object.keys(counts)])].filter(k=>counts[k]>0)
   const names=keys.slice(0,2)
   const body=`<div class="loot-hd"><i></i>${p.lootScope==='total'?'SESSION':'MAP'} · SPOTTED <b>${total(counts)}</b></div>`+
     hudValue(t)+
     names.map(k=>`<div><span>${esc(k)}</span><b>${counts[k]}</b></div>`).join('')+
     (keys.length>names.length?`<small>+${keys.length-names.length} more types</small>`:!keys.length?'<small>Watching loot labels</small>':'')
   if(element.innerHTML!==body)element.innerHTML=body
 }
 function panel(){
   const t=p.track,rates=market(config()),session=p.lootScope==='total',counts=session?t.total:t.map
   const names=Object.keys(t.total).filter(k=>t.total[k]>0).sort((a,b)=>(t.map[b]||0)-(t.map[a]||0)||t.total[b]-t.total[a])
   return (state.filterPending?notice('Loot filter updated · '+(state.filterKey?state.filterKey+' to reload':'/reloaditemfilter'),'warn'):'')+
     `<div class="ce-line"><b>Loot estimates</b><span class="sea">${esc(status==='reading'?'Paused in menu':states[status]||'Starting…')}</span></div>`+
     pricePanel(t,rates)+
     view.section(state,'reader','Screen reading',p.lootMode==='off'?'Off':p.lootMode==='map'?'Maps only':'Game',
       field('lootMode',[['map','Maps and encounters'],['game','While PoE 2 is in front'],['off','Off']],p.lootMode)+
       '<div class="ce-label">On-screen totals</div>'+field('lootScope',[['map','Current map'],['total','Session']],p.lootScope)+
       notice('Windows reads visible item labels locally. No screenshots are saved. Estimates include uncollected drops and can miss or double-count items. Hourly rates use active map time.'))+
     `<div class="ce-row">${btn('loot-clear',confirm?'Confirm reset':'Reset session',confirm?'warn':'')}${btn('loot-pause',p.lootMode==='off'?'Resume on maps':'Stop reading','accent')}</div>`+
     view.section(state,'correction','Add a missed item','Current map',state.expanded==='correction'?picker(names):'')+
     `<table><thead><tr><td>Item</td><td>Map</td><td>Session</td><td class="loot-div">${session?'Session':'Map'} div</td><td>Adjust</td></tr></thead><tbody>`+
     names.map(n=>`<tr><td>${esc(n)}</td><td>${t.map[n]||0}</td><td>${t.total[n]}</td>${valueCell(n,counts[n],rates)}<td class="loot-buttons">${btn('loot-sub-'+encodeURIComponent(n),'−')}${btn('loot-plus-'+encodeURIComponent(n),'+')}</td></tr>`).join('')+
     `<tr><td>Total spotted</td><td>${total(t.map)}</td><td>${total(t.total)}</td><td class="loot-div">${esc(div(estimate(counts,rates).value))}</td><td></td></tr></tbody></table>`+
     notice('Spotted drops include items left behind. Profit is tracked separately.')
 }
 function click(id){
   if(id==='loot-clear'){
     if(!confirm){confirm=true;paint();return}
     p.track={...initial(),zone:p.track.zone}
     clock.at=null;unsavedMs=0;resuming=false
   }else if(id==='loot-pause'){
     p.lootMode=p.lootMode==='off'?'map':'off'
     changed()
   }else if(id==='loot-add'){
     const items=choices(state.draft.lootQuery||'',Object.keys(p.track.total))
     if(!items.length)return
     bump(p.track,items.includes(state.draft.coin)?state.draft.coin:items[0],1)
   }
   else if(id.startsWith('loot-plus-'))bump(p.track,decodeURIComponent(id.slice(10)),1)
   else if(id.startsWith('loot-sub-'))bump(p.track,decodeURIComponent(id.slice(9)),-1)
   confirm=false;persist();draw();paint()
 }
 function changed(){
   pauseClock()
   if(p.lootMode==='off'){
     status='off'
     bridge.spotted?.('off').catch(()=>{})
   }else status=''
   draw()
 }
 const canRead=()=>p.lootMode!=='off'&&!hidden&&!state.open&&!document.querySelector('#price-window')?.getClientRects().length
 async function tick(){
   const mode=p.lootMode
   try{
     let frame={state:mode==='off'?'off':'inactive'}
     if(canRead()){
       frame=await bridge.spotted(mode)
       if(mode!==p.lootMode||!canRead())frame={state:p.lootMode==='off'?'off':'inactive'}
     }
     if(frame.state==='busy')return
     const old=status
     if(!state.open||mode==='off')status=frame.state
     const now=Math.floor(performance.now())
     const changed=observe(p.track,seen,frame,now,resuming)
     if(frame.state==='reading')resuming=false
     const active=frame.state==='reading'&&frame.inMap!==false
     unsavedMs+=advance(clock,p.track,active,now)
     if(changed||unsavedMs>=10000||(!active&&unsavedMs)){
       unsavedMs=0;persist()
     }
     const repriced=updatePrices()
     if(state.open&&state.tab==='Loot'&&(old!==status||changed||repriced))paint()
     draw()
   }catch{pauseClock();status='unavailable';draw()}
   finally{setTimeout(tick,status==='reading'?430:status==='off'?1300:950)}
 }
 host.onEvent('MAIN->OVERLAY::visibility',evt=>{hidden=!evt.isVisible;if(hidden)pauseClock();draw()})
 host.onEvent('MAIN->CLIENT::item-text',()=>{pauseClock();if(element)element.hidden=true})
 host.onEvent('MAIN->OVERLAY::focus-change',evt=>{if(!evt.game){pauseClock();if(element)element.hidden=true}})
 void tick()
 return {click,panel,changed,draw,filterPicker,filterChanged:()=>{filter.reset();updatePrices()}}
}
const api={initial,bump,observe,connect,bindPrices,received,market,estimate,div,stale,advance,hourly,elapsed,timingFor,choices,filterSync}
if(typeof module!=='undefined')module.exports=api
else root.CompassLoot=api
})(globalThis)
