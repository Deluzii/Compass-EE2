// Campaign guide for PoE 2. Order is the suggested story route. Side areas
// are described on entry, but never become a prerequisite for a main quest.
;(function(root){
'use strict'
const zones=new Map(),acts=[[],[],[],[],[],[],[]]
function add(id,name,quest,action,kind='main'){
 const act=Number(id[1]),step={id,name,quest,action,act,kind,index:acts[act].length}
 acts[act].push(step)
 zones.set(id,step)
}
const dark='Secrets in the Dark',stones='Sorrow Among Stones',trail='The Trail of Corruption'
const wolf='The Mad Wolf of Ogham',shade='The Mysterious Shade'
add('G1_1',"The Riverbank",'Reaching Clearfell','Defeat the Bloated Miller at the gate.')
add('G1_town',"Clearfell Encampment",dark,'Talk to Una and leave through Clearfell.')
add('G1_2',"Clearfell",dark,'Head for the forest. Skip Mud Burrow for speed.')
add('G1_3',"Mud Burrow",'Treacherous Ground','Kill the Devourer. Return via Clearfell.','side')
add('G1_4',"The Grelwood",dark,'Find the Tree of Souls and activate the waypoint.')
add('G1_5',"The Red Vale",dark,'Use three obelisks. Kill the Rust King and take the girdles to Renly.')
add('G1_10',"Root Hollow",dark,'Free the Hooded One and speak to Una.','return')
add('G1_6',"The Grim Tangle",shade,'Call Una at the roots and cross the tunnels.')
add('G1_7',"Cemetery of the Eternals",stones,'Get both tomb keys, then confront Lachlann.')
add('G1_8',"Mausoleum of the Praetor",stones,'Kill Draven and take his key back to the cemetery.')
add('G1_9',"Tomb of the Consort",stones,'Kill Asinia and take her key back to the cemetery.')
add('G1_11',"Hunting Grounds",trail,'Follow the path to the farmlands.')
add('G1_12',"Freythorn",'Ominous Altars','Finish three rituals and the large altar. Kill the King in the Mists.','side')
add('G1_13_1',"Ogham Farmlands",trail,'Follow the road into Ogham Village.')
add('G1_13_2',"Ogham Village",trail,'Kill the Executioner and free Leitis.')
add('G1_14',"The Manor Ramparts",wolf,'Cross the ramparts to the manor.')
add('G1_15',"Ogham Manor",wolf,'Defeat Count Geonor. Return to town for the caravan.')

const water='The City of Seven Waters',ivory='A Theft of Ivory',crown='A Crown of Stone'
add('G2_1',"Vastiri Outskirts",'Earning Passage','Kill Rathbreaker and join the caravan.')
add('G2_town',"The Ardura Caravan",trail,'Speak to Asala and the Hooded One. Use the Desert Map.')
add('G2_10_1',"Mawdun Quarry",trail,'Follow the tracks to the mine entrance.')
add('G2_10_2',"Mawdun Mine",trail,'Defeat Rudja and free Risu. Return to Asala.')
add('G2_2',"Traitor's Passage",trail,'Head to the gates. Balbala drops the key for your first trial.')
add('G2_3',"The Halani Gates",trail,'Help Asala open the gates and fight Jamanra.')
add('G2_13',"Trial of the Sekhemas",'Trial of the Sekhemas','Use the Barya and protect your Honour to ascend.','side')
add('G2_4_1',"Keth",water,'Find the entrance to the Lost City.')
add('G2_4_2',"The Lost City",water,'Look for the Kabala Clan Relic on your way to the shrines.')
add('G2_4_3',"Buried Shrines",water,'Kill Azarian and collect the Essence of Water.')
add('G2_5_1',"Mastodon Badlands",ivory,'Head straight to the Bone Pits.')
add('G2_5_2',"The Bone Pits",ivory,'Kill Ekbab for the tusks. Pick up the Sun Clan Relic.')
add('G2_6',"Valley of the Titans",crown,'Activate three seals. Use both relics at the altar if you have them.')
add('G2_7',"The Titan Grotto",crown,'Defeat Zalmarath and take the Flame Ruby.')
add('G2_8',"Deshar",trail,'Cross Deshar and find the Path of Mourning.')
add('G2_9_1',"Path of Mourning",trail,'Follow the bridges to the spires.')
add('G2_9_2',"The Spires of Deshar",trail,'Defeat Tor Gul and return to the caravan.')
add('G2_11',"The Dreadnought's Wake",trail,'Catch up with the Dreadnought.')
add('G2_12',"Dreadnought",trail,'Defeat Jamanra. Speak to Asala about travelling on.')

const vaal='Legacy of the Vaal'
add('G3_1',"Sandswept Marsh",vaal,'Find the steps up to the ziggurat.')
add('G3_town',"Ziggurat Encampment",vaal,'Talk to Alva and head out into the jungle.')
add('G3_3',"Jungle Ruins",vaal,'Take the route to the Barrens.')
add('G3_4',"The Venom Crypts",'The Slithering Dead','Take the corpse venom to Servi, then return via Jungle Ruins.','side')
add('G3_2_1',"Infested Barrens",vaal,'Find the waterways waypoint and head for the wetlands.')
add('G3_5',"Chimeral Wetlands",vaal,'Kill Xyclucian and take the path to the Machinarium.')
add('G3_10_Airlock',"The Temple of Chaos",'Trial of Chaos','Use the Inscribed Ultimatum to start the trial.','side')
add('G3_10',"The Trial of Chaos",'Trial of Chaos','Finish the trial, then return to the wetlands.','side')
add('G3_6_1',"Jiquani's Machinarium",vaal,'Use small Soul Cores to open the way to the Sanctum.')
add('G3_6_2',"Jiquani's Sanctum",vaal,'Power both generators. Kill Zicoatl and take the Large Soul Core.')
add('G3_2_2',"The Matlan Waterways",vaal,'Step on the pressure pads to drain the city.')
add('G3_7',"The Azak Bog",'Tribal Vengeance','Kill Ignagduk. Return to the ziggurat once the city is drained.','side')
add('G3_8',"The Drowned City",vaal,'Look for the Apex of Filth. The Molten Vault is optional.')
add('G3_9',"The Molten Vault",'Treasures of Utzaal','Kill Mektul and bring the hammer to Oswald.','side')
add('G3_11',"Apex of Filth",vaal,'Kill the Queen of Filth and take the Temple Door Idol to Alva.')
add('G3_12',"Temple of Kopec",vaal,'Defeat Ketzuli. Return to Alva at the time gateway.')
add('G3_14',"Utzaal",vaal,'Defeat Viper Napuatzi and follow the path to Aggorat.')
add('G3_15',"Library of Kamasa",vaal,'Return to Utzaal for the path to Aggorat.','side')
add('G3_16',"Aggorat",vaal,'Push through to the Black Chambers.')
add('G3_17',"The Black Chambers",vaal,'Defeat Doryani and meet your allies at the ziggurat.')

const search='The Search',mist='Dark Mists',ancestors='Trial of the Ancestors'
add('G4_town',"Kingsmarch",search,'Meet Alva, get the Boat Charter from Rog and sail with Makoru.')
add('G4_1_1',"Isle of Kin",search,'Head into the Warrens. The Blind Beast is optional.')
add('G4_1_2',"Volcanic Warrens",search,'Defeat Krutog. Call the Hooded One for the piece and free Matiki.')
add('G4_2_1',"Kedge Bay",mist,'Follow the coast to Journey’s End for Dark Mists.','side')
add('G4_2_2',"Journey's End",mist,'Defeat Hartlin, then Omniphobia. See Tujen in Kingsmarch.','side')
add('G4_5_1',"Abandoned Prison",search,'Go through the prison to Solitary Confinement.')
add('G4_5_2',"Solitary Confinement",search,'Kill the Prisoner. Call the Hooded One for the piece.')
add('G4_3_1',"Whakapanu Island",search,'Find the cave entrance for Diamora’s weapon piece.')
add('G4_3_2',"Singing Caverns",search,'Kill Diamora. Call the Hooded One for the piece.')
add('G4_7',"Shrike Island",search,'Kill the Scourge of the Skies. Call the Hooded One for the piece.')
add('G4_4_1',"Eye of Hinekora",ancestors,'Finish the tests of strength to reach the Halls.','side')
add('G4_4_2',"Halls of the Dead",ancestors,'Defeat Yama and take the Silver Coin.','side')
add('G4_4_3',"Trial of the Ancestors",ancestors,'Speak to Navali, then sail back with Makoru.','side')
add('G4_9_',"Isle of Decay",'Side island','Return to Kingsmarch to resume The Search.','side')
add('G4_13',"Plunder's Point",'Side island','Return to Kingsmarch to resume The Search.','side')
add('G4_14',"Brinerot Cove",'Side island','Return to Kingsmarch to resume The Search.','side')
add('G4_8a',"Arastas",search,'Follow the Preacher. Break the barrier and defeat Torvian.')
add('G4_10',"The Excavation",search,'Kill Benedictus. Enter the site, then see Rhodri in Kingsmarch.')
add('G4_11_1a',"Ngakanu",search,'Pursue Tavakai to the heart of the tribe.')
add('G4_11_2',"Heart of the Tribe",search,'Defeat Tavakai. Ask Makoru to take you to Oriath.')

const siege='The Siege of Oriath'
add('G5_1',"Oriath Harbour",siege,'Free Cedrus and kill Odyg at the city entrance.')
add('G5_town',"The Hideaway",siege,'Speak to Cedrus and Elwynian about getting into the city.')
add('G5_2',"Slums of Theopolis",siege,'Look for Ursea and find the entrance to the Cisterns.')
add('G5_3_1',"The Cisterns",siege,'Defeat the Vermin Lord and activate the waterwheel.')
add('G5_5',"Plaza of Patrons",siege,'Kill the Profane Colossus and head to the Pantheon.')
add('G5_6',"The Grand Arena",'Dear Veronica','Defeat Thrax. Take Veronica back to Cedrus or Elwynian.','side')
add('G5_7',"Eternal Pantheon",siege,'Find the Temple of Innocence and defeat Phanos.')
add('G5_8_1',"The Hallowed Tombs",siege,'Defeat Caelus and find the path to the gardens.')
add('G5_8_2',"Blighted Crypt",'The Blighted','Summon Elwynian. Destroy the heart and defeat the Blighted Revulsion.','side')
add('G5_9',"Gardens of Cecilia",siege,'Cross the gardens to reach the estates.')
add('G5_10',"Fallen Estates",siege,'Summon Cedrus and Elwynian at the gate.')
add('G5_11',"Estate of the High Templar",siege,'Place four busts in the dining room and defeat Siro.')
add('G5_12',"The Undercroft",siege,'Find Rafe and take the exit to the Cradle.')
add('G5_4',"Den of Pleasure",'Pleasure and Pain','Kill Armando. Return through the Undercroft.','side')
add('G5_13',"Cradle of the Nine",siege,'Attend the Choosing Ceremony and defeat Paulius.')
add('G5_14',"The Procession Hall",siege,'Defeat Nero to reach the terraces.')
add('G5_15',"Noble Terraces",siege,'Defeat Magnus and pull the lever to open the Sea Gate.')
add('G5_16',"Square of the Saviour",siege,'Defeat Lumerius and follow Oriana.')

const edge='The Edge of Oblivion'
add('G6_town',"All That Remains",edge,'Speak to the Hooded One and enter the Expanse.')
add('G6_1',"Corrupted Expanse",edge,'Rescue all three allies in their dreams.')
add('G6_2',"Asala's Dream",'Saving the Sekhema','Defeat Asala, open the cocoon and talk to her.')
add('G6_3',"Doryani's Dream",'Saving the Thaumaturge','Defeat Doryani, open the cocoon and talk to him.')
add('G6_4',"Tavakai's Dream",'Saving the Chieftain','Defeat Tavakai, open the cocoon and talk to him.')
add('G6_5',"Oriana's Dream",edge,'Defeat Oriana to reach the Beast.')
add('G6_6_1',"Domain of the Beast",edge,'Follow the path to the Nexus.')
add('G6_6_2',"Nexus of Nightmare",edge,'Defeat the Beast and speak to Doryani. Use the world map.')

// Several campaign transitions use different instance IDs for the same zone.
for(const [id,canonical] of Object.entries({
 G2_3a:'G2_3',G2_3s:'G2_3',G2_8a:'G2_8',G4_8b:'G4_8a',G4_11_1b:'G4_11_1a'
}))zones.set(id,zones.get(canonical))
const epilogue={id:'refuge',name:'The Ziggurat Refuge'}
const exits=[null,'G2_1','G3_1','G4_town','G5_1','G6_town','refuge']
const horns=[['G2_4_1','G2_4_2','G2_4_3'],['G2_5_1','G2_5_2'],['G2_6','G2_7']]
const islands=[['G4_1_1','G4_1_2'],['G4_5_1','G4_5_2'],['G4_3_1','G4_3_2'],['G4_7']]
const dreams=[['G6_2'],['G6_3'],['G6_4']]
const tombs=[['G1_8'],['G1_9']]
const advice=[
 '',
 'Get the Grelwood waypoint before the Red Vale. Clear both tombs in one trip.',
 'Take the water and ivory routes before the Titans so you can bring both clan relics.',
 'Get the Barrens waypoint before the wetlands. Return with the Large Soul Core.',
 'Collect the four pieces in any order. Call the Hooded One at each piece before sailing.',
 'Stay on the path through the Pantheon. The Arena and Den are optional.',
 'Rescue all three allies in any order. Open each cocoon and speak to the ally before leaving.'
]
function route(area,trailIds=[],options={}){
 const here=zones.get(area)
 if(!here)return null
 const {act,id}=here,rows=acts[act],town='G'+act+'_town'
 const visits=trailIds.map(code=>zones.get(code)).filter(zone=>zone?.act===act)
 if(visits.at(-1)!==here)visits.push(here)
 const seen=new Set(visits.map(v=>v.id))
 const was=code=>seen.has(code)
 const last=visits.slice(0,-1).reverse().find(v=>v!==here)
 const after=step=>rows.find(v=>v.index>step.index&&v.kind==='main')?.id||exits[act]
 // Prefer finishing a branch already entered. Earlier endpoints remain visits,
 // never credited kills, items, turn-ins or permanent bonuses.
 function branch(paths,finish){
   const open=paths.filter(path=>!was(path.at(-1)))
   const started=open.find(path=>path.some(was))
   return (started||open[0])?.find(code=>!was(code))||finish
 }
 let quest=here.quest,action=here.action,next=after(here),via='',resume='',start=false
 const hub=id===town
 const main=visits.filter(v=>v.kind==='main'&&v.id!==town)
 const furthest=main.reduce((best,v)=>!best||v.index>best.index?v:best,null)
 const reached=code=>furthest&&furthest.index>=zones.get(code).index
 if(hub){
   if(furthest&&furthest.index>here.index){
     next=after(furthest)
     quest=zones.get(next)?.act===act?zones.get(next).quest:furthest.quest
     action=next===exits[act]?'After the act boss, travel on with your allies.':'After the last objective, take the nearest waypoint.'
   }else if(!furthest){
     start=true
   }
 }
 const target=(code,task,chain)=>{
   next=code
   if(task)action=task
   if(chain)quest=chain
 }
 if(act===1){
   const nextTomb=branch(tombs,'G1_11')
   if(id==='G1_5')target('G1_town')
   if((id==='G1_4'&&was('G1_5'))||id==='G1_10')
     target('G1_6','Free the Hooded One with the spikes. See Una in town first.',shade)
   if(id==='G1_7'){
     if(nextTomb==='G1_11')target('G1_town','With both keys, kill Lachlann. Bring his ring to Una.')
     else target(nextTomb,'Find the two Memorial Key pieces in the tombs.')
   }
   if(id==='G1_8'||id==='G1_9')target('G1_7')
   if(hub){
     if(was('G1_5')&&!reached('G1_6')){
       if(last?.id==='G1_4'||last?.id==='G1_10')target('G1_6','Talk to Una, then return through the Grelwood.',shade)
       else target('G1_4','Ask Renly for the spikes. Return to the Tree of Souls.',dark)
     }
     if(reached('G1_7')&&!reached('G1_11')){
       if(nextTomb==='G1_11')target(nextTomb,'After Lachlann, give Una the ring and revive the Hooded One.',shade)
       else target('G1_7','Return to the cemetery for the remaining tombs.',stones)
     }
     if(was('G1_15'))target(exits[1],'After Geonor, speak to the Hooded One and join the caravan.',wolf)
   }
   if(id==='G1_3')via='Clearfell'
   if(id==='G1_12')via='Hunting Grounds'
 }
 if(act===2){
   const part=branch(horns,'G2_8')
   if(id==='G2_10_2'||id==='G2_9_2')via='Caravan'
   if(id==='G2_3'||horns.some(path=>path.at(-1)===id)||id==='G2_13'){
     next=part
     via='Caravan'
     if(id==='G2_3'&&part==='G2_8')action='Use the Horn of the Vastiri to clear the storm.'
   }
   if(hub&&was('G2_10_2')&&!reached('G2_2'))target('G2_2','Talk to Asala and use the Desert Map.',trail)
   if(hub&&(reached('G2_3')||was('G2_13'))&&!reached('G2_8')){
     target(part,part==='G2_8'?'Get the horn from Zarka and sound it to clear the storm.':
       'Use the Desert Map for the next part of the horn.',zones.get(part).quest)
     start=false
   }
   if(hub&&was('G2_12'))target(exits[2],'After Jamanra, talk to Asala to continue.',trail)
 }
 if(act===3){
   if(id==='G3_6_2')target('G3_2_1')
   if(id==='G3_2_1'&&was('G3_6_2'))target('G3_2_2','Use the Large Soul Core at the waterways entrance.')
   if(id==='G3_2_2'||id==='G3_7'){
     next='G3_8'
     via='Ziggurat'
   }
   if(id==='G3_7'&&!was('G3_2_2')){
     target(was('G3_6_2')?'G3_2_2':'G3_5','Kill Ignagduk and return to the Barrens.')
     via='Barrens'
   }
   if(id==='G3_4')via='Jungle Ruins'
   if(id==='G3_9')via='Drowned City'
   if(id==='G3_10_Airlock')next='G3_10'
   if(id==='G3_10')via='Wetlands'
   if(id==='G3_11')via='Ziggurat'
   if(id==='G3_8'&&was('G3_11'))target('G3_12','Take the Temple Door Idol to Alva in camp.')
   if(id==='G3_2_1'&&was('G3_2_2')){
     target('G3_8','After draining the city, meet Alva at the ziggurat.')
     if(options.upgrades&&options.rewards&&!options.rewards.includes('G3_7')&&!was('G3_7')&&!was('G3_8')){
       resume=next
       target('G3_7','Take the optional Spirit detour before the city.')
     }
   }
   if(id==='G3_12')next=town
   if(hub){
     if(was('G3_4')&&!reached('G3_2_1'))target('G3_2_1','See Servi for the venom. Return through Jungle Ruins.')
     if(was('G3_6_2')&&!reached('G3_2_2'))target('G3_2_1','Take the Large Soul Core to the Barrens waypoint.')
     if(reached('G3_2_2')&&!reached('G3_8'))target('G3_8','With the city drained, descend the steps at camp.')
     if(was('G3_11')&&!reached('G3_12'))target('G3_12','Show the Temple Door Idol to Alva.')
     if(was('G3_12')&&!reached('G3_14'))target('G3_14','After Ketzuli, meet Alva and use the time gateway.')
     if(was('G3_17'))target(exits[3],'After Doryani, travel to Kingsmarch.')
   }
 }

 if(act===4){
   const piece=branch(islands,'G4_8a')
   const finalTrip=was('G4_10')||was('G4_11_2')||area==='G4_11_1b'
   const sail=was('G4_11_2')?exits[4]:finalTrip?'G4_11_1a':was('G4_8a')?'G4_10':piece
   if(hub){
     if(last)start=false
     if(was('G4_11_2'))target(sail,'After Tavakai, speak to Makoru to sail to Oriath.')
     else if(finalTrip)target(sail,'Check in with Rhodri and the Hooded One. Pursue Tavakai.')
     else if(was('G4_8a'))target(sail,'Return to Arastas and go past Torvian.')
     else if(piece==='G4_8a')target(piece,'With all four pieces, talk to the Hooded One and Makoru.')
     else if(last)target(piece,last.id==='G4_2_2'?'See Tujen after Omniphobia. Sail with Makoru.':'After collecting the piece, sail with Makoru.')
   }
   if(id==='G4_11_1a'&&!finalTrip)target(sail,'Return to the islands to continue the weapon search.')
   if((hub||id==='G4_11_1a')&&!finalTrip){
     const island=islands.find(path=>path[1]===sail)
     if(island)via=zones.get(island[0]).name
   }
   if(islands.some(path=>path.at(-1)===id)){
     next=sail==='G4_8a'?town:sail
     if(next!==town)via='Makoru'
   }
   if(id==='G4_10')next=town
   if(id==='G4_2_1'||id==='G4_4_1'||id==='G4_4_2'){
     next={'G4_2_1':'G4_2_2','G4_4_1':'G4_4_2','G4_4_2':'G4_4_3'}[id]
     resume=sail
   }
   if(id==='G4_2_2'||id==='G4_4_3'||here.quest==='Side island'){
     next=sail
     via='Kingsmarch'
   }
 }
 if(act===5){
   if(id==='G5_6')via='Plaza'
   if(id==='G5_8_2')via='Tombs'
   if(id==='G5_4')next=was('G5_12')?'G5_13':'G5_11'
   if(hub&&was('G5_6')&&!reached('G5_7'))target('G5_7','Return Veronica, then head back to the Plaza.')
 }
 if(act===6){
   const dream=branch(dreams,'G6_5')
   if(id==='G6_1'){
     if(was('G6_5'))target('G6_6_1','After Oriana, enter the Beast.')
     else if(dream==='G6_5')target(dream,'With all three allies rescued, find Oriana.')
     else target(dream,'Enter the next dream and rescue your ally.',zones.get(dream).quest)
   }
   if(dreams.some(path=>path.includes(id))){
     next=dream
     via='Expanse'
   }
   if(hub&&reached('G6_1')&&!reached('G6_5'))target('G6_1','Return to the Expanse for '+zones.get(dream).name+'.',zones.get(dream).quest)
 }
 // Only direct a player off the story path for a verified missing upgrade.
 // One visit is enough to stop recommending the detour, even before PoB refreshes.
 const upgrade=options.upgrades&&{
   G1_11:['G1_12','Optional Spirit stop. Take the path to Freythorn.'],
   G3_3:['G3_4','Optional venom stop. Enter the crypts before the Barrens.'],
   G3_2_2:['G3_7','Drain the city, then take the optional Spirit detour.'],
   G5_8_1:['G5_8_2','Defeat Caelus. Take the optional Spirit detour here.']
 }[id]
 if(upgrade&&options.rewards&&!options.rewards.includes(upgrade[0])&&!was(upgrade[0])&&!reached(next)){
   resume=next
   via=id==='G3_2_2'?'Barrens':''
   target(...upgrade)
 }
 return {here,quest,action,via,next:zones.get(next)||epilogue,resume:zones.get(resume),seen,start}
}

function optionsFor(state){
 const p=state.profile?.player
 const rewards=p?.verified&&!p.older&&p.state==='ok'&&Array.isArray(p.rewards)?p.rewards:null
 return {upgrades:state.prefs?.routeUpgrades!==false,rewards}
}
function current(state){
 return route(state.area,state.areaTrail,optionsFor(state))
}
// Forecast in a private copy of the timeline. Previewing future stops never
// changes a player's recorded visits or PoB reward state.
function upcoming(state,r){
 const stops=[],history=[...(state.areaTrail||[]),state.area]
 const options=optionsFor(state),act=r.here.act
 while(stops.length<4&&r.next.act===act){
   history.push(r.next.id)
   const step=route(r.next.id,history,options)
   if(stops.some(s=>s.here===step.here&&s.next===step.next))break
   stops.push(step)
   r=step
 }
 return stops
}
function summary(r,esc){
 const side=r.here.kind==='side'
 const badge=r.start?'Act start':side?'Optional':'Act '+r.here.act
 const link=(r.via?r.via+' → ':'')+r.next.name
 return `<section class="cr-now${side?' cr-side':''}">
    <div><b>${esc(badge)}</b> ${esc(r.quest)}</div>
    <span>${esc(r.action)}</span>
    <strong>→ ${esc(link)}</strong>
   </section>`
}
function hud(state,esc){
 if(state.prefs?.routeGuide===false)return ''
 const r=current(state)
 return r?summary(r,esc):''
}
function pace(state){
 const area=state.areaLevel,level=state.profile?.guide?.observed?.level
 if(!Number.isInteger(area)||!Number.isInteger(level))return ''
 // A routing preference, not a claim about the game's experience formula.
 const advice=area-level>=4?'Clear dense groups on the way. Skip isolated enemies.':
   level>=area?'Head for the objective. Skip extra clears.':'Kill packs along the direct path.'
 return `<div class="cr-pace">Lv ${level} · Area ${area} · ${advice}</div>`
}
function panel(state,{esc,btn}){
 const r=current(state),act=state.routeAct||r?.here.act||1
 const live=r?.here.act===act?r:null
 const tabs=acts.slice(1).map((_,i)=>btn('route-'+(i+1),'Act '+(i+1),act===i+1?'accent':'')).join('')
 const row=(step,stop=null,num=0)=>{
   const here=!stop&&step===live?.here,up=stop&&num===1
   const tag=stop?(up?'Next':String(num)):here?'Here':live?.seen.has(step.id)?'Visited':''
   return `<div class="cr-step${here?' cr-here':up?' cr-next':''}">
     <div>${tag?'<em>'+tag+'</em>':''}${esc(step.name)}</div>
     <small>${step.kind==='side'?'<b>Optional</b> ':''}${esc(stop?.action||(here?live.action:step.action))}</small></div>`
 }
 const path=live?upcoming(state,live):[]
 const plan=path.length?'<div class="cc-caption">Suggested stops · After each objective</div>'+
   path.map((stop,i)=>row(stop.here,stop,i+1)).join(''):''
 const active=live?`<article class="cr-focus">
    <div class="cr-position">${esc(live.here.name)} · Estimated route</div>
    ${summary(live,esc)}
    ${live.resume?'<div class="cr-pace">Main route → '+esc(live.resume.name)+'</div>':''}
    ${live.here.id.endsWith('_town')?'':pace(state)}
   </article>`:''
 return `<div class="cc-acts">${tabs}</div>${active}${plan}
   <div class="cr-note">${esc(advice[act])}</div>
   <label class="ce-toggle cc-reminder"><input type="checkbox" data-setting="routeUpgrades"${state.prefs?.routeUpgrades===false?'':' checked'}>Route to missing Spirit and Venom upgrades</label>
   <div class="cc-caption">${live?'Based on recent zones. Visits don’t confirm kills or quest turn-ins.':r?'Browsing the route. Enter an area to resume live guidance.':'Enter a campaign area for live guidance.'}</div>
   <div class="cc-caption">Full route · Act ${act}</div>
   <div class="cr-path">${acts[act].map(step=>row(step)).join('')}</div>`
}
const api={panel,hud}
if(typeof module!=='undefined')module.exports={...api,route,acts,zones,current,upcoming}
else root.CompassRoute=api
})(globalThis)
