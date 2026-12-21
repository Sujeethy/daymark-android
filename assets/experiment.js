'use strict'
const periodOf=m=>m<720?'morning':m<1020?'afternoon':'evening'
const percent=(hits,total)=>total?Math.round(hits*100/total):0
function evidence(t,until=today){
 const entries=[]
 for(let i=14;i>0;i--){
  const d=shift(until,-i),task=tasks(d).find(x=>x.id===t.id)
  if(!task)continue
  const slot=dayTime(task,d),hit=done(task,d)
  const log=record(d).sessions?.find(x=>x.id===t.id)
  const actual=log?new Date(log.start).toTimeString().slice(0,5):slot
  entries.push({d,slot,hit,actual,period:periodOf(atMinute(slot))})
 }
 return entries
}
function bestChange(){
 const options=[]
 for(const t of state.plan){
  if(!scheduledInWeek(t)||t.optional||t.kind!=='timer')continue
  const rows=evidence(t),period=periodOf(atMinute(t.time))
  const same=rows.filter(x=>x.period===period),miss=same.filter(x=>!x.hit).length
  if(miss<2)continue
  const wins=rows.filter(x=>x.hit&&periodOf(atMinute(x.actual))!==period)
  const times=wins.map(x=>x.actual).sort()
  const alt=times[Math.floor(times.length/2)]
  const low=threshold(t)<t.goal
  if(!alt&&!low)continue
  options.push({t,rows,period,miss,same,wins,alt,score:miss+Math.min(wins.length,3)})
 }
 return options.sort((a,b)=>b.score-a.score)[0]
}
const trialDays=from=>Array.from({length:7},(_,i)=>shift(from,i))
const scheduledInWeek=t=>trialDays(shift(today,1)).some(d=>scheduled(t,d))
function experimentPanel(){
 const test=state.trial
 if(test){
  const dates=trialDays(test.from),end=dates[6],finished=today>end
  const results=test.dates.filter(d=>d<today).flatMap(d=>tasks(d).filter(t=>t.id===test.id).map(t=>done(t,d)))
  const hits=results.filter(Boolean).length,delta=Math.round(100*(hits/(results.length||1)-test.hits/test.total))
  const verdict=!results.length?'No completed days yet.':!finished?'Check back '+pretty(shift(end,1))+'.':(delta===0?'No change':(delta>0?'+':'')+delta+' percentage points')+' compared with baseline. This is a small sample.'
  return '<section class="panel pad experiment"><h3>'+(finished?'Experiment results':'This week’s experiment')+'</h3><h2>'+esc(test.name)+'</h2><p>'+esc(test.change)+' · '+pretty(test.from)+' – '+pretty(end)+'</p>'+
  comparison('Prior 14 days',test.hits,test.total)+comparison('Trial week',hits,results.length)+'<p>'+verdict+'</p>'+(test.blocked?.length?'<p>Excluded · '+test.blocked.map(pretty).join(', ')+'</p>':'')+
  (finished&&test.alt&&find(test.id)?btn('keepTrial','Keep '+time(test.alt)+' for future weeks','soft wide'):'')+
  btn('endTrial',finished?'Archive result':'Stop experiment','manage')+'</section>'
 }
 const rec=bestChange()
 if(!rec)return '<section class="panel pad experiment"><h2>Weekly coach</h2><p>After two missed sessions in the same part of the day, I’ll look for a better time or a smaller target in your last 14 days.</p></section>'
 const {t,same,period,miss,alt,wins}=rec
 return '<section class="panel pad experiment"><div class="over">'+svg('insights',16)+'Weekly coach · last 14 days</div><h2>'+esc(t.name)+'</h2><p>'+miss+' of '+same.length+' '+period+' sessions missed. '+(alt?wins.length+' completed at other times. Try '+time(alt)+' for a week.':'Try starting with '+mins(threshold(t))+' instead of '+mins(t.goal)+'.')+'</p>'+
 btn('trialPreview','See evidence & try it','soft wide')+'</section>'
}
function comparison(label,hits,total){
 return '<div class="comparison"><div class="row"><b>'+label+'</b><span>'+hits+' / '+total+' · '+(total?percent(hits,total)+'%':'—')+'</span></div><div class="track"><i style="width:'+percent(hits,total)+'%"></i></div></div>'
}
function trialPreview(){
 const rec=bestChange()
 if(!rec)return
 const {t,rows,alt}=rec
 const from=shift(today,1),dates=trialDays(from).filter(d=>scheduled(t,d))
 const blocked=dates.filter(d=>t.times?.[d]||state.guided?.[d]||alt&&(
  blocksFor(d).some(b=>atMinute(alt)<b.end&&atMinute(alt)+t.goal/60>b.start)||
  tasks(d).some(x=>x!==t&&atMinute(dayTime(x,d))<atMinute(alt)+t.goal/60&&atMinute(dayTime(x,d))+Math.max(1,x.kind==='timer'?x.goal/60:1)>atMinute(alt))))
 const trial=dates.filter(d=>!blocked.includes(d))
 const change=alt?'Move to '+time(alt):'Start with '+mins(threshold(t))
 show('Test one change','<h2>'+esc(t.name)+'</h2><p>'+change+' for '+trial.length+' sessions starting '+pretty(from)+'. The usual schedule returns after seven days. Success means meeting your existing minimum.</p>'+
 (blocked.length?'<p class="warn">Kept existing times due to plans or conflicts on '+blocked.map(pretty).join(', ')+'.</p>':'')+
 (trial.length?btn('runTrial','Start seven-day test','primary'):'')+
 '<h3>What happened</h3><p>Times use the first recorded timer start, or the scheduled time for manual entries. A missed day means there is no minimum recorded.</p>'+
 rows.map(r=>'<div class="later"><b>'+pretty(r.d)+' · '+time(r.actual)+'</b><small class="'+(r.hit?'good':'')+'">'+(r.hit?'Completed':'Missed')+'</small></div>').join(''))
 $('modal').trial={name:t.name,id:t.id,from,dates:trial,blocked,alt,change,hits:rows.filter(r=>r.hit).length,total:rows.length}
}
function experimentAction(a,id){
 if(a==='trialHistory')return show('Past experiments',state.trials.slice().reverse().map(test=>'<div class="entry"><h2>'+esc(test.name)+'</h2><p>'+esc(test.change)+' · '+pretty(test.from)+'</p>'+comparison('Baseline',test.hits,test.total)+comparison('Trial',test.success,test.measured)+'</div>').join(''))
 if(a==='trialPreview')return trialPreview()
 if(a==='runTrial'){
  const test=$('modal').trial,t=find(test.id)
  if(!t||state.trial)return
  state.trial=test
  if(test.alt){
   t.times??={}
   for(const d of test.dates)t.times[d]=test.alt
  }
  commit('Experiment scheduled');return
 }
 if(a==='endTrial'||a==='keepTrial'){
  const test=state.trial
  if(!test)return
  const t=find(test.id)
  if(a==='keepTrial'&&test.alt&&t){
   if(live(t)||locked().includes(t))return tell('Finish this session first.')
   t.times??={};t.times[today]=dayTime(t);t.time=test.alt
  }
  for(const d of test.dates)if(d>=today&&test.alt&&t?.times?.[d]===test.alt&&!live(t)&&!locked().includes(t))delete t.times[d]
  const observed=test.dates.filter(d=>d<today).flatMap(d=>tasks(d).filter(x=>x.id===test.id).map(x=>done(x,d)))
  state.trials??=[];state.trials.push({...test,ended:today,kept:a==='keepTrial',success:observed.filter(Boolean).length,measured:observed.length})
  delete state.trial;commit('Experiment archived')
 }
}
