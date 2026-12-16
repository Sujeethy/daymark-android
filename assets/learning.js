'use strict'
// Portable, local plans use minutes only in the editor. Stored time values are seconds.
const categories={general:'General',tech:'Technical learning',interview:'Interview prep',dsa:'DSA',english:'English',hobby:'Personal development',reflection:'Daily reflection',weekly:'Weekly review',fitness:'Fitness',wake:'Wake up',sleep:'Sleep',nutrition:'Nutrition'}
const ideas={
  tech:['Node.js internals','Backend architecture','Database concepts','System design','Java','Spring Boot'],
  interview:['JavaScript','React','TypeScript','Node.js','SQL','Project walkthrough','Behavioural questions'],
  dsa:['JavaScript problem solving','Revision'],
  english:['Speaking practice','Pronunciation','Sentence formation','Explain a technical concept','Professional communication'],
  hobby:['Reading','Guitar','Explore something new','Habit improvement','Personal reflection']
}
const gaps=[1,3,7,14,30]
const habits=d=>tasks(d).filter(t=>t.habit!==false&&!t.optional)
const threshold=t=>t.minimum||t.goal
const blockMode=t=>t.block??(t.strict?'standard':'off')
const blockGoal=t=>blockMode(t)==='minimum'?threshold(t):t.goal
const canLog=t=>t?.kind==='timer'&&tasks().includes(t)&&!live(t)&&
  (!withShield||!state.armed||blockMode(t)==='off'||value(t)>=blockGoal(t))
