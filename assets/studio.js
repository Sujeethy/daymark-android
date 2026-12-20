'use strict'
const dayTime=(t,d=today)=>t.times?.[d]||t.time
const atMinute=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5))
const hhmm=m=>pad(Math.floor(m/60))+':'+pad(m%60)
const remaining=(t,d=today)=>Math.max(0,t.goal-value(t,d))
const lineButton=(a,k,name,sub)=>btn(a,svg(k,20)+'<span class="copy">'+esc(name)+'<small>'+esc(sub)+'</small></span>'+svg('right',17),'line')
const homeLogo='<svg width="33" height="33" viewBox="0 0 40 40" fill="none" stroke="#ffbb84" stroke-width="3.2" stroke-linecap="round"><path d="M4 24h32M9 30h22M16 36h8M9 23a11 11 0 0122 0M20 3v3M6 9l2 2m26-2-2 2"/></svg>'
const readyCards=()=> (state.deck||[]).filter(c=>c.due<=today).sort((a,b)=>a.due.localeCompare(b.due))
function nextTask(){
 const list=tasks().filter(t=>!done(t))
 const now=atMinute(new Date().toTimeString())
 return find(state.session?.id)||find(state.cycle?.id)||list.find(t=>t.id===record(today).pin)||
 list.filter(t=>dayTime(t)<=hhmm(now)&&!t.optional).pop()||list.find(t=>!t.optional)||list[0]
}
function spotlight(s,d){
 const t=d===today&&nextTask(),n=s.ts.filter(t=>done(t,d)).length
 const title=t?t.name:d>today?'Your schedule':!s.ts.length?'Make a plan':n===s.ts.length?'Day complete':pretty(d)
 const heading=d===today&&state.cycle?'Read & enjoy':t&&live(t)?'In progress':t?'Up next':d===today?'Today':'Daily summary'
 const act=d!==today?'today':!t?s.ts.length?'review:'+d:'add':state.session||state.cycle?'focus':'do:'+t.id
 const label=d!==today?'Back to today':!t?s.ts.length?'Review day':'Add routine':state.session||state.cycle?'Return to timer':t.kind==='check'?'Check in':t.kind==='count'?'Log '+t.step+' '+esc(t.unit):(value(t)?'Resume':'Start')+' · '+mins(nextLimit(t)-value(t))
 return '<section class="horizon"><canvas width="1000" height="600" id="landscape" aria-hidden="true"></canvas><div class="shade"></div><div class="lead">'+
 '<div class="over">'+svg('clock',15)+heading+(t&&!state.session?' · '+time(dayTime(t)):'')+'</div><h2>'+esc(title)+'</h2>'+
 '<div class="leadActions">'+btn(act,svg(t&&t.kind==='timer'?'play':!t?'right':'check',15)+label,'sunrise')+
 (t&&!state.session&&!state.cycle?btn('details:'+t.id,'Details','ghost'):'')+'</div></div>'+
 '<div class="score">'+btn('filterBy:Done',svg('check',17)+n+' of '+s.ts.length)+'<span>'+svg('focus',17)+mins(s.seconds)+'</span>'+btn('awards',star+points(d)+' XP')+'</div></section>'
}
function toolsToday(){
 const count=dueItems().length
 return '<div class="launch">'+btn(state.cycle||state.session?'focus':'cycle',svg('book',18)+(state.cycle||state.session?'Current session':'Read & enjoy'))+
 btn('study',svg('study',20)+'Learning'+(count?' <i>'+count+'</i>':''))+'</div>'
}
function planner(){
 const d=selected,ts=tasks(d),open=ts.filter(t=>!done(t,d))
 const load=open.filter(t=>t.kind==='timer').reduce((n,t)=>n+remaining(t,d),0)
 return '<div class="row title"><h1>Plan</h1>'+btn('calendar',pretty(d)+svg('down',16),'datelink')+'</div>'+strip()+
 '<div class="panel pad"><h2>'+mins(load)+' remaining</h2><p>'+open.length+' open routines · '+pretty(d)+'</p>'+
 (d>=today?btn('pack',svg('clock',18)+'Fit to available time','primary'):'')+'</div>'+
 '<div class="row space"><h2>Timeline</h2>'+btn('templates','Edit schedule','textBtn')+'</div>'+
 (ts.map(t=>btn(d<today?'review:'+d:'schedule:'+t.id,'<span>'+time(dayTime(t,d))+'</span>'+badge(t.icon)+'<span class="copy">'+esc(t.name)+'<small>'+(done(t,d)?'Done':t.kind==='timer'?mins(remaining(t,d)):t.kind==='check'?'Check-in':value(t,d)+' / '+t.goal)+(t.times?.[d]?' · Moved':'')+'</small></span>'+svg('right',15),'slot')).join('')||'<p>No routines on this date.</p>')+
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
 tasks(selected).filter(t=>t.kind==='timer'&&!done(t,selected)).map(t=>toggle('queue'+t.id,esc(t.name),!t.optional)).join('')+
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
 const pending=queue.filter(x=>tasks().some(t=>t.id===x.id&&value(t)<x.limit))
 if(!queue.length)return ''
 const x=pending[0]
 return '<div class="queue">'+(x?btn('queueStart',svg('play',15)+'<span class="copy">'+esc(find(x.id).name)+'<small>'+mins(x.limit-value(find(x.id)))+' left · '+pending.length+' in queue</small></span>'):'Queue complete')+icon('queueClear','close','Clear queue')+'</div>'
}
function studio(a,id,t,b){
 const day=record(today)
 switch(a){
 case 'schedule':schedule(t);break
 case 'move':{
  if(!$('slot').value)return tell('Pick a time.')
  if(live(t)||locked().includes(t))return tell('Finish the active task first.')
  t.times??={}
  t.times[selected]=$('slot').value
  commit('Time updated for '+pretty(selected));break
 }
 case 'pin':day.pin=id;persist();go('today');break
 case 'pack':sessionBudget();break
 case 'previewQueue':previewQueue();break
 case 'saveQueue':
  state.queues??={}
  state.queues[selected]=proposal.map(x=>({id:x.id,limit:Math.min(find(x.id).goal,value(find(x.id),selected)+x.minutes*60)}))
  commit('Session saved');if(selected===today)go('today');break
 case 'queueClear':delete state.queues[today];commit();break
 case 'queueStart':{
  const x=state.queues[today].find(q=>tasks().some(t=>t.id===q.id&&value(t)<q.limit))
  if(x)run(find(x.id),x.limit)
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
