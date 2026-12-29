// Area IDs from PoB's WorldAreas.lua. Campaign 1.0 reward and choice references:
// https://poe2db.tw/us/Quest and https://goffmeta.com/poe-2/guides/campaign-permanent-rewards
// An area visit alone is never evidence that a reward has been taken.
;(function(root){
 'use strict'
 const points='+2 weapon set points'
 const trial='+2 Ascendancy points'
 const boost=(zone,area,title,how,extra={})=>({zone,act:Number(zone[1]),area,title,how,...extra})
 const book=(zone,area,objective,how)=>boost(zone,area,points,how,{objective})
 const rewards=[
   boost('G1_2','Clearfell','+10% Cold Resistance','Defeat Beira of the Rotten Pack and use the Head of the Winter Wolf.',{tone:'cold'}),
   book('G1_11','Hunting Grounds','The Crowbell','Defeat the Crowbell. Pick up and use the Book of Specialisation.'),
   boost('G1_12','Freythorn','+30 Spirit','Defeat the King in the Mists and use the Gembloom Skull.',{tone:'spirit'}),
   book('G1_13_1','Ogham Farmlands','Una’s Lute','Search the huts for the lute. Return it to Una in Clearfell Encampment and use the book.'),
   boost('G1_15','Ogham Manor','+20 maximum Life','Defeat Candlemass and use his Essence.',{tone:'life'}),

   book('G2_4_1','Keth','Kabala','Defeat Kabala, Constrictor Queen. Pick up and use the book.'),
   boost('G2_6','Valley of the Titans','Medallion · +1 charm slot','Place both clan relics in the medallion for an extra charm slot.'),
   book('G2_8','Deshar','The Final Letter','Find the Final Letter. Return it to Shambrin at the Ardura Caravan and use the book.'),
   boost('G2_9_2','The Spires of Deshar','+10% Lightning Resistance','Use the Sisters of Garukhan shrine.',{tone:'lightning'}),

   book('G3_3','Jungle Ruins','Mighty Silverfist','Defeat Mighty Silverfist. Pick up and use the book.'),
   boost('G3_4','The Venom Crypts','Venom Draught','Take Corpse-snake Venom to Servi in town and use the draught.',{tone:'spirit'}),
   boost('G3_6_1',"Jiquani's Machinarium",'+10% Fire Resistance','Defeat Blackjaw and use the Flame Core.',{tone:'life'}),
   boost('G3_7','The Azak Bog','+30 Spirit','Defeat Ignagduk and use the Gemrot Skull.',{tone:'spirit'}),
   book('G3_16','Aggorat','Blood Sacrifice','Loot the Sacrificial Heart in Utzaal or Aggorat. At the Sacrificial Dais, place the heart, pick up the Sacrificial Dagger and stab the heart.'),

   book('G4_2_2',"Journey's End",'Dark Mists','Defeat Captain Hartlin, then Omniphobia. Return to Tujen in Kingsmarch and use the Mist-shrouded Tome.'),
   boost('G4_3_1','Whakapanu Island','Tribal Medicine','Take the Great White One’s Shark Fin to Kaimana in Ngakanu or Kingsmarch.'),
   boost('G4_4_1','Eye of Hinekora','5% increased maximum Mana','Find the Silent Hall after the trials.',{tone:'cold'}),
   boost('G4_4_2','Halls of the Dead','Tawhoa’s tattoo','Complete Tawhoa’s test.',{tone:'lightning',key:'Tawhoa'}),
   boost('G4_4_2','Halls of the Dead','Tasalio’s tattoo','Complete Tasalio’s test.',{tone:'cold',key:'Tasalio'}),
   boost('G4_4_2','Halls of the Dead','Ngamahu’s tattoo','Complete Ngamahu’s test.',{tone:'life',key:'Ngamahu'}),
   book('G4_4_3','Trial of the Ancestors','Tattoo of Hinekora','Defeat Yama the White in the Halls of the Dead. Take the Silver Coin to Navali in the Trial and use the Tattoo of Hinekora.'),
   boost('G4_5_1','Abandoned Prison','Goddess of Justice','Use the Chapel Key and speak to the Goddess of Justice.'),

   boost('G5_3_1','The Cisterns','5% increased maximum Life','Clear the roach nests on the waterwheel. Get the Mysterious Vial from Elwynian in the Hideaway and drink it.',{tone:'life'}),
   book('G5_6','The Grand Arena','Dear Veronica','Defeat Thrax and pick up Veronica. Return her to Cedrus or Elwynian in the Hideaway and use the book.'),
   boost('G5_8_2','Blighted Crypt','+40 Spirit','Defeat the Blighted Revulsion and use the Gemcrust Skull.',{tone:'spirit'}),
   book('G5_4','Den of Pleasure','Pleasure and Pain','Defeat Armando, the Showman. Pick up and use the book.'),

   book('G6_5',"Oriana’s Dream",'Oriana, the Fractured','Defeat Oriana. Pick up and use the book before leaving the dream.'),
   book('G6_6_2','Nexus of Nightmare','The Beast','Speak to Doryani after defeating the Beast. Collect and use the book before leaving the Nexus.')
 ]
 // Links and turn-ins point back to the same reward, so no item is counted twice.
 const visits={
   G2_4_1:['G2_6','Keth','Collect the Kabala Clan Relic for the Valley of the Titans.'],
   G2_5_2:['G2_6','The Bone Pits','Collect the Sun Clan Relic for the Valley of the Titans.'],
   G3_3:['G3_4','Jungle Ruins','Find the Venom Crypts here.'],
   G3_town:['G3_4','Ziggurat Encampment','Give Servi the venom from the Crypts. Choose one draught and use it.'],
   G4_town:['G4_3_1','Kingsmarch','Bring the Shark Fin to Kaimana for Tribal Medicine.'],
   G4_11_1a:['G4_3_1','Ngakanu','Bring Kaimana the Shark Fin from Whakapanu Island.'],
   G4_11_1b:['G4_3_1','Ngakanu','Bring Kaimana the Shark Fin from Whakapanu Island.'],
   G4_5_2:['G4_5_1','Solitary Confinement','Return to the chapel in Abandoned Prison.'],
   G5_8_1:['G5_8_2','The Hallowed Tombs','Enter the Blighted Crypt for the Gemcrust Skull.'],
   G5_town:['G5_3_1','The Hideaway','After the waterwheel, take the Mysterious Vial from Elwynian and drink it.']
 }
 // Some areas have both an importable buff and a separate +2 objective.
 // Keep their routes independent so finishing either one never hides the other.
 const steps={
   G1_town:['G1_13_1','Return the lute to Una. Use the book.'],
   G2_8a:['G2_8','Find the Final Letter for Shambrin in the caravan.'],
   G2_town:['G2_8','Give Shambrin the Final Letter. Use the book.'],
   G3_14:['G3_16','Loot the Sacrificial Heart from Vaal enemies. Bring it to the dais in Aggorat.'],
   G3_17:['G3_16','Before leaving Act 3, check the Sacrificial Dais in Aggorat.'],
   G4_2_1:['G4_2_2','Continue to Journey’s End. Defeat Hartlin and Omniphobia for Tujen.'],
   G4_town:['G4_2_2','After Omniphobia, get the Mist-shrouded Tome from Tujen and use it.'],
   G4_4_2:['G4_4_3','Loot Yama’s Silver Coin. Take it to Navali in the Trial.'],
   G5_5:['G5_6','Speak to Cedrus about Veronica. Find Thrax in the Grand Arena.'],
   G5_town:['G5_6','Return Veronica to Cedrus or Elwynian. Use the book.'],
   G6_6_1:['G6_6_2','After the Beast, speak to Doryani in the Nexus before leaving.']
 }
 const trials={
   2:'Defeat Balbala in Traitor’s Passage for the key to the Trial of the Sekhemas.',
   3:'Defeat Xyclucian in the Chimeral Wetlands for the key to the Trial of Chaos.'
 }
 const actOf=zone=>Number(/^G([1-6])_/.exec(zone)?.[1])||0
 const linked=zone=>Object.hasOwn(visits,zone)?visits[zone][0]:zone
 const confirmed=p=>p?.verified&&p.state==='ok'&&Array.isArray(p.rewards)?new Set(p.rewards):null
 const missing=(item,taken)=>taken&&!item.objective&&!taken.has(item.key||item.zone)
 const step=zone=>Object.hasOwn(steps,zone)?steps[zone]:null
 const objective=zone=>rewards.find(item=>item.objective&&item.zone===(step(zone)?.[0]||zone))
 // These labels are only displayed for a winning option from the current PoB job.
 const labels={
   G2_6:{charges:['Kabala Clan Relic','30% increased charm charges gained'],duration:['Sun Clan Relic','30% increased charm effect duration']},
   G3_4:{stone:['Venom Draught of Stone','25% increased stun threshold'],
     veil:['Venom Draught of the Veil','30% increased elemental ailment threshold'],
     clarity:['Venom Draught of Clarity','25% increased mana regeneration rate']},
   G4_3_1:{kaom:['Kaom’s Lesson','30% increased Armour, Evasion and Energy Shield'],
     rakiata:['Rakiata’s Lesson','15% of Armour applies to elemental damage, plus Deflection and faster ES recharge']},
   Tawhoa:{dex:['+5 Dexterity'],lightning:['+5% Lightning Resistance']},
   Tasalio:{int:['+5 Intelligence'],cold:['+5% Cold Resistance']},
   Ngamahu:{str:['+5 Strength'],fire:['+5% Fire Resistance']},
   G4_5_1:{life:['30% increased Life Recovery from Flasks'],mana:['30% increased Mana Recovery from Flasks']}
 }
 function decision(item,guide){
   const key=item.key||item.zone,options=labels[key]
   if(!options)return null
   const calc=guide?.rewardCalc
   const pick=calc?.state==='ready'&&calc.picks?.[key]
   if(!pick||!Object.hasOwn(options,pick.choice)){
     return {pending:calc?.state==='pending'?'Comparing in PoB…':'No reliable PoB pick'}
   }
   const [name,effect]=options[pick.choice]
   const stage=pick.stage==='current'?'current stage':'target'
   const source='PoB '+stage+' · Lv '+pick.level
   return {name,effect,source,level:pick.level,reason:pick.reason,utility:pick.utility}
 }
 function lookup(zone,player,guide){
   const taken=confirmed(player)
   if(!taken)return null
   const rows=rewards.filter(b=>b.zone===linked(zone)&&missing(b,taken))
   if(!rows.length)return null
   if(zone==='G4_4_2'){
     const title=rows.length+' tattoo '+(rows.length===1?'choice':'choices')
     const picks=rows.map(b=>decision(b,guide))
     return {zone,area:rows[0].area,title,level:picks.find(p=>p.level)?.level,how:rows.map((b,i)=>{
       const pick=picks[i]
       return b.key+' · '+(pick.name||pick.pending)
     }).join('\n')}
   }
   const item=rows[0]
   const link=Object.hasOwn(visits,zone)&&visits[zone]
   return link?.[1]?{...item,area:link[1],how:link[2]}:item
 }
 function renderBuff(zone,esc,guide,player){
   const item=lookup(zone,player,guide)
   if(!item)return ''
   const pick=decision(item,guide)
   let how=item.how
   if(zone==='G3_town')how='Servi · Hand in the venom and use the draught.'
   if(zone==='G4_3_1')how='Take the Great White One’s Shark Fin to Kaimana.'
   if(item.zone==='G4_3_1'&&zone!==item.zone)how='Give Kaimana the Shark Fin and use the lesson.'
   const title=pick?.name||item.title
   const detail=pick?.effect||pick?.pending
   const level=pick?.level||item.level
   return `<div class="cc-name">${esc(item.area)}${level?' · PoB Lv '+esc(level):''}</div><strong class="cc-${item.tone||'gold'}">${esc(title)}</strong>`+
     (detail?`<b class="cc-pick">${esc(detail)}</b>`:'')+`<small>${esc(how)}</small>`
 }
 function render(zone,esc,guide,player,prefs){
   const buff=renderBuff(zone,esc,guide,player)
   const item=prefs?.pointReminders&&objective(zone)
   if(!item||isDone(item,player,prefs))return buff
   const how=step(zone)?.[1]||item.how
   return buff+`<div class="cc-points"><div class="cc-name">${esc(item.area)} · Check</div>`+
     `<strong>${esc(item.objective)} · +2 points</strong><small>${esc(how)}</small></div>`
 }
 function owner(player){
   return player?.state==='ok'&&player.verified&&/^[0-9a-f]{24}$/.test(player.bookKey||'')?player.bookKey:null
 }
 function isDone(item,player,prefs){
   const key=owner(player)
   return !!(key&&prefs?.pointChecks?.[key]?.[item.zone]===true)
 }
 function togglePoint(state,zone){
   const key=owner(state.profile?.player),item=objective(zone)
   if(!key||!item||item.zone!==zone)return false
   const records=state.prefs.pointChecks??={}
   const checks=records[key]??={}
   if(checks[zone])delete checks[zone]
   else checks[zone]=true
   return true
 }
 function panel(state,{esc,btn}){
   const here=state.area
   const act=state.bonusAct||actOf(here)||1
   const active=linked(here)
   const player=state.profile?.player,taken=confirmed(player)
   const available=rewards.filter(item=>item.act===act)
   const rows=available.filter(item=>missing(item,taken))
   const done=item=>!!item.objective&&isDone(item,player,state.prefs)
   const unknown=available.filter(item=>(!taken||item.objective)&&!done(item))
   const marked=available.filter(done)
   const local=item=>item.zone===active||item.zone===here||item.zone===step(here)?.[0]
   for(const list of [rows,unknown])list.sort((a,b)=>Number(local(b))-Number(local(a)))
   const draw=item=>{
      const pick=decision(item,state.profile?.guide)
      const best=pick?.name?`<div class="cc-best">${esc(pick.name)}${pick.effect?'<small>'+esc(pick.effect)+'</small>':''}</div>
        <div class="cc-advice">${esc(pick.source)}${pick.utility?' · Estimate':''}<small>${esc(pick.reason)}</small></div>`:
        pick?`<div class="cc-advice">${esc(pick.pending)}</div>`:''
      const control=item.objective&&owner(player)?btn('book-'+item.zone,done(item)?'Undo':'Done','cc-done','Update this character’s local checklist'):''
      return `<section class="cc-reward${local(item)?' cc-here':''}">${control}<div class="cc-name">${esc(item.area)}${local(item)?'<em>Nearby</em>':''}</div>`+
        `<strong class="cc-${item.tone||'gold'}">${esc(item.objective?item.objective+' · +2 points':item.title)}</strong><small>${esc(item.how)}</small>`+
        best+'</section>'
   }
   return '<div class="cc-acts">'+[1,2,3,4,5,6].map(n=>btn('bonus-'+n,'Act '+n,n===act?'accent':'')).join('')+'</div>'+
     `<label class="ce-toggle cc-reminder"><input type="checkbox" data-setting="pointReminders"${state.prefs?.pointReminders?' checked':''}>Show local +2 reminders on the HUD</label>`+
     (taken&&act!==6?'<div class="cc-caption">'+(rows.length?'Missing at last import · '+rows.length:'All importable buffs confirmed')+'</div>':'')+
     rows.map(draw).join('')+
     (unknown.length?'<div class="cc-caption">Unverified · '+(taken?'PoB can’t verify individual +2 rewards':'Waiting for a matching character import')+'</div>':'')+
     unknown.map(draw).join('')+
     (marked.length?'<div class="cc-caption">Marked done on this character</div>'+marked.map(draw).join(''):'')+
     (trials[act]?`<div class="ce-note">${esc(trial)} · ${esc(trials[act])}</div>`:'')
 }
 const api={lookup,render,panel,actOf,togglePoint}
 if(typeof module!=='undefined')module.exports={...api,rewards}
 else root.CompassCampaign=api
})(globalThis)
