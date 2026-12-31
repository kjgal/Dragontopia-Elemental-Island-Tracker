const assert=require('node:assert/strict'),E=require('./docs/engine.js');
const now=1e12; const c={dayMinutes:100};const sync=g=>({g,at:now,downtime:0});const day150=E.game(150,'12:00');
assert.equal(E.validClock(150,'12:00'),true);assert.equal(E.validClock(0,'12:00'),false);assert.equal(E.validClock(150,'24:00'),false);assert.equal(E.validClock(150.2,'12:00'),false);
assert.equal(E.predict({sync:sync(day150)},now).state,'unknown');
assert.equal(E.predict({config:c,sync:sync(day150)},now).state,'unknown');
const state={config:c,sync:sync(day150),open:{g:day150},close:{g:day150+1440}};
let p=E.predict(state,now);assert.equal(p.state,'open');assert.equal(p.target,now+6000000);assert.equal(p.windows.length,5);
assert.equal(E.predict(state,now+6000000-1000).state,'open');assert.equal(E.predict(state,now+6000000).state,'closed');
assert.equal(E.predict(state,now+18000000).state,'open');
assert.equal(E.predict(state,now+18000000).stale,true);
let m=E.predict({config:c,sync:sync(E.game(150,'23:59'))},now+60000);assert.equal(E.display(m.g).day,151);
let delayed=E.predict({...state,sync:{...state.sync,downtime:600}},now+6000000);assert.equal(delayed.state,'open');assert.equal(delayed.target,now+6600000);
let paused=E.predict({...state,sync:{...state.sync,pauseAt:now+300000}},now+900000);assert.equal(paused.g,E.predict(state,now+300000).g);assert.equal(paused.stale,true);
const direct={direct:{kind:'close',at:now,seconds:1800}};assert.equal(E.predict(direct,now).state,'open');assert.equal(E.predict(direct,now+1800000).state,'unknown');assert.equal(E.predict(direct,now+900000).target,now+1800000);
let segmented=E.clock({dayMinutes:80,nightMinutes:20,dawn:360,dusk:1080});for(const g of [0,200,360,800,1080,1439,1440,day150])assert.ok(Math.abs(segmented.toGame(segmented.toReal(g))-g)<0.000001);
console.log('Passed: Day 150 unknown, validation, opening/closing boundaries, midnight, five windows, downtime, pause, stale/reopening, timer expiry, segmented clock.');
// Estimates have three possible phases; a guessed phase never mutates calibration.
let hypoth={config:c,sync:sync(E.game(151,'14:30'))};
assert.equal(E.predict(hypoth,now).state,'unknown');
let sc=E.scenarios(hypoth,now);assert.equal(sc.phases.length,3);assert.equal(sc.chosen,null);
let h1=E.hypothesis(hypoth,now,1);assert.equal(h1.state,'open');assert.equal(h1.assumed,true);
assert.equal(E.scenarios({...hypoth,assumedPhase:1},now).chosen.phase,1);
let o1={g:E.game(151,'18:00'),open:true},o2={g:E.game(152,'6:00'.padStart(5,'0')),open:true};
assert.ok(E.possiblePhases([o1]).includes(1));assert.equal(E.possiblePhases([{g:E.game(151,'12:00'),open:false}]).includes(1),true);
assert.equal(E.possiblePhases([{g:E.game(151,'18:00'),open:true},{g:E.game(151,'18:00'),open:false}]).length,0);
assert.equal(E.hypothesis(hypoth,now,1).windows.length,5);
console.log('Passed: hypothetical phases, Day 151, opt-in, transition tolerance, conflict and forecast windows.');
let reported={...hypoth,open:{g:E.game(151,'12:00'),method:'reported'}};
let est=E.anchoredEstimate(reported,now);assert.equal(est.state,'open');assert.equal(est.assumed,true);assert.equal(est.basis,'reported-phase');assert.equal(E.predict(reported,now).state,'unknown');assert.equal(reported.sync.g,E.game(151,'14:30'));
let reportedClose={...hypoth,close:{g:E.game(153,'00:00'),method:'reported'}};assert.equal(E.anchoredEstimate(reportedClose,now).state,'open');
console.log('Passed: one same-server reported opening or closure supports a labeled duration estimate without changing clock.');
const observations=[[152,'04:26',1],[154,'18:28',0],[155,'02:21',0],[155,'03:02',1],[157,'04:45',1],[163,'17:33',0],[164,'05:42',1],[167,'04:59',1],[169,'16:04',1],[169,'16:53',0],[170,'03:02',0],[170,'04:57',1],[175,'16:23',1],[175,'16:50',0],[176,'04:57',0],[176,'05:09',1],[178,'12:30',1]];
for(const [d,t,open] of observations){const model=E.fieldState(E.game(d,t));assert.ok(model.endsWith('-window')||model===(open?'open':'closed'),d+' '+t+' '+model);console.log('Field observation:',d,t,open?'open':'closed',model)}
const fconfig={dayMinutes:110.5,research:true},fnow=E.FIELD.anchor.at,fs={config:fconfig,sync:{...E.FIELD.anchor}};
let forecast=E.fieldForecast(fs,fnow);assert.equal(forecast.state,'open');assert.equal(forecast.transition,null);assert.equal(forecast.windows.length,5);
assert.equal(E.fieldState(E.game(150,'12:00')),'open');assert.equal(E.fieldState(E.game(175,'16:22')),'open');assert.equal(E.fieldState(E.game(175,'16:51')),'closed');assert.equal(E.fieldState(E.game(176,'00:00')),'closed');assert.equal(E.fieldState(E.game(176,'05:10')),'open');
assert.equal(E.fieldForecast(fs,fnow+4*3600000).state,'open');
assert.ok(forecast.departure<forecast.closeWindow.early);
let exact=E.reconcile(fs,{day:176,at:fnow+60000});assert.equal(exact.sync,undefined);assert.equal(exact.needsSync,false);
let corrected=E.reconcile(fs,{day:177,at:fnow+60000});assert.equal(corrected.sync.source,'day-range');assert.equal(E.display(corrected.sync.g).day,177);assert.ok(corrected.sync.uncertainty>=3300);
let rollover=E.reconcile({...fs,feed:{day:176,at:fnow+1000}},{day:177,at:fnow+121000});assert.equal(rollover.sync.source,'rollover');assert.equal(rollover.sync.uncertainty,60);
let measured=E.reconcile({...fs,boundary:{day:176,at:fnow-110*60000},feed:{day:176,at:fnow-60000}},{day:177,at:fnow+60000});assert.equal(measured.autoRate,110);
let restart=E.reconcile({...fs,feed:{day:177,at:fnow},offline:true},{day:176,at:fnow+60000});assert.equal(restart.sync.source,'day-range');assert.equal(restart.drift,true);
let outdated=E.reconcile({...fs,feed:{day:176,at:fnow}},{day:176,at:fnow-1000});assert.deepEqual(outdated,{});
assert.equal(E.fieldForecast({...fs,needsSync:true},fnow).stale,true);
assert.ok(E.fieldForecast(fs,fnow+6*3600000).uncertainty>forecast.uncertainty);
console.log('Passed all 17 direct field observations, estimated transition bounds, day 150, midnight, local departure buffer, 4-hour reopening, stale data, clock correction, rollback and rate estimation.');