const scheduled=(t,d)=>(!t.start||t.start<=d)&&(!t.until||d<=t.until)&&t.days.includes(date(d).getDay())
const sessionLimit=t=>live(t)?state.session.limit||t.goal:t.goal
const nextLimit=t=>value(t)<t.goal?t.goal:value(t)<t.bonus?t.bonus:value(t)+900
const level=(t,d=today)=>{
  const v=value(t,d)
  if(!v)return t.optional?'Optional':d<today?'Missed':'Open'
  if(t.kind!=='timer')return done(t,d)?'Complete':'In progress'
  if(t.bonus&&v>=t.bonus)return 'Bonus'
  if(v>=t.goal)return 'Standard'
  return done(t,d)?'Minimum':'Started'
}
const stamp=d=>date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const phase=d=>state.workStart?(d<state.workStart?'Vacation':'Work'):''
const dueDate=x=>x.defer||(!x.solved||x.reviews.length>=gaps.length?'':!x.anchor?today:shift(x.anchor,gaps[x.reviews.length]))
const dueItems=(d=today)=>state.items.filter(x=>x.solved&&dueDate(x)&&dueDate(x)<=d).sort((a,b)=>dueDate(a).localeCompare(dueDate(b)))
const isBuffer=d=>state.buffers.includes(d)||!!(state.workStart&&d>=state.workStart&&date(d).getDay()===0)
const problems=()=>state.items.filter(x=>x.slug)
const isLearning=t=>Object.hasOwnProperty.call(ideas,t.category)
const choose=(id,label,options,selectedValue)=>'<label>'+label+'<select id="'+id+'">'+Object.entries(options).map(([k,v])=>'<option value="'+esc(k)+'" '+(k===selectedValue?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>'
const notesBox=(id,label,v,desc='')=>'<label>'+label+'<textarea id="'+id+'" rows="2" maxlength="500" placeholder="'+esc(desc)+'">'+esc(v)+'</textarea></label>'
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8)
const validDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&dateKey(date(d))===d
const validTime=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)
let upcoming,embedded,learningFilter='Next',learningSearch=''
function readSetup(raw){
  const o=JSON.parse(raw)
  function need(ok){if(!ok)throw Error('Invalid Daymark plan')}
  const str=(v,max=80)=>{need(typeof v==='string'&&v.trim()&&v.length<=max);return v.trim()}
  const day=d=>{need(d==null||d===''||validDay(d));return d||''}
  need(o.format==='daymark-plan-1'&&Array.isArray(o.routines)&&o.routines.length>0&&o.routines.length<=100&&Array.isArray(o.problems)&&o.problems.length<=500)
  need(validTime(o.night)&&Array.isArray(o.buffers)&&o.buffers.length<=100)
  const plan=o.routines.map(t=>{
    need(['habit','optional','remind'].every(k=>t[k]===undefined||typeof t[k]==='boolean'))
    need(typeof t.icon==='string'&&typeof t.category==='string'&&Object.hasOwnProperty.call(colors,t.icon)&&Object.hasOwnProperty.call(categories,t.category)&&validTime(t.time))
    need(typeof t.days==='string'&&/^[0-6]{1,7}$/.test(t.days)&&['check','timer'].includes(t.kind))
    need([t.minimum,t.goal,t.bonus].every(n=>Number.isInteger(n)&&n>=0&&n<=43200))
    need(t.goal>0&&t.minimum<=t.goal&&(!t.bonus||t.bonus>t.goal)&&(!t.start||!t.until||t.until>=t.start))
    need(t.kind==='timer'?t.goal%60===0&&t.minimum%60===0&&t.bonus%60===0:t.goal===1&&!t.bonus)
    need(['minimum','standard','off'].includes(t.block))
    const strict=t.block!=='off'&&!t.optional
    return {id:'p'+uid(),name:str(t.name,55),icon:t.icon,category:t.category,time:t.time,days:t.days,kind:t.kind,minimum:t.minimum,goal:t.goal,bonus:t.bonus,start:day(t.start),until:day(t.until),unit:'',step:1,
      habit:!!t.habit,optional:!!t.optional,strict,block:strict?t.block:'off',remind:!!t.remind,follow:false}
  })
  const seen=new Set()
  const items=o.problems.map(p=>{
    need(p.solved===undefined||typeof p.solved==='boolean')
    need(Number.isInteger(p.number)&&p.number>0&&typeof p.slug==='string'&&/^[a-z0-9-]{1,150}$/.test(p.slug)&&!seen.has(p.slug))
    seen.add(p.slug)
    const completed=p.solved?day(p.completed):''
    return {id:'l'+uid(),category:'dsa',title:str(p.title,160),pattern:str(p.pattern),difficulty:str(p.difficulty),number:p.number,slug:p.slug,
      original:day(p.original),target:day(p.target),solved:!!p.solved,completed,anchor:completed,reviews:[],notes:typeof p.notes==='string'?p.notes.slice(0,500):''}
  })
  return {name:str(o.name),night:o.night,workStart:day(o.workStart),buffers:o.buffers.map(day),plan,items}
}
function applySetup(data){
  // Retain the previous schedule for a reversible import. History remains keyed by stable IDs.
  state.previous={plan:state.plan,night:state.night,workStart:state.workStart,buffers:state.buffers,name:state.name}
  const existing=new Map(problems().map(p=>[p.slug,p]))
  const {items,...settings}=data
  Object.assign(state,settings)
  for(const item of items)if(!existing.has(item.slug))state.items.push(item)
  state.prompted=true
}
function previewPlan(raw){
  try{upcoming=readSetup(raw)}
  catch{tell('Choose a valid Daymark plan JSON file.');return}
  const x=upcoming
  show('Import learning plan','<h3>'+esc(x.name)+'</h3><p>'+x.plan.length+' routine schedules · '+x.items.length+' problems'+(x.workStart?' · Work starts '+stamp(x.workStart):'')+'</p><p>This switches your current routine list and evening reminder. Your earlier days and existing learning records stay on this phone. You can switch back in Settings.</p>'+
    (withShield&&state.armed?'<p class="warn">Shield is enabled. Due protected routines can block your list immediately.</p>':'')+
    btn('acceptPlan','Use this schedule','primary')+btn('close','Cancel','manage'))
}
window.previewPlan=previewPlan
function initLearning(fresh){
  if(!state.version)for(const t of state.plan){
    const example=starters.find(x=>x.id===t.id&&x.name===t.name)
    if(example&&!t.category)t.category=example.category
  }
  state.version=2
  state.items??=[]
  state.buffers??=[]
  state.workStart??=''
  try{embedded=phone?.personalPlan?.()||''}catch{embedded=''}
  if(embedded&&fresh){
    try{applySetup(readSetup(embedded))}catch{tell('Could not load your plan. Import it in Settings.')}
  }
}
function planPrompt(){
  if(embedded&&!state.prompted)previewPlan(embedded)
}
function settingsPlan(){
  return '<h3>Learning plan</h3>'+ (state.name?'<p>'+esc(state.name)+(state.workStart?' · Work from '+stamp(state.workStart):'')+'</p>':'')+
    btn('study','Learning & revisions'+svg('right',18),'line')+
    (embedded?btn('bundled','Use included plan'+svg('right',18),'line'):'')+
    btn('importPlan','Import a plan file'+svg('right',18),'line')+
    (state.previous?btn('switchPlan','Switch to previous schedule'+svg('right',18),'line'):'')
}
function taskOptions(t){
  const group=t.optional?'optional':t.habit===false?'extra':'habit'
  return '<details class="options"><summary>Category, consistency & dates</summary>'+
    choose('category','Category',categories,t.category||'general')+
    choose('group','Count as',{habit:'Permanent habit',extra:'Additional activity',optional:'Optional · no penalty'},group)+
    '<div class="row dates">'+field('From','start',t.start||'','date')+field('Through','until',t.until||'','date')+'</div></details>'+
    toggle('remind','Send reminder',t.remind)+toggle('follow','Follow up after 15 min',t.follow??t.strict)+
    (withShield?choose('block','Block distractions until',{off:'Disabled',minimum:'Minimum reached',standard:'Standard reached'},blockMode(t))+
    '<p>Protection begins when due or started early. Pausing keeps the block. Optional tasks never block. '+(enabled()?'':'Set up Shield to enforce it.')+'</p>':'')
}
function timerFields(t){
  const mins=t.kind==='timer'?t.goal/60:25
  return '<div class="row durations">'+field('Minimum','min',t.minimum?t.minimum/60:'','number','placeholder="–"')+
    field('Standard','goal',mins,'number')+field('Bonus','bonus',t.bonus?t.bonus/60:'','number','placeholder="–"')+'</div><p>Minutes · leave minimum or bonus blank for a single target.</p>'
}
function readOptions(t){
  const g=$('group').value
  Object.assign(t,{category:$('category').value,habit:g==='habit',optional:g==='optional',start:$('start').value,until:$('until').value,follow:$('follow').checked})
  if(t.start&&t.until&&t.start>t.until)return 'End date must be on or after the start date.'
  t.block=t.optional?'off':withShield?$('block').value:blockMode(t)
  t.strict=t.block!=='off'
  t.minimum=t.goal;t.bonus=0
  if(t.kind==='timer'){
    const low=Number($('min').value),high=Number($('bonus').value)
    if(![low,high].every(n=>Number.isInteger(n)&&n>=0&&n<=720)||low*60>t.goal||high&&high*60<=t.goal)return 'Minimum must be at most standard. Bonus must be higher, up to 720 minutes.'
    t.minimum=low?low*60:t.optional?0:t.goal;t.bonus=high*60
  }
}
function summaryFor(d){
  const ts=tasks(d),timed=ts.filter(t=>t.kind==='timer'),required=ts.filter(t=>!t.optional)
  const habitsToday=habits(d),kept=habitsToday.filter(t=>done(t,d)).length
  const count=required.filter(t=>done(t,d)).length
  const seconds=timed.reduce((n,t)=>n+value(t,d),0),target=timed.reduce((n,t)=>n+t.goal,0)
  const learning=timed.filter(isLearning).reduce((n,t)=>n+value(t,d),0)
  const planned=timed.filter(isLearning).reduce((n,t)=>n+t.goal,0)
  return {ts,required,count,kept,habits:habitsToday.length,seconds,target,learning,planned,
    pct:habitsToday.length?Math.round(kept*100/habitsToday.length):0,
    standards:timed.filter(t=>value(t,d)>=t.goal).length,bonuses:timed.filter(t=>t.bonus&&value(t,d)>=t.bonus).length}
}
function levels(t){
  if(t.kind!=='timer')return ''
  const v=value(t)
  const points=[[t.minimum&&t.minimum<t.goal?t.minimum:0,'Minimum'],[t.goal,'Standard'],[t.bonus,'Bonus']].filter(([n])=>n)
  return '<div class="levels">'+points.map(([n,label])=>'<div class="'+(v>=n?'met':'')+'">'+label+'<b>'+mins(n)+(v>=n?' ✓':'')+'</b><i class="track"><i style="width:'+Math.min(100,100*v/n)+'%"></i></i></div>').join('')+'</div>'
}
function nextLabel(t){
  const goal=nextLimit(t)
  return value(t)>=t.goal?(goal===t.bonus?'Continue to bonus':'Add 15 minutes'):value(t)?'Resume focus':'Start focus'
}
function topicLinks(t){
  if(!t)return ''
  let links=''
  if(t.category==='reflection')links=btn('review','Open reflection','soft wide')
  if(t.category==='weekly')links=btn('insights','Review your week','soft wide')
  if(isLearning(t)){
    const x=state.items.find(x=>x.id===record(today).selected?.[t.id])
    links=(x?btn('item:'+x.id,svg('book',17)+esc(x.title),'banner'):'')+
      btn('pick:'+t.id,t.category==='dsa'?'Choose problem or topic':'Choose a topic','soft wide')
  }
  return links
}
function todayLearning(d){
  const s=stats(d)
  const targets=state.items.filter(x=>!x.solved&&x.target===d)
  const due=d>=today?dueItems(d):[]
  const title=targets.length?targets[0].title+(targets.length>1?' +'+(targets.length-1):''):isBuffer(d)?'Review, catch up or rest':'Learning plan'
  const top=[phase(d),s.learning||s.planned?mins(s.learning)+' / '+mins(s.planned):'',due.length?due.length+' reviews':''].filter(Boolean).join(' · ')
  return btn('study',svg('book',22)+'<span class="copy">'+esc(title)+'<small>'+(top||'Topics, problems & revisions')+'</small></span>'+svg('right',17),'learnLink')+
    (d===today&&due.length?'<div class="duechips">'+due.slice(0,3).map(x=>btn('item:'+x.id,'↻ '+esc(x.title),'chip')).join('')+'</div>':'')
}

