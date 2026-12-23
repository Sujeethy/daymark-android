'use strict'
const $=id=>document.getElementById(id), phone=window.Phone
const pad=n=>String(n).padStart(2,'0'), dateKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
const date=d=>new Date(d+'T12:00:00'), shift=(d,n)=>{let x=date(d); x.setDate(x.getDate()+n);return dateKey(x)}
const nowKey=()=>dateKey(new Date()), time=t=>((+t.slice(0,2)%12)||12)+t.slice(2)+(+t.slice(0,2)<12?' AM':' PM')
const pretty=d=>date(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
const mins=sec=>sec<60&&sec>0?'&lt;1 min':sec>=3600&&sec%3600<60?Math.floor(sec/3600)+'h':(sec>=3600?Math.floor(sec/3600)+'h ':'')+Math.floor(sec%3600/60)+' min'
const clock=s=>(s>=3600?pad(Math.floor(s/3600))+':':'')+pad(Math.floor(s%3600/60))+':'+pad(s%60)
const clone=x=>JSON.parse(JSON.stringify(x))
let today=nowKey(),selected=today,page='today',filter='All',dialog='',draft,apps,access={},toastId,tickId,escapeTime,screen,screenDate
const read=()=>JSON.parse(phone?phone.load():localStorage.daymark||'{}')
let state=read()
const fresh=!state.plan
if(!state.plan)state={plan:clone(starters.slice(0,6)),history:{},since:today,last:today,alerts:true,night:'21:30',armed:false,apps:[],sites:[]}
initLearning(fresh)
function persist(){
  try{
    let raw=JSON.stringify(state)
    if(phone){if(!phone.save(raw))throw Error()}else localStorage.daymark=raw
  }catch(e){tell('Could not save changes. Check available storage.');return false}
  scheduleTick()
  return true
}
const newDay=()=>({values:{},exits:{},started:{},note:''})
function rollover(){
  let d=nowKey()
  if(d!==today){selected=today=d;hide();filter='All'}
  if(state.cycle&&state.cycle.date!==today){delete state.cycle;delete state.breakEnd}
  state.history[d]??=newDay()
  if(state.last<d){
    // Archive the previous plan once for each period, including days the app was closed.
    state.archives??=[]
    const latest=state.archives[state.archives.length-1]
    if(latest?.to===state.last&&JSON.stringify(latest.plan)===JSON.stringify(state.plan))latest.to=d
    else state.archives.push({from:state.last,to:d,plan:clone(state.plan)})
  }
  state.last=d
  settle()
}
const record=d=>state.history[d]||newDay()
const tasks=(d=today)=>(d>=today?state.plan:state.archives?.find(a=>a.from<=d&&a.to>d)?.plan||[])
  .filter(t=>scheduled(t,d)).sort((a,b)=>dayTime(a,d).localeCompare(dayTime(b,d)))
const find=id=>state.plan.find(t=>t.id===id)
const live=t=>t&&state.session?.id===t.id
function value(t,d=today){
  let v=record(d).values[t.id]||0
  if(live(t)&&state.session.date===d){
    const until=Math.min(Date.now(),+new Date(shift(d,1)+'T00:00'))
    v+=Math.max(0,Math.floor((until-state.session.start)/1000))
  }
  return t.kind==='timer'?(live(t)&&state.session.date===d?Math.min(sessionLimit(t),v):v):Math.min(t.goal,v)
}
const done=(t,d=today)=>value(t,d)>=threshold(t)
function settle(pause=false){
  const s=state.session
  if(!s)return false
  let t=find(s.id)
  if(t&&!pause&&s.date===today&&value(t,s.date)<sessionLimit(t))return false
  if(t)record(s.date).values[t.id]=value(t,s.date)
  if(t&&s.date===today&&!pause)record(today).receipt=t.id
  if(t)recordSession(t,s)
  delete state.session
  if(t&&s.date===today){completeRound(t);if(!pause&&done(t))celebrate(t)}
  return true
}
const stats=summaryFor
function tell(msg){
  clearTimeout(toastId);$('toast').textContent=msg;$('toast').hidden=false
  toastId=setTimeout(()=>$('toast').hidden=true,3100)
}
function show(title,body,key='sheet'){
  dialog=key
  $('modal').innerHTML='<section role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="row sheethead"><h2>'+esc(title)+'</h2>'+icon('close','close','Close')+'</div>'+body+'</section>'
  $('modal').hidden=false;document.body.classList.add('open')
  scheduleTick()
}
function hide(){dialog='';$('modal').hidden=true;$('modal').innerHTML='';document.body.classList.remove('open');scheduleTick()}
function commit(msg){if(!persist())return;hide();render();if(msg)tell(msg)}
function go(key){hide();page=key;selected=today;filter='All';render();window.scrollTo(0,0)}
window.home=()=>go('today')
window.goBack=()=>{if(dialog)hide();else if(page!=='today'||selected!==today)go('today');else return false;return true}
function refresh(){
  if(phone){const latest=read();if(latest.plan)state=latest}
  rollover();persist()
  access=phone?JSON.parse(phone.status()):{}
  screenDate=null
  render()
  if(dialog==='settings')settings()
}
window.refresh=refresh
window.syncFromPhone=()=>{
  if(!phone)return
  const latest=read()
  if(latest.plan){state=latest;rollover();render();scheduleTick()}
}
function render(){
  $('top').innerHTML=btn('today',homeLogo+'Daymark','brand')+'<div>'+icon('guide','help','Quick tour')+icon('shield','shield','Distractions')+icon('settings','settings','Settings')+icon('add','plus','Add routine','ico addNow')+'</div>'
  $('nav').innerHTML=Object.entries({today:'Today',plan:'Plan',focus:'Focus',insights:'Insights',library:'Library'}).map(([k,label])=>btn(k,svg(({plan:'list',library:'book'})[k]||k,22)+label,k===page?'active':'')).join('')
  $('main').innerHTML=({today:daily,plan:planner,focus:focusPage,insights,library,shield})[page]()
  paint()
  scheduleTick()
}
function strip(){
  let base=shift(selected,-((date(selected).getDay()+6)%7))
  return '<div class="week">'+Array.from({length:7},(_,i)=>{
    let d=shift(base,i),s=stats(d)
    return btn('date:'+d,['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]+'<b>'+date(d).getDate()+'</b>',(d===selected?'chosen ':'')+(d===today?'current ':'')+(s.count?'logged':''),pretty(d))
  }).join('')+'</div>'
}
function daily(){
  const d=selected,s=stats(d),is=d===today
  const total=s.required.length
  let rows=s.ts.filter(t=>filter==='All'||(filter==='Done'?done(t,d):!done(t,d)&&!skipped(t,d)))
  let title=is?'Today':d===shift(today,1)?'Tomorrow':d===shift(today,-1)?'Yesterday':pretty(d)
  return '<div class="row title"><h1>'+title+'</h1>'+btn('calendar',pretty(d)+svg('down',15),'datelink')+'</div>'+strip()+
    '<div class="layout"><div>'+spotlight(s,d)+
    (is?queued()+adviserLink(d)+toolsToday():d<today&&s.ts.length?btn('pastLog',svg('journal',18)+'Correct past progress','soft wide'):'')+
    (is&&readyCards().length?btn('practice',svg('book',18)+readyCards().length+' cards to review'+svg('right',16),'banner'):'')+
    (is&&locked().length?btn('shield',svg('lock',17)+(enabled()?'Shield active':'Shield needs access')+' · '+locked().length+' unfinished'+svg('right',16),'banner'):'')+
    (is&&nightNow()&&nextTask()&&!state.session&&!state.cycle&&!record(today).reflection?btn('review:'+d,svg('moon',18)+'Review today · '+(total-s.count)+' left'+svg('right',16),'banner'):'')+
    (is&&record(shift(today,-1)).note?'<div class="recap"><b>Your plan for today</b><br>'+esc(record(shift(today,-1)).note)+'</div>':'')+
    '<div class="desktopTools">'+quick(s,d)+'</div></div><section><div class="row sectiontitle"><h2>Routines</h2><div class="segments">'+['All','Remaining','Done'].map(k=>btn('filterBy:'+k,k==='Remaining'?'Open':k,k===filter?'picked':'')).join('')+'</div></div>'+
    (rows.length?'<div class="panel tasks">'+rows.map(t=>routine(t,d)).join('')+'</div>':'<div class="panel pad center"><p>'+(s.ts.length?(filter==='Done'?'No completions yet.':'All caught up.'):(d<state.since?'Tracking started '+pretty(state.since)+'.':'Nothing scheduled.'))+'</p>'+btn(s.ts.length?'filter':d===today?'add':'today',s.ts.length?'Change filter':d===today?'Create a routine':'Back to today','soft')+'</div>')+
    (is?btn('templates',svg('list',18)+'Customize routine list','manage'):'')+
    '<div class="mobileTools">'+quick(s,d)+'</div></section></div>'
}
function quick(s,d){
  if(d>today)return btn('today','Back to today','manage')
  return '<div class="panel tools">'+(d===today&&state.weekTarget?weeklyGoal():'')+btn('review:'+d,svg('moon')+'Evening review'+svg('right',17),'line')+
    btn('insights',svg('focus')+mins(s.seconds)+' focused'+svg('right',17),'line')+'</div>'
}
function routine(t,d){
  const v=value(t,d),is=d===today,ok=done(t,d)&&!(is&&live(t))
  let sub=time(dayTime(t,d))
  if(t.kind==='timer'&&record(d).pause?.id===t.id&&value(t,d)<record(d).pause.limit)sub+=' · Paused · '+mins(v)+' saved'
  else if(t.kind==='timer')sub+=' · '+(v?mins(v)+' / ':'')+mins(t.goal)+(v?' · '+level(t,d):t.optional?' · Optional':'')
  if(t.kind!=='timer'&&t.optional)sub+=' · Optional'
  if(t.kind==='count')sub+=' · '+v+' / '+t.goal+' '+esc(t.unit)
  const action=ok?'check':t.kind==='timer'?live(t)?'pause':'play':t.kind==='count'?'plus':''
  let control=!is?'<span class="muted">'+(ok?svg('check'):d<today?svg('close',18):'')+'</span>':
    btn('do:'+t.id,action?svg(action,action==='play'?15:19):'','action '+(ok?'complete':action?'tinted':''),(ok?'Review ':action==='play'?'Start ':action==='plus'?'Log ':'Check ')+t.name)
  if(is){
    if(t.deferred?.[d]&&!ok&&!live(t)){sub+=' · Deferred';control=btn('restore:'+t.id,'Restore','doDone')}
    else if(state.cycle?.single&&state.cycle.id===t.id)control=btn('focus',done(t)?'Done · Break':'On break','loggedBtn')
    else if(skipped(t)){sub+=' · Skipped';control=btn('restore:'+t.id,'Restore','doDone')}
    else if(ok)control=btn('details:'+t.id,svg('check',16)+'Done','loggedBtn')+(record(today).before?.[t.id]!=null?btn('revert:'+t.id,'Undo','undoQuick'):'')
    else if(t.kind==='check')control=btn('do:'+t.id,'Mark done','doDone')
    else if(t.kind==='count'||!protectedTimer(t)||live(t))control+=btn('finish:'+t.id,live(t)?'Finish':'Mark done','doDone')
  }
  return '<div class="routine '+(ok?'done':'')+'">'+btn((is?'details:':'review:')+(is?t.id:d),badge(t.icon)+'<span class="copy"><b>'+esc(t.name)+((withShield?blockMode(t)!=='off':t.follow??t.strict)?svg(withShield?'shield':'bell',15):'')+'</b><small>'+sub+'</small>'+(v&&!ok?'<i class="track"><i style="width:'+Math.min(100,100*v/t.goal)+'%"></i></i>':'')+'</span>','taskname')+control+'</div>'
}
function run(t,limit=intentLimit(t)){
  if(state.cycle){
    if(state.cycle.id!==t.id||state.cycle.step!=='read')return tell(state.cycle.single?'End your break in Focus first.':'End Read & enjoy in Focus first.')
    limit=state.cycle.limit
  }
  if(live(t)){const limit=sessionLimit(t);settle(true);if(value(t)<limit)record(today).pause={id:t.id,limit};commit('Paused · progress saved');if(done(t))details(t);return}
  if(state.session)return tell('Pause '+find(state.session.id).name+' first.')
  if(!tasks().includes(t)||t.kind!=='timer'||limit<=value(t))return
  limit=guideStart(t,limit)
  if(!limit)return
  delete record(today).receipt
  delete record(today).pause
  if(record(today).skips)delete record(today).skips[t.id]
  state.session={id:t.id,date:today,start:Date.now(),base:value(t),limit,notes:state.guided?.[today]?noteFor(t,today)||'':''}
  record(today).started[t.id]=true
  persist();go('focus')
}
function act(t){
  if(!t||!tasks().includes(t))return
  if(done(t)&&!live(t))return details(t)
  if(t.kind==='timer')return run(t)
  if(record(today).skips)delete record(today).skips[t.id]
  const day=record(today)
  if(t.kind==='check'||value(t)+t.step>=t.goal)return mark(t,t.goal)
  day.started[t.id]=true;day.values[t.id]=Math.min(t.goal,value(t)+t.step)
  commit(done(t)?t.name+' complete':'Logged '+value(t)+' '+t.unit)
}
function focusPage(){
  if(state.cycle&&(!state.session||state.cycle.step!=='read'))return '<h1>'+(state.cycle.single?'Break':'Read & enjoy')+'</h1>'+cyclePanel()
  const receipt=find(record(today).receipt)
  if(receipt&&!state.session)return sessionReceipt(receipt)
  let t=find(state.session?.id)||tasks().find(x=>x.kind==='timer'&&locked().includes(x))||nextTask(true)
  const limit=t&&(live(t)?sessionLimit(t):intentLimit(t))
  let other=tasks().filter(x=>x.kind==='timer'&&x!==t&&!done(x)&&!skipped(x))
  return '<h1>Focus</h1>'+(state.session?cyclePanel():'')+(t?'<section class="panel pad center immersion"><canvas id="landscape" width="1000" height="600" aria-hidden="true"></canvas><div class="row mid">'+badge(t.icon)+'<h2>'+esc(t.name)+'</h2></div>'+
    '<div id="ring" style="--progress:'+360*value(t)/limit+'deg"><div><strong id="remaining">'+clock(limit-value(t))+'</strong><span>'+mins(limit)+' session target</span></div></div>'+levels(t)+
    blockHint(t)+(guidedNote(t)?'<p class="resumeCue">'+esc(guidedNote(t))+'</p>':'')+
    btn((live(t)?'do:':'continue:')+t.id,svg(live(t)?'pause':'play',18)+(live(t)?'Pause timer':nextLabel(t)),'primary')+
    (live(t)?btn('finish:'+t.id,'Finish & save','soft wide'):!protectedTimer(t)?btn('finish:'+t.id,'Already done? Log it','soft wide'):'')+
    (live(t)&&!state.cycle?btn('takeBreak:'+t.id,svg('clock',16)+'Timed break','soft wide'):'')+sessionPanel(t)+topicLinks(t)+
    (!withShield?btn('shield',svg('phone',18)+'Manage distractions','manage'):blockMode(t)!=='off'?btn('shield',svg('shield',18)+(enabled()?(value(t)>=blockGoal(t)?'Routine unlocked':'Shield until '+mins(blockGoal(t))):'Set up blocking in Shield'),'manage'):'<p>No blocking for this routine</p>')+
    '<p>Elapsed time counts even with your screen off. Sessions end at midnight.</p></section>':'<div class="panel pad center"><h2>'+(other.length?'Choose a timer':'No timers left today')+'</h2><p>'+(other.length?'Start a session below or plan for tomorrow.':'Create a timed routine to begin.')+'</p>'+btn('timer','New timer','primary')+'</div>')+
    (!state.session?cyclePanel():'')+
    (other.length?'<h2 class="space">Other timers</h2><div class="panel tasks">'+other.map(x=>routine(x,today)).join('')+'</div>':'')+
    (t?btn('timer',svg('plus',18)+'New timer','manage'):'')
}
function details(t){
  let day=record(today),ok=done(t)
  show(t.name,'<div class="row mid">'+badge(t.icon)+'<b>'+time(dayTime(t))+(withShield&&blockMode(t)!=='off'?' · Unlock at '+blockMode(t):'')+'</b></div>'+
    '<p class="center">'+(t.kind==='timer'?mins(value(t))+' of '+mins(t.goal):t.kind==='count'?value(t)+' / '+t.goal+' '+esc(t.unit):ok?'Completed':'Waiting for check-in')+'</p>'+
    (t.kind==='timer'&&(!protectedTimer(t)||live(t))?btn('finish:'+t.id,live(t)?'Finish & save':'Log completed time','soft wide'):'')+
    levels(t)+(t.kind==='timer'?btn('continue:'+t.id,live(t)?'Pause':nextLabel(t),'primary')+
    (!live(t)&&t.minimum&&t.minimum<t.goal&&value(t)<t.minimum?btn('short:'+t.id,'Aim for minimum · '+mins(t.minimum),'soft wide'):''):
    !ok?btn('do:'+t.id,t.kind==='count'?'Log '+amount(t,t.step):'Mark complete','primary'):'')+topicLinks(t)+
    (canLog(t)?btn('offline:'+t.id,'Log time away from phone','soft wide'):'')+
    (value(t)&&!live(t)?btn('undo:'+t.id,t.kind==='timer'?'Reset timer':t.kind==='count'?'Subtract '+amount(t,t.step):'Undo check-in','soft wide'):'')+
    (!ok&&!live(t)&&!skipped(t)&&!protectedTimer(t)&&!locked().includes(t)?btn('skip:'+t.id,'Skip today','manage'):'')+
    (locked().includes(t)?btn('shield','Manage active block','manage'):live(t)?'':btn('edit:'+t.id,'Edit routine','manage'))+
    (day.exits[t.id]?'<p>Emergency exit logged today.</p>':''))
}

const week=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const field=(label,id,value,type='text',extra='')=>'<label>'+label+'<input id="'+id+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>'
const toggle=(id,title,on)=>'<label class="row toggle">'+title+'<input type="checkbox" id="'+id+'" '+(on?'checked':'')+'></label>'
function form(t){
  draft=t
  show(find(t.id)?'Edit routine':'New routine',
    field('Routine name','name',t.name,'text','maxlength="55" placeholder="e.g. Practice Spanish"')+
    '<div class="icons">'+Object.keys(colors).map(k=>btn('badge:'+k,badge(k),t.icon===k?'picked':'',k)).join('')+'</div>'+
    '<label>Track by<select id="kind">'+[['check','Check-in'],['timer','Focus timer'],['count','Quantity']].map(([k,l])=>'<option value="'+k+'" '+(k===t.kind?'selected':'')+'>'+l+'</option>').join('')+'</select></label><div id="goalFields"></div>'+
    field('Start time','time',t.time,'time')+'<label>Repeat</label><div class="days">'+week.map((day,i)=>btn('weekday:'+i,day.slice(0,2),t.days.includes(i)?'picked':'',day)).join('')+'</div>'+
    taskOptions(t)+
    btn('save','Save routine','primary')+(find(t.id)?btn('remove:'+t.id,'Delete routine','manage danger'):''),'edit')
  $('kind').onchange=goalFields;goalFields()
}
function goalFields(){
  const k=$('kind').value,t=draft,knew=k!==t.kind
  $('goalFields').innerHTML=k==='check'?'':k==='timer'?timerFields(t):'<div class="row">'+field('Goal','goal',knew?8:t.goal,'number')+field('Per tap','step',knew?1:t.step,'number')+field('Unit','unit',t.unit||'cups','text','maxlength="12"')+'</div>'
}
function saveTask(){
  const t={...draft,name:$('name').value.trim(),time:$('time').value,kind:$('kind').value,remind:$('remind').checked,goal:1,step:1,unit:''}
  if(!t.name||!t.time||!t.days)return tell('Enter a name, a time and at least one day.')
  if(t.kind!=='check'){
    let g=Number($('goal').value)
    if(!Number.isInteger(g)||g<1||g>(t.kind==='timer'?720:1000000))return tell('Use a whole number from 1 to '+(t.kind==='timer'?720:1000000)+'.')
    t.goal=t.kind==='timer'?g*60:g
    if(t.kind==='count'){
      t.step=Number($('step').value);t.unit=$('unit').value.trim()
      if(!t.unit||!Number.isInteger(t.step)||t.step<1||t.step>g)return tell('Check your unit and amount per tap.')
    }
  }
  const error=readOptions(t);if(error)return tell(error)
  let old=find(t.id)
  if(old&&(locked().includes(old)||live(old)))return tell('Finish the active routine first.')
  if(old){
    if(old.kind!==t.kind||old.unit!==t.unit)delete record(today).values[t.id]
    else if(t.kind!=='timer'&&value(old)>t.goal)record(today).values[t.id]=t.goal
    Object.assign(old,t)
  }else state.plan.push(t)
  filter='All';selected=today;page='today'
  commit(withShield&&t.strict&&!enabled()?'Routine saved. Set up Shield to block distractions.':'Routine saved')
}
function templates(){
  show('Your routines','<p>Tap a routine to edit its schedule. Changes apply from today.</p>'+
    state.plan.map(t=>btn('edit:'+t.id,badge(t.icon)+'<span class="copy">'+esc(t.name)+'<small>'+time(t.time)+' · '+(t.days.length===7?'Daily':week.filter((_,i)=>t.days.includes(i)).join(', '))+(t.start?' · From '+stamp(t.start):'')+(t.until?' · Until '+stamp(t.until):'')+'</small></span>'+svg('right',17),'line')).join('')+
    btn('add',svg('plus',18)+'New routine','soft wide')+btn('examples','Browse examples','manage')+
    (state.plan.length?btn('clear','Start with an empty list','manage danger'):''))
}
function examples(){
  show('Routine ideas','<p>Choose an example, then adjust it to fit your day.</p>'+starters.map((t,i)=>btn('example:'+i,badge(t.icon)+'<span class="copy">'+esc(t.name)+'</span>'+svg('plus',18),'line')).join(''))
}
function permission(k,title,desc){
  return btn('grant:'+k,'<span class="copy">'+title+'<small>'+desc+'</small></span><em class="'+(access[k]?'good':'')+'">'+(access[k]?'On':'Set up')+'</em>'+svg('right',16),'line')
}
function settings(){
  show('Settings','<h3>Reminders</h3>'+toggle('alerts','Daily notifications',state.alerts)+field('Evening review','night',state.night,'time')+
    toggle('repeat','Extra reminders',!!state.repeat)+'<p>Repeat at 15, 30 and 45 minutes for unfinished required routines with reminders on.</p>'+
    toggle('floating','Floating timer',!!state.floating)+'<p>Show a draggable countdown over other apps. Swipe to the edge or tap its arrow to tuck it like a quick ball.</p>'+
    toggle('autoHideFloat','Auto-hide floating timer',!!state.autoHideFloat)+'<p>Tuck the floating timer into a small edge tab after 4 seconds. Tap the tab anytime to peek.</p>'+
    (access.overlay?'':btn('overlay','Allow display over other apps','soft wide'))+
    '<h3>Android access</h3>'+permission('notifications','Notifications','Routine and review alerts')+permission('exact','Alarms & reminders','Without access, alerts may arrive late.')+permission('usage','Usage access','Screen time and unlocks')+(withShield?permission('service','Accessibility','Daymark Shield'):'')+
    (access.notifications?btn('grant:test','Send a test notification','manage'):'')+
    settingsPlan()+'<h3>Personalize</h3>'+btn('templates','Manage routines'+svg('right',18),'line')+btn('examples','Browse examples'+svg('right',18),'line')+
    '<p>Daymark '+(withShield?'Shield':'Tracker')+' 2.3.1 · Saved on this device only. Uninstalling clears your history.</p>','settings')
}
function appList(){
  if(!phone)return tell('App selection is available in the Android app.')
  apps=JSON.parse(phone.apps()).sort((a,b)=>a.name.localeCompare(b.name))
  for(const pkg of state.apps)if(!apps.some(a=>a.pkg===pkg))apps.unshift({name:pkg,pkg})
  show(withShield?'Blocked apps':'Apps to track','<input type="search" id="search" placeholder="Find an app" aria-label="Find an app"><div id="choices"></div>'+btn('close','Done','primary'),'apps')
  $('search').oninput=choices;choices()
}
function choices(){
  $('choices').innerHTML=apps.map(({pkg,name},i)=>name.toLowerCase().includes($('search').value.toLowerCase())?toggle('pkg'+i,esc(name),state.apps.includes(pkg)):'').join('')||'<p>No apps found.</p>'
}
function usage(d){
  if(!access.usage||!phone)return null
  if(d!==screenDate){screen=JSON.parse(phone.usage(d));screenDate=d}
  return screen.apps?screen:null
}
function breakdown(u){
  if(!u)return '<div class="panel pad">'+permission('usage','Enable screen time','Give Daymark usage access in Android.')+'</div>'
  return '<div class="panel pad"><div class="row"><h2>'+mins(u.total/1000)+'</h2><span>'+u.unlocks+' unlocks</span></div><p>Estimated foreground time on this phone</p>'+
    u.apps.sort((a,b)=>b.ms-a.ms).filter(a=>a.ms>=1000).map(a=>'<div class="usage"><div class="row"><b>'+esc(a.name)+'</b><span>'+mins(a.ms/1000)+'</span></div><div class="track"><i style="width:'+100*a.ms/u.total+'%;background:'+(state.apps.includes(a.pkg)?'#ed835c':'#436cf5')+'"></i></div></div>').join('')+'</div>'
}
function insights(){
  const days=Array.from({length:7},(_,i)=>shift(today,i-6)),summary=days.map(stats)
  return '<h1>Insights</h1>'+weekResults()+experimentPanel()+(state.trials?.length?btn('trialHistory','Past experiments','manage'):'')+impactLink()+patterns()+weeklyGoal()+weekly(days,summary)+
    btn('review:'+today,svg('moon')+'Evening review'+svg('right',16),'banner')+
    '<h2 class="space">Screen time today</h2>'+breakdown(usage(today))
}
const review=reviewDay
window.openReview=()=>review()
function calendar(){
  show('Choose a date',field('Date','date',selected,'date')+btn('jump','Show day','primary')+btn('today','Back to today','manage'))
}
function handle(action,b){
  const [a,id]=action.split(':'),t=find(id)
  if(['weekAdjust','refreshWeek','repair','weekOptions','weekDay','weekPreview','weekApply','repeatWeek','weekUndo'].includes(a))return weekAction(a,id,b)
  if(['impact','diary','saveDiary','dropDiary'].includes(a))return diaryAction(a,id)
  if(a==='recover')return recover(id)
  if(['askCalendar','syncTimes','dropTimes'].includes(a))return calendarAction(a)
  if(a==='replanNow'){selected=today;return openAdvisor()}
  if(a==='releaseWindow'){clearGuided(today);return commit('Original times restored')}
  if(['trialHistory','advise','budgetChoice','busy','addBusy','removeBusy','acceptAdvice','clearGuided','trialPreview','runTrial','endTrial','keepTrial'].includes(a))return advisorAction(a,id)
  if(['rewardEdit','saveReward','claim'].includes(a))return rewardAction(a,b)
  if(['logbook','capture','saveScratch','interrupted','takeBreak','startRest','restDone','receiptDone'].includes(a))return captureAction(a,b,t,id)
  if(a==='today'&&page==='focus'&&!state.session&&record(today).receipt){delete record(today).receipt;persist()}
  if(['today','focus','insights','shield','plan','library'].includes(a)){screenDate=null;return go(a)}
  if(state.cycle?.single&&['do','continue','short','finish','offline','undo','reflectTime','save','remove','confirm','clear','acceptPlan','switchPlan','edit','queueStart'].includes(a)&&t?.kind==='timer')return go('focus')
  if(state.cycle&&a==='finish'&&state.cycle.id===id)return show('Finish reading?', '<p>End Read & enjoy and save the time already read?</p>'+btn('endCycle','Save & exit','primary')+btn('close','Stay in mode','manage'))
  if(state.cycle&&['move','queueStart','remove','confirm','clear','acceptPlan','switchPlan','reflectTime','edit','save'].includes(a))return tell(state.cycle.single?'End your break in Focus first.':'End Read & enjoy in Focus first.')
  switch(a){
    case 'calendar':calendar();break
    case 'jump':case 'date':
      if(!id&&!$('date').value)return tell('Choose a date.')
      selected=id||$('date').value;filter='All';hide();render();break
    case 'close':hide();break
    case 'filter':show('Show routines',['All','Remaining','Done'].map(k=>btn('filterBy:'+k,k+(k===filter?svg('check') :''),'line')).join(''));break
    case 'filterBy':filter=id;hide();render();break
    case 'details':details(t);break
    case 'do':act(t);break
    case 'undo':
      if(t.kind==='timer'&&!b.dataset.confirm){b.dataset.confirm='yes';b.textContent='Confirm reset';return}
      if(record(today).pause?.id===id)delete record(today).pause
      if(record(today).receipt===id)delete record(today).receipt
      record(today).values[id]=t.kind==='count'?Math.max(0,value(t)-t.step):0;commit('Progress updated');break
    case 'templates':templates();break
    case 'examples':examples();break
    case 'example':case 'add':case 'timer':{
      let x=clone(starters[id??(a==='timer'?2:0)])
      if(a!=='example'){x.name='';x.icon=a==='timer'?'study':'star';x.time='08:00';x.goal=a==='timer'?1500:1;x.strict=a==='timer';x.category=a==='timer'?'tech':'general'}
      x.id='r'+Date.now();form(x);break
    }
    case 'edit':if(live(t)||locked().includes(t))return tell('Pause the timer or finish the active routine first.');form(clone(t));break
    case 'badge':draft.icon=id;b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('picked',x===b));break
    case 'weekday':draft.days=draft.days.includes(id)?draft.days.replace(id,''):draft.days+id;b.classList.toggle('picked');break
    case 'save':saveTask();break
    case 'remove':case 'clear':
      if(a==='clear'&&(state.session||locked().length))return tell('Finish your active routines first.')
      show(a==='clear'?'Clear your routine list?':'Delete '+t.name+'?','<p>This removes '+(t?'the routine':'all routines')+' from today and future days. Earlier days stay in your history.</p>'+btn('confirm:'+(id||'all'),'Confirm deletion','soft wide danger')+btn('close','Cancel','manage'));break
    case 'confirm':
      if(locked().some(x=>id==='all'||x.id===id)||state.session&&(id==='all'||state.session.id===id))return tell('Active routines cannot be removed.')
      state.plan=state.plan.filter(x=>id!=='all'&&x.id!==id);commit('Routine list updated');break
    case 'settings':settings();break
    case 'grant':grant(id);break
    case 'apps':appList();break
    case 'continue':run(t);break
    case 'short':run(t,t.minimum);break
    case 'reflectTime':{
      if(!state.session){
        state.session={id:t.id,date:today,start:Date.now(),base:value(t),limit:nextLimit(t)}
        record(today).started[t.id]=true
        persist();render();b.textContent='Reflection timer running';b.disabled=true
      }
      break
    }
    default:studio(a,id,t,b);break
    case 'review':review(id);break
    case 'note':saveReflection();break
  }
}
document.addEventListener('click',e=>{
  if(e.target===$('modal'))return hide()
  const b=e.target.closest('button[data-act]')
  if(!b)return
  if(today!==nowKey()){refresh();return}
  handle(b.dataset.act,b)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')window.goBack()})
document.addEventListener('change',e=>{
  let el=e.target
  if(el.id.startsWith('pkg')){
    let pkg=apps[+el.id.slice(3)].pkg
    if(!el.checked&&changedBlocked()){el.checked=true;return}
    state.apps=state.apps.filter(x=>x!==pkg)
    if(el.checked)state.apps.push(pkg)
    persist();render()
  }
  if(['repeat','floating','autoHideFloat'].includes(el.id)){
    state[el.id]=el.checked;persist()
    if(el.checked&&el.id==='floating'&&!access.overlay)phone?.request('overlay')
  }
  if(el.id==='alerts'||el.id==='night'){
    if(el.id==='night'&&!el.value){el.value=state.night;return}
    state[el.id]=el.id==='night'?el.value:el.checked;persist();render()
    if(el.id==='alerts'&&el.checked&&!access.notifications)grant('notifications')
  }
})
let lastProgress='',lastMinute=Math.floor(Date.now()/60000)
function scheduleTick(){
  clearTimeout(tickId);tickId=null
  if(document.hidden)return
  const now=Date.now()
  let delay
  if(state.session){
    const t=find(state.session.id)
    const deadline=t?state.session.start+(sessionLimit(t)-(record(state.session.date).values[t.id]||0))*1000:now+200
    delay=deadline>now?Math.min(1000,Math.max(50,deadline-now+20)):200
  }else if(state.breakEnd&&state.breakEnd>now){
    delay=Math.min(1000,Math.max(50,state.breakEnd-now+20))
  }else if(dialog==='exit'&&escapeTime>now){
    delay=Math.min(1000,Math.max(50,escapeTime-now+20))
  }else{
    delay=Math.max(500,60000-(now%60000))
  }
  tickId=setTimeout(tick,delay)
}
function tick(){
  clearTimeout(tickId);tickId=null
  if(document.hidden)return
  if(today!==nowKey()){refresh();return}
  let min=Math.floor(Date.now()/60000)
  const activeSess=state.session?{...state.session}:null
  const activeTask=activeSess&&find(activeSess.id)
  const expectedEnd=activeTask?activeSess.start+(sessionLimit(activeTask)-(record(activeSess.date).values[activeTask.id]||0))*1000:0
  const wasCycle=!!(state.cycle&&!state.cycle.single)
  if(settle()){
    persist();render()
    if(phone&&activeTask){
      phone.markAlerted((wasCycle?'read:':'timer:')+activeTask.id+':'+expectedEnd)
      phone.chime()
    }
  }
  if(state.breakEnd&&state.breakEnd<=Date.now()){
    const endedAt=state.breakEnd,isCycleBreak=!!(state.cycle&&!state.cycle.single)
    delete state.breakEnd;persist();render()
    if(phone){phone.markAlerted('break:'+endedAt);phone.chime()}
    tell(isCycleBreak?'Enjoy time complete · ready to read?':'Break finished')
  }
  if($('restClock')&&state.breakEnd)$('restClock').textContent=clock(Math.ceil((state.breakEnd-Date.now())/1000))
  if(state.session){
    const t=find(state.session.id),v=value(t)
    const tag=[t.id,level(t),Math.floor(v/60),locked().length].join()
    if((page==='today'||page==='focus')&&tag!==lastProgress){lastProgress=tag;render()}
  }
  if(min!==lastMinute){
    lastMinute=min;screenDate=null
    if(!$('site')?.value&&document.activeElement?.id!=='site')render()
  }
  if(state.session){
    const t=find(state.session.id),v=value(t)
    for(const id of ['remaining','mini'])if($(id))$(id).textContent=clock(sessionLimit(t)-v)
    if($('ring'))$('ring').style.setProperty('--progress',360*v/sessionLimit(t)+'deg')
  }
  modeTick()
  scheduleTick()
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
refresh()
planPrompt()
