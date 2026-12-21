'use strict'
const exactDuration=n=>n%60?Math.floor(n/60)+'m '+n%60+'s':mins(n)
function freeSlot(d,from,duration,deadline,avoid=[]){
 let cursor=from
 const busy=[...blocksFor(d),...avoid].sort((a,b)=>a.start-b.start)
 for(const b of busy)if(cursor<b.end&&cursor+duration>b.start)cursor=b.end
 return cursor+duration<=Math.min(deadline,atMinute(state.night))?cursor:null
}
function otherSlots(d,exclude){
 return tasks(d).filter(t=>!exclude.includes(t.id)&&!done(t,d)&&!skipped(t,d)).map(t=>{
  const start=atMinute(dayTime(t,d))
  return {start,end:start+(t.kind==='timer'?Math.ceil(remaining(t,d)/60):5)}
 })
}
function placeDeferred(d,p){
 const avoid=otherSlots(d,[...p.choices,...p.late].filter(x=>x.when<p.end).map(x=>x.t.id))
 for(const x of p.late){
  if(x.priority==='later'||x.when>=p.end||x.due<=p.end||x.reason==='Active Shield goal')continue
  const gap=10
  const t=x.t
  let start=freeSlot(d,p.end,x.minimum,x.due,avoid)
  if(start==null)continue
  // Allow a short transition after a meeting if a second slot is available.
  start=freeSlot(d,start+gap,x.minimum,x.due,avoid)??start
  x.move=start
  avoid.push({start,end:start+x.minimum})
 }
 return p
}
function nextOpening(t){
 const bound=guideBoundary(t)
 if(!bound||bound.early||bound.left>0)return
 const d=today,by=targetBy(t,d).by
 const minutes=Math.ceil((bound.q.limit-value(t))/60)
 const start=freeSlot(d,Math.max(wallMinute()+1,bound.q.until),minutes,by?atMinute(by):1439,otherSlots(d,[t.id]))
 if(start!=null)return {q:bound.q,minutes,start}
}
function recoveryButton(t){
 const slot=nextOpening(t)
 if(!slot)return ''
 return btn('recover:'+t.id,'Move remaining '+exactDuration(slot.q.limit-value(t))+' to '+showTime(slot.start),'soft wide')
}
function recover(id){
 const t=find(id),slot=t&&nextOpening(t)
 if(!slot||live(t)||locked().includes(t)||state.cycle)return tell('Availability changed. Replan the remaining time.')
 const {q,start,minutes}=slot
 q.from=start;q.until=start+minutes
 t.times[today]=hhmm(start)
 state.guided[today].moves.find(m=>m.id===id).time=hhmm(start)
 state.queues[today].sort((a,b)=>a.from-b.from)
 delete record(today).receipt
 commit('Moved to '+showTime(start));go('today')
}
function guidedNote(t){
 const day=record(today)
 if(!day.pause&&!state.guided?.[today]&&!live(t)&&!state.cycle)return ''
 return state.session?.id===t.id&&state.session.notes||noteFor(t,today)||''
}
function blockHint(t){
 const q=state.queues?.[today]?.find(x=>x.id===t.id&&x.until!=null&&value(t)<x.limit)
 if(!q)return ''
 const left=q.limit-value(t)
 return '<p class="stopTime">Stops by '+showTime(q.until)+(state.session&&state.session.limit<q.limit?' · '+mins(Math.ceil((q.limit-state.session.limit)/60)*60)+' left for later':'')+'</p>'
}
