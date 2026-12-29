import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker,{compact,normalize,ClockStore} from './index.mjs';
const NOW=Date.parse('2026-12-29T03:00:00Z'),name='EU-PVE-Dragontopia6583';
test('retains rollover boundaries and never fabricates clock time',()=>{
 const p=compact([[228,NOW-240000],[228,NOW-180000],[228,NOW-120000],[229,NOW-60000],[229,NOW]],NOW);
 assert.deepEqual(p,[[228,NOW-240000],[228,NOW-120000],[229,NOW-60000],[229,NOW]]);
 const row={SessionName:name+' - (v104.5)',DayTime:'229',LastUpdated:NOW,IP:'secret',NumPlayers:42};
 const v=normalize([row,{SessionName:'PVP-Dragontopia2000',DayTime:1,LastUpdated:NOW}],{servers:[{SessionName:name,LastUpdated:NOW-60000,readings:p.slice(0,3)}]},NOW);
 assert.equal(v.servers.length,1);assert.equal(v.servers[0].SessionName,name);assert.deepEqual(v.servers[0].readings,p.filter(([d,t])=>t!==NOW-180000));assert.equal(v.servers[0].IP,undefined);assert.equal(v.servers[0].NumPlayers,undefined);
});
test('rejects stale and malformed feed',()=>{
 assert.throws(()=>normalize([],null,NOW));assert.throws(()=>normalize([{SessionName:name,DayTime:228,LastUpdated:NOW-3600000}],null,NOW));
});
test('CORS and public read-only endpoint',async()=>{
 const mock={CLOCK:{idFromName:()=>1,get:()=>({fetch:async()=>Response.json({servers:[]})})}};
 const url='https://example.workers.dev/servers.json';
 const ok=await worker.fetch(new Request(url,{headers:{Origin:'https://kjgal.github.io'}}),mock);assert.equal(ok.status,200);assert.equal(ok.headers.get('Access-Control-Allow-Origin'),'https://kjgal.github.io');
 assert.equal((await worker.fetch(new Request(url,{method:'POST'}),mock)).status,405);
 assert.equal((await worker.fetch(new Request(url,{headers:{Origin:'https://elsewhere.example'}}),mock)).status,403);
});
test('stored fresh snapshot does not call upstream',async()=>{
 const v={collectedAt:Date.now(),servers:[]};const store=new ClockStore({storage:{get:async()=>v,put:async()=>{throw Error('unexpected write');}}});assert.deepEqual(await store.refresh(),v);
});
const other='EU-PVE-Dragontopia6584',row=(server,at,day=228,status)=>({SessionName:server,DayTime:day,LastUpdated:at,...(status?{status}:{})});
const poll=(time,old,online=true,day=228)=>normalize([row(other,time),...(online?[row(name,time,day)]:[])],old,time);
test('isolated disappearance becomes suspect, then likely offline after three healthy polls; resumes with bounded history',()=>{
 let p=poll(NOW,null);
 p=poll(NOW+120000,p,false);let r=p.servers.find(x=>x.SessionName===name);assert.equal(r.status,'suspect');assert.equal(r.LastUpdated,NOW);
 p=poll(NOW+240000,p,false);r=p.servers.find(x=>x.SessionName===name);assert.equal(r.status,'suspect');
 p=poll(NOW+360000,p,false);r=p.servers.find(x=>x.SessionName===name);assert.equal(r.status,'offline');assert.equal(r.outage.startEarliest,NOW);assert.equal(r.outage.startLatest,NOW+120000);assert.equal(r.outage.detectedAt,NOW+360000);
 p=poll(NOW+480000,p,true,227);r=p.servers.find(x=>x.SessionName===name);assert.equal(r.status,'online');assert.equal(r.DayTime,'227');assert.equal(r.outage,undefined);
 assert.equal(r.outages.length,1);assert.equal(r.outages[0].endEarliest,NOW+360000);assert.equal(r.outages[0].endLatest,NOW+480000);
 p=poll(NOW+600000,p,true,227);assert.equal(p.servers.find(x=>x.SessionName===name).outages.length,1);
});
test('single missing poll and globally unhealthy feed do not confirm outage',()=>{
 let p=poll(NOW,null);p=poll(NOW+120000,p,false);assert.equal(p.servers.find(x=>x.SessionName===name).status,'suspect');
 assert.throws(()=>normalize([],p,NOW+240000));
 p=poll(NOW+360000,p);assert.equal(p.servers.find(x=>x.SessionName===name).status,'online');assert.equal(p.servers.find(x=>x.SessionName===name).outages.length,0);
 const many=Array.from({length:10},(_,i)=>row('EU-PVE-Dragontopia'+(6500+i),NOW));
 const full=normalize(many,null,NOW);
 assert.throws(()=>normalize([row('EU-PVE-Dragontopia6500',NOW+120000)],full,NOW+120000),/incomplete/);
});
test('stalled timestamps are suspect and explicit fresh offline report pauses immediately',()=>{
 let p=poll(NOW,null);
 p=normalize([row(other,NOW+420000),row(name,NOW)],p,NOW+420000);assert.equal(p.servers.find(x=>x.SessionName===name).status,'suspect');
 p=normalize([row(other,NOW+540000),row(name,NOW+540000,228,'offline')],p,NOW+540000);const r=p.servers.find(x=>x.SessionName===name);assert.equal(r.status,'offline');assert.equal(r.outage.reason,'reported-offline');assert.equal(r.LastUpdated,NOW);
 // Old repeated listing cannot falsely resume an outage.
 p=normalize([row(other,NOW+600000),row(name,NOW)],p,NOW+600000);assert.equal(p.servers.find(x=>x.SessionName===name).status,'offline');
});
