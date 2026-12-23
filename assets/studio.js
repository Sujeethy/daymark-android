'use strict'
const dayTime=(t,d=today)=>t.times?.[d]||t.time
const atMinute=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5))
const hhmm=m=>pad(Math.floor(m/60))+':'+pad(m%60)
const remaining=(t,d=today)=>Math.max(0,t.goal-value(t,d))
const lineButton=(a,k,name,sub)=>btn(a,svg(k,20)+'<span class="copy">'+esc(name)+'<small>'+esc(sub)+'</small></span>'+svg('right',17),'line')
const homeLogo='<svg width="33" height="33" viewBox="0 0 40 40" fill="none" stroke="#ffbb84" stroke-width="3.2" stroke-linecap="round"><path d="M4 24h32M9 30h22M16 36h8M9 23a11 11 0 0122 0M20 3v3M6 9l2 2m26-2-2 2"/></svg>'
const readyCards=()=> (state.deck||[]).filter(c=>c.due<=today).sort((a,b)=>a.due.localeCompare(b.due))
function pendingQueue(d=today){
 const timers=tasks(d).filter(t=>t.kind==='timer'&&!skipped(t,d))
 return (state.queues?.[d]||[]).filter(q=>timers.some(t=>t.id===q.id&&value(t,d)<q.limit))
}
function intentLimit(t){
 const x=pendingQueue().find(q=>q.id===t.id)
 const pause=record(today).pause
 if(pause?.id===t.id&&pause.limit>value(t))return pause.limit
 if(x)return x.limit
 if(state.trial?.id===t.id&&!state.trial.alt&&state.trial.dates.includes(today)&&value(t)<threshold(t))return threshold(t)
 return nextLimit(t)
}
const skipped=(t,d=today)=>!!(record(d).skips?.[t.id]||t.deferred?.[d])&&!done(t,d)
const amount=(t,n)=>n+' '+esc(n===1&&['pages','steps','cups','books','reps','glasses'].includes(t.unit)?t.unit==='glasses'?'glass':t.unit.slice(0,-1):t.unit)
const nightNow=()=>new Date().toTimeString().slice(0,5)>=state.night
function nextTask(timersOnly=false){
 const list=tasks().filter(t=>(!timersOnly||t.kind==='timer')&&!done(t)&&!skipped(t))
 const now=new Date().toTimeString().slice(0,5)
 const paused=record(today).pause
 const explicit=find(state.session?.id)||find(state.cycle?.id)||tasks().find(x=>x.id===paused?.id&&x.kind==='timer'&&!skipped(x)&&value(x)<paused.limit)||list.find(t=>t.id===record(today).pin)||find(pendingQueue()[0]?.id)
 if(explicit)return explicit
 const upcoming=list.filter(t=>dayTime(t)>=now)
 const recent=list.filter(t=>dayTime(t)<now&&atMinute(now)-atMinute(dayTime(t))<90&&!t.optional).pop()
 if(nightNow())return upcoming[0]||null
 return recent||upcoming.find(t=>!t.optional)||upcoming[0]||list.at(-1)
}
function spotlight(s,d){
 const is=d===today,t=is&&nextTask(),n=s.ts.filter(t=>done(t,d)).length
 const wrap=is&&!t&&s.ts.length&&n<s.ts.length
 const title=t?t.name:d>today?'Your schedule':!s.ts.length?'Make a plan':n===s.ts.length?'Day complete':wrap?'Close out today':pretty(d)
 const inQueue=t&&pendingQueue()[0]?.id===t.id
 const paused=t&&record(today).pause?.id===t.id&&record(today).pause.limit>value(t)
 const c=is&&state.cycle,active=t&&live(t)
 const late=t&&atMinute(new Date().toTimeString())-atMinute(dayTime(t))>=90
 let heading=c?(c.step==='enjoy'?(state.breakEnd>Date.now()?'On a break':'Break complete'):c.step==='rest'?'Reading saved':'Reading'):active?'In progress':paused?'Paused':inQueue?'Next in queue':t?late?'Catch up':'Up next':is?'Today':'Daily summary'
 const resting=c&&c.step==='enjoy'&&state.breakEnd>Date.now()
 const resumeAfterBreak=c?.single&&c.limit>value(t)
 const cycleAction=resting?'focus':c?.single?resumeAfterBreak?'restDone:resume':'restDone':c?.step==='rest'?'rest':c?.step==='read'?'resumeCycle':'nextRead'
 const cycleLabel=resting?'View break':c?.single?resumeAfterBreak?'Resume timer':'Done':c?.step==='rest'?'Take a break':c?.step==='read'?'Resume reading':c?.first==='enjoy'?'Start reading':'Start next round'
 const act=!is?'today':!t?s.ts.length?'review:'+d:'add':active?'focus':c?cycleAction:inQueue?'queueStart':paused?'continue:'+t.id:'do:'+t.id
 const guide=t&&!active&&!c&&guideBoundary(t)
 const label=!is?'Back to today':!t?s.ts.length?'Review day':'Add routine':active?'Open timer':c?cycleLabel:guide?.early?'Starts '+showTime(guide.q.from):guide&&guide.left<=0?'Replan':t.kind==='check'?'Check in':t.kind==='count'?'Log '+amount(t,t.step):(value(t)||paused?'Resume':'Start')+' · '+mins(Math.ceil(Math.min(guide?.left??Infinity,intentLimit(t)-value(t))/60)*60)+(paused?' left':'')
 const clockLabel=active?'<b id="mini">'+clock(sessionLimit(t)-value(t))+'</b>':resting?'<b id="restClock">'+clock(Math.ceil((state.breakEnd-Date.now())/1000))+'</b>':paused?' · '+mins(value(t))+' saved':t&&!c?' · '+time(dayTime(t)):''
 const note=t&&guidedNote(t)
 const quick=t&&!active&&!c&&!locked().includes(t)&&!protectedTimer(t)
 return '<section class="horizon"><canvas width="1000" height="600" id="landscape" aria-hidden="true"></canvas><div class="shade"></div><div class="lead">'+
 '<div class="over">'+svg('clock',15)+heading+clockLabel+'</div><h2>'+esc(title)+'</h2>'+(note?'<div class="resumeNote">'+esc(note)+'</div>':'')+
 '<div class="leadActions">'+btn(act,svg(act==='restDone'?'check':t&&t.kind==='timer'?'play':!t?'right':'check',15)+label,'sunrise')+
 (c&&!c.single&&c.step==='rest'?btn('extendRead:5','+5 min','ghost'):c&&!c.single&&c.step==='enjoy'&&!resting?btn('extendEnjoy:5','+5 min','ghost'):'')+
 (quick&&t.kind!=='check'?btn('finish:'+t.id,'Mark done','ghost'):active?btn('do:'+t.id,'Pause','ghost'):wrap?btn('tomorrow','Tomorrow','ghost'):'')+
 (quick&&!paused?btn('skip:'+t.id,'Skip','ghost'):'')+'</div></div>'+
 '<div class="score">'+btn('filterBy:Done',svg('check',17)+n+' of '+s.ts.length)+'<span>'+svg('focus',17)+mins(s.seconds)+'</span>'+btn('awards',star+points(d)+' XP')+'</div></section>'
}
function toolsToday(){
 const count=dueItems().length
 return '<div class="launch">'+(state.cycle||state.session?btn('logbook',svg('list',18)+'Session history'):btn('cycle',svg('book',18)+'Read & enjoy'))+
 btn('study',svg('study',20)+'Learning'+(count?' <i>'+count+'</i>':''))+'</div>'
}
function planner(){
 const d=selected,ts=tasks(d),open=ts.filter(t=>!done(t,d)&&!skipped(t,d))
 const load=open.filter(t=>t.kind==='timer'&&!skipped(t,d)).reduce((n,t)=>n+remaining(t,d),0)
 return '<div class="row title"><h1>Plan</h1>'+btn('calendar',pretty(d)+svg('down',16),'datelink')+'</div>'+strip()+
 '<div class="weekTools">'+btn(state.weekRules?'repeatWeek':'weekOptions',svg('today',18)+(state.weekRules?'Repeat weekly plan':'Plan seven days'),'soft')+(state.weekRules?btn('weekOptions','Edit','textBtn'):'')+
 (state.lastBatch?btn('weekUndo','Undo week','textBtn'):'')+'</div>'+conflictNotice(d)+
 '<div class="panel pad"><h2>'+mins(load)+' remaining</h2><p>'+open.length+' open routines · '+pretty(d)+'</p>'+
 (d>=today?(timerList(d).length?btn('advise',svg('clock',18)+'Plan around my day','primary')+btn('pack','Build a manual queue','manage'):'')+
 btn('busy','Busy times · '+(blocksFor(d).length),'soft wide')+
 (state.guided?.[d]?btn('clearGuided','Undo time changes','manage'):''):'')+'</div>'+
 '<div class="row space"><h2>Timeline</h2>'+btn('templates','Edit schedule','textBtn')+'</div>'+
 (ts.map(t=>btn(d<today?'review:'+d:'schedule:'+t.id,'<span>'+time(dayTime(t,d))+'</span>'+badge(t.icon)+'<span class="copy">'+esc(t.name)+'<small>'+(done(t,d)?'Done':skipped(t,d)?'Skipped':t.kind==='timer'?mins(remaining(t,d)):t.kind==='check'?'Check-in':value(t,d)+' / '+t.goal)+(t.times?.[d]?' · Moved':'')+'</small></span>'+svg('right',15),'slot')).join('')||'<p>No routines on this date.</p>')+
 btn('examples','Browse routine ideas','soft wide')
}
function schedule(t){
 show(t.name,field('Time for '+pretty(selected),'slot',dayTime(t,selected),'time')+'<p>Only this date changes. Your usual time is '+time(t.time)+'.</p>'+
 btn('move:'+t.id,'Save time','primary')+(selected===today&&!done(t)?btn('pin:'+t.id,'Make this my next task','soft wide'):'')+
 btn('edit:'+t.id,'Edit recurring routine','manage'))
}
function sessionBudget(){
 show('Fit to available time',field('Minutes available','budget',30,'number')+
 '<p>Build a short queue for '+pretty(selected)+'. Choose the routines you want to include. Your reminders and goals stay in place.</p>'+
 tasks(selected).filter(t=>t.kind==='timer'&&!done(t,selected)&&!skipped(t,selected)).map(t=>toggle('queue'+t.id,esc(t.name),!t.optional)).join('')+
 btn('previewQueue','Preview session','primary'))
}
let proposal=[]
function previewQueue(){
 let left=Number($('budget').value)
 if(!Number.isInteger(left)||left<1||left>720)return tell('Choose 1 to 720 minutes.')
 proposal=[]
 for(const t of tasks(selected)){
  if(!$('queue'+t.id)?.checked||!left)continue
  const minutes=Math.min(left,Math.ceil((threshold(t)-value(t,selected))/60))
  proposal.push({id:t.id,minutes});left-=minutes
 }
 if(!proposal.length)return tell('Select an unfinished timer first.')
 for(const p of proposal){
  const extra=Math.min(left,Math.ceil(remaining(find(p.id),selected)/60)-p.minutes)
  p.minutes+=extra;left-=extra
 }
 show('Your session','<p>Start one timer at a time. Each one counts toward its regular target.</p>'+
 proposal.map(p=>'<div class="line">'+esc(find(p.id).name)+'<em>'+p.minutes+' min</em></div>').join('')+
 (left?'<p>'+left+' minutes left for a break.</p>':'')+btn('saveQueue','Save for '+pretty(selected),'primary')+btn('pack','Adjust','manage'))
}
function queued(){
 const queue=state.queues?.[today]||[]
 const pending=pendingQueue()
 if(!queue.length||state.cycle||state.session||state.guided?.[today]&&pending.length)return ''
 return btn('viewQueue',svg('list',18)+(pending.length?pending.length+' left in your session':'Session complete')+svg('right',15),'banner')

}
function studio(a,id,t,b){
 const day=record(today)
 switch(a){
 case 'tomorrow':go('plan');selected=shift(today,1);render();break
 case 'skip':
  if(!t||live(t)||locked().includes(t)||protectedTimer(t)||state.cycle?.id===id)return
  day.skips??={};day.skips[id]=true;if(day.pause?.id===id)delete day.pause
  commit('Skipped today · restore from Routines');break
 case 'restore':if(day.skips)delete day.skips[id];if(t.deferred)delete t.deferred[today];commit('Back on today’s list');break
 case 'schedule':schedule(t);break
 case 'move':{
  if(!$('slot').value)return tell('Pick a time.')
  if(live(t)||locked().includes(t))return tell('Finish the active task first.')
  if(state.guided?.[selected])clearGuided(selected)
  t.times??={}
  t.times[selected]=$('slot').value
  commit('Time updated for '+pretty(selected));break
 }
 case 'pin':day.pin=id;delete day.pause;persist();go('today');break
 case 'pack':sessionBudget();break
 case 'previewQueue':previewQueue();break
 case 'saveQueue':
  clearGuided(selected)
  if(selected===today){delete day.pin;delete day.pause;delete day.receipt}
  state.queues??={}
  state.queues[selected]=proposal.map(x=>({id:x.id,limit:Math.min(find(x.id).goal,value(find(x.id),selected)+x.minutes*60)}))
  commit('Session saved');if(selected===today)go('today');break
 case 'viewQueue':show('Your session',(state.queues[today]||[]).map(q=>{
  const item=find(q.id)
  if(!item)return ''
  return '<div class="line">'+(q.from!=null?showTime(q.from)+' · ':'')+esc(item.name)+'<em>'+(value(item)>=q.limit?'Done':mins(q.limit-value(item))+' left')+'</em></div>'
 }).join('')+(pendingQueue().length?btn('queueStart','Start next timer','primary'):'')+btn('queueClear','Clear queue','manage'));break
 case 'queueClear':clearGuided(today);commit();break
 case 'queueStart':{
  const x=pendingQueue()[0]
  if(x)run(find(x.id),intentLimit(find(x.id)))
  break
 }
 case 'pastLog':{
  if(selected>=today)return
  show('Progress · '+pretty(selected),'<p>Enter actual totals for this day. Changes update past insights and leave today’s reminders alone.</p>'+
   tasks(selected).map(x=>x.kind==='check'?toggle('past'+x.id,esc(x.name),done(x,selected)):
   field(esc(x.name)+' · '+(x.kind==='timer'?'minutes':esc(x.unit)),'past'+x.id,x.kind==='timer'?Math.floor(value(x,selected)/60):value(x,selected),'number','min="0"')).join('')+btn('savePast','Save corrections','primary'))
  break
 }
 case 'savePast':{
  if(selected>=today)return
  const changes={}
  for(const x of tasks(selected)){
   const el=$('past'+x.id),n=x.kind==='check'?Number(el.checked):Number(el.value)
   if(!Number.isInteger(n)||n<0||n>(x.kind==='timer'?1440:x.goal))return tell('Check the total for '+x.name)
   if(x.kind==='timer'&&n===Math.floor(value(x,selected)/60))continue
   changes[x.id]=x.kind==='timer'?n*60:n
  }
  state.history[selected]??=newDay()
  Object.assign(state.history[selected].values,changes)
  commit('Past progress updated');break
 }
 case 'goal':show('Weekly focus goal',field('Minutes per week','weekTarget',state.weekTarget||300,'number')+
  '<p>Counts all timer minutes from Monday to Sunday, including time logged manually. Breaks are excluded.</p>'+btn('setTarget','Save goal','primary')+(state.weekTarget?btn('clearTarget','Remove goal','manage'):''));break
 case 'setTarget':{
  const n=Number($('weekTarget').value)
  if(!Number.isInteger(n)||n<1||n>10080)return tell('Choose 1 to 10,080 minutes.')
  state.weekTarget=n;commit('Goal saved');break
 }
 case 'clearTarget':delete state.weekTarget;commit();break
 default:libraryAction(a,id,t,b)
 }
}

function weeklyGoal(){
 if(!state.weekTarget)return lineButton('goal','focus','Set a weekly goal','Choose how much focus time to aim for')
 const elapsed=(date(today).getDay()+6)%7
 const seconds=pastDays(elapsed+1).reduce((sum,d)=>sum+stats(d).seconds,0)
 const goal=state.weekTarget*60,pace=Math.ceil((goal-seconds)/(7-elapsed)/60)
 return btn('goal',svg('focus',20)+'<span class="copy">Weekly goal · '+mins(seconds)+' / '+mins(goal)+'<i class="track"><i style="width:'+Math.min(100,seconds/goal*100)+'%"></i></i><small>'+(pace>0?pace+' min per day through Sunday':'Goal reached · well done')+'</small></span>'+svg('right',16),'line')
}
