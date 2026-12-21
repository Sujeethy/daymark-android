'use strict'
// Voluntary weekly time diary. No background monitoring or inferred savings.
function lastMonday(){
 return shift(today,-((date(today).getDay()+6)%7)-7)
}
function impactData(){
 const entries=state.diary?.weeks||{}
 const weeks=Array.from({length:4},(_,i)=>shift(lastMonday(),-7*i))
 const recorded=weeks.filter(d=>entries[d]!=null)
 const saved=recorded.reduce((sum,d)=>sum+entries[d].before-entries[d].after,0)
 return {weeks,recorded,saved}
}
function impactLink(){
 const {recorded,saved}=impactData()
 return lineButton('impact','clock','Is planning getting faster?',recorded.length?recorded.length+' of 4 weeks logged · '+Math.abs(saved)+' min '+(saved<0?'extra':'saved'):'Compare planning time with your previous routine')
}
function impact(){
 const {weeks,recorded,saved}=impactData()
 const rows=state.diary?.weeks||{}
 const missing=4-recorded.length
 show('Planning time','<p>Compare the last four full weeks. Include planning, rescheduling and time spent correcting suggestions. Exclude the work itself.</p>'+
 (recorded.length?'<div class="panel pad"><h2>'+Math.abs(saved)+' min '+(saved<0?'more':'saved')+'</h2><p>Self-reported across '+recorded.length+' weeks. '+(missing?missing+' weeks unreported. No projection.':'Four-week goal of 180 min '+(saved>=180?'reached.':'not reached.'))+'</p>'+
 comparison('Progress toward 180 min',Math.max(0,saved),180)+'</div>':'<p>Record your actual times. Leave weeks blank if you don’t have comparable figures.</p>')+
 weeks.map(d=>lineButton('diary:'+d,'today',pretty(d)+' – '+pretty(shift(d,6)),rows[d]?rows[d].before+' min before · '+rows[d].after+' min with Daymark':'Add comparison')).join('')+
 '<p>These entries measure your own experience. Other changes in your week can affect the result.</p>'+btn('close','Close','primary'))
}
function diaryAction(a,id){
 if(a==='impact')return impact()
 if(!impactData().weeks.includes(id))return
 const entry=state.diary?.weeks?.[id]
 if(a==='diary')return show('Week of '+pretty(id),field('Previous method · min per comparable week','beforeM',entry?.before??'','number')+field('Daymark · minutes this week','afterM',entry?.after??'','number')+
 notesBox('contextNote','What changed?',entry?.note||'','Optional context')+btn('saveDiary:'+id,'Save comparison','primary')+(entry?btn('dropDiary:'+id,'Remove entry','manage'):''))
 if(a==='saveDiary'){
  const values=[$('beforeM').value,$('afterM').value]
  if(values.some(v=>!v||!Number.isInteger(+v)||+v<0||+v>10080))return tell('Enter both totals in whole minutes.')
  state.diary??={weeks:{}}
  state.diary.weeks[id]={before:+values[0],after:+values[1],note:$('contextNote').value.trim()}
 }else if(a==='dropDiary'&&entry)delete state.diary.weeks[id]
 persist();render();impact()
}
