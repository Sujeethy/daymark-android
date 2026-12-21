'use strict'
function recordSession(t,s){
 const day=record(s.date),v=day.values[t.id]
 const length=s.base==null?0:Math.max(0,v-s.base)
 if(!length)return
 day.sessions??=[]
 day.sessions.push({id:t.id,title:t.name,start:s.start,seconds:length,notes:s.notes||'',interruptions:s.interruptions||0})
}
function sessionPanel(t){
 const s=state.session
 const day=record(today)
 const last=day.sessions?.filter(x=>x.id===t.id).at(-1)
 if(!s)return (last?'<div class="previous">Last session · '+mins(last.seconds)+(last.notes?'<p>'+esc(last.notes)+'</p>':'')+'</div>':'')+
 btn('logbook','View session history','manage')
 return '<div class="capture">'+btn('capture',svg('journal',17)+(s.notes?'Edit notes':'Quick note'))+btn('interrupted',svg('plus',15)+'Distraction'+(s.interruptions?' · '+s.interruptions:''))+'</div>'
}
function sessionHistory(){
 const logs=Object.entries(state.history).sort(([a],[b])=>b.localeCompare(a)).flatMap(([d,h])=>(h.sessions||[]).slice().reverse().map(x=>({...x,date:d})))
 const minutes=logs.reduce((s,x)=>s+x.seconds,0)
 const slots=[0,0,0,0]
 for(const x of logs)slots[Math.floor(new Date(x.start).getHours()/6)]+=x.seconds
 const best=slots.indexOf(Math.max(...slots))
 show('Session history',logs.length?'<div class="big">'+mins(minutes)+'</div><p>'+logs.length+' timed sessions · '+logs.reduce((s,x)=>s+x.interruptions,0)+' distractions logged. Most time recorded '+['before 6 AM','between 6 AM and noon','between noon and 6 PM','after 6 PM'][best]+'.</p>'+
 '<input type="search" id="sessionFind" placeholder="Search session notes" aria-label="Search sessions"><div id="logList"></div>':'<p>Start a timer and pause or finish it to create your first entry. Manually added minutes stay in Insights.</p>'+btn('focus','Choose a timer','primary'))
 if(logs.length){
  const draw=()=>{$('logList').innerHTML=logs.filter(x=>(x.title+' '+x.notes).toLowerCase().includes($('sessionFind').value.toLowerCase())).map(x=>'<div class="entry"><small>'+stamp(x.date)+' · '+time(new Date(x.start).toTimeString().slice(0,5))+'</small><div class="row"><b>'+esc(x.title)+'</b><em>'+mins(x.seconds)+'</em></div>'+(x.notes?'<p>'+esc(x.notes)+'</p>':'')+(x.interruptions?'<small>'+x.interruptions+' distractions</small>':'')+'</div>').join('')||'<p>No matching sessions.</p>'}
  $('sessionFind').oninput=draw;draw()
 }
}
function captureAction(a,b,t,id){
 const s=state.session
 switch(a){
 case 'receiptDone':delete record(today).receipt;persist();go('today');break
 case 'takeBreak':show('Take a break','<p>Your timer pauses when the break starts. Resume whenever you’re ready.</p>'+[5,10,15].map(n=>btn('startRest:'+id+','+n,n+' minutes','soft wide')).join(''));break
 case 'startRest':{
  const [key,duration]=id.split(','),target=find(key)
  if(!target||state.cycle||s&&s.id!==key)return
  const limit=s?sessionLimit(target):0
  if(s){settle(true);if(value(target)<limit)record(today).pause={id:key,limit}}
  delete record(today).receipt
  state.cycle={id:key,single:true,date:today,step:'enjoy',limit}
  state.breakEnd=Date.now()+Number(duration)*60000
  persist();go('focus');break
 }
 case 'restDone':{
  const c=state.cycle
  if(!c?.single)return
  delete state.cycle;delete state.breakEnd
  if(id==='resume'&&c.limit>value(find(c.id))){persist();go('today');run(find(c.id),c.limit)}
  else {persist();go('today')}
  break
 }
 case 'logbook':sessionHistory();break
 case 'capture':
  show('Quick note',notesBox('scratch','Remember this for later',s.notes||'','Idea, question or next step')+btn('saveScratch:'+s.start,'Save note','primary'))
  $('scratch').focus()
  break
 case 'saveScratch':{
  const key=Number(b.dataset.act.split(':')[1])
  const x=s?.start===key?s:record(today).sessions?.find(x=>x.start===key)
  if(!x)return tell('This session is no longer available.')
  x.notes=$('scratch').value.trim();commit('Note saved');break
 }
 case 'interrupted':
  if(!s)return
  s.interruptions=(s.interruptions||0)+1;commit('Distraction noted · back to focus');break
 }
}

function sessionReceipt(t){
 const log=record(today).sessions?.filter(x=>x.id===t.id).at(-1)
 const next=pendingQueue()[0]
 return '<h1>Session saved</h1><section class="panel pad center immersion"><canvas id="landscape" width="1000" height="600" aria-hidden="true"></canvas><div class="successMark">'+svg('check',42)+'</div><h2 class="mid">'+esc(t.name)+'</h2><div class="big">'+mins(log?.seconds||value(t))+'</div><p class="saved">'+mins(value(t))+' logged today · '+level(t)+'</p>'+
 (log?.notes?'<div class="previous">'+esc(log.notes)+'</div>':'')+
 recoveryButton(t)+btn('receiptDone','Done','primary')+btn('startRest:'+t.id+',5',svg('clock',18)+'Take a 5 min break','soft wide')+
 (next&&next.id!==t.id?btn('queueStart','Next · '+esc(find(next.id).name),'soft wide'):'')+
 btn('details:'+t.id,'View progress or continue','manage')+'</section>'
}