// Preserve the ambiguous timer and use verified shield points for phase.
assert.equal(E.FIELD.observations.length,18);
assert.deepEqual(E.FIELD.close,[983,1010]);
assert.equal(E.fieldState(E.game(178,'12:30')),'open');
const timer=E.timerAssessment();
assert.deepEqual(E.display(timer.expiry),{day:178,time:'11:37'});
assert.equal(timer.contradictedIfClosure,true);
assert.equal(timer.usedAsTransition,false);
assert.ok(timer.impliedRate[0]>88&&timer.impliedRate[1]<92);
assert.ok(timer.expectedSeconds[0]>104*60+10);
for(const [d,t,open] of observations){const model=E.fieldState(E.game(d,t));assert.ok(model.endsWith('-window')||model===(open?'open':'closed'))}
const b=(day,minute,uncertainty=60)=>({day,at:now+minute*60000,uncertainty});
const first=E.learnRate({boundary:b(176,0)},b(177,90));
assert.equal(first.autoRate,110.5,'single anomaly may not set rate');
assert.ok(first.rateBounds[0]<=88,'one anomaly increases uncertainty');
const second=E.learnRate({...first,boundary:b(177,90)},b(178,180));
assert.ok(Math.abs(second.autoRate-90)<0.01,'consistent rollover intervals can recalibrate');
assert.ok(second.rateBounds[0]<=90&&second.rateBounds[1]>=90);
const jitter=E.learnRate({...first,boundary:b(177,90)},b(178,200));
assert.equal(jitter.autoRate,110.5,'inconsistent intervals may not set rate');
const skipped=E.learnRate({...first,boundary:b(177,90)},b(179,270));
assert.equal(skipped.rateHistory.length,1,'skipped day must not create fake rollover');
const adaptive={...fs,config:{dayMinutes:90,research:true,rateBounds:second.rateBounds},sync:{g:E.game(178,'12:30'),at:now,uncertainty:60}};
assert.equal(E.fieldForecast(adaptive,now).state,'open');
assert.ok(E.clockUncertainty({...fs,rateBounds:[88,112]},fnow+3600000)>E.clockUncertainty(fs,fnow+3600000));
console.log('Passed: historical timer conflict, 17 confirmed observations, adaptive clock uncertainty, repeated rate evidence, conflicting rates, skipped rollover and adaptive forecast.');

