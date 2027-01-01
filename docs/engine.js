/* All game-time values are minutes from day 1 midnight. Real time is seconds. */
(function(root){
const DAY=1440,CYCLE=3*DAY, mod=(n,d)=>((n%d)+d)%d;
const validClock=(d,t)=>Number.isSafeInteger(+d)&&+d>=1&&+d<=1000000&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const game=(d,t)=>(+d-1)*DAY+(+t.slice(0,2))*60+(+t.slice(3));
const display=g=>{let m=Math.floor(g+1e-7), p=mod(m,DAY);return {day:Math.floor(m/DAY)+1,time:String(Math.floor(p/60)).padStart(2,'0')+':'+String(p%60).padStart(2,'0')}};
function clock(config){
 if(!config||!(config.dayMinutes>0))return null;
 let dawn=config.dawn??0,dusk=config.dusk??DAY,day=config.dayMinutes*60,night=(config.nightMinutes||0)*60;
 if(!night){dawn=0;dusk=DAY}
 if(dawn<0||dusk>DAY||dusk<=dawn||((dusk-dawn===DAY)&&night))return null;
 let dr=day/(dusk-dawn),nr=night?night/(DAY-dusk+dawn):dr,total=day+night;
 function toReal(g){let n=Math.floor(g/DAY),p=mod(g,DAY);return n*total+Math.min(p,dawn)*nr+Math.max(0,Math.min(p,dusk)-dawn)*dr+Math.max(0,p-dusk)*nr}
 function toGame(r){let n=Math.floor(r/total),p=mod(r,total);return n*DAY+(p<dawn*nr?p/nr:p<dawn*nr+day?dawn+(p-dawn*nr)/dr:dusk+(p-dawn*nr-day)/nr)}
 return {toReal,toGame,total};
}
function elapsed(s,now){return (now-s.at)/1000-(s.downtime||0)-(s.pauseAt?Math.max(0,now-s.pauseAt)/1000:0)}
// Fit only a falling Shutdown countdown in the same uninterrupted session.
// HUD seconds are independent of the day clock. Never carry a rate into a new cycle.
function shutdownReading(previous,seconds,at){
 const next={kind:'close',seconds,at,downtime:0};
 if(!previous||previous.kind!=='close'||previous.pauseAt||previous.downtime||
    at<=previous.at||seconds>=previous.seconds||elapsed(previous,at)>=previous.seconds/(previous.rate||1))return next;
 const span=elapsed(previous,at),rate=(previous.seconds-seconds)/span;
 if(span>=300&&rate>=0.25&&rate<=1.25)next.rate=rate;
 else if(span<300&&previous.rate)next.rate=previous.rate;
 return next;
}
function predict(s,now){
 let c=clock(s.config),g=s.sync&&c?c.toGame(c.toReal(s.sync.g)+elapsed(s.sync,now)):s.sync?.g??null;
 let age=s.sync?(now-s.sync.at)/1000:Infinity, stale=age>3600||age<0||!!s.sync?.pauseAt||!!s.needsSync;
 let result={g,clockRuns:!!c,stale,windows:[],state:'unknown',target:null,nextOpen:null,nextClose:null,progress:0};
 const open=s.open?.g,close=s.close?.g;
 const length=Number.isFinite(open)&&Number.isFinite(close)?mod(close-open,CYCLE):null;
 let full=c&&s.sync&&Number.isFinite(open)&&length>0;
 const local=x=>now+(c.toReal(x)-c.toReal(g))*1000;
 if(full){
 let prev=open+Math.floor((g-open)/CYCLE)*CYCLE, end=prev+length, active=g<end;
 let next=prev+CYCLE;
 result.state=active?'open':'closed';result.target=local(active?end:next);
 result.nextOpen=local(next);result.nextClose=local(active?end:next+length);
 let start=active?prev:end, stop=active?end:next;
 result.progress=Math.max(0,Math.min(1,(c.toReal(g)-c.toReal(start))/(c.toReal(stop)-c.toReal(start))));
 for(let i=0;i<5;i++){let a=next+i*CYCLE;result.windows.push({day:display(a).day,open:local(a),close:local(a+length)})}
 result.full=true;
 }else if(c&&s.sync){
 for(const [key,point] of [['nextOpen',open],['nextClose',close]])if(Number.isFinite(point)){let n=point+(Math.floor((g-point)/CYCLE)+1)*CYCLE;result[key]=local(n)}
 }
 if(s.direct){
 let d=s.direct, rate=d.kind==="close"&&d.rate>0?d.rate:1, remain=d.seconds/rate-elapsed(d,now);
 if(remain>0){if(full&&Math.abs((result.target??0)-(now+remain*1000))>120000){result.windows=[];result.nextOpen=null;result.nextClose=null;result.full=false;}result.state=d.kind==='close'?'open':'closed';result.target=now+remain*1000;result[d.kind==='close'?'nextClose':'nextOpen']=result.target;result.progress=1-remain*rate/d.seconds;
 if(d.rate&&d.kind==='close'){
  result.rate=rate;result.hudSeconds=d.seconds-elapsed(d,now)*rate;
  result.nextOpen=null;result.windows=[];result.full=false;
 }
 result.direct=true;result.stale=!!d.pauseAt||!!s.offline||now<d.at}
 }
 return result;
}
// Community-derived, not verified on current Official PvE: noon to the midnight
// after the following day, i.e. 36 in-game hours. Each possible phase is retained.
const EST_OPEN=720,EST_DURATION=2160,EDGE_TOLERANCE=60;
function hypothesis(s,now,phase){
 const anchor=game(phase,'12:00'),candidate=predict({...s,direct:null,open:{g:anchor},close:{g:anchor+EST_DURATION}},now);
 return {...candidate,phase,assumed:true};
}
function possiblePhases(observations=[]){
 return [1,2,3].filter(phase=>observations.every(o=>{
  if(!Number.isFinite(o.g)||typeof o.open!=='boolean')return true;
  const t=mod(o.g-game(phase,'12:00'),CYCLE);
  // Allow an hour of game time around each modeled transition; do not
  // use borderline observations to eliminate candidates.
  if(Math.min(t,CYCLE-t,Math.abs(t-EST_DURATION))<=EDGE_TOLERANCE)return true;
  return (t<EST_DURATION)===o.open;
 }));
}
function anchoredEstimate(s,now){
 if(!s.sync||!clock(s.config))return null;
 const o=s.open?.g,c=s.close?.g,hasOpen=Number.isFinite(o),hasClose=Number.isFinite(c);
 if(hasOpen===hasClose)return null;
 const open=hasOpen?o:c-EST_DURATION,close=hasClose?c:o+EST_DURATION;
 return {...predict({...s,direct:null,open:{g:open},close:{g:close}},now),assumed:true,basis:'reported-phase'};
}
function scenarios(s,now){
 const phases=possiblePhases(s.mapObservations),candidates=phases.map(phase=>hypothesis(s,now,phase));
 const choice=phases.includes(s.assumedPhase)?s.assumedPhase:phases.length===1?phases[0]:null;
 return {phases,candidates,chosen:choice==null?null:candidates.find(c=>c.phase===choice),conflict:phases.length===0};
}
// Server 6583, field observations through 2027-01-01. Bounds are empirical, not guarantees.
// Preserve all direct map observations independently of timer reports.
const FIELD_OBSERVATIONS=[
 [152,'04:26',1],[154,'18:28',0],[155,'02:21',0],[155,'03:02',1],
 [157,'04:45',1],[163,'17:33',0],[164,'05:42',1],[167,'04:59',1],
 [169,'16:04',1],[169,'16:53',0],[170,'03:02',0],[170,'04:57',1],
 [175,'16:23',1],[175,'16:50',0],[176,'04:57',0],[176,'05:09',1],
 [178,'12:30',1],[228,'15:41',1]
].map(([day,time,open])=>({day,time,g:game(day,time),open:!!open,source:day===178?'independent-confirmation':day===228?'user-confirmed-open':'map'}));
const FIELD_TIMERS=[{day:177,time:'13:00',g:game(177,'13:00'),seconds:104*60+10,kind:'unverified',source:'player-report'},{day:228,time:'15:41',g:game(228,'15:41'),seconds:114*60+51,kind:'close',source:'player-chat-report',at:Date.parse('2026-12-29T02:47:00.703Z'),clockAt:Date.parse('2026-12-29T02:48:24.914Z'),uncertainty:120}];
// These are chat reports, not witnessed transitions. Photo timestamps bound
// when the report could have been made; only the last has a reported age.
FIELD_TIMERS.push(
 {day:236,time:'13:57',g:game(236,'13:57'),seconds:214*60,kind:'unverified',source:'player-chat-report',photoAt:1798566240486,reportAge:null,websiteMinutes:226},
 {day:239,seconds:197*60,kind:'unverified',source:'player-chat-report',photoAt:1798591532409,reportAge:null,websiteMinutes:199.5},
 {day:252,seconds:120*60,kind:'unverified',source:'player-chat-report',photoAt:1798681846405,reportAge:[30,60],websiteMinutes:130.33}
);
// Closing-day direct observations constrain the recurring transition. The timer
// is not a confirmed shield transition or a wall-clock anchor.
// This map check contradicts the old closed interval. It is neither an
// observed transition nor proof the shield stayed down continuously.
const mapCheck={day:262,time:'23:45',g:game(262,'23:45'),open:true,source:'map'};
// Upper bound only. The actual closure falls between these two checks.
const closedCheck={day:263,time:'04:34',g:game(263,'04:34'),open:false,source:'map'};
// Open by this reading. The player reported a recent opening, with no exact transition time.
const recentOpen={day:273,time:'02:16',g:game(273,'02:16'),open:true,source:'map',reportedOpeningAge:'a few minutes',photoAt:1798828141946};
// Direct HUD reading. The game clock was not visible in this photo.
FIELD_TIMERS.push({seconds:150*60+12,kind:'close',source:'shutdown-hud',photoAt:1798831631298});
// Approximate receipt time only. Do not infer a fixed timer rate from delivery times.
FIELD_TIMERS.push({seconds:142*60+3,kind:'close',source:'player-hud-report',receivedAt:Date.parse('2027-01-01T19:38:47Z'),reportAge:null});
// Minutes only, no exact seconds or measured sampling time.
FIELD_TIMERS.push({seconds:134*60,precision:'approximate-minute',kind:'close',source:'player-hud-report',receivedAt:1798833027229,reportAge:null});
FIELD_TIMERS.push({seconds:128*60+50,kind:'close',source:'player-hud-report',receivedAt:1798833480056,reportAge:null});
// Server 6583 only. Check both segments before using the longer baseline.
function cycleReading(now){
 const first=FIELD_TIMERS.find(x=>x.photoAt===1798831631298);
 const middle=FIELD_TIMERS.find(x=>x.receivedAt===1798832327000);
 const last=FIELD_TIMERS.find(x=>x.receivedAt===1798833480056);
 if(!first||!middle||!last||now<last.receivedAt)return null;
 const start=shutdownReading(null,first.seconds,first.photoAt);
 const mid=shutdownReading(start,middle.seconds,middle.receivedAt);
 const end=shutdownReading(mid,last.seconds,last.receivedAt);
 if(!mid.rate||!end.rate||Math.abs(mid.rate-end.rate)>0.05)return null;
 const fit=shutdownReading(start,last.seconds,last.receivedAt);
 return fit.rate&&elapsed(fit,now)<fit.seconds/fit.rate?fit:null;
}
const closingSamples=FIELD_OBSERVATIONS.filter(o=>mod(o.g,CYCLE)<DAY);
const FIELD={rate:110.5,minRate:109,maxRate:112,anchor:{g:game(176,'05:09'),at:Date.parse('2026-12-24T18:11:00Z'),source:'witnessed',uncertainty:60},latestAnchor:{g:game(228,'15:41'),at:Date.parse('2026-12-29T02:48:24.914Z'),source:'observed-clock',uncertainty:120},close:[
 Math.max(...closingSamples.filter(o=>o.open).map(o=>mod(o.g,DAY))),
 Math.min(...closingSamples.filter(o=>!o.open).map(o=>mod(o.g,DAY)))
],open:[180,309],observations:[...FIELD_OBSERVATIONS,mapCheck,closedCheck,recentOpen],mapCheck,closedCheck,timers:FIELD_TIMERS};
function timerAssessment(report=FIELD_TIMERS[0],config={dayMinutes:FIELD.rate,research:true}){
 const c=clock(config),base=report.g-mod(report.g,CYCLE),next=base+FIELD.close[0]+CYCLE*(mod(report.g,CYCLE)>=FIELD.close[0]?1:0);
 const end=next+FIELD.close[1]-FIELD.close[0],expiry=c.toGame(c.toReal(report.g)+report.seconds);
 const laterOpen=FIELD_OBSERVATIONS.find(o=>o.open&&o.g>report.g&&o.g<next&&o.day===display(next).day);
 return {expiry,expectedSeconds:[c.toReal(next)-c.toReal(report.g),c.toReal(end)-c.toReal(report.g)],
  impliedRate:[report.seconds/60*DAY/(end-report.g),report.seconds/60*DAY/(next-report.g)],
  contradictedIfClosure:!!laterOpen&&laterOpen.g>expiry,kind:report.kind,usedAsTransition:false};
}
// Reconcile only newer live readings; a historical snapshot must not rewind a newer observed clock.
function rateFraction(s){
 if(!s.config?.research)return 0.005;
 const rate=s.config.dayMinutes,b=s.config.rateBounds??s.rateBounds??[FIELD.minRate,FIELD.maxRate];
 return Math.max(0.005,Math.abs(rate-b[0])/rate,Math.abs(b[1]-rate)/rate);
}
// Keep wall-clock rollover intervals, not only their midpoint. A single
// surprising interval widens uncertainty; two consecutive compatible intervals
// are required before moving the rate away from the prior research range.
function learnRate(s,b){
 let previous=(s.rateHistory??[]).filter(x=>x.day<b.day&&Number.isFinite(x.at)&&Number.isFinite(x.uncertainty));
 if(s.boundary&&s.boundary.day===b.day-1&&!previous.some(x=>x.day===s.boundary.day))previous.push({...s.boundary,uncertainty:Number.isFinite(s.boundary.uncertainty)?s.boundary.uncertainty:300});
 previous.sort((a,z)=>a.day-z.day);
 if(previous.length&&previous.at(-1).day!==b.day-1)previous=[];
 const history=[...previous,b].slice(-5),intervals=[];
 for(let i=1;i<history.length;i++){
  const a=history[i-1],z=history[i],mid=(z.at-a.at)/60000,err=(a.uncertainty+z.uncertainty)/60;
  if(z.day===a.day+1&&mid>0&&mid-err>0)intervals.push({mid,lo:mid-err,hi:mid+err});
 }
 const priorRate=s.autoRate??FIELD.rate, priorBounds=s.rateBounds??[FIELD.minRate,FIELD.maxRate],last=intervals.at(-1);
 if(!last)return {rateHistory:history,autoRate:s.autoRate,rateBounds:s.rateBounds};
 let rate=priorRate,bounds=[Math.min(priorBounds[0],last.lo),Math.max(priorBounds[1],last.hi)];
 const recent=intervals.slice(-2);
 if(recent.length===2){
  const lo=Math.max(...recent.map(x=>x.lo)),hi=Math.min(...recent.map(x=>x.hi));
  if(lo<=hi){
   // A 2-day span supplies a less jitter-sensitive measurement.
   const a=history.at(-3),z=history.at(-1),mid=(z.at-a.at)/120000,err=(a.uncertainty+z.uncertainty)/120;
   const spanLo=Math.max(lo,mid-err),spanHi=Math.min(hi,mid+err);
   if(spanLo<=spanHi){rate=(spanLo+spanHi)/2;bounds=[Math.max(0.01,Math.min(spanLo,rate-1.5)),Math.max(spanHi,rate+1.5)];}
  }
 }else if(last.mid>=FIELD.minRate&&last.mid<=FIELD.maxRate)rate=last.mid;
 return {rateHistory:history,autoRate:rate,rateBounds:bounds};
}
// Recover independent midnight brackets from the rolling archive, even when
// the browser was closed during an outage. Never learn a day spanning downtime.
function archiveClock(s,readings,outages,reading){
 if(s.configOverride||s.offline||s.sync?.pauseAt||!reading||!Array.isArray(readings))return {};
 const rows=[...readings,[reading.day,reading.at]].filter(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&r[0]>=1&&Number.isFinite(r[1])&&r[1]<=reading.at&&r[1]>=reading.at-12*3600000).sort((a,b)=>a[1]-b[1]);
 const events=(outages??[]).filter(o=>validOutage(o)&&Number.isFinite(o.endLatest));
 const crosses=(a,b)=>events.some(o=>o.startEarliest<b&&o.endLatest>a);
 let brackets=[];
 for(let i=1;i<rows.length;i++){
  const [d0,t0]=rows[i-1],[d1,t1]=rows[i];
  if(d1<d0||d1>d0+1){brackets=[];continue}
  if(d1===d0+1&&t1>t0&&t1-t0<=600000&&!crosses(t0,t1))
   brackets.push({day:d1,at:(t0+t1)/2,uncertainty:(t1-t0)/2000});
 }
 const last=brackets.at(-1);
 if(!last||last.day!==reading.day||crosses(last.at-last.uncertainty*1000,reading.at))return {};
 const intervals=[];
 for(let i=1;i<brackets.length;i++){
  const a=brackets[i-1],b=brackets[i],mid=(b.at-a.at)/60000,err=(a.uncertainty+b.uncertainty)/60;
  if(b.day===a.day+1&&mid>0&&mid-err>0&&!crosses(a.at-a.uncertainty*1000,b.at+b.uncertainty*1000))
   intervals.push({mid,lo:mid-err,hi:mid+err});
 }
 const recent=intervals.slice(-3),old=Number.isFinite(s.autoRate)?s.autoRate:FIELD.rate;
 let rate=old,bounds=s.rateBounds??[FIELD.minRate,FIELD.maxRate];
 if(recent.length>=2){
  const mids=recent.map(x=>x.mid).sort((a,b)=>a-b);
  // A median resists one laggy day; two compatible days can establish a rate.
  if(mids.length===3)rate=mids[1];
  else if(mids[1]-mids[0]<=Math.max(5,mids[0]*0.08))rate=(mids[0]+mids[1])/2;
  bounds=[Math.min(rate-1.5,...recent.map(x=>x.lo)),Math.max(rate+1.5,...recent.map(x=>x.hi))];
 }else if(recent.length===1){
  const x=recent[0];if(x.mid>=FIELD.minRate&&x.mid<=FIELD.maxRate)rate=x.mid;
  bounds=[Math.min(bounds[0],x.lo,rate-1.5),Math.max(bounds[1],x.hi,rate+1.5)];
 }
 if(s.sync&&['manual','observed-clock','witnessed'].includes(s.sync.source)&&s.sync.at>last.at)return {};
 if(s.direct&&s.direct.at>=last.at)return {};
 return {autoRate:rate,rateBounds:bounds,boundary:last,rateHistory:brackets.slice(-5),
  sync:{g:game(last.day,'00:00'),at:last.at,source:'rollover',uncertainty:last.uncertainty,downtime:0},needsSync:false,drift:false};
}
function fieldState(g){
 const t=mod(g,CYCLE),c=FIELD.close,o=FIELD.open.map(x=>x+DAY);
 return t>=c[0]&&t<=c[1]?'closing-window':t>c[1]&&t<o[0]?'closed':t>=o[0]&&t<=o[1]?'opening-window':'open';
}
function clockUncertainty(s,now){
 if(!s.sync)return Infinity;
 let elapsedSec=Math.abs(elapsed(s.sync,now)),drift=elapsedSec*rateFraction(s);
 return (s.sync.uncertainty??0)+drift;
}
// Fresh day reports constrain clock phase, not HH:MM. Rollover intervals give a much tighter anchor.
function reconcile(s,reading){
 const c=clock(s.config),prev=s.feed,at=reading.at;
 if(!c||prev&&at<=prev.at||s.sync&&at<s.sync.at)return {};
 let patch={feed:{...reading,online:true},offline:false,feedIssue:false,needsSync:false};
 const prior=s.sync,delta=prev?at-prev.at:Infinity;
 const reset=prev&&(reading.day<prev.day||reading.day>prev.day+Math.ceil(delta/(c.total*1000))+1||reading.day===prev.day&&delta>c.total*1000);
 const start=c.toReal((reading.day-1)*DAY),end=start+c.total;
 if(prev&&reading.day===prev.day+1&&delta>0&&delta<=10*60000&&!s.offline&&!prior?.pauseAt){
  const b={day:reading.day,at:(prev.at+at)/2,uncertainty:delta/2000};
  const learned=s.configOverride?{}:learnRate(s,b);
  return {...patch,boundary:b,...learned,sync:{g:(b.day-1)*DAY,at:b.at,source:'rollover',uncertainty:b.uncertainty,downtime:0},drift:false};
 }
 const estimated=prior?c.toReal(prior.g)+elapsed(prior,at):NaN;
 const uncertainty=prior?clockUncertainty(s,at):Infinity;
 const low=Math.max(start,estimated-uncertainty),high=Math.min(end,estimated+uncertainty);
 if(!prior||reset||s.offline||prior.pauseAt||!Number.isFinite(estimated)||low>=high){
  return {...patch,boundary:undefined,...(reset||s.offline||prior?.pauseAt?{rateHistory:undefined,rateBounds:undefined,autoRate:undefined}:{}),...(s.offline||reset&&at>(s.direct?.at??0)?{direct:undefined}:{}),drift:!!prior,sync:{g:c.toGame((start+end)/2),at,source:'day-range',uncertainty:c.total/2,downtime:0}};
 }
 // Do not perpetually re-anchor a precise extrapolated reading just because the API has a new timestamp.
 if(estimated-uncertainty>=start&&estimated+uncertainty<=end)return patch;
 return {...patch,sync:{g:c.toGame((low+high)/2),at,source:'day-range',uncertainty:(high-low)/2,downtime:0},drift:estimated<start||estimated>=end};
}
// Cloudflare outage intervals contain bounds, not exact stop or restart times.
const validOutage=o=>o&&Number.isFinite(o.id)&&Number.isFinite(o.startEarliest)&&Number.isFinite(o.startLatest)&&o.startEarliest<=o.startLatest;
function pauseForOutage(s,o){
 if(!validOutage(o))return {};
 const at=(o.startEarliest+o.startLatest)/2;
 const patch={autoOutage:o,offline:true,needsSync:true,feedIssue:false,monitorState:'offline',boundary:undefined,rateHistory:undefined,direct:undefined};
 if(s.sync&&(!s.sync.pauseAt||s.autoOutage))patch.sync={...s.sync,pauseAt:Math.max(s.sync.at,at)};
 return patch;
}
function recoverOutages(s,outages,reading){
 const valid=(Array.isArray(outages)?outages:[]).filter(o=>validOutage(o)&&Number.isFinite(o.endEarliest)&&Number.isFinite(o.endLatest)&&o.endEarliest<=o.endLatest&&o.endLatest>=o.startLatest).sort((a,b)=>a.endLatest-b.endLatest);
 const handled=s.outageHandledAt??0,unseen=valid.filter(o=>o.endLatest>handled);
 const affected=unseen.filter(o=>!s.sync||o.endLatest>s.sync.at);
 const patch={monitorState:'online',autoOutage:undefined,outageHandledAt:Math.max(handled,...unseen.map(o=>o.endLatest)),offline:false,feedIssue:false};
 if(!affected.length&&!s.autoOutage)return {patch,skipBefore:0,changed:false};
 // Reset rollover brackets: never learn a slower clock from a shutdown or restart.
 Object.assign(patch,{boundary:undefined,rateHistory:undefined,feed:undefined,...(s.autoOutage||affected.some(o=>o.endLatest>(s.direct?.at??0))?{direct:undefined}:{}),needsSync:false});
 if(s.sync){
  let sync={...s.sync};if(s.autoOutage)delete sync.pauseAt;
  let extra=0,downtime=0;
  for(const o of affected){
   const start=(o.startEarliest+o.startLatest)/2;
   const end=Math.min(reading.at,(o.endEarliest+o.endLatest)/2);
   const overlap=Math.max(0,end-Math.max(start,sync.at));
   downtime+=overlap/1000;
   extra+=(o.startLatest-o.startEarliest+o.endLatest-o.endEarliest)/2000;
  }
  if(s.autoOutage&&!affected.some(o=>o.id===s.autoOutage.id)){
   // History expired or missing: use the fresh day only, not a guessed exact clock.
   const c=clock(s.config);
   if(c&&reading.at>=sync.at)sync={g:c.toGame(c.toReal(game(reading.day,'00:00'))+c.total/2),at:reading.at,source:'day-range',uncertainty:c.total/2,downtime:0};
  }else{
   sync.downtime=(sync.downtime||0)+downtime;
   sync.uncertainty=(sync.uncertainty??0)+extra;
  }
  patch.sync=sync;
 }
 return {patch,skipBefore:Math.max(reading.at,...affected.map(o=>o.endLatest)),changed:true};
}
function fieldForecast(s,now){
 const c=clock(s.config);
 if(!s.sync||!c)return null;
 const r=predict({...s,open:null,close:null,direct:null},now),measuredG=r.g;
 // The measured rate estimates HH:MM. Recent chat reports do not support
 // extrapolating that same variable rate to shield events. Use the historical
 // nominal clock as the point forecast from a genuine midnight, and include
 // the measured-clock alternative in the uncertainty window.
 const useNominal=s.config.research&&!s.configOverride&&s.sync.source==='rollover'&&!s.sync.pauseAt&&!s.offline&&!s.sync.downtime;
 const nominal=useNominal?clock({dayMinutes:FIELD.rate}):c;
 const g=useNominal?nominal.toGame(nominal.toReal(s.sync.g)+elapsed(s.sync,now)):measuredG;
 const phase=mod(g,CYCLE),base=g-phase;
 const uncertainty=clockUncertainty(s,now),local=x=>now+(nominal.toReal(x)-nominal.toReal(g))*1000;
 const measuredLocal=x=>now+(c.toReal(x)-c.toReal(measuredG))*1000;
 const toWindow=(a,b)=>{const mid=(a+b)/2,extra=uncertainty*1000+Math.abs(measuredLocal(mid)-now)*rateFraction(s);
  const nominalExtra=(s.sync.uncertainty??0)*1000+(Math.abs(elapsed(s.sync,now))*1000+Math.abs(local(mid)-now))*((FIELD.maxRate-FIELD.rate)/FIELD.rate);
  return {early:Math.min(local(a)-(useNominal?nominalExtra:extra),measuredLocal(a)-extra),late:Math.max(local(b)+(useNominal?nominalExtra:extra),measuredLocal(b)+extra),mid:local(mid)}};

 const close0=base+FIELD.close[0],close1=base+FIELD.close[1],open0=base+DAY+FIELD.open[0],open1=base+DAY+FIELD.open[1];
 // The midpoint gives a useful countdown. Always expose the full uncertainty interval.
 const closeMid=(close0+close1)/2,openMid=(open0+open1)/2;
 const state=g<closeMid||g>=openMid?'open':'closed';
 const nextC=g<closeMid?close0:close0+CYCLE,nextO=g<openMid?open0:open0+CYCLE;
 // A clock or transition window straddling the present cannot substantiate either status.
 const rangeC=toWindow(close0,close1),rangeO=toWindow(open0,open1),prevO=toWindow(open0-CYCLE,open1-CYCLE),nextCWindow=toWindow(nextC,nextC+close1-close0),nextOWindow=toWindow(nextO,nextO+open1-open0);
 const inWindow=w=>w.early<=now&&w.late>=now;
 const witnessed=s.sync.source==='witnessed'&&now>=FIELD.anchor.at&&g>=FIELD.anchor.g&&g<game(178,'00:00')+FIELD.close[0];
 const transition=inWindow(rangeC)?'closing':(!witnessed&&(inWindow(rangeO)||inWindow(prevO)))?'opening':null;
 const targetWindow=transition==='closing'?rangeC:transition==='opening'?(inWindow(prevO)?prevO:rangeO):state==='open'?nextCWindow:nextOWindow;
 const activeClose=transition==='closing'?rangeC:nextCWindow,activeOpen=transition==='opening'?(inWindow(prevO)?prevO:rangeO):nextOWindow;
 const stale=!!s.needsSync||!!s.sync.pauseAt||!!s.offline||uncertainty>45*60||now<s.sync.at;
 const windows=[];for(let i=0;i<5;i++){const a=nextO+i*CYCLE,b=a+close0+CYCLE-open0;windows.push({day:display(a).day,openWindow:toWindow(a,a+open1-open0),closeWindow:toWindow(b,b+close1-close0)})}
 return {...r,state,transition,stale,full:true,field:true,uncertainty,target:Math.max(now,transition?targetWindow.late:targetWindow.mid),targetWindow,nextOpen:activeOpen.mid,nextClose:activeClose.mid,openWindow:activeOpen,closeWindow:activeClose,departure:activeClose.early-900000,windows};
}
const api={shutdownReading,cycleReading,DAY,CYCLE,validClock,game,display,clock,elapsed,predict,mod,EST_OPEN,EST_DURATION,possiblePhases,hypothesis,scenarios,anchoredEstimate,FIELD,fieldState,fieldForecast,clockUncertainty,reconcile,timerAssessment,learnRate,rateFraction,pauseForOutage,recoverOutages,archiveClock};
if(typeof module!=='undefined')module.exports=api;else root.Engine=api;
})(globalThis);
