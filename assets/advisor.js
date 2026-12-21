'use strict'
// All proposal times are local minutes. Timer limits remain absolute accumulated seconds.
const wallMinute=()=>atMinute(new Date().toTimeString())
const showTime=n=>time(hhmm(n))
const timerList=d=>tasks(d).filter(t=>t.kind==='timer'&&!done(t,d)&&!skipped(t,d))
const planRules=d=>({...((state.guided?.[d]?.prefs||state.weekRules)?.rules),...state.constraints?.[d]})
const targetBy=(t,d)=>planRules(d)[t.id]||{}
const noteFor=(t,d)=>record(d).sessions?.filter(x=>x.id===t.id&&x.notes).at(-1)?.notes
const savedWindow=d=>state.windows?.[d]
function windowFor(d){
 const from=Math.max(d===today?wallMinute():Math.min(...timerList(d).map(t=>atMinute(dayTime(t,d))),9*60),state.guided?.[d]?.batch?atMinute((state.guided[d].prefs||state.weekRules).from):0)
 const saved=savedWindow(d)
 const events=blocksFor(d).filter(b=>b.end>from).sort((a,b)=>a.start-b.start)
 const start=Math.min(1439,events.reduce((n,b)=>b.start<=n?Math.max(b.end,n):n,from))
 const next=events.find(b=>b.start>start)
 const stop=Math.min(next?.start||1439,saved?.end>start?saved.end:1439,state.guided?.[d]?.batch?atMinute((state.guided[d].prefs||state.weekRules).to):1439)
 const high=timerList(d).filter(t=>targetBy(t,d).priority==='high')
 const duration=state.guided?.[d]?.batch&&high.length?Math.max(45,Math.ceil(remaining(high[0],d)/60)):45
 return {start,stop,end:Math.min(stop,start+(saved?.minutes||duration)),next}
}
function suggest(d,window=windowFor(d),rules=planRules(d)){
 const {start,end}=window,day=record(d),late=[],choices=[]
 const order=timerList(d).map(t=>{
  const rule=rules[t.id]||{},due=rule.by?atMinute(rule.by):1440
  const paused=day.pause?.id===t.id||value(t,d)>0
  const priority=rule.priority||'normal',when=atMinute(dayTime(t,d)),overdue=when<start
  const minimum=Math.ceil((threshold(t)-value(t,d))/60)
  const full=Math.ceil(remaining(t,d)/60)
  const resume=day.pause?.id===t.id?Math.ceil((day.pause.limit-value(t,d))/60):0
  const desired=resume>0?Math.min(full,resume):full
  const rank=(day.pin===t.id?800:0)+(priority==='high'?400:priority==='low'?-400:0)+(due<=end?500:due<1440?80:0)+(paused?250:0)+(overdue?40:0)-(t.optional?100:0)
  const why=[day.pin===t.id?'Pinned':'',priority==='high'?'High priority':'',due<1440?'Due by '+showTime(due):'',paused?mins(value(t,d))+' already saved':overdue?'Missed '+showTime(when):''].filter(Boolean).join(' · ')||'Scheduled '+showTime(when)
  return {t,due,rank,minimum,desired,why,when,priority,paused}
 }).sort((a,b)=>b.rank-a.rank||a.due-b.due||a.when-b.when)
 let cursor=start
 for(const x of order){
  const {t,due,priority,when,desired,minimum,paused}=x
  const reason=priority==='later'?'Left out by you':d===today&&locked().includes(t)?'Active Shield goal':due<=start?'Deadline passed':!paused&&priority!=='high'&&when>=end&&due>end&&day.pin!==t.id?'Scheduled later':null
  if(reason){late.push({...x,reason});continue}
  const room=Math.min(end,due)-cursor
  if(room<=0||room<Math.min(5,desired)){late.push({...x,reason:due<=end?'Cannot fit before deadline':'Outside this window'});continue}
  // Offer a smaller recovery session when a full goal will not fit.
  const length=Math.min(room,desired,minimum<desired&&desired>room?minimum:desired)
  const finish=cursor+length,partial=length<minimum
  choices.push({...x,start:cursor,finish,length,partial})
  cursor=finish+(window.gap??5)
 }
 return placeDeferred(d,{d,start,end,choices,late})
}
function suggestionLines(p){
 return p.choices.map(x=>'<div class="blockRow"><div class="row"><b>'+esc(x.t.name)+'</b><em>'+x.length+' min</em></div><small>'+showTime(x.start)+' – '+showTime(x.finish)+'</small><p>'+x.why+'</p>'+
 (x.partial?'<span class="caution">Partial · '+(x.minimum-x.length)+' min still needed for minimum</span>':x.length<x.desired?'<span class="good">Shorter session · minimum covered</span>':'')+
 (noteFor(x.t,p.d)?'<p class="cue">'+esc(noteFor(x.t,p.d))+'</p>':'')+'</div>').join('')+
 (p.late.length?'<h3>Later today</h3>'+p.late.map(x=>'<div class="later"><b>'+esc(x.t.name)+'</b><small>'+(x.move!=null?'Move to '+showTime(x.move)+' · '+x.minimum+' min':x.reason)+(x.due<1440?' · '+showTime(x.due):'')+'</small></div>').join(''):'')
}
function adviserLink(d){
 if(state.session||state.cycle||!timerList(d).length||d<today)return ''
 if(state.guided?.[d]&&pendingQueue(d).length)return d===today?conflictNotice(d)+guideBanner():btn('advise','Review this plan','manage')
 if(d===today&&nightNow())return ''
 const w=windowFor(d),p=suggest(d,w),first=p.choices[0]
 const hint=first?first.t.name+' · '+first.length+' min'+(p.late.length?' · '+p.late.length+' later':''):'Choose another time or change priorities'
 return btn('advise',svg('clock',19)+'<span class="copy">Plan '+(w.start===wallMinute()&&d===today?'the next ':'')+(w.end-w.start)+' minutes<small>'+esc(hint)+'</small></span>'+svg('right',18),'banner advisor')
}
let draftPlan
function openAdvisor(){
 const d=selected,w=windowFor(d)
 draftPlan={d,w,rules:clone(planRules(d)),gap:savedWindow(d)?.gap??5}
 show('Plan your time',(w.next?'<p>Next commitment · '+intervalText(w.next)+'</p>':'')+'<div class="budgetBar">'+[15,30,45,60,90].map(n=>btn('budgetChoice:'+n,n+'m','chip')).join('')+'</div>'+
 '<div class="row dates">'+field('Start','fromTime',hhmm(w.start),'time')+field('Finish by','untilTime',hhmm(w.end),'time')+'</div>'+
 choose('gap','Between sessions',{0:'No break',5:'5 minutes',10:'10 minutes'},String(draftPlan.gap))+
 '<details class="options"><summary>Priorities & deadlines</summary>'+timerList(d).map(t=>{
  const rule=targetBy(t,d)
  return '<h3>'+esc(t.name)+'</h3><div class="row dates">'+choose('priority'+t.id,'Priority',{normal:'Normal',high:'High',low:'Low',later:'Leave out'},rule.priority||'normal')+field('Due by','deadline'+t.id,rule.by||'','time')+'</div>'
 }).join('')+'</details><div id="advice"></div>','advice')
 $('modal').querySelector('section').onchange=updateAdvice
 updateAdvice()
}
function updateAdvice(){
 const {d,w,rules}=draftPlan
 const start=atMinute($('fromTime').value),end=atMinute($('untilTime').value),gap=Number($('gap').value)
 for(const t of timerList(d))rules[t.id]={priority:$('priority'+t.id).value,by:$('deadline'+t.id).value}
 const event=blocksFor(d).find(b=>b.start<end&&b.end>start)
 const problem=!validTime($('fromTime').value)||!validTime($('untilTime').value)||end<=start?'Choose an end after the start.':event?'Busy from '+showTime(event.start)+' to '+showTime(event.end)+'. Choose a free window.':d===today&&start<wallMinute()?'That start has passed. Select a new start.':''
 if(problem){$('advice').innerHTML='<p class="warn">'+problem+'</p>';draftPlan.preview=null;return}
 const p=suggest(d,{...w,start,end,gap},rules)
 draftPlan.preview=p;draftPlan.gap=gap
 $('advice').innerHTML='<div class="row space"><h2>'+p.choices.length+' planned</h2><small>'+p.choices.reduce((n,x)=>n+x.length,0)+' / '+(end-start)+' min focus</small></div>'+
 (p.choices.length?btn('acceptAdvice','Use this plan','primary')+'<p>Apply the proposed times, including any moves below, for '+pretty(d)+' only.</p>':'<p>No session fits. Adjust your time or priorities.</p>')+
 suggestionLines(p)
}
function acceptAdvice(){
 if(state.session||state.cycle||!draftPlan?.preview||selected!==draftPlan.d)return
 const {d,preview:p,rules,gap}=draftPlan
 if(d===today&&p.start<wallMinute()){
  $('fromTime').value=hhmm(wallMinute());updateAdvice();return tell('Start updated. Check the new times.')
 }
 if(p.choices.some(x=>locked().includes(x.t)))return tell('Finish the current Shield block before planning.')
 state.constraints??={};state.constraints[d]=rules
 state.windows??={};state.windows[d]={end:p.end,minutes:p.end-p.start,gap}
 state.guided??={};state.queues??={}
 const old=state.guided[d]
 if(old)clearGuided(d,true)
 const moves=[...p.choices,...p.late.filter(x=>x.move!=null).map(x=>({...x,start:x.move}))].map(x=>({id:x.t.id,time:hhmm(x.start),previous:x.t.times?.[d]||''}))
 for(const m of moves){const t=find(m.id);t.times??={};t.times[d]=m.time}
 state.guided[d]={moves,until:p.end,omitted:old?.omitted||[],deferred:p.late.filter(x=>x.move!=null).map(x=>x.t.id)}
 state.queues[d]=p.choices.map(x=>({id:x.t.id,from:x.start,until:x.finish,limit:Math.min(x.t.goal,value(x.t,d)+60*x.length)}))
 if(d===today){const day=record(d);delete day.receipt;delete day.pin;delete day.pause}
 commit('Plan applied · only for '+pretty(d))
 if(d===today)go('today')
}
function restoreMoves(guide,d){
 for(const m of guide.moves){
  const t=find(m.id)
  if(t?.times?.[d]===m.time){if(m.previous)t.times[d]=m.previous;else delete t.times[d]}
 }
}
function clearGuided(d,keepOutcome=false){
 for(const id of state.guided?.[d]?.omitted||[]){
  const t=find(id)
  if(!keepOutcome&&t?.deferred)delete t.deferred[d]
 }
 if(!keepOutcome&&state.weekBlocks&&d>today)delete state.weekBlocks[d]
 if(state.guided?.[d]){
  restoreMoves(state.guided[d],d);delete state.guided[d]
 }
 if(state.queues)delete state.queues[d]
}
function busyTime(){
 const d=selected
 show('Busy times', '<p>Reserve time for work, travel or family on '+pretty(d)+'. The planner leaves these times free.</p>'+
 conflictNotice(d)+(state.busy?.[d]||[]).map((b,i)=>btn('removeBusy:'+i,showTime(b.start)+' – '+showTime(b.end)+svg('close',18),'line')).join('')+
 '<div class="row dates">'+field('From','busyStart',hhmm(Math.min(1379,windowFor(d).end)),'time')+field('Until','busyEnd',hhmm(Math.min(1439,windowFor(d).end+60)),'time')+'</div>'+btn('addBusy','Reserve time','primary')+btn('advise','Plan around busy times','soft wide')+calendarControls())
}
function advisorAction(a,id){
 switch(a){
 case 'busy':busyTime();break
 case 'addBusy':{
  const start=atMinute($('busyStart').value),end=atMinute($('busyEnd').value)
  if(!validTime($('busyStart').value)||!validTime($('busyEnd').value)||start>=end)return tell('Choose a valid time range.')
  if(state.session&&d===today)return tell('Pause the timer before changing busy times.')
  state.busy??={};state.busy[selected]??=[]
  state.busy[selected].push({start,end});persist();render();busyTime();break
 }
 case 'removeBusy':state.busy[selected].splice(+id,1);persist();render();busyTime();break
 case 'advise':if(state.session||state.cycle)return tell('Pause or end your current session first.');openAdvisor();break
 case 'budgetChoice':{
  const start=atMinute($('fromTime').value)
  if(!Number.isFinite(start))return
  $('untilTime').value=hhmm(Math.min(1439,start+Number(id)));updateAdvice();break
 }
 case 'acceptAdvice':acceptAdvice();break
 case 'clearGuided':clearGuided(selected);commit('Original times restored');break
 default:experimentAction(a,id)
 }
}