// The new open-state check and separate timer agree with the existing closure window.
const recent=E.FIELD.latestAnchor,report=E.FIELD.timers[1];
assert.equal(E.fieldState(recent.g),'open');
assert.equal(E.fieldState(E.game(228,'15:41')),'open');
const recentForecast=E.fieldForecast({config:fconfig,sync:recent},recent.at);
const reportedTarget=report.at+report.seconds*1000;
assert.equal(recentForecast.state,'open');
assert.ok(Math.abs(recentForecast.nextClose-reportedTarget)<180000);
assert.equal(E.display(E.game(229,'16:23')).day,229);
assert.deepEqual(E.reconcile({config:fconfig,sync:recent},{day:228,at:recent.at-60000}),{});
console.log('Passed: Day 228 observation, separately timestamped timer, retained cycle, and protection against old snapshots.');

// Automatic outage pause and bounded recovery: freeze the clock, never learn a slower day through downtime.
const t0=Date.parse('2026-12-29T03:00:00Z'),o={id:t0+120000,startEarliest:t0,startLatest:t0+120000,detectedAt:t0+360000};
const initial={config:fconfig,sync:{g:E.game(228,'15:41'),at:t0-600000,downtime:0,uncertainty:60},feed:{day:228,at:t0},rateHistory:[{day:228,at:t0,uncertainty:60}],boundary:{day:228,at:t0,uncertainty:60}};
const stopped={...initial,...E.pauseForOutage(initial,o)};
assert.equal(stopped.sync.pauseAt,t0+60000);assert.equal(stopped.offline,true);assert.equal(stopped.rateHistory,undefined);
assert.equal(E.predict(stopped,t0+360000).g,E.predict(stopped,t0+720000).g);
const complete={...o,endEarliest:t0+360000,endLatest:t0+480000},freshReading={day:228,at:t0+480000};
const recovery=E.recoverOutages(stopped,[complete],freshReading);
assert.equal(recovery.changed,true);assert.equal(recovery.patch.offline,false);assert.equal(recovery.patch.sync.pauseAt,undefined);assert.equal(recovery.patch.sync.downtime,360);assert.equal(recovery.patch.sync.uncertainty,180);
assert.equal(recovery.patch.boundary,undefined);assert.equal(recovery.patch.rateHistory,undefined);
const recovered={...stopped,...recovery.patch};
const rec=E.reconcile(recovered,freshReading);assert.equal(rec.offline,false);assert.notEqual(rec.sync?.source,'rollover');
const noRepeat=E.recoverOutages({...recovered,...rec},[complete],{day:228,at:t0+600000});assert.equal(noRepeat.changed,false);
const missed=E.recoverOutages(initial,[complete],freshReading);assert.equal(missed.patch.sync.downtime,360,'closed-browser outage history applies on return');
let rollback=E.recoverOutages(stopped,[complete],{day:227,at:t0+480000});let rollbackRec=E.reconcile({...stopped,...rollback.patch},{day:227,at:t0+480000});assert.equal(E.display(rollbackRec.sync.g).day,227);assert.equal(rollbackRec.sync.source,'day-range');
console.log('Passed: automatic pause, bounded outage recovery, closed-browser history, no duplicate downtime, rollback and rate-learning guard.');


