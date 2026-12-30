// Keep first-run defaults identical in the overlay and the native input handler.
(function(root){
'use strict'
const fresh={
 setupDone:false,build:'off',player:'',farm:'',guideHud:true,details:false,auto:true,autoUpdates:true,liveUpdates:true,
 smart:false,broaden:false,marketAuto:false,routeGuide:false,campaignGuide:false,
 passiveGuide:false,passivePlus:false,passiveWheel:false,passiveDrag:false,
 lootMode:'off',lootScope:'map',searchPreset:'',searchHotkey:false,
 highEndgame:false,filterReminders:false
}
function load(value){
 const saved=value&&typeof value==='object'&&!Array.isArray(value)?value:{}
 // A 1.30 or older profile has implicit defaults for the tree, HUD and F3.
 // Keep its exact settings, including explicit opt-outs and custom text.
 const legacy=!('setupDone' in saved)&&Object.keys(saved).length>0
 const existing=legacy?{
   setupDone:true,build:'',details:true,smart:true,broaden:true,marketAuto:true,
   routeGuide:true,campaignGuide:true,passiveGuide:true,passivePlus:true,
   passiveWheel:true,passiveDrag:true,lootMode:'map',searchPreset:'breach',
   searchHotkey:true,legacyGoal:true
 }:{}
 return {...fresh,...existing,...saved}
}
function searchOptions(farms,advisor){
 return [{id:'breach',name:'Breach · T15+',text:advisor.breachMaps.defaultText},
   ...farms.searches.map(([name,text])=>({id:name,name,text}))]
}
function search(p,farms,advisor){
 const preset=searchOptions(farms,advisor).find(o=>o.id===p.searchPreset)
 const custom=!advisor.breachError(p.breachSearch)&&p.breachSearch!==preset?.text
 const text=custom?p.breachSearch:preset?.text||''
 return {text,name:custom?'Custom search':preset?.name||'',preset:preset?.id||'',
   original:!custom&&preset?.id==='breach',enabled:!!text&&p.searchHotkey===true}
}
const neutral={id:'none',pool:'All tablets',goal:'No Atlas goal',rows:[],
 why:'Choose an Atlas goal to score tablets against its target rolls.'}
function goal(p,atlas,goals){
 return goals.find(g=>g.id===(p.farm||atlas))||(!p.farm&&p.legacyGoal?goals[0]:neutral)
}
const api={load,searchOptions,search,goal,neutral}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.CompassPreferences=api
})(globalThis)