let pickFor=''
function itemRow(x){
  const d=x.solved?dueDate(x):x.target
  const meta=[x.slug?'#'+x.number+' · '+x.difficulty:categories[x.category],x.solved?(d?'Review '+(d<=today?'ready':stamp(d)):'Reviewed'):d?(d<today?'Reschedule · ':'')+stamp(d):''].filter(Boolean).join(' · ')
  return btn('item:'+x.id,svg(x.solved?'check':x.slug?'study':'book',19)+'<span class="copy">'+esc(x.title)+'<small>'+esc(meta)+'</small></span>'+svg('right',15),'line '+(x.solved?'good':''))
}
function board(filter='Next',id=''){
  pickFor=id;learningFilter=filter;learningSearch=''
  const t=find(id),ps=problems(),solved=ps.filter(x=>x.solved).length
  const category=t?.category||'tech'
  show(t?t.name:'Learning plan',
    (ps.length?'<div class="roadProgress"><div class="row"><b>JavaScript · LeetCode</b><b>'+solved+' / '+ps.length+'</b></div><div class="track"><i style="width:'+100*solved/ps.length+'%"></i></div></div>':'')+
    (t?'<p>Choose a topic for this session or add one below.</p>':'')+
    '<div class="choices">'+['Next','Roadmap','Topics','Review'].map(k=>btn('tab:'+k,k,'chip '+(filter===k?'picked':''))).join('')+'</div>'+
    '<input type="search" id="query" aria-label="Search learning" placeholder="Find a problem, pattern or topic">'+
    '<div class="row"><h3 id="boardLabel"></h3>'+btn('newTopic:'+category,svg('plus',16)+'Topic','textBtn')+'</div><div id="boardList"></div>','board')
  $('query').oninput=()=>{learningSearch=$('query').value.trim().toLowerCase();listItems()}
  listItems()
}
function listItems(){
  const t=find(pickFor),d=selected,items=state.items,soon=items.filter(x=>!x.solved&&x.target&&x.target>=d).sort((a,b)=>a.target.localeCompare(b.target))
  const due=dueItems(d)
  const matches=x=>[x.title,x.pattern,x.number,x.difficulty,categories[x.category]].join(' ').toLowerCase().includes(learningSearch)
  const group=(label,rows,limit=500)=>{
    const result=rows.filter(matches).slice(0,limit)
    return result.length?'<h3 class="sub">'+esc(label)+'</h3>'+result.map(itemRow).join(''):''
  }
  let body=''
  if(learningFilter==='Next'){
    if(t&&t.category!=='dsa')body+=group('Your topics',items.filter(x=>!x.slug&&x.category===t.category))
    if(!t||t.category==='dsa'){
      if(isBuffer(d))body+='<p class="recap">Review day · retry a familiar problem, catch up or rest.</p>'
      body+=group(pretty(d),soon.filter(x=>x.target===d))
      body+=group('Revisit when ready',due,3)
      body+=group('Coming up',soon.filter(x=>x.target>d),5)
      body+=group('Unfinished · move when useful',items.filter(x=>!x.solved&&x.target&&x.target<d))
    }
  }
  if(learningFilter==='Roadmap')body=problems().filter(matches).map(itemRow).join('')
  if(learningFilter==='Topics')body=group('Your topics',items.filter(x=>!x.slug))
  if(learningFilter==='Review'){
    body=group('Ready to revisit',due)+group('Upcoming',items.filter(x=>x.solved&&dueDate(x)>d).sort((a,b)=>dueDate(a).localeCompare(dueDate(b))))
  }
  if(learningFilter==='Topics'||t&&learningFilter==='Next'||!items.length&&learningFilter==='Next'){
    const keys=t?[t.category]:Object.keys(ideas)
    body+=keys.map(k=>{
      const links=(ideas[k]||[]).filter(title=>matches({title,category:k})&&!items.some(x=>x.category===k&&x.title===title))
      return links.length?'<h3 class="sub">'+esc(categories[k])+'</h3><div class="choices">'+links.map(title=>btn('idea:'+k+','+ideas[k].indexOf(title),esc(title),'chip')).join('')+'</div>':''
    }).join('')
  }
  $('boardLabel').textContent=learningFilter==='Review'?'Spaced practice':learningFilter==='Roadmap'?'In roadmap order':learningFilter==='Topics'?'Topics':'Your priorities'
  $('boardList').innerHTML=body||'<p>'+(learningSearch?'No matches.':learningFilter==='Roadmap'?'Import a plan with problems in Settings.':learningFilter==='Review'?'Finish a topic or problem to schedule reviews.':'Choose Topics to begin.')+'</p>'
}
function newTopic(category,title=''){
  show('Add topic',field('Topic','topic',title,'text','maxlength="100"')+
    choose('topicCategory','Category',Object.fromEntries(Object.keys(ideas).map(k=>[k,categories[k]])),category)+
    field('Target date · optional','target',today,'date')+notesBox('itemNotes','Notes','')+
    btn('createTopic',pickFor?'Save and select':'Save topic','primary'))
}
function selectTopic(x){
  const log=record(today)
  log.selected??={};log.selected[pickFor]=x.id
  commit('Selected '+x.title)
}
function itemDetails(x){
  const reviews=x.reviews.length
  const due=dueDate(x)
  show(x.title,
    (x.slug?'<p>#'+x.number+' · '+esc(x.pattern)+' · '+esc(x.difficulty)+'</p>'+btn('openProblem:'+x.id,'Open on LeetCode','soft wide'):'<p>'+esc(categories[x.category])+'</p>')+
    (pickFor?btn('selectTopic:'+x.id,'Use for this session','soft wide'):'')+
    (x.solved?'<p class="good">Completed'+(x.completed?' · '+stamp(x.completed):' · date unknown')+'</p>'+
      '<div class="choices">'+gaps.map((n,i)=>'<span class="chip '+(i<reviews?'met':'')+'">Day '+n+(i<reviews?' ✓':'')+'</span>').join('')+'</div>'+
      (due?'<p>'+(x.anchor?'Next revision · '+stamp(due):'First review establishes a revision date.')+'</p>'+
        (due<=today?btn('revised:'+x.id,'Mark reviewed','primary'):'')+field('Move review to','target',due,'date'):'<p>All five revisions complete.</p>'):
      field('Target date','target',x.target,'date')+(x.original&&x.original!==x.target?'<p>Original target · '+stamp(x.original)+'</p>':'')+
      btn('solved:'+x.id,x.slug?'Mark solved':'Mark learned','primary'))+
    notesBox('itemNotes','Personal notes',x.notes,'Approach, mistakes or what to try next')+
    btn('saveItem:'+x.id,'Save changes','soft wide')+
    (x.solved?btn('reopen:'+x.id,'Reopen item','manage danger'):'')+
    btn('backBoard','Back to learning','manage'),'item')
}
function itemActions(a,id,b){
  const x=state.items.find(x=>x.id===id)
  if(!x)return
  if(a==='item')return itemDetails(x)
  if(a==='openProblem'){
    if(phone)phone.problem(x.slug)
    else window.open('https://leetcode.com/problems/'+x.slug+'/','_blank','noopener')
    return
  }
  if(a==='reopen'){
    if(!b.dataset.confirm){b.dataset.confirm=1;b.textContent='Confirm and clear revision dates';return}
    Object.assign(x,{solved:false,completed:'',anchor:'',reviews:[],defer:''})
  }
  x.notes=$('itemNotes').value.trim()
  if(a==='selectTopic'&&find(pickFor))return selectTopic(x)
  if(a==='solved'&&!x.solved)Object.assign(x,{solved:true,completed:today,anchor:today,reviews:[],defer:''})
  if(a==='revised'&&dueDate(x)&&dueDate(x)<=today){
    // Keep overdue checkpoints at least one day apart.
    x.anchor||=today
    x.reviews.push(today)
    x.defer=''
    if(dueDate(x)&&dueDate(x)<=today)x.defer=shift(today,1)
  }
  if(a==='saveItem'&&$('target')){
    let d=$('target').value
    if(d&&!validDay(d))return tell('Check the date.')
    if(x.solved)x.defer=d
    else x.target=d
  }
  commit(a==='revised'?'Revision saved':a==='solved'?'Completed · first review tomorrow':'Learning updated')
}
function learningAction(a,id,b){
  switch(a){
    case 'offline':{
      const t=find(id)
      if(canLog(t))show(t.name,'<p>Add only minutes you have already spent on this routine today. Your timer history stays intact.</p>'+
        field('Additional minutes','offlineMinutes','','number','min="1" max="1440"')+btn('addMinutes:'+id,'Log minutes','primary'))
      break
    }
    case 'addMinutes':{
      const t=find(id),n=Number($('offlineMinutes').value)
      if(!canLog(t))return tell('Use your protected timer.')
      if(!Number.isInteger(n)||n<1||value(t)+n*60>86400)return tell('Check the number of minutes.')
      record(today).values[id]=value(t)+n*60
      commit('Logged '+n+' minutes');if(done(t))celebrate(t)
      break
    }
    case 'study':board();break
    case 'pick':board('Next',id);break
    case 'tab':board(id,pickFor);break
    case 'backBoard':board(learningFilter,pickFor);break
    case 'newTopic':newTopic(id);break
    case 'idea':{const [k,i]=id.split(',');newTopic(k,ideas[k][i]);break}
    case 'createTopic':{
      let title=$('topic').value.trim(),category=$('topicCategory').value
      if(!title)return tell('Enter a topic.')
      const x={id:'l'+uid(),title,category,target:$('target').value,notes:$('itemNotes').value.trim(),solved:false,reviews:[]}
      state.items.push(x)
      if(find(pickFor))selectTopic(x)
      else {persist();render();itemDetails(x)}
      break
    }
    case 'item':case 'openProblem':case 'saveItem':case 'solved':case 'revised':case 'reopen':case 'selectTopic':
      if(a==='item'&&dialog!=='board')pickFor=''
      itemActions(a,id,b);break
    case 'importPlan':{
      if(phone){phone.request('import');return}
      const input=document.createElement('input')
      input.type='file';input.accept='.json'
      input.onchange=async()=>{const f=input.files[0];if(f&&f.size<=524288)previewPlan(await f.text());else tell('Select a plan under 512 KB.')}
      input.click();break
    }
    case 'bundled':previewPlan(embedded);break
    case 'acceptPlan':
      if(state.session||locked().length)return tell('Finish active sessions and blocks before switching.')
      applySetup(upcoming);upcoming=null;commit();go('today');break
    case 'switchPlan':
      if(state.session||locked().length)return tell('Finish active sessions and blocks before switching.')
      if(!b.dataset.confirm){b.dataset.confirm=1;b.textContent='Confirm schedule switch';return}
      const {plan,night,name='',workStart,buffers}=state
      Object.assign(state,state.previous)
      state.previous={plan,night,name,workStart,buffers}
      commit();go('today');break
    default:modeAction(a,id)
  }
}