// Replay the actual Cloudflare brackets available on each screenshot date.
// All times are genuine samples captured before the corresponding report.
const replay=[
 {day:236,photo:1798566240486,seconds:214*60,rows:[[230,1798527691644],[231,1798527811930],[231,1798534262683],[232,1798534387261],[232,1798540764260],[233,1798540888241],[233,1798547359380],[234,1798547486083],[234,1798554706753],[235,1798554833408],[235,1798561899206],[236,1798562031062],[236,1798566130284]],outages:[]},
 {day:239,photo:1798591532409,seconds:197*60,rows:[[234,1798554706753],[235,1798554833408],[235,1798561899206],[236,1798562031062],[236,1798569728389],[237,1798569861760],[237,1798577854788],[238,1798577999661],[238,1798585632539],[239,1798585759761]],outages:[]},
 {day:252,photo:1798681846405,seconds:120*60,rows:[[246,1798639638904],[247,1798639770799],[247,1798646732915],[248,1798646864485],[248,1798653753643],[249,1798653885581],[249,1798660913212],[250,1798661045529],[250,1798670011930],[251,1798670145982],[251,1798677306417],[252,1798677436683],[252,1798681790382]],outages:[{id:1798668051458,startEarliest:1798667641499,startLatest:1798668051458,endEarliest:1798668410980,endLatest:1798668531510}]}
];
let nominalError=0,adaptiveError=0;
for(const x of replay){
 const last=x.rows.at(-1),reading={day:x.day,at:last[1]};
 const start={config:fconfig,sync:{g:E.game(x.day,'12:00'),at:reading.at,source:'day-range',uncertainty:3300}};
 const rebuilt=E.archiveClock(start,x.rows,x.outages,reading);
 assert.equal(rebuilt.sync.source,'rollover');
 assert.equal(E.display(rebuilt.sync.g).day,x.day);
 assert.ok(rebuilt.autoRate>=115&&rebuilt.autoRate<=135);
 const live={...start,...rebuilt,config:{research:true,dayMinutes:rebuilt.autoRate,rateBounds:rebuilt.rateBounds}};
 const p=E.fieldForecast(live,x.photo);
 const measuredOnly=E.fieldForecast({...live,configOverride:true},x.photo);
 const actual=x.photo+x.seconds*1000;
 nominalError+=Math.abs(p.nextClose-actual)/60000;
 adaptiveError+=Math.abs(measuredOnly.nextClose-actual)/60000;
 assert.ok(p.closeWindow.early<=measuredOnly.closeWindow.mid&&p.closeWindow.late>=measuredOnly.closeWindow.mid);
 assert.ok(p.departure<p.closeWindow.early);
 assert.equal(E.display(p.g).day,x.day);
 assert.deepEqual(E.archiveClock({...start,sync:{...start.sync,source:'manual'}},x.rows,x.outages,reading),{});
 if(x.day===252){assert.ok(rebuilt.autoRate<125,'do not learn the outage-spanning 152-minute day');assert.ok(rebuilt.sync.uncertainty<90);}
 console.log('Replay day',x.day,'clock rate',rebuilt.autoRate.toFixed(1),'nominal remaining',((p.nextClose-x.photo)/60000).toFixed(1),'measured-only',((measuredOnly.nextClose-x.photo)/60000).toFixed(1),'chat',x.seconds/60);
}
assert.ok(nominalError<adaptiveError);
assert.equal(E.FIELD.timers.length,5);
console.log('Approximate chat replay MAE: nominal '+(nominalError/3).toFixed(1)+' min vs measured-only '+(adaptiveError/3).toFixed(1)+' min (not verified transition accuracy).');
