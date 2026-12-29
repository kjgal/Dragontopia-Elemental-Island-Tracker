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
