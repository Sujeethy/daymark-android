'use strict'
const weekDates=()=>trialDays(shift(today,1))
const weekdayRules=()=>state.weekRules||{from:'08:00',to:'21:00',gap:5,rules:{},days:'0123456'}
const weekTimers=()=>state.plan.filter(t=>t.kind==='timer'&&weekDates().some(d=>scheduled(t,d)))
function weekOptions(prefs=weekdayRules()){
 show('Plan seven days','<p>Tomorrow through '+pretty(shift(today,7))+'. Reserve a daily window. Busy times, check-ins and existing plans take precedence.</p>'+
 '<div class="row dates">'+field('Earliest start','early',prefs.from,'time')+field('Latest finish','late',prefs.to,'time')+'</div>'+
 '<div class="days">'+week.map((n,i)=>btn('weekDay:'+i,n.slice(0,2),prefs.days.includes(String(i))?'picked':'',n)).join('')+'</div>'+
 choose('spaces','Buffer after each block',{0:'None',5:'5 minutes',10:'10 minutes',15:'15 minutes'},String(prefs.gap))+
 '<details class="options"><summary>Priorities & daily deadlines</summary>'+weekTimers().map(t=>{
  const r=prefs.rules[t.id]||{}
  return '<h3>'+esc(t.name)+'</h3><div class="row dates">'+choose('p'+t.id,'Priority',{high:'High',normal:'Normal',low:'Low',later:'Keep time'},r.priority||(t.optional?'later':'normal'))+field('Due by','d'+t.id,r.by||'','time')+'</div>'
 }).join('')+'</details>'+
 btn('weekPreview','Preview seven days','primary')+btn('busy','Check busy times','manage'))
}
function readWeek(){
 const days=Array.from(document.querySelectorAll('[data-act^="weekDay:"].picked')).map(el=>el.dataset.act.split(':')[1]).join('')
 const prefs={from:$('early').value,to:$('late').value,gap:Number($('spaces').value),days,rules:{}}
 if(!days||!validTime(prefs.from)||!validTime(prefs.to)||prefs.from>=prefs.to)return null
 for(const t of weekTimers())prefs.rules[t.id]={priority:$('p'+t.id).value,by:$('d'+t.id).value}
 return prefs
}
function makeWeek(prefs){
 const start=atMinute(prefs.from),stop=atMinute(prefs.to)
 return weekDates().filter(d=>prefs.days.includes(String(date(d).getDay()))).map(d=>{
  const busy=blocksFor(d).slice(),planned=[],outside=[],fixed=[]
  const entries=tasks(d).map(t=>{
   const rule=prefs.rules[t.id]||{}
   const when=atMinute(dayTime(t,d)),due=rule.by?Math.min(stop,atMinute(rule.by)):stop
   const priority=rule.priority||(t.optional?'later':'normal')
   const duration=t.kind==='timer'?Math.ceil(t.goal/60):5
   return {t,when,due,priority,duration}
  })
  const candidates=[]
  for(const x of entries){
   const {t,when,duration,priority}=x
   if(t.kind!=='timer'||t.deferred?.[d]||t.times?.[d]||priority==='later'||state.guided?.[d]||state.queues?.[d]?.length||withShield&&state.armed&&t.strict){
    fixed.push(x);busy.push({start:when,end:when+duration})
   }else candidates.push(x)
  }
  const rank={high:0,normal:1,low:2}
  candidates.sort((a,b)=>rank[a.priority]-rank[b.priority]||a.due-b.due||a.when-b.when)
  for(const x of candidates){
   const durations=[...new Set([x.duration,Math.ceil(threshold(x.t)/60)])]
   let fitted=false
   for(const length of durations){
    const openings=[]
    for(let i=start;i+length<=x.due;i++){
     if(!busy.some(b=>i<b.end&&i+length>b.start))openings.push(i)
    }
    if(!openings.length)continue
    const from=openings.reduce((a,b)=>Math.abs(a-x.when)<=Math.abs(b-x.when)?a:b)
    planned.push({id:x.t.id,name:x.t.name,from,until:from+length,priority:x.priority,short:length<x.duration,limit:Math.min(x.t.goal,length*60)})
    busy.push({start:from-prefs.gap,end:from+length+prefs.gap})
    fitted=true;break
   }
   if(!fitted)outside.push({id:x.t.id,name:x.t.name,priority:x.priority})
  }
  const warnings=fixed.filter(x=>!x.t.deferred?.[d]).filter(x=>blocksFor(d).some(b=>x.when<b.end&&x.when+x.duration>b.start)||fixed.some(y=>x!==y&&x.when<y.when+y.duration&&x.when+x.duration>y.when))
  return {d,planned:planned.sort((a,b)=>a.from-b.from),outside,warnings:warnings.map(x=>x.t.name),fixed:fixed.filter(x=>x.t.kind==='timer').length}
 })
}
let weekDraft
function previewWeek(prefs){
 if(!prefs)return tell('Choose at least one day and a valid window.')
 const rows=makeWeek(prefs)
 weekDraft={prefs,rows}
 const missing=rows.filter(r=>!state.calendarTimes?.days[r.d]).length
 const count=rows.reduce((n,r)=>n+r.planned.length,0)
 const missed=rows.reduce((n,r)=>n+r.outside.length,0)
 const flags=rows.reduce((n,r)=>n+r.warnings.length,0)
 show('Your next week','<div class="weekTotal"><b>'+count+' blocks</b><span>'+missed+' deferred'+(flags?' · '+flags+' conflicts':missing?'':' · No known conflicts')+'</span></div>'+
 (missing?'<p class="warn">Calendar unavailable for '+missing+' days. Only manual busy times are checked on those dates.</p>'+btn('refreshWeek','Refresh calendar','soft wide'):'')+
 '<p>'+showTime(atMinute(prefs.from))+' – '+showTime(atMinute(prefs.to))+' · '+prefs.gap+' min buffer. '+(state.calendarTimes?'Calendar snapshot from '+esc(new Date(state.calendarTimes.checked).toLocaleString()):'Only manually entered busy times are included.')+'</p>'+
 (missed?'<p class="warn">Deferred timers won’t send reminders on these dates. They remain available manually.</p>':'')+
 (flags?'<p class="warn">Fixed conflicts are listed below. Change those times in Plan. They won’t move automatically.</p>':'')+
 (count?btn('weekApply','Apply & remember preferences','primary'):'<p>No open dates fit. Existing plans are preserved.</p>')+
 btn('weekAdjust','Adjust preferences','manage')+
 rows.map(r=>'<section class="weekDay"><h3>'+pretty(r.d)+'</h3>'+r.planned.map(x=>'<div class="later"><b>'+(x.priority==='high'?'★ ':'')+esc(x.name)+(x.short?' · minimum':'')+'</b><small>'+showTime(x.from)+' – '+showTime(x.until)+'</small></div>').join('')+
 r.outside.map(x=>'<p>Deferred · '+esc(x.name)+'</p>').join('')+
 (r.fixed?'<small>'+r.fixed+' fixed timers unchanged</small>':'')+
 r.warnings.map(n=>'<p class="warn">Fixed conflict · '+esc(n)+'</p>').join('')+'</section>').join(''))
}
function applyWeek(){
 const {prefs,rows}=weekDraft
 if(JSON.stringify(rows)!==JSON.stringify(makeWeek(prefs)))return previewWeek(prefs)
 state.weekRules=prefs;state.queues??={};state.guided??={};state.weekBlocks??={}
 const batch=uid()
 for(const {d,planned,outside} of rows){
  if(!planned.length&&!outside.length)continue
  const moves=planned.map(x=>({id:x.id,time:hhmm(x.from),previous:''}))
  for(const m of moves){const t=find(m.id);t.times??={};t.times[d]=m.time}
  for(const x of outside){
   const t=find(x.id);t.deferred??={};t.deferred[d]=true
  }
  state.queues[d]=planned.map(({id,from,until,limit})=>({id,from,until,limit}))
  state.guided[d]={batch,moves,omitted:outside.map(x=>x.id),prefs:clone(prefs)}
  state.weekBlocks[d]={batch,planned,outside}
 }
 state.lastBatch=batch
 commit('Week saved');go('plan');selected=rows[0].d;render()
}
function weekResults(){
 const dates=pastDays(30).filter(d=>state.weekBlocks?.[d])
 if(!dates.length)return ''
 let completed=0,missed=0,deferred=0,pending=0
 const details=[]
 for(const d of dates){
  const r=state.weekBlocks[d]
  for(const x of [...r.planned,...r.outside]){
   if(x.priority!=='high')continue
   const t=tasks(d).find(item=>item.id===x.id)
   let label
   if(t&&done(t,d)){label='Completed';completed++}
   else if(!t||!x.limit){label='Deferred';deferred++}
   else if(d===today){label='Open';pending++}
   else {label='Missed';missed++}
   details.push('<div class="later"><b>'+pretty(d)+' · '+esc(x.name)+'</b><small>'+label+'</small></div>')
  }
 }
 if(!details.length)return ''
 return '<details class="options"><summary>High priorities · last 30 days</summary><p>'+completed+' completed · '+missed+' missed · '+deferred+' deferred · '+pending+' open. Completion uses the recorded routine minimum.</p>'+details.reverse().join('')+'</details>'
}
function weekAction(a,id,b){
 if(a==='repair')return repairBlock(id,selected)
 if(a==='refreshWeek'){calendarAction('askCalendar');$('modal').resumeWeek=weekDraft.prefs;return}
 if(a==='weekDay')b.classList.toggle('picked')
 if(a==='weekOptions')weekOptions()
 if(a==='weekAdjust')weekOptions(weekDraft.prefs)
 if(a==='weekPreview')previewWeek(readWeek())
 if(a==='repeatWeek')previewWeek(weekdayRules())
 if(a==='weekApply')applyWeek()
 if(a==='weekUndo'){
  for(const [d,g] of Object.entries(state.guided||{}))if(d>today&&g.batch===state.lastBatch)clearGuided(d)
  delete state.lastBatch;commit('Future blocks from the last batch removed')
 }
}


