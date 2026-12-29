// Public, read-only relay of the official Wildcard roster. No credentials.
const SOURCE='https://cdn2.arkdedicated.com/servers/asa/officialserverlist.json';
const ORIGIN='https://kjgal.github.io';
const NAME=/^(?:[A-Z0-9]+-)*PVE-Dragontopia[0-9]+$/i;
const HISTORY=12*3600000, FRESH=90000;
function millis(v){
 if(typeof v==='number'||(typeof v==='string'&&/^\d+(\.\d+)?$/.test(v))){
  const n=Number(v);return Number.isFinite(n)?Math.round(n<1e11?n*1000:n):NaN;
 }
 return Date.parse(v);
}
export function compact(samples,now){
 const a=[...new Map(samples.filter(([d,t])=>Number.isInteger(d)&&d>0&&Number.isFinite(t)&&t>=now-HISTORY&&t<=now+60000).map(([d,t])=>[t,[d,t]])).values()].sort((a,b)=>a[1]-b[1]);
 // Preserve first and last sample of each consecutive day run, including rollbacks.
 const out=[];let first=null,last=null;
 for(const p of a){if(last&&p[0]!==last[0]){out.push(first);if(last!==first)out.push(last);first=null;}first??=p;last=p;}
 if(first){out.push(first);if(last!==first)out.push(last);}
 return out.slice(-48);
}
export function normalize(rows,old,now){
 if(!Array.isArray(rows))throw Error('Unexpected official feed');
 const prior=new Map((old?.servers??[]).map(x=>[x.SessionName.toLowerCase(),x])),result=new Map();
 for(const row of rows){
  const name=String(row.SessionName??row.Name??'').replace(/\s+-\s+\(v[^)]+\).*$/i,'').trim();if(!NAME.test(name))continue;
  const day=Number(row.DayTime??row.DayNumber),at=millis(row.LastUpdated);
  if(!Number.isInteger(day)||day<1||day>1000000||!Number.isFinite(at)||at<=0||at>now+60000)continue;
  const key=name.toLowerCase(),p=prior.get(key);
  if(result.get(key)?.LastUpdated>at)continue;
  if(p&&p.LastUpdated>at){result.set(key,p);continue;}
  result.set(key,{SessionName:name,DayTime:String(day),LastUpdated:at,status:row.status==='offline'?'offline':'online',readings:compact([...(p?.readings??[]),[day,at]],now)});
 }
 const servers=[...result.values()].sort((a,b)=>a.SessionName.localeCompare(b.SessionName));
 if(!servers.length||!servers.some(r=>now-r.LastUpdated<=15*60000))throw Error('Official feed unavailable or stale');
 return {source:'wildcard-cloudflare',collectedAt:now,servers};
}
const response=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export class ClockStore{
 constructor(state){this.storage=state.storage;this.snapshot=null;this.lastAttempt=0;this.inflight=null;}
 async refresh(){
  if(!this.snapshot)this.snapshot=await this.storage.get('snapshot')??null;
  if(this.inflight)return this.inflight;
  if(Date.now()-this.lastAttempt<FRESH)return this.snapshot;
  if(this.snapshot&&Date.now()-this.snapshot.collectedAt<FRESH)return this.snapshot;
  this.lastAttempt=Date.now();
  this.inflight=(async()=>{
   try{
    const upstream=await fetch(SOURCE,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)});
    if(!upstream.ok)throw Error('Official feed HTTP '+upstream.status);
    const updated=normalize(await upstream.json(),this.snapshot,Date.now());
    await this.storage.put('snapshot',updated);this.snapshot=updated;
   }catch(e){console.warn('Roster refresh failed:',String(e?.message??e).slice(0,120));}
   return this.snapshot;
  })().finally(()=>{this.inflight=null;});
  return this.inflight;
 }
 async fetch(){const value=await this.refresh();return value?response(value):response({error:'Official feed unavailable; retry later'},503);}
}
function stub(env){return env.CLOCK.get(env.CLOCK.idFromName('official-roster'));}
export default {
 async fetch(request,env){
  const url=new URL(request.url),origin=request.headers.get('Origin');
  if(url.pathname!=='/servers.json')return response({error:'Not found'},404);
  if(request.method!=='GET')return response({error:'Read-only endpoint'},405);
  if(origin&&origin!==ORIGIN)return response({error:'Origin not permitted'},403);
  let r;try{r=await stub(env).fetch('https://clock.internal/refresh');}catch{r=response({error:'Relay unavailable'},503);}
  const h=new Headers(r.headers);h.set('Access-Control-Allow-Origin',ORIGIN);h.set('Vary','Origin');return new Response(r.body,{status:r.status,headers:h});
 },
 async scheduled(event,env){const r=await stub(env).fetch('https://clock.internal/refresh');if(!r.ok)throw Error('Clock refresh failed');await r.arrayBuffer();}
};
