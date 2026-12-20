'use strict'
const pastDays=n=>Array.from({length:n},(_,i)=>shift(today,i-n+1))
function library(){
 const deck=state.deck||[],due=readyCards().length
 return '<h1>Library</h1><div class="panel pad"><div class="row"><h2>Active recall</h2>'+btn('newCard',svg('plus',16)+'Card','textBtn')+'</div><p>'+(!deck.length?'Write a question about something you learned. Try to answer it from memory tomorrow.':due+' ready · '+deck.length+' cards · '+deck.reduce((n,c)=>n+c.attempts,0)+' attempts')+'</p>'+
 btn(due?'practice':deck.length?'cards':'newCard',due?'Review '+due+' cards':deck.length?'Browse cards':'Make your first card','primary')+'</div>'+
 '<div class="panel tools">'+lineButton('study','study','Learning plan',problems().length?problems().filter(x=>x.solved).length+' / '+problems().length+' problems solved':'Topics, problems and revisions')+
 lineButton('cards','book','Card collection','Search and edit your questions')+lineButton('logbook','focus','Session history','Focus notes, time and distractions')+lineButton('journal','journal','Journal','Search reflections and notes')+
 lineButton('review:'+today,'moon','Evening review','Close the day and plan tomorrow')+'</div>'+
 '<h2 class="space">Preferences</h2><div class="panel tools">'+lineButton('settings','settings','Settings','Reminders, timer and plan imports')+lineButton('shield','shield',withShield?'Shield':'App usage','Manage distractions')+lineButton('guide','sun','Quick tour','Get back into your routine')+'</div>'
}
function editCard(c){
 show(c?'Edit card':'New card',notesBox('question','Question',c?.q||'','What do you want to remember?')+notesBox('answer','Answer',c?.answer||'')+
 btn(c?'saveCard:'+c.id:'saveCard','Save card','primary')+(c?btn('deleteCard:'+c.id,'Delete card','manage danger'):''))
}
function catalog(journal){
 show(journal?'Journal':'Card collection','<input type="search" id="lookup" placeholder="Search" aria-label="Search">'+
 btn(journal?'review:'+today:'newCard',journal?'Write today’s reflection':'Add card','soft wide')+'<div id="matches"></div>')
 const rows=journal?Object.entries(state.history).sort(([a],[b])=>b.localeCompare(a)).map(([d,h])=>{
  const text=[h.reflection?.learned,h.reflection?.distracted,h.reflection?.improve,h.note].filter(Boolean).join(' · ')
  return text&&['review:'+d,stamp(d),text]
 }).filter(Boolean):(state.deck||[]).map(c=>['editCard:'+c.id,c.q,c.answer])
 const search=()=>{$('matches').innerHTML=rows.filter(r=>r.join(' ').toLowerCase().includes($('lookup').value.toLowerCase())).map(([a,k,v])=>lineButton(a,journal?'journal':'book',k,v)).join('')||'<p>No entries found.</p>'}
 $('lookup').oninput=search;search()
}
function practice(reveal=false){
 const due=readyCards(),c=due[0]
 if(!c)return show('Review complete','<p>Your next reviews are scheduled. Check back tomorrow.</p>'+btn('close','Done','primary'))
 show('Recall · '+due.length+' left','<div class="memory">'+esc(c.q)+'</div>'+
 (reveal?'<p class="answer">'+esc(c.answer)+'</p>'+btn('recall:'+c.id,'Got it · '+[3,7,14,30][Math.min(c.step,3)]+' days','primary')+btn('again:'+c.id,'Try again tomorrow','soft wide'):btn('reveal','Show answer','primary')))
}
let range=7
function patterns(){
 const dates=pastDays(range*2),data=dates.map(stats),now=data.slice(range),prior=data.slice(0,range)
 const total=rows=>rows.reduce((n,s)=>n+s.seconds,0)
 const delta=total(now)-total(prior),max=Math.max(60,...now.map(s=>s.seconds))
 const best=total(now)?now.findIndex(s=>s.seconds===Math.max(...now.map(v=>v.seconds))):-1,active=now.filter(s=>s.seconds).length
 const rows={}
 for(const [i,s] of now.entries())for(const t of s.ts)if(t.kind==='timer'){
   const v=value(t,dates[range+i])
   if(v)rows[t.category||'general']=(rows[t.category||'general']||0)+v
 }
 const recent=dates.slice(range)
 const counts=new Map()
 for(const d of recent)for(const t of habits(d)){
  if(d===today&&dayTime(t)>hhmm(atMinute(new Date().toTimeString())))continue
  const x=counts.get(t.name)||{name:t.name,miss:0}
  if(!done(t,d))x.miss++
  counts.set(t.name,x)
 }
 const weak=Array.from(counts.values()).sort((a,b)=>b.miss-a.miss)[0]
 return '<div class="panel pad"><div class="row"><b>Focus time</b><div class="segments">'+[7,14,30].map(n=>btn('range:'+n,n+'d',range===n?'picked':'')).join('')+'</div></div>'+
 '<div class="big">'+mins(total(now))+'</div><small>'+active+(active===1?' active day':' active days')+(total(prior)?' · '+(delta>=0?'+':'−')+mins(Math.abs(delta))+' vs prior '+range+' days':'')+'</small>'+
 '<div class="bars">'+now.map((s,i)=>btn('inspect:'+recent[i],'<i style="height:'+Math.max(3,s.seconds/max*100)+'%"></i>','bar',pretty(recent[i])+' '+mins(s.seconds))).join('')+'</div><div class="row muted"><small>'+pretty(recent[0])+'</small><small>Today</small></div>'+
 (best>=0?'<p>Most focused on '+pretty(recent[best])+' · '+mins(max)+'</p>':'<p>Start a timer to see when you focus best.</p>')+
 Object.entries(rows).sort((a,b)=>b[1]-a[1]).map(([key,v])=>'<div class="line">'+esc(categories[key])+'<em>'+mins(v)+'</em></div>').join('')+'</div>'+
 (weak?.miss>=2?btn('plan',svg('clock')+'<span class="copy">'+esc(weak.name)+'<small>Missed '+weak.miss+' times. Try another time today.</small></span>'+svg('right',16),'banner'):'')+
 btn('journal',svg('journal')+'Search your journal'+svg('right',17),'banner')
}
function libraryAction(a,id,t,b){
 const c=state.deck?.find(x=>x.id===id)
 switch(a){
 case 'range':range=Number(id);render();break
 case 'inspect':go('today');selected=id;render();break
 case 'newCard':editCard();break
 case 'fromTopic':{
  const item=state.items.find(x=>x.id===id)
  if(!item)return
  const notes=$('itemNotes')?.value
  if(notes!==undefined){item.notes=notes;persist()}
  editCard()
  $('question').value=('How would I explain '+item.title+'?').slice(0,500)
  $('answer').value=notes||item.notes||''
  break
 }
 case 'editCard':editCard(c);break
 case 'saveCard':{
  const q=$('question').value.trim(),answer=$('answer').value.trim()
  if(!q||!answer)return tell('Enter both question and answer.')
  state.deck??=[]
  if(c)Object.assign(c,{q,answer})
  else state.deck.push({q,answer,id:uid(),step:0,due:shift(today,1),attempts:0})
  commit(c?'Card updated':'First review tomorrow');break
 }
 case 'deleteCard':
  if(!b.dataset.confirm){b.dataset.confirm='1';b.textContent='Confirm deletion';return}
  state.deck=state.deck.filter(x=>x.id!==id);commit();break
 case 'journal':case 'cards':catalog(a==='journal');break
 case 'practice':case 'reveal':practice(a==='reveal');break
 case 'recall':case 'again':
  if(!c||c.due>today)return
  c.attempts++
  c.due=shift(today,a==='again'?1:[3,7,14,30][Math.min(c.step,3)])
  c.step=a==='again'?0:c.step+1
  persist();render();practice();break
 case 'guide':show('Start here',lineButton('today','sun','Today','Tap Done for work already finished. Tap play to time something new.')+lineButton('plan','clock','Plan','Fit a few tasks into the time you have or move one reminder.')+lineButton('focus','focus','Focus','Alternate focused work and short breaks.')+lineButton('insights','insights','Insights','Compare weeks and find routines to adjust.')+lineButton('library','book','Library','Practice recall and search your journal.'));break
 default:flowAction(a,id,t,b)
 }
}
