'use strict'
// Replay synthetic updater reports on a fixture. Never touches the player's filter.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {create}=require('./filter.cjs')
const local=path.join(__dirname,'test-output','price-watch'),documents=local
const folder=path.join(local,'My Games','Path of Exile 2')
const report=path.join(local,'PoE2-LootFilter','status.json')
const target=path.join(folder,'Fixture.filter'),cfg=path.join(folder,'poe2_production_Config.ini')
fs.mkdirSync(path.dirname(report),{recursive:true})
fs.mkdirSync(folder,{recursive:true})
const events=[],league='Example Trade',base=Date.UTC(2026,0,1)
const write=n=>{
 fs.writeFileSync(target,'# fixture '+n)
 fs.utimesSync(target,new Date(base+n*1000),new Date(base+n*1000))
}
const save=(n,status='updated',l=league)=>{
 fs.writeFileSync(report, JSON.stringify({league:l,status,filterWritten:new Date(base+n*1000).toISOString()}))
}
const pick=(name='Fixture.filter')=>fs.writeFileSync(cfg,'league_selected='+league+'\r\nitem_filter='+name+'\r\n')
const f=create({local,documents,send:s=>events.push(s)})
pick();write(10);save(10)
f.start()
try{
 f.sync()
 save(10,'unchanged');f.check()
 fs.writeFileSync(report,'{');f.check()
 save(11,'error');f.check()
 save(11);f.check()
 write(11);save(11,'updated','Standard');f.check()
 assert.deepEqual(events,[])
 save(11);f.check();f.check();f.focus()
 save(11,'unchanged');f.check()
 assert.deepEqual(events,['updated'])
 f.sent();f.focus()
 assert.deepEqual(events,['updated','sent'])
 write(12);save(12);f.sent();f.check()
 assert.equal(events.at(-1),'sent')
 assert.equal(events.length,3)
 pick('another.filter');write(13);save(13);f.check()
 assert.equal(events.length,3)
 pick();f.check();write(14);save(14,'unchanged');f.check()
 assert.equal(events.at(-1),'updated')
 pick('another.filter');f.focus()
 assert.equal(events.at(-1),'clear')
 assert.equal(events.length,5)
}finally{f.dispose()}
write(15);save(15);f.check()
assert.equal(events.length,5)
console.log('Passed baseline, duplicate suppression, unreadable data, stale writes, league, selected filter, missed writes, early reload and cleanup.')
const other=path.join(folder,'My leveling filter.filter')
const otherEvents=[]
const otherWatch=create({local,documents,send:s=>otherEvents.push(s)})
function edit(n){
 fs.writeFileSync(other,'# edit '+n)
 fs.utimesSync(other,new Date(base+n*1000),new Date(base+n*1000))
}
edit(30)
fs.writeFileSync(cfg,'league_selected=Standard\r\nitem_filter=My leveling filter.filter\r\n')
fs.writeFileSync(report,'{}')
otherWatch.start()
try{
 otherWatch.sync()
 assert.deepEqual(otherEvents,[])
 edit(31);otherWatch.check();otherWatch.check()
 assert.deepEqual(otherEvents,['updated'])
 pick('../elsewhere.filter');otherWatch.focus()
 edit(32);otherWatch.check()
 assert.deepEqual(otherEvents,['updated','clear'])
}finally{otherWatch.dispose()}
console.log('Passed a custom local filter, no price updater, a different league and an invalid path.')
