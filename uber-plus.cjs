'use strict'
// Presentation data in uber-plus.json adapted from NeverSink's PoE 2 filter.
// https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2
// MIT License
// Copyright (c) 2026 NeverSink
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

// Use only presentation commands. A reference filter never decides visibility.
const data=require('./uber-plus.json')
const {palette}=data
const marker='# Compass appearance | NeverSink 6 Uber Plus '+data.version
const splinters=['Breach Splinter','Simulacrum Splinter']
const display=/^(?:Set(?:FontSize|TextColor|BorderColor|BackgroundColor)|Play(?:Effect|AlertSound)|MinimapIcon)\b/
const names=line=>Array.from(line.matchAll(/"([^"]+)"/g),m=>m[1])
const lookup=table=>new Map(Object.entries(table).flatMap(([k,v])=>v.map(item=>[item,k])))
const items=lookup(data.items),uniques=lookup(data.uniques)
const defaultCurrency={S:'apex_stier',A:'apex_stier',B:'apex_stier',C:'currency_a',D:'currency_b',E:'currency_c',F:'currency_d'}
const byGroup={
 'uniques-excellent':'apex_stier','uniques-good':'uniques_a','uniques-vaal-mod':'uniques_exceptional',
 'uniques-potential':'uniques_x','uniques-restricted':'uniques_x','uniques-exceptional':'uniques_exceptional',
 'uniques-unknown':'uniques_b','gold-huge-stacks':'gold_pilehuge','gold-large-stacks':'gold_pilehuge',
 'verisium-huge-stacks':'xeno_c','verisium-large-stacks':'xeno_d','verisium-normal-stacks':'xeno_d',
 'waystones-rare':'maps_deco2','waystones-other':'maps_deco2',
 'quest-items':'typebased_quest','trial-relics':'exotics_dtier'
}
function show(lines,key){
 const style=palette[key]
 if(!style||!style.every(s=>display.test(s)&&!s.includes('\n')))throw Error('Invalid filter style: '+key)
 return lines.concat(style.map(s=>'  '+s)).join('\n')
}
function baseLine(list){return '  BaseType == '+list.map(name=>'"'+name+'"').join(' ')}
function subset(lines,list,key){
 const blocks=[]
 for(let i=0;i<list.length;i+=16)blocks.push(show([...lines,baseLine(list.slice(i,i+16))],key))
 return blocks
}
// Splitting an exact BaseType list is a disjoint partition of one Compass rule.
// Keep all class, stack, tier, rarity, corruption and level tests on each copy.
function split(lines,index,table,fallback){
 const sets=new Map()
 for(const name of names(lines[index])){
   const key=table.get(name)||fallback
   if(!sets.has(key))sets.set(key,[])
   sets.get(key).push(name)
 }
 if(!sets.size)throw Error('Empty base list')
 if(sets.size===1)return show(lines,sets.keys().next().value)
 return Array.from(sets,([key,list])=>show(lines.map((l,i)=>i===index?baseLine(list):l),key)).join('\n\n')
}
function decorate(block){
 const lines=block.split('\n').filter(line=>!display.test(line.trim()))
 const head=lines[0],group=head.match(/\(([^()]+)\)$/)?.[1]
 const idx=lines.findIndex(s=>s.trimStart().startsWith('BaseType == '))
 const tag=head.match(/^Show # Compass ([SABCDE])$|([SABCDEF])-Tier /)
 if(tag){
   const tier=tag[1]||tag[2]
   if(head.includes('Uncut ')){
     if(block.includes('(Level 20)'))return show(lines,'apex_stier')
     return show(lines,block.includes('(Level 19)')?'typebased_gems1':'typebased_gems2')
   }
   const fallback=head.includes('Vault Keys')||head.includes('Map Fragments')?'fragments_a':defaultCurrency[tier]
   return idx<0?show(lines,fallback):split(lines,idx,items,fallback)
 }
 if(head.includes('Uniques')||block.includes('Rarity Unique')){
   const key=byGroup[group]||'uniques_a'
   if(idx>=0&&!head.includes('Mirrored Ring'))return split(lines,idx,uniques,key)
   return show(lines,key)
 }
 if(group==='identified-item-show-all')return lines.join('\n')
 if(block.includes('WaystoneTier >= 16'))return show(lines,'maps_specialb')
 if(block.includes('WaystoneTier >= 15')){
   // More specific copies keep every condition of the T15 rule.
   return [show([...lines,'  AnyEnchantment True'],'maps_specialb'),
     show([...lines,'  Corrupted True','  HasExplicitMod >=7 "a" "o" "e" "u" "i" "y"'],'maps_specialb'),
     show(lines,'maps_regularhighest')].join('\n\n')
 }
 if(block.includes('UnidentifiedItemTier >= 5')&&head==='Show'){
   const rare=block.includes('Rarity Rare')
   const premium=(rare?data.rare:data.magic).exotics_btier
   const rules=subset(lines,premium,'exotics_btier')
   if(rare)rules.push(show(lines.map(s=>s.trimStart().startsWith('Class == ')?'  Class == "Amulets" "Belts" "Rings"':s),'exotics_btier'))
   return [...rules,show(lines,'exotics_ctier')].join('\n\n')
 }
 if(block.includes('"Pinnacle Keys"')||block.includes('Class == "Tablet"')){
   return [...subset(lines,data.fragments,'apex_stier'),...subset(lines,data.items.fragments_b,'fragments_b'),
     show(lines,'fragments_a')].join('\n\n')
 }
 if(block.includes('"Expedition Logbook"'))return show(lines,'fragments_a')
 if(block.includes('"Djinn Barya"'))return split(lines,idx,new Map([['Djinn Barya','fragments_c']]),'fragments_a')
 if(block.includes('GemLevel >= 20'))return show(lines,'apex_stier')
 if(block.includes('Class == "Jewels"'))return show(lines,idx<0?'gear_jewelrare':'exotics_btier')
 if(block.includes('"Exalted Orb"'))return show(lines,'currency_d')
 if(block.includes('BaseType == "Gold"'))return show(lines,'gold_pilehuge')
 if(block.includes('BaseType == "Verisium"'))return show(lines,'xeno_d')
 if(head.includes('Exceptional'))return show(lines,'exotics_artifacthigh')
 if(head.includes('Key ('))return show(lines,'typebased_quest')
 if(head.includes('Jewellery Base Types'))return show(lines,'itemproperty_aecocraft')
 if(head.includes('T4 Magic'))return show(lines,'exotics_ctier')
 return show(lines,byGroup[group]||'exotics_btier')
}
function paint(text){
 return text.replace(/^Show\b[^\n]*(?:\n[ \t]+[^\n]+)*/gm,decorate)
}
function alwaysShow(){
 return [marker,'# Breach and Simulacrum Splinters | all stack sizes','',
   ...[20,8,4,2,1].map((size,i)=>show(['Show # Compass splinters','  Class == "Stackable Currency"',
     baseLine(splinters),...(size>1?['  StackSize >= '+size]:[])],'fragments_splinter'+(i+1))+'\n')].join('\n')+'\n'
}
module.exports={paint,alwaysShow,splinters,marker}