function conflictNotice(d){
 if(d<today)return ''
 const rows=pendingQueue(d),busy=blocksFor(d),fixed=otherSlots(d,rows.map(q=>q.id))
 return rows.filter(q=>q.until!=null&&[...busy,...fixed].some(b=>b.start<q.until&&b.end>q.from)).map(q=>{
  const next=repairTime(q,d)
  return '<div class="guideSummary"><b>'+esc(find(q.id).name)+' overlaps another commitment</b><p>'+pretty(d)+' · '+showTime(q.from)+' – '+showTime(q.until)+'</p>'+
  (next?btn('repair:'+q.id,'Move to '+showTime(next.from)+' – '+showTime(next.until),'soft wide'):btn('advise','No open slot · adjust plan','soft wide'))+'</div>'
 }).join('')
}
function repairTime(q,d){
 const t=find(q.id),weekly=!!state.guided?.[d]?.batch
 const prefs=weekly?(state.guided[d].prefs||weekdayRules()):null
 const by=prefs?.rules[t.id]?.by||targetBy(t,d).by
 const deadline=Math.min(by?atMinute(by):1439,prefs?atMinute(prefs.to):1439)
 const start=Math.max(d===today?wallMinute()+1:0,prefs?atMinute(prefs.from):0)
 const length=Math.ceil((q.limit-value(t,d))/60)
 const gap=prefs?.gap??state.windows?.[d]?.gap??0
 const all=pendingQueue(d)
 const others=otherSlots(d,all.map(x=>x.id))
 for(const x of all)if(x!==q)others.push({start:x.from-gap,end:x.until+gap})
 const later=freeSlot(d,Math.max(q.from,start),length,deadline,others)
 const from=later??freeSlot(d,start,length,deadline,others)
 return from==null?null:{from,until:from+length}
}
function repairBlock(id,d){
 if(state.cycle||state.session||locked().includes(find(id)))return tell('Finish active work before rescheduling.')
 const q=pendingQueue(d).find(x=>x.id===id),next=q&&repairTime(q,d)
 if(!next)return tell('Availability changed. Review the plan again.')
 Object.assign(q,next)
 find(id).times[d]=hhmm(next.from)
 state.guided[d].moves.find(x=>x.id===id).time=hhmm(next.from)
 const original=state.weekBlocks?.[d]?.planned.find(x=>x.id===id)
 if(original)Object.assign(original,next)
 state.queues[d].sort((a,b)=>a.from-b.from)
 commit('Moved to '+showTime(next.from))
}
