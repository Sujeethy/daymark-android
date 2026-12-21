'use strict'
const blocksFor=d=>[...(state.busy?.[d]||[]),...(state.calendarTimes?.days?.[d]||[])].sort((a,b)=>a.start-b.start)
const intervalText=b=>showTime(b.start)+' – '+(b.end===1440?'midnight':showTime(b.end))
window.busyResult=events=>{
 if(!Array.isArray(events)){tell('Could not read your calendar. You can enter busy times manually.');return}
 const days={}
 for(let i=0;i<8;i++){
  const d=shift(today,i),begin=+new Date(d+'T00:00'),stop=+new Date(shift(d,1)+'T00:00')
  const ranges=[]
  for(const [a,b] of events){
   if(b<=begin||a>=stop||a>=b)continue
   const start=a<=begin?0:atMinute(new Date(a).toTimeString())
   const end=b>=stop?1440:atMinute(new Date(Math.ceil(b/60000)*60000).toTimeString())||1440
   const last=ranges.at(-1)
   if(last&&start<=last.end)last.end=Math.max(last.end,end)
   else ranges.push({start,end})
  }
  days[d]=ranges
 }
 if(dialog!=='calendarConsent')return
 state.calendarTimes={days,checked:Date.now()}
 const resume=$('modal').resumeWeek
 delete $('modal').resumeWeek
 persist();render()
 if(resume)previewWeek(resume)
 else busyTime()
 tell('Updated busy times for eight days')
}
function calendarAction(a){
 if(a==='askCalendar'&&state.session)return tell('Pause your timer before refreshing.')
 if(a==='askCalendar')delete $('modal').resumeWeek
 if(a==='askCalendar')show('Use calendar busy times?','<p>Android will request read access to your calendar. Daymark reads timed busy periods for today and the next seven days from visible calendars. It saves only time ranges on this device. All-day events are excluded.</p><p>This is a snapshot. Refresh after changes. No calendar entries will be edited.</p>'+btn('syncTimes','Read busy times','primary')+btn('close','Cancel','manage'),'calendarConsent')
 if(a==='syncTimes'){
  if(!phone)return tell('Calendar access is available on Android.')
  phone.request('calendar')
 }
 if(a==='dropTimes'){delete state.calendarTimes;persist();render();busyTime();tell('Saved calendar times removed')}
}
function calendarControls(){
 const data=state.calendarTimes,slots=data?.days[selected]
 return '<h3>Android calendar</h3>'+(data?'<p>Snapshot · '+esc(new Date(data.checked).toLocaleString())+'</p>'+(slots?.length?slots.map(b=>'<div class="line">'+intervalText(b)+'</div>').join(''):'<p>'+(slots?'No timed events marked busy.':'Outside the saved date range.')+'</p>'):'')+
 btn('askCalendar',data?'Refresh calendar times':'Import busy times','soft wide')+(data?btn('dropTimes','Forget calendar times','manage'):'')
}
function guideBoundary(t){
 const q=pendingQueue().find(x=>x.id===t.id)
 if(!q||q.until==null||!state.guided?.[today])return null
 const now=wallMinute(),busy=blocksFor(today).find(b=>b.end>Math.max(now,q.from))
 const until=Math.min(q.until,busy?.start??1440)
 const end=+new Date(today+'T'+hhmm(until))
 return {q,until,left:Math.floor((end-Date.now())/1000),early:now<q.from}
}
function guideStart(t,limit){
 const bounds=guideBoundary(t)
 if(!bounds||state.cycle)return limit
 if(bounds.early||bounds.left<=0){
  show('Your schedule changed','<p>'+(bounds.early?'This block starts at '+showTime(bounds.q.from)+'.':'This time window has ended.')+' Your progress is saved. Choose a new window or restore your original schedule.</p>'+btn('replanNow','Replan from now','primary')+btn('releaseWindow','Restore original times','soft wide'))
  return 0
 }
 return Math.min(limit,value(t)+bounds.left)
}
function guideBanner(){
 const q=pendingQueue()[0]
 if(!q||q.until==null||!state.guided?.[today])return ''
 const t=find(q.id),bound=guideBoundary(t)
 const short=!bound.early&&bound.left<q.limit-value(t)-60
 return '<div class="guideSummary"><div class="row"><b>'+esc(t.name)+'</b><small>'+showTime(q.from)+' – '+showTime(q.until)+'</small></div>'+
 (bound.early?'<p>Scheduled for '+showTime(q.from)+'.</p>':bound.left<=0?'<p>This block has passed. Replan to find a free slot.</p>':short?'<p>Only '+mins(Math.max(0,bound.left))+' fits now. The timer stops at '+showTime(bound.until)+'.</p>':'')+
 recoveryButton(t)+(state.guided[today].deferred||[]).map(id=>find(id)&&!done(find(id))?'<p>Later · '+esc(find(id).name)+' at '+time(dayTime(find(id)))+'</p>':'').join('')+
 '<div class="row">'+btn('viewQueue','See all blocks','textBtn')+btn('advise','Replan','textBtn')+'</div></div>'
}
