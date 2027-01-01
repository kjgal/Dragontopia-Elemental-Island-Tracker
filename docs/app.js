'use strict';
const E=Engine,$=id=>document.getElementById(id),KEY='dragontopia-elemental-island-beta-v1',DEFAULT='EU-PVE-Dragontopia6583',BASE_RATE=110.5,CLOUD_FEED='https://dragontopia-server-sync.kjgal.workers.dev/servers.json',FEED='https://raw.githubusercontent.com/kjgal/Dragontopia-Elemental-Island-Tracker/server-data/servers.json';
const defaultConfig={dayMinutes:BASE_RATE,research:true};
let selectedMapState=null,reportKind="open";
let db={server:DEFAULT,states:{}},knownServers=[DEFAULT],busy=false,lastFetch=0,demo='live',obsKind='close',clockModel='uniform',autoMessage='Checking the public server feed…';
try{let data=JSON.parse(localStorage.getItem(KEY));if(data&&typeof data.server==='string'&&data.states)db=data}catch{}
const state=()=>{let s=db.states[db.server]??={};if(db.server===DEFAULT&&(s.fieldVersion??0)<2){s.fieldVersion=2;const latest=E.FIELD.latestAnchor;if((!s.sync||s.sync.at<latest.at)&&(!s.direct||s.direct.at<latest.at)){s.sync={...latest,downtime:0};for(const key of ['autoRate','rateHistory','rateBounds','boundary','feed','direct'])delete s[key];s.needsSync=false;s.drift=false;s.offline=false;}delete s.assumedPhase;s.companionPreview??=true;}return s};const cfg=s=>s.config||(Number.isFinite(s.autoRate)?{dayMinutes:s.autoRate,research:true,rollover:true,rateBounds:s.rateBounds}:{...defaultConfig,rateBounds:s.rateBounds});const effective=s=>({...s,config:cfg(s),configOverride:!!s.config});function save(){try{localStorage.setItem(KEY,JSON.stringify(db))}catch{$('saveNote').textContent='Storage unavailable.'}}
const text=(id,v)=>$(id).textContent=v;const show=(id,b)=>$(id).hidden=!b;
const fmt=t=>t==null?'—':new Intl.DateTimeFormat(undefined,{weekday:'short',hour:'numeric',minute:'2-digit',month:'short',day:'numeric'}).format(t);
const fmtRange=w=>w?fmt(w.early)+' – '+(new Date(w.early).toDateString()===new Date(w.late).toDateString()?fmtTime(w.late):fmt(w.late)):'—';const fmtTime=t=>new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(t);
const duration=ms=>{let n=Math.max(0,Math.ceil(ms/1000));return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(v=>String(v).padStart(2,'0')).join(':')};
const phase=o=>o&&Number.isFinite(o.g)?'Day '+E.display(o.g).day+' · '+E.display(o.g).time:'Not recorded';
const nameValid=n=>/^(?:[A-Z0-9]+-)*PVE-Dragontopia[0-9]+$/i.test(n);
function showDialog(id){let d=$(id);if(!d.open){d.showModal();document.body.style.overflow='hidden'}}function closeDialog(d){d.close();if(!document.querySelector('dialog[open]'))document.body.style.overflow=''}
document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))document.body.style.overflow='' });d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(d)}})});
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>closeDialog(b.closest('dialog'))));
function selectGroup(id,v,fn){let group=$(id);group.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.value===v));b.onclick=()=>{group.querySelectorAll('button').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));fn(b.dataset.value)}})}
for(let id of ['time','obsTime','dawn','dusk','mapTime','reportTime'])$(id).addEventListener('input',e=>{let n=e.target.value.replace(/\D/g,'').slice(0,4);e.target.value=n.length>2?n.slice(0,2)+':'+n.slice(2):n});
function renderServers(){let q=$('serverSearch').value.trim().toLowerCase();let names=[...new Set([db.server,DEFAULT,...Object.keys(db.states),...knownServers])].filter(n=>!q||n.toLowerCase().includes(q));let frag=document.createDocumentFragment();for(let n of names.slice(0,100)){let b=document.createElement('button');b.type='button';b.textContent=n;b.setAttribute('aria-pressed',String(n===db.server));b.onclick=()=>chooseServer(n);frag.append(b)}if(!names.length){let p=document.createElement('p');p.className='muted';p.textContent='No matching server. Enter its exact name below.';frag.append(p)}$('servers').replaceChildren(frag)}
function chooseServer(n){if(!nameValid(n)){text('serverError','Enter a valid Official PvE Dragontopia name.');return}db.server=n;demo='live';save();loadSettings();closeDialog($('serverDialog'));lastFetch=0;fetchServer(true);render()}
$('serverBtn').onclick=()=>{$('serverSearch').value='';$('serverInput').value=db.server;renderServers();showDialog('serverDialog')};$('serverSearch').oninput=renderServers;$('serverForm').onsubmit=e=>{e.preventDefault();chooseServer($('serverInput').value.trim())};
$('syncBtn').onclick=()=>{let s=state(),p=s.sync?E.display(E.predict(effective(s),Date.now()).g):null;$('day').value=s.feed&&Date.now()-s.feed.at<15*60000?s.feed.day:p?.day??'';$('time').value='';text('syncError','');text('autoMsg',autoMessage);showDialog('syncDialog')};
$('settings').onclick=()=>{loadSettings();showDialog('settingsDialog')};
function setSync(g,now,source='manual',uncertainty=0){let s=state(),old=s.sync,c=E.clock(cfg(s));if(old){let prediction=c.toGame(c.toReal(old.g)+E.elapsed(old,now));let drift=Math.abs(c.toReal(g)-c.toReal(prediction));if(old.pauseAt||drift>120){if(old.pauseAt)delete s.direct;s.drift=true}if(source==='manual'&&old.source==='manual')s.previousSync={...old}}
 s.sync={g,at:now,downtime:0,source,uncertainty};s.needsSync=false;save();
}
$('syncForm').onsubmit=e=>{e.preventDefault();let d=$('day').value,t=$('time').value;if(!E.validClock(d,t)){text('syncError','Enter a positive day and 24-hour time, e.g. 14:30.');return}let s=state();setSync(E.game(d,t),Date.now());s.drift=false;save();demo='live';closeDialog($('syncDialog'));render()};
function sampleTime(raw){if(typeof raw==='string'&&/^\d+$/.test(raw))raw=+raw;if(typeof raw==='number')return raw<1e11?raw*1000:raw;return Date.parse(raw)}
function parseDay(row){let d=row.DayTime??row.DayNumber??row.day_number;return /^\d+$/.test(String(d))&&+d>=1&&+d<=1000000?+d:null}
function sample(row,now){let d=parseDay(row),at=sampleTime(row.LastUpdated??row.last_updated??row.last_seen);if(!d||!Number.isFinite(at)||at>now+60000||now-at>15*60000)return null;return {day:d,at}}
function cycleDayDistance(g,day){const a=(day-1)*1440,b=a+1440;return g<a?a-g:g>=b?g-b:0}
function applyReading(s,reading,now){Object.assign(s,E.reconcile(effective(s),reading));save()}
async function fetchServer(force=false){
 if(busy||(!force&&Date.now()-lastFetch<90000))return;busy=true;lastFetch=Date.now();let server=db.server;
 autoMessage='Checking official server list…';text('autoMsg',autoMessage);$('autoSync').disabled=true;
 try{
 let best=null,known=new Set();
 for(const [url,label] of [[CLOUD_FEED,'Cloudflare'],[FEED,'GitHub backup'],['./servers.json','bundled backup']]){
  try{
   const res=await fetch(url+'?v='+Math.floor(Date.now()/90000),{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!res.ok)continue;
   const payload=await res.json();if(!Array.isArray(payload.servers))continue;
   const matches=payload.servers.map(row=>({row,name:String(row.SessionName??row.Name??'').replace(/\s+-\s+\(v[^)]+\).*$/i,'').trim()})).filter(x=>nameValid(x.name));
   matches.forEach(x=>known.add(x.name));
   const entry=matches.find(x=>x.name.toLowerCase()===server.toLowerCase()),stamp=entry?sampleTime(entry.row.LastUpdated??entry.row.last_updated??entry.row.last_seen):NaN;
   const now=Date.now(),healthVersion=label==='Cloudflare'&&payload.schema===2,health=healthVersion&&Number.isFinite(payload.collectedAt)&&now-payload.collectedAt<=5*60000&&payload.collectedAt<=now+60000&&entry&&Number.isFinite(entry.row.checkedAt)&&Math.abs(entry.row.checkedAt-payload.collectedAt)<=1000;
   // A fresh Cloudflare health decision takes precedence over a stale backup roster.
   if(health&&['offline','suspect'].includes(entry.row.status)){best={entry,stamp,label,health,healthVersion};break;}
   if(!best||entry&&(!best.entry||Number.isFinite(stamp)&&(!Number.isFinite(best.stamp)||stamp>best.stamp)))best={entry,stamp,label,health,healthVersion};
   if(entry&&sample(entry.row,now)&&(!healthVersion||health)){best={entry,stamp,label,health,healthVersion};break;}
  }catch{/* Try the next public snapshot on failure or stale data. */}
 }
 if(!best)throw Error('All public snapshots unavailable');
 knownServers=[...known];if($('serverDialog').open)renderServers();
 if(server!==db.server)return;
 const {entry,label,health,healthVersion}=best,s=state(),now=Date.now();
 if(!entry){autoMessage='Server not present in the official list. This does not confirm downtime.';s.feedIssue=true;save()}
 else if(health&&entry.row.status==='offline'&&entry.row.outage){
  Object.assign(s,E.pauseForOutage(effective(s),entry.row.outage));save();
  autoMessage=entry.row.outage.reason==='reported-offline'?'Cloudflare · Server reported offline. Clock paused.':'Cloudflare · Likely server outage. Clock paused; waiting for recovery.';
 }else if(health&&entry.row.status==='suspect'){
  s.monitorState='suspect';s.feedIssue=true;save();autoMessage='Cloudflare · Connection uncertain. Checking again before pausing.';
 }else{
  const reading=healthVersion&&!health?null:sample(entry.row,now);
  if(!reading){s.feedIssue=true;save();autoMessage='Server snapshot is stale. Saved estimate continues unless already paused.';}
  else if(s.autoOutage&&(!health||entry.row.status!=='online')){
   s.feedIssue=true;save();autoMessage='Clock remains paused; awaiting a fresh Cloudflare recovery reading.';
  }else if(entry.row.status==='offline'){
   s.feedIssue=true;s.monitorState='suspect';save();autoMessage='Backup reports offline; awaiting Cloudflare confirmation.';
  }else{
   if(s.sync?.pauseAt&&!s.autoOutage){s.feed={...reading,online:true};s.feedIssue=false;save();autoMessage=label+' · Server listed online; manual pause remains active.';return;}
   let recovered=false,skipBefore=0;
   if(health&&entry.row.status==='online'){
    const recovery=E.recoverOutages(effective(s),entry.row.outages,reading);Object.assign(s,recovery.patch);recovered=recovery.changed;skipBefore=recovery.skipBefore;
   }else if(!s.autoOutage)s.monitorState='online';
   for(const item of entry.row.readings??[]){const [day,at]=item;if(Number.isInteger(day)&&day>=1&&day<=1000000&&Number.isFinite(at)&&at>Math.max(skipBefore,s.feed?.at??0,s.sync?.at??0)&&at<reading.at&&at>=now-12*3600000)applyReading(s,{day,at},now)}
   applyReading(s,reading,now);
   if(health&&entry.row.status==='online')Object.assign(s,E.archiveClock(effective(s),entry.row.readings,entry.row.outages,reading));
   s.feedIssue=false;save();
   autoMessage=label+' · '+(recovered?'Server recovered; clock recalibrated.':s.sync?.source==='rollover'?'Clock estimated from rollover.':s.sync?.source==='day-range'?'Clock range automatically corrected.':'Saved clock cross-checked.');
  }
 }
 }catch{if(server===db.server){state().feedIssue=true;save();autoMessage='Server snapshot unavailable. Saved estimate continues; manual sync is optional.'}}
 finally{busy=false;$('autoSync').disabled=false;text('autoMsg',autoMessage);render();if(server!==db.server)fetchServer(true)}
}
$('autoSync').onclick=()=>fetchServer(true);
function loadSettings(){let s=state(),c=cfg(s);clockModel=c.nightMinutes?'segmented':'uniform';$('rate').value=c.dayMinutes;$('nightRate').value=c.nightMinutes??'';$('dawn').value=c.nightMinutes?E.display(c.dawn).time:'';$('dusk').value=c.nightMinutes?E.display(c.dusk).time:'';selectGroup('clockOptions',clockModel,v=>{clockModel=v;toggleClock()});toggleClock();selectGroup('obsOptions',obsKind,v=>{obsKind=v;toggleObs()});toggleObs();selectGroup('demoOptions',demo,v=>{demo=v;render()});text('openPhase',phase(s.open));text('closePhase',phase(s.close))}
function toggleClock(){let b=clockModel==='segmented';show('nightFields',b);$('nightRate').required=b;$('dawn').required=b;$('dusk').required=b;let l=$('rateLabel');l.firstChild.textContent=b?'Real minutes of daylight':'Real minutes per full day'}
function toggleObs(){let b=['open','close'].includes(obsKind);show('timerFields',b);$('mins').required=b;$('secs').required=b}
$('obsForm').onsubmit=e=>{e.preventDefault();let s=state(),now=Date.now(),timer=['open','close'].includes(obsKind),kind=obsKind==='open'||obsKind==='opened'?'open':'close',d=$('obsDay').value,t=$('obsTime').value,has=d!==''||t!=='',seconds=+$('mins').value*60+ +$('secs').value;
 if(has&&!E.validClock(d,t)||!timer&&!has){text('obsError','Enter the observed game day and time.');return}
 if(timer&&($('mins').value.trim()===''||$('secs').value.trim()===''||!Number.isFinite(seconds)||seconds<=0||+ $('secs').value>59||seconds>604800)){text('obsError','Enter a valid positive timer, with seconds from 0–59.');return}
 let g=has?E.game(d,t):null,c=E.clock(cfg(s));
 const shutdown=timer&&kind==='close',previous=s.direct;
 if(has){setSync(g,now);if(!shutdown)s[kind]={g:timer?c.toGame(c.toReal(g)+seconds):g,at:now,method:timer?'timer':'transition'}}
 if(timer)s.direct=shutdown?E.shutdownReading(previous,seconds,now):{kind,seconds,at:now,downtime:0};else delete s.direct;
 s.lastObservation=now;
 s.needsSync=false;s.drift=false;save();demo='live';text('obsError','Observation saved.');render()
};
$('speedForm').onsubmit=e=>{e.preventDefault();let d=+$('rate').value,n=+$('nightRate').value,a=$('dawn').value,b=$('dusk').value;let c={dayMinutes:d};if(!(d>0&&d<=14400)){text('speedError','Enter a valid positive duration.');return}if(clockModel==='segmented'){if(!(n>0&&n<=14400)||!E.validClock(1,a)||!E.validClock(1,b)||E.game(1,a)>=E.game(1,b)){text('speedError','Enter night duration and dawn before dusk.');return}Object.assign(c,{nightMinutes:n,dawn:E.game(1,a),dusk:E.game(1,b)})}state().config=c;state().needsSync=!!state().sync;save();text('speedError','Speed saved. Resynchronize the clock.');render()};
$('measure').onclick=()=>{let s=state(),a=s.previousSync,b=s.sync;if(!a||!b||b.source!=='manual'||b.g<=a.g||a.pauseAt||a.downtime||b.at-a.at<60000){text('speedError','Two increasing manual readings at least a minute apart, without downtime, are needed.');return}let rate=(b.at-a.at)/60000*1440/(b.g-a.g);if(!Number.isFinite(rate)||rate<=0||rate>14400){text('speedError','Invalid measurement.');return}$('rate').value=rate.toFixed(2);clockModel='uniform';selectGroup('clockOptions',clockModel,v=>{clockModel=v;toggleClock()});toggleClock();text('speedError','Estimated '+rate.toFixed(2)+' min/day. Save if suitable.')};
$('defaultSpeed').onclick=()=>{delete state().config;delete state().autoRate;delete state().rateHistory;delete state().rateBounds;state().needsSync=!!state().sync;save();loadSettings();text('speedError','Research estimate restored. Resynchronize to update.')};
$('outageForm').onsubmit=e=>{e.preventDefault();let s=state(),items=[s.sync,s.direct].filter(Boolean),sec=+$('outage').value*60,now=Date.now();if(!items.length||!(sec>0)||items.some(x=>sec>E.elapsed(x,now))){text('outageError','Outage must fit within elapsed saved clock or timer.');return}items.forEach(x=>x.downtime=(x.downtime||0)+sec);s.needsSync=true;save();text('outageError','Downtime applied. Resync to check for rollback.');render()};
$('pause').onclick=()=>{let s=state(),now=Date.now(),items=[s.sync,s.direct].filter(Boolean);if(!items.length){text('outageError','No reading to pause.');return}if(items.some(x=>x.pauseAt)){for(let x of items)if(x.pauseAt){x.downtime=(x.downtime||0)+(now-x.pauseAt)/1000;delete x.pauseAt}text('outageError','Server resumed. Resync.')}else{items.forEach(x=>x.pauseAt=now);text('outageError','Clock paused. Mark online once restored.')}s.needsSync=true;save();render()};
$('reset').onclick=()=>showDialog('confirmDialog');$('confirmReset').onclick=()=>{delete db.states[db.server];state();save();demo='live';closeDialog($('confirmDialog'));closeDialog($('settingsDialog'));render()};
$('showDemo').onclick=()=>closeDialog($('settingsDialog'));
$('companionToggle').onclick=()=>{state().companionPreview=!state().companionPreview;save();render()};
let installEvent;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;show('install',true)});$('install').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;show('install',false)}};
$('notify').onclick=async()=>{try{const p=await Notification.requestPermission();state().notifications=p==='granted';save();text('notifyMsg',p==='granted'?'Alerts enabled when the app is running.':'Permission not granted.')}catch{text('notifyMsg','Notifications unavailable.')}};
function scenarioTitle(phase){return phase===1?'Day 1, 4, 7…':phase===2?'Day 2, 5, 8…':'Day 3, 6, 9…'}
function populateScenarios(){
 const s=state(),now=Date.now(),sc=E.scenarios(effective(s),now),list=$('candidateList');list.replaceChildren();
 for(const cand of sc.candidates){
  const b=document.createElement('button');b.className='candidate';b.type='button';b.setAttribute('aria-pressed',String(sc.chosen?.phase===cand.phase));
  const title=document.createElement('strong');title.textContent=scenarioTitle(cand.phase)+(cand.phase===1?' · legacy Day 4 hypothesis':'');
  const info=document.createElement('span');info.textContent=cand.g==null?'Sync game clock to see local forecast':(cand.state==='open'?'Would be open · closes ':'Would be closed · opens ')+fmt(cand.target)+(cand.stale?' · clock stale':'');
  b.append(title,info);b.onclick=()=>{s.assumedPhase=cand.phase;save();populateScenarios();render()};list.append(b)
 }
 if(sc.conflict){const p=document.createElement('p');p.className='message';p.textContent='Observations conflict with all three modeled phases. Noon or duration may be wrong. No hypothesis selected.';list.append(p)}
 text('mapHistory',(s.mapObservations?.length||0)+' map observations saved · '+sc.phases.length+' possible '+(sc.phases.length===1?'phase':'phases')+' remaining.');
 $('clearMap').disabled=!s.assumedPhase&&!s.mapObservations?.length;
}
$('forecastBtn').onclick=()=>{const s=state(),r=E.predict(effective(s),Date.now()),p=r.g==null?null:E.display(r.g);$('mapDay').value=p?.day??'';$('mapTime').value=p?.time??'';selectedMapState=null;for(const id of ['mapOpen','mapClosed'])$(id).setAttribute('aria-pressed','false');text('mapError','');selectGroup('reportOptions',reportKind,v=>reportKind=v);text('reportError','');populateScenarios();showDialog('forecastDialog')};
for(const [id,isOpen] of [['mapOpen',true],['mapClosed',false]])$(id).onclick=()=>{selectedMapState=isOpen;for(const id2 of ['mapOpen','mapClosed'])$(id2).setAttribute('aria-pressed',String(id2===id))};
$('compareAll').onclick=()=>{delete state().assumedPhase;save();populateScenarios();render()};
$('mapForm').onsubmit=e=>{e.preventDefault();const d=$('mapDay').value,t=$('mapTime').value;if(!E.validClock(d,t)||selectedMapState===null){text('mapError','Enter the observed game day and time, and choose a clearly visible map state.');return}const s=state();s.mapObservations??=[];s.mapObservations.push({g:E.game(d,t),open:selectedMapState,at:Date.now()});s.mapObservations=s.mapObservations.slice(-30);if(!E.possiblePhases(s.mapObservations).includes(s.assumedPhase))delete s.assumedPhase;save();text('mapError','Map observation saved. Assumptions are still unverified.');populateScenarios();render()};
$('clearMap').onclick=()=>{delete state().mapObservations;delete state().assumedPhase;save();populateScenarios();render();text('mapError','Map observations and selected hypothesis cleared.')};
$('reportForm').onsubmit=e=>{e.preventDefault();const d=$('reportDay').value,t=$('reportTime').value;if(!E.validClock(d,t)){text('reportError','Enter a positive day and 24-hour game time.');return}const s=state(),g=E.game(d,t);s[reportKind]={g,at:Date.now(),method:'reported'};delete s.direct;save();text('reportError','Report saved. Clock unchanged. Forecast remains estimated.');render()};
let lastAlert='';function alertUser(s,r,band){if(s.autoOutage||s.monitorState==='suspect'||r.assumed||s.open?.method==='reported'||s.close?.method==='reported'||!band||!s.notifications||r.stale||demo!=='live'||!('Notification'in window)||Notification.permission!=='granted')return;let key=db.server+':'+Math.round(r.nextClose/60000)+':'+band;if(key===lastAlert)return;lastAlert=key;navigator.serviceWorker?.ready.then(reg=>reg.showNotification('Elemental Island · '+band+' minute warning',{body:'Predicted closure approaching. Verify the shield and leave early.',tag:'shield-warning',icon:'icon-192.png'})).catch(()=>{})}
$('stillOpenBtn').onclick=()=>{
 const s=state(),now=Date.now(),r=E.fieldForecast(effective(s),now);
 if(!r||r.state!=='closed'||r.transition)return;
 s.openCheck={at:now,until:r.openWindow.early};
 save();render();
};
$('shutdownBtn').onclick=()=>{
 loadSettings();showDialog('settingsDialog');
 const panel=$('obsForm').closest('details');
 panel.open=true;
 $('obsOptions').querySelector('[data-value="close"]').click();
 for(const id of ['obsDay','obsTime','mins','secs'])$(id).value=id==='secs'?'0':'';
 $('mins').focus();
 panel.scrollIntoView({block:'center'});
};
function render(){let now=Date.now(),s=state();
 if(db.server===DEFAULT&&demo==='live'&&!s.cycle273Checked){
  const fit=E.cycleReading(now);
  if(fit){
   s.cycle273Checked=true;
   if(!s.offline&&!s.autoOutage&&!s.sync?.pauseAt&&!s.direct?.pauseAt&&
      Math.max(s.outageHandledAt||0,s.direct?.at||0,s.lastObservation||0,s.open?.at||0,s.close?.at||0)<fit.at)s.direct=fit;
   save();
  }
 }
 let actual=E.predict(effective(s),now),sc=E.scenarios(effective(s),now),anchored=E.anchoredEstimate(effective(s),now),field=db.server===DEFAULT?E.fieldForecast(effective(s),now):null,r=(actual.direct&&!actual.stale?actual:null)??field??(actual.target==null&&actual.g!=null?(anchored??sc.chosen??actual):actual),paused=!!(s.autoOutage||s.sync?.pauseAt||s.direct?.pauseAt),remain=r.target==null?null:r.target-now,warningRemain=r.field?r.closeWindow.early-now:remain,band=(r.state==='open'||r.transition==='closing')&&warningRemain!==null&&warningRemain<=900000?warningRemain<=300000?5:warningRemain<=600000?10:15:null;
 const comparing=!field&&actual.target==null&&!r.assumed&&actual.g!=null&&!paused&&sc.candidates.length>0, nextPossible=comparing?Math.min(...sc.candidates.map(c=>c.nextOpen??Infinity)):null;
 show('forecastBtn',demo==='live'&&(!field&&(!actual.full||r.assumed)));text('forecastBtn',r.assumed?'✧ Review active hypothesis':'✧ Explore estimated cycles');
 let status=paused?'Server offline':r.state==='open'?'Shield down · estimated':r.state==='closed'?'Shield up · estimated':'Status unverified';let scene=r.state==='open'?band===5?'imminent':band?'closing':'open':r.state==='closed'?remain!==null&&remain<900000?'opening':'closed':'unknown';
 if(r.field&&r.transition){status=r.transition==='closing'?'Estimated closing window':'Estimated opening window';scene=r.transition==='closing'?'imminent':'opening'}if(r.assumed)status=r.basis==='reported-phase'?(r.state==='open'?'Estimated · shield down':'Estimated · shield up'):(r.state==='open'?'Hypothesis · shield down':'Hypothesis · shield up');else if(comparing)status='Opening phase unknown';
 if(paused||r.stale&&r.target!=null){status=paused?(s.autoOutage?(s.autoOutage.reason==='reported-offline'?'Server reported offline':'Likely server offline'):'Server paused'):r.field?'Low-confidence estimate':'Prediction needs sync';if(!r.field||paused)scene='unknown'}
 if(demo!=='live'){scene=demo;status={open:'Island open',closed:'Shield active',opening:'Opening soon',closing:'Closing soon',imminent:'Imminent closure'}[demo];text('count','--:--:--');text('countLabel','Illustration only');text('confidence','Artwork preview · Not live');show('warning',false)}
 else {text('count',remain!==null&&!paused?duration(remain):comparing&&!r.stale&&Number.isFinite(nextPossible)?duration(nextPossible-now):'--:--:--');text('countLabel',paused?'Saved clock paused':r.field?(r.transition?'Estimated window ends in':r.state==='open'?'Until expected closure':'Until expected opening'):r.state==='open'?'Until shield returns':r.state==='closed'?'Until shield drops':comparing?'Until earliest modeled opening':'Opening phase not established');text('confidence',r.field?(r.stale?'Clock uncertain · resync advised':s.feedIssue?'Feed unavailable · saved estimate':'Field estimate · verify shield')+' · '+Math.ceil(r.uncertainty/60)+' min clock margin':r.assumed?(r.basis==='reported-phase'?'Reported phase · duration estimated':'Unverified phase')+' · '+(r.stale?'clock stale':'verify shield'):comparing?'3-day interval · '+sc.phases.length+' plausible phases'+(r.stale?' · clock stale':''):r.target==null?'Timing not verified':r.stale?'Stale estimate · verify in game':r.full?(s.open?.method==='reported'||s.close?.method==='reported'?'Reported timings · verify in game':'Calibrated estimate · verify in game'):'Observed timer · estimate');let w=paused?(s.autoOutage?'Clock paused · automatically resumes with fresh server data.':'Server marked offline. Resync after restart.'):r.stale&&r.target!=null?'Clock uncertainty is high. Verify shield in game.':r.field&&r.transition?'Transition may occur now · verify shield.':band?'⚠ '+band+' minute '+(r.assumed?'hypothetical ':'')+'closure warning · leave early.':'';text('warning',w);show('warning',!!w)}
 const unconfirmed=demo==='live'&&!paused&&r.field&&r.state==='closed'&&!r.transition;
 show('shutdownBtn',demo==='live'&&!paused&&(!r.direct||r.state==='open'));
 text('shutdownBtn',r.direct?'Update Shutdown timer':'Enter Shutdown timer');
 const mapConflict=demo==='live'&&!paused&&r.field&&r.g>=E.FIELD.mapCheck.g&&r.g<E.FIELD.mapCheck.day*E.DAY+E.FIELD.open[1];
 const checked=unconfirmed&&s.openCheck&&s.openCheck.at<=now&&now<s.openCheck.until&&s.openCheck.at>(s.outageHandledAt||0)&&s.openCheck.at>(s.direct?.at||0);
 show('stillOpenBtn',!!unconfirmed&&!checked&&!mapConflict);
 if(checked||mapConflict){
  const last=mapConflict&&r.g>=E.FIELD.closedCheck.g?E.FIELD.closedCheck:E.FIELD.mapCheck;
  status=last.open?'Last seen open':'Last seen closed';scene='unknown';
  text('count','--:--:--');text('countLabel',last.open?'Closing time unknown':'Reopening time unknown');
  text('confidence',checked&&last.open?'Shield down at '+fmtTime(s.openCheck.at):'Shield '+(last.open?'down':'up')+' · Day '+last.day+' at '+last.time);
  text('warning','The map conflicts with the forecast. Check in game before traveling.');show('warning',true);
 }else if(unconfirmed){
  status='Closure unconfirmed';scene='unknown';
  text('countLabel','Estimated reopening if closed');
  text('warning','The server feed can’t see the shield. If it’s down, the island is open.');
  show('warning',true);
 }
 if(r.direct&&!paused&&demo==='live'){
  text('countLabel',r.state==='open'?'Until shutdown':'Until opening');
  text('confidence','Using your in-game countdown');
  if(r.rate){
   text('countLabel','Estimated real time until shutdown');
   text('confidence','Estimated game timer '+Math.floor(Math.ceil(r.hudSeconds)/60)+':'+String(Math.ceil(r.hudSeconds)%60).padStart(2,'0')+' · '+Math.round(r.rate*100)+'% speed');
   if(!band){text('warning','Timing can change. Check the shield before traveling.');show('warning',true)}
  }
 }
 text('status',status);$('statusDot').className='status-dot '+(scene==='open'?'open':scene==='closed'||scene==='opening'?'closed':scene==='closing'||scene==='imminent'?'alert':'');Scene.set(scene);show('dragonCompanion',!!s.companionPreview);$('dragonCompanion').dataset.state=scene;$('companionToggle').setAttribute('aria-pressed',String(!!s.companionPreview));text('companionToggle',s.companionPreview?'Hide dragon companion':'Preview dragon companion');show('demoLabel',demo!=='live'||scene==='unknown'||r.assumed);text('demoLabel',demo!=='live'?'ART PREVIEW · NOT LIVE':r.assumed?'ESTIMATE · NOT LIVE':'ILLUSTRATION · STATUS UNKNOWN');
 text('serverName',db.server);let p=r.g==null?null:E.display(r.g),fresh=s.feed&&now-s.feed.at<15*60000;if(s.sync&&p)text('gameClock','Day '+(fresh&&s.needsSync?s.feed.day:p.day)+' · '+(fresh&&s.needsSync?'--:--':p.time+' est.'));else if(fresh)text('gameClock','Day '+s.feed.day+' · --:--');else text('gameClock','Awaiting sync');
 text('syncSource',s.sync?(s.sync.source==='rollover'?'Auto rollover · estimated':s.sync.source==='day-range'?'Auto day · estimated clock':s.sync.source==='witnessed'?'Witnessed anchor · estimated clock':s.sync.source==='observed-clock'?'Observed clock · estimated speed':cfg(s).research?'Manual · estimated speed':'Manual · measured speed'):fresh?'Auto day · clock unknown':s.feedIssue?'Manual sync available':'No clock reading');
 text('lastSync',fmt(Math.max(s.sync?.at??0,s.feed?.at??0,s.direct?.at??0)||null));text('online',s.autoOutage?(s.autoOutage.reason==='reported-offline'?'Reported offline · auto paused':'Likely offline · auto paused'):s.monitorState==='suspect'?'Connection uncertain':s.offline?'Reported offline':fresh&&!s.feedIssue?'Listed online · day '+s.feed.day:s.feedIssue?'Auto feed unavailable':'Server status unknown');
 for(let [id,v] of [['nextOpen',r.nextOpen],['nextClose',r.nextClose],['departure',r.nextClose==null?null:r.field?r.departure:r.nextClose-900000]])text(id,checked||mapConflict?'Unverified':paused?'Paused':demo!=='live'?'—':comparing&&id==='nextOpen'?'Possible '+fmt(nextPossible):r.field&&id!=='departure'?fmtRange(id==='nextOpen'?r.openWindow:r.closeWindow):fmt(v)+(id==='departure'&&v!=null&&v<=now?' · due':''));
 text('openPhase',phase(s.open));text('closePhase',phase(s.close));text('pause',paused?'Mark server back online':'Mark server offline');
 let windows=$('windows');if(checked||mapConflict)windows.textContent='Schedule uncertain after your map check.';else if(comparing&&demo==='live')windows.textContent='Up to three plausible cycles. Tap Explore estimated cycles to compare opening and closure times.';else if(!r.windows.length||paused||demo!=='live')windows.textContent=demo!=='live'?'Artwork preview: no live predictions.':paused?'Forecast paused.':'Opening phase and duration not established.';else{let frag=document.createDocumentFragment();for(let w of r.windows){let row=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('div');row.className='window';a.textContent=r.field?'Day '+w.day+' · '+fmtRange(w.openWindow):(r.assumed?'Hypothesis · ':'')+'Day '+w.day+' · '+fmt(w.open);b.textContent=r.field?'Closes '+fmtRange(w.closeWindow)+' · Depart '+fmtTime(w.closeWindow.early-900000):'Closes '+fmt(w.close)+' · Depart '+fmtTime(w.close-900000);row.append(a,b);frag.append(row)}windows.replaceChildren(frag)}
 alertUser(s,r,band)
}
loadSettings();save();render();setInterval(render,1000);fetchServer(true);setInterval(()=>{if(!document.hidden)fetchServer()},90000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();fetchServer()}});window.addEventListener('pageshow',()=>{render();fetchServer(true)});if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
