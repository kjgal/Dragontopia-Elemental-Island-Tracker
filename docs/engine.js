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
 let d=s.direct, remain=d.seconds-elapsed(d,now);
 if(remain>0){if(full&&Math.abs((result.target??0)-(now+remain*1000))>120000){result.windows=[];result.nextOpen=null;result.nextClose=null;result.full=false;}result.state=d.kind==='close'?'open':'closed';result.target=now+remain*1000;result[d.kind==='close'?'nextClose':'nextOpen']=result.target;result.progress=1-remain/d.seconds;result.stale=(now-d.at)/1000>3600||!!d.pauseAt||!!s.needsSync||now<d.at}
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
// Server 6583, field observations through 2026-12-24. Bounds are empirical, not guarantees.
const FIELD={rate:110.5,minRate:109,maxRate:112,anchor:{g:game(176,'05:09'),at:Date.parse('2026-12-24T18:11:00Z'),source:'witnessed',uncertainty:60},close:[983,1010],open:[180,309]};
function fieldState(g){
 const t=mod(g,CYCLE),c=FIELD.close,o=FIELD.open.map(x=>x+DAY);
 return t>=c[0]&&t<=c[1]?'closing-window':t>c[1]&&t<o[0]?'closed':t>=o[0]&&t<=o[1]?'opening-window':'open';
}
function clockUncertainty(s,now){
 if(!s.sync)return Infinity;
 let elapsedSec=Math.abs(elapsed(s.sync,now)),drift=elapsedSec*(s.config?.research?1.5/109:0.005);
 return (s.sync.uncertainty??0)+drift;
}
// Fresh day reports constrain clock phase, not HH:MM. Rollover intervals give a much tighter anchor.
function reconcile(s,reading){
 const c=clock(s.config),prev=s.feed,at=reading.at;
 if(!c||prev&&at<=prev.at)return {};
 let patch={feed:{...reading,online:true},offline:false,feedIssue:false,needsSync:false};
 const prior=s.sync,delta=prev?at-prev.at:Infinity;
 const reset=prev&&(reading.day<prev.day||reading.day>prev.day+Math.ceil(delta/(c.total*1000))+1||reading.day===prev.day&&delta>c.total*1000);
 const start=c.toReal((reading.day-1)*DAY),end=start+c.total;
 if(prev&&reading.day===prev.day+1&&delta>0&&delta<=10*60000&&!s.offline&&!prior?.pauseAt){
  const b={day:reading.day,at:(prev.at+at)/2,uncertainty:delta/2000};
  let rate=s.autoRate;
  if(s.boundary&&b.day===s.boundary.day+1&&!s.configOverride){
   const measured=(b.at-s.boundary.at)/60000;
   if(measured>=109&&measured<=112)rate=measured;
  }
  return {...patch,boundary:b,autoRate:rate,sync:{g:(b.day-1)*DAY,at:b.at,source:'rollover',uncertainty:b.uncertainty,downtime:0},drift:false,direct:undefined};
 }
 const estimated=prior?c.toReal(prior.g)+elapsed(prior,at):NaN;
 const uncertainty=prior?clockUncertainty(s,at):Infinity;
 const low=Math.max(start,estimated-uncertainty),high=Math.min(end,estimated+uncertainty);
 if(!prior||reset||s.offline||prior.pauseAt||!Number.isFinite(estimated)||low>=high){
  return {...patch,boundary:undefined,direct:undefined,drift:!!prior,sync:{g:c.toGame((start+end)/2),at,source:'day-range',uncertainty:c.total/2,downtime:0}};
 }
 // Do not perpetually re-anchor a precise extrapolated reading just because the API has a new timestamp.
 if(estimated-uncertainty>=start&&estimated+uncertainty<=end)return patch;
 return {...patch,sync:{g:c.toGame((low+high)/2),at,source:'day-range',uncertainty:(high-low)/2,downtime:0},drift:estimated<start||estimated>=end,direct:undefined};
}
function fieldForecast(s,now){
 const c=clock(s.config);
 if(!s.sync||!c)return null;
 const r=predict({...s,open:null,close:null,direct:null},now),g=r.g,phase=mod(g,CYCLE),base=g-phase;
 const uncertainty=clockUncertainty(s,now),local=x=>now+(c.toReal(x)-c.toReal(g))*1000;
 const toWindow=(a,b)=>{const mid=(a+b)/2,extra=uncertainty*1000+Math.abs(local(mid)-now)*(s.config.research?1.5/109:0.005);return {early:local(a)-extra,late:local(b)+extra,mid:local(mid)}};
 const close0=base+FIELD.close[0],close1=base+FIELD.close[1],open0=base+DAY+FIELD.open[0],open1=base+DAY+FIELD.open[1];
 // The midpoint gives a useful countdown. Always expose the full uncertainty interval.
 const closeMid=(close0+close1)/2,openMid=(open0+open1)/2;
 const state=g<closeMid||g>=openMid?'open':'closed';
 const nextC=g<closeMid?close0:close0+CYCLE,nextO=g<openMid?open0:open0+CYCLE;
 // A clock or transition window straddling the present cannot substantiate either status.
 const rangeC=toWindow(close0,close1),rangeO=toWindow(open0,open1),prevO=toWindow(open0-CYCLE,open1-CYCLE),nextCWindow=toWindow(nextC,nextC+close1-close0),nextOWindow=toWindow(nextO,nextO+open1-open0);
 const inWindow=w=>w.early<=now&&w.late>=now;
 const witnessed=s.sync.source==='witnessed'&&now>=FIELD.anchor.at&&g>=FIELD.anchor.g&&g<game(178,'16:23');
 const transition=inWindow(rangeC)?'closing':(!witnessed&&(inWindow(rangeO)||inWindow(prevO)))?'opening':null;
 const targetWindow=transition==='closing'?rangeC:transition==='opening'?(inWindow(prevO)?prevO:rangeO):state==='open'?nextCWindow:nextOWindow;
 const activeClose=transition==='closing'?rangeC:nextCWindow,activeOpen=transition==='opening'?(inWindow(prevO)?prevO:rangeO):nextOWindow;
 const stale=!!s.needsSync||!!s.sync.pauseAt||!!s.offline||uncertainty>45*60||now<s.sync.at;
 const windows=[];for(let i=0;i<5;i++){const a=nextO+i*CYCLE,b=a+close0+CYCLE-open0;windows.push({day:display(a).day,openWindow:toWindow(a,a+open1-open0),closeWindow:toWindow(b,b+close1-close0)})}
 return {...r,state,transition,stale,full:true,field:true,uncertainty,target:Math.max(now,transition?targetWindow.late:targetWindow.mid),targetWindow,nextOpen:activeOpen.mid,nextClose:activeClose.mid,openWindow:activeOpen,closeWindow:activeClose,departure:activeClose.early-900000,windows};
}
const api={DAY,CYCLE,validClock,game,display,clock,elapsed,predict,mod,EST_OPEN,EST_DURATION,possiblePhases,hypothesis,scenarios,anchoredEstimate,FIELD,fieldState,fieldForecast,clockUncertainty,reconcile};
if(typeof module!=='undefined')module.exports=api;else root.Engine=api;
})(globalThis);