function weekly(days,summary){
  const sum=k=>summary.reduce((n,s)=>n+s[k],0)
  const hit=sum('kept'),scheduled=sum('habits')
  const learned=state.items.filter(x=>x.completed&&days.includes(x.completed)),revisions=state.items.reduce((n,x)=>n+x.reviews.filter(d=>days.includes(d)).length,0)
  const rows=new Map()
  for(const d of days)for(const t of habits(d)){
    if(!rows.has(t.name))rows.set(t.name,Array(7).fill(null))
    rows.get(t.name)[days.indexOf(d)]=done(t,d)
  }
  const minutes=days.reduce((n,d)=>n+(record(d).reflection?.unplanned||0),0)
  const sleep=days.map(d=>sleepHours(record(d).reflection)).filter(h=>h!==null)
  const metric=(label,v)=>'<div class="row result"><span>'+label+'</span><b>'+v+'</b></div>'
  return '<section class="panel pad"><div class="row"><h2>Habit consistency</h2><b class="good">'+(scheduled?Math.round(100*hit/scheduled)+'%':'—')+'</b></div><p>Last seven days · '+hit+' of '+scheduled+' minimums met</p>'+
    '<div class="habitGrid"><span></span>'+days.map(d=>'<b>'+week[date(d).getDay()][0]+'</b>').join('')+
    [...rows].map(([name,values])=>'<span>'+esc(name)+'</span>'+values.map((v,i)=>btn('review:'+days[i],v===null?'–':v?'✓':'·',v?'hit':'',pretty(days[i]))).join('')).join('')+'</div>'+
    '<p>✓ Minimum met &nbsp; · Open &nbsp; – Unscheduled</p></section>'+
    '<h2 class="space">Your week</h2><div class="panel pad">'+metric('Learning · actual / planned',mins(sum('learning'))+' / '+mins(sum('planned')))+
    metric('Standard reached',sum('standards'))+metric('Of those, bonus',sum('bonuses'))+metric('Topics learned',learned.filter(x=>!x.slug).length)+
    metric('Problems solved',learned.filter(x=>x.slug).length)+metric('Revisions',revisions)+metric('Unplanned time logged',mins(minutes*60))+
    (sleep.length?metric('Sleep · 8–9 hours',sleep.filter(h=>h>=8&&h<=9).length+' / '+sleep.length+' nights'):'')+
    days.map(d=>record(d).reflection?.learned?'<p>'+pretty(d)+' · '+esc(record(d).reflection.learned)+'</p>':'').join('')+
    btn('study','View learning plan','soft wide')+'</div>'
}
function sleepHours(r){
  if(!r?.bed||!r?.wake)return null
  const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3))
  return ((minutes(r.wake)-minutes(r.bed)+1440)%1440)/60
}
const distractions=['Social media','Procrastination','Phone checks','Study interruptions']
const care=['Balanced meals','Hydrated','Active','Time to relax']
function reviewDay(d){
  if(d>today)return tell('Future routines can be changed in Settings.')
  const s=stats(d),day=record(d),u=usage(d),r=day.reflection||{},todayView=d===today
  const tracked=u?.apps.filter(a=>state.apps.includes(a.pkg)).reduce((n,a)=>n+a.ms,0)
  const message=!s.habits?'Take a moment to reflect.':s.kept===s.habits?'All habit minimums met.':s.kept?'Your effort counts. Start fresh tomorrow.':'A short session is enough to start again.'
  const line=(label,value)=>'<div class="row result"><span>'+label+'</span><b>'+value+'</b></div>'
  const chips=(list,key)=>'<div class="choices">'+list.map((v,i)=>'<label class="tick"><input type="checkbox" id="'+key+i+'" '+(r.tags?.includes(v)?'checked':'')+'><span>'+esc(v)+'</span></label>').join('')+'</div>'
  const entries=state.items.filter(x=>x.completed===d||x.reviews.includes(d))
  const reflection=s.ts.find(t=>t.category==='reflection'&&t.kind==='timer')
  const sleep=sleepHours(r)
  show('Evening review','<p>'+pretty(d)+'</p><h2>'+s.kept+' / '+s.habits+' habits maintained</h2><p>'+message+'</p>'+
    '<div class="recap">'+line('Learning time',mins(s.learning)+' / '+mins(s.planned))+
    (u?line('Screen time',mins(u.total/1000))+(state.apps.length?line('Selected apps',mins(tracked/1000)):''):permission('usage','Screen time','Usage access needed'))+
    (sleep!==null?line('Sleep',sleep.toFixed(1)+' h'):'')+'</div>'+
    '<details class="options"><summary>Activities · '+s.count+' / '+s.required.length+' required goals met</summary>'+
    s.ts.map(t=>line(esc(t.name),level(t,d)+(t.kind==='timer'?' · '+mins(value(t,d))+'/'+mins(t.goal):''))).join('')+'</details>'+
    entries.map(x=>'<p>'+esc(x.title)+(x.completed===d?' · completed':' · revised')+'</p>').join('')+
    Object.values(day.exits).map(reason=>'<p class="warn">Emergency exit · '+esc(reason)+'</p>').join('')+
    (todayView?
      (reflection&&!done(reflection)&&!live(reflection)&&!state.session?btn('reflectTime:'+reflection.id,'Start reflection timer','soft wide'):'')+
      notesBox('learned','What did I learn today?',r.learned)+
      '<h3>What distracted me?</h3>'+chips(distractions,'dis')+notesBox('distracted','Other distractions',r.distracted)+
      field('Unplanned minutes only','unplanned',r.unplanned??'','number','min="0" max="1440"')+
      '<p>Leave out planned entertainment, hobbies, rest and family time.</p>'+
      choose('enjoy','Did I enjoy my day?',{'':'Choose if you like',yes:'Yes',part:'Somewhat',no:'No'},r.enjoy||'')+
      notesBox('improve','What can I improve tomorrow?',r.improve)+notesBox('note','My first learning task tomorrow',day.note,'Start with…')+
      '<h3>Wellbeing</h3>'+chips(care,'care')+'<div class="row dates">'+field('Last bedtime','bed',r.bed||'','time')+field('Woke up','wake',r.wake||'','time')+'</div>'+
      btn('note','Save reflection','primary'):
      [r.learned,r.distracted,(r.tags||[]).join(' · '),r.unplanned? r.unplanned+' unplanned minutes':'',r.enjoy?'Enjoyment · '+({yes:'Yes',part:'Somewhat',no:'No'})[r.enjoy]:'',r.improve,day.note].filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('')),'review')
}
function saveReflection(){
  const day=record(today),v=id=>$(id).value.trim(),unplanned=Number(v('unplanned'))
  if(!Number.isInteger(unplanned)||unplanned<0||unplanned>1440)return tell('Check your unplanned minutes.')
  const selectedTags=(list,key)=>list.filter((_,i)=>$(key+i).checked)
  day.reflection={learned:v('learned'),distracted:v('distracted'),enjoy:v('enjoy'),improve:v('improve'),bed:v('bed'),wake:v('wake'),unplanned,tags:[...selectedTags(distractions,'dis'),...selectedTags(care,'care')]}
  day.note=v('note')
  const t=tasks().find(t=>t.category==='reflection'&&live(t))
  if(t)settle(true)
  commit('Reflection saved')
}
