'use strict'
const $=id=>document.getElementById(id), phone=window.Phone
const pad=n=>String(n).padStart(2,'0'), dateKey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
const date=d=>new Date(d+'T12:00:00'), shift=(d,n)=>{let x=date(d); x.setDate(x.getDate()+n);return dateKey(x)}
const nowKey=()=>dateKey(new Date()), time=t=>((+t.slice(0,2)%12)||12)+t.slice(2)+(+t.slice(0,2)<12?' AM':' PM')
const pretty=d=>date(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
const mins=sec=>sec<60&&sec>0?'&lt;1 min':sec>=3600&&sec%3600<60?Math.floor(sec/3600)+'h':(sec>=3600?Math.floor(sec/3600)+'h ':'')+Math.floor(sec%3600/60)+' min'
const clock=s=>(s>=3600?pad(Math.floor(s/3600))+':':'')+pad(Math.floor(s%3600/60))+':'+pad(s%60)
const clone=x=>JSON.parse(JSON.stringify(x))
let today=nowKey(),selected=today,page='today',filter='All',dialog='',draft,apps,access={},toastId,escapeTime,screen,screenDate
const read=()=>JSON.parse(phone?phone.load():localStorage.daymark||'{}')
let state=read()
if(!state.plan)state={plan:clone(starters.slice(0,6)),history:{},since:today,last:today,alerts:true,night:'21:30',armed:false,apps:[],sites:[]}
function persist(){
  try{
    let raw=JSON.stringify(state)
    if(phone){if(!phone.save(raw))throw Error()}else localStorage.daymark=raw
  }catch(e){tell('Could not save changes. Check available storage.');return false}
  return true
}
const newDay=()=>({values:{},exits:{},started:{},note:''})
function rollover(){
  let d=nowKey()
  if(d!==today){selected=today=d;hide();filter='All'}
  state.history[d]??=newDay()
  if(state.last<d){
    // Archive the previous plan once for each period, including days the app was closed.
    state.archives??=[]
    state.archives.push({from:state.last,to:d,plan:clone(state.plan)})
  }
  state.last=d
  settle()
}
const record=d=>state.history[d]||newDay()
const tasks=(d=today)=>(d>=today?state.plan:state.archives?.find(a=>a.from<=d&&a.to>d)?.plan||[])
  .filter(t=>t.days.includes(date(d).getDay())).sort((a,b)=>a.time.localeCompare(b.time))
const find=id=>state.plan.find(t=>t.id===id)
const live=t=>t&&state.session?.id===t.id
function value(t,d=today){
  let v=record(d).values[t.id]||0
  if(live(t)&&state.session.date===d){
    const until=Math.min(Date.now(),+new Date(shift(d,1)+'T00:00'))
    v+=Math.max(0,Math.floor((until-state.session.start)/1000))
  }
  return Math.min(t.goal,v)
}
const done=(t,d=today)=>value(t,d)>=t.goal
function settle(pause=false){
  const s=state.session
  if(!s)return false
  let t=find(s.id)
  if(t&&!pause&&s.date===today&&!done(t))return false
  if(t)record(s.date).values[t.id]=value(t,s.date)
  delete state.session
  if(!pause&&t&&done(t,s.date))tell(t.name+' complete')
  return true
}
const locked=()=>tasks().filter(t=>state.armed&&t.strict&&!done(t)&&!record(today).exits[t.id]&&(live(t)||record(today).started[t.id]||Date.now()>=+new Date(today+'T'+t.time)))
const enabled=()=>state.armed&&access.service&&(state.apps.length+state.sites.length>0)
function stats(d){
  let ts=tasks(d),count=ts.filter(t=>done(t,d)).length,timed=ts.filter(t=>t.kind==='timer')
  let seconds=timed.reduce((n,t)=>n+value(t,d),0),target=timed.reduce((n,t)=>n+t.goal,0)
  return {ts,count,seconds,target,pct:ts.length?Math.round(count*100/ts.length):0}
}
function tell(msg){
  clearTimeout(toastId);$('toast').textContent=msg;$('toast').hidden=false
  toastId=setTimeout(()=>$('toast').hidden=true,3100)
}
function show(title,body,key='sheet'){
  dialog=key
  $('modal').innerHTML='<section role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="row sheethead"><h2>'+esc(title)+'</h2>'+icon('close','close','Close')+'</div>'+body+'</section>'
  $('modal').hidden=false;document.body.classList.add('open')
}
function hide(){dialog='';$('modal').hidden=true;$('modal').innerHTML='';document.body.classList.remove('open')}
function commit(msg){if(!persist())return;hide();render();if(msg)tell(msg)}
function go(key){hide();page=key;selected=today;filter='All';render();window.scrollTo(0,0)}
window.home=()=>go('today')
window.goBack=()=>{if(dialog)hide();else if(page!=='today'||selected!==today)go('today');else return false;return true}
function refresh(){
  rollover();persist()
  access=phone?JSON.parse(phone.status()):{}
  screenDate=null
  render()
  if(dialog==='settings')settings()
}
window.refresh=refresh
function render(){
  $('top').innerHTML=btn('today',logo+'Daymark','brand')+'<div>'+icon('settings','bell','Reminders','ico'+(state.alerts&&!access.notifications?' dot':''))+icon('settings','settings','Settings')+'</div>'
  $('nav').innerHTML=Object.entries({today:'Today',focus:'Focus',plus:'Add routine',insights:'Insights',shield:'Shield'}).map(([k,label])=>k==='plus'?icon('add','plus',label,'fab',28):btn(k,svg(k,23)+label,k===page?'active':'')).join('')
  $('main').innerHTML=({today:daily,focus:focusPage,insights,shield})[page]()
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
  let rows=s.ts.filter(t=>filter==='All'||(filter==='Done')===done(t,d))
  let title=is?'Today':d===shift(today,1)?'Tomorrow':d===shift(today,-1)?'Yesterday':pretty(d)
  return '<div class="row title"><h1>'+title+'</h1>'+btn('calendar',pretty(d)+svg('down',15),'datelink')+'</div>'+strip()+
    '<div class="layout"><div><div class="hero"><div class="heroin"><div class="herotitle">'+(d>today?'Planned routines':'Daily progress')+'</div><strong>'+(d>today?s.ts.length:s.count+' <small>/ '+s.ts.length+'</small>')+'</strong>'+
    (d>today?'<p>'+mins(s.target)+' planned</p>':'<span>routines complete</span><div class="meter">'+Array.from({length:Math.min(s.ts.length,16)},(_,i)=>'<i style="--p:'+Math.min(100,Math.max(0,s.count*100/Math.max(1,s.ts.length)*Math.min(s.ts.length,16)-100*i))+'%"></i>').join('')+'</div>')+'</div></div>'+
    (is&&state.session?btn('focus',svg('focus')+esc(find(state.session.id).name)+'<b id="mini">'+clock(find(state.session.id).goal-value(find(state.session.id)))+'</b>'+svg('right',16),'banner'):'')+
    (is&&locked().length?btn('shield',svg('lock',17)+(enabled()?'Shield active':'Shield needs access')+' · '+locked().length+' unfinished'+svg('right',16),'banner'):'')+
    (is&&Date.now()>=+new Date(today+'T'+state.night)&&!record(today).note?btn('review:'+d,svg('moon',18)+'Review today · '+(s.ts.length-s.count)+' left'+svg('right',16),'banner'):'')+
    (is&&record(shift(today,-1)).note?'<div class="recap"><b>Your plan for today</b><br>'+esc(record(shift(today,-1)).note)+'</div>':'')+
    '<div class="desktopTools">'+quick(s,d)+'</div></div><section><div class="row sectiontitle"><h2>My routines</h2>'+btn('filter',svg('filter',17)+filter+svg('down',14),'link')+'</div>'+
    (rows.length?'<div class="panel tasks">'+rows.map(t=>routine(t,d)).join('')+'</div>':'<div class="panel pad center"><p>'+(s.ts.length?(filter==='Done'?'No completions yet.':'All caught up.'):(d<state.since?'Tracking started '+pretty(state.since)+'.':'Nothing scheduled.'))+'</p>'+btn(s.ts.length?'filter':d===today?'add':'today',s.ts.length?'Change filter':d===today?'Create a routine':'Back to today','soft')+'</div>')+
    (is?btn('templates',svg('list',18)+'Customize routine list','manage'):'')+
    '<div class="mobileTools">'+quick(s,d)+'</div></section></div>'
}
function quick(s,d){
  if(d>today)return btn('today','Back to today','manage')
  return '<div class="panel tools">'+btn('review:'+d,svg('moon')+'Evening review'+svg('right',17),'line')+
    btn('insights',svg('focus')+mins(s.seconds)+' focused'+svg('right',17),'line')+'</div>'
}
function routine(t,d){
  const ok=done(t,d),v=value(t,d),is=d===today
  let sub=time(t.time)
  if(t.kind==='timer')sub+=' · '+(v&&!ok?mins(v)+' / ':'')+mins(t.goal)
  if(t.kind==='count')sub+=' · '+v+' / '+t.goal+' '+esc(t.unit)
  const action=ok?'check':t.kind==='timer'?live(t)?'pause':'play':t.kind==='count'?'plus':''
  let control=!is?'<span class="muted">'+(ok?svg('check'):d<today?svg('close',18):'')+'</span>':
    btn('do:'+t.id,action?svg(action,action==='play'?15:19):'','action '+(ok?'complete':action?'tinted':''),(ok?'Review ':action==='play'?'Start ':action==='plus'?'Log ':'Check ')+t.name)
  return '<div class="routine '+(ok?'done':'')+'">'+btn((is?'details:':'review:')+(is?t.id:d),badge(t.icon)+'<span class="copy"><b>'+esc(t.name)+(t.strict?svg('shield',15):'')+'</b><small>'+sub+'</small>'+(v&&!ok?'<i class="track"><i style="width:'+100*v/t.goal+'%"></i></i>':'')+'</span>','taskname')+control+'</div>'
}
function run(t){
  if(live(t)){settle(true);commit('Paused · progress saved');return}
  if(state.session)return tell('Pause '+find(state.session.id).name+' first.')
  if(done(t))return
  state.session={id:t.id,date:today,start:Date.now()}
  record(today).started[t.id]=true
  persist();go('focus')
}
function act(t){
  if(!t||!tasks().includes(t))return
  if(done(t))return details(t)
  if(t.kind==='timer')return run(t)
  const day=record(today)
  day.started[t.id]=true;day.values[t.id]=Math.min(t.goal,value(t)+t.step)
  commit(done(t)?t.name+' complete':'Logged '+value(t)+' '+t.unit)
}
function focusPage(){
  let t=find(state.session?.id)||tasks().find(x=>x.kind==='timer'&&!done(x))
  let other=tasks().filter(x=>x.kind==='timer'&&x!==t&&!done(x))
  return '<h1>Focus</h1>'+(t?'<section class="panel pad center"><div class="row mid">'+badge(t.icon)+'<h2>'+esc(t.name)+'</h2></div>'+
    '<div id="ring" style="--progress:'+360*value(t)/t.goal+'deg"><div><strong id="remaining">'+clock(t.goal-value(t))+'</strong><span>'+mins(t.goal)+' goal</span></div></div>'+
    btn('do:'+t.id,svg(live(t)?'pause':'play',18)+(live(t)?'Pause timer':value(t)?'Resume focus':'Start focus'),'primary')+
    (t.strict?btn('shield',svg('shield',18)+(enabled()?'Shield enabled · pause keeps the block':'Set up blocking in Shield'),'manage'):'<p>No blocking for this routine</p>')+
    '<p>Elapsed time counts even with your screen off. Sessions end at midnight.</p></section>':'<div class="panel pad center"><h2>No timers left today</h2><p>Create a timed routine to begin.</p>'+btn('timer','New timer','primary')+'</div>')+
    (other.length?'<h2 class="space">Other timers</h2><div class="panel tasks">'+other.map(x=>routine(x,today)).join('')+'</div>':'')+
    (t?btn('timer',svg('plus',18)+'New timer','manage'):'')
}
function details(t){
  let day=record(today),ok=done(t)
  show(t.name,'<div class="row mid">'+badge(t.icon)+'<b>'+time(t.time)+(t.strict?' · Strict':'')+'</b></div>'+
    '<p class="center">'+(t.kind==='timer'?mins(value(t))+' of '+mins(t.goal):t.kind==='count'?value(t)+' / '+t.goal+' '+esc(t.unit):ok?'Completed':'Waiting for check-in')+'</p>'+
    (!ok?btn('do:'+t.id,t.kind==='timer'?live(t)?'Pause':'Start timer':t.kind==='count'?'Log '+t.step+' '+esc(t.unit):'Mark complete','primary'):'')+
    (value(t)&&!live(t)?btn('undo:'+t.id,t.kind==='timer'?'Reset timer':t.kind==='count'?'Subtract '+t.step+' '+esc(t.unit):'Undo check-in','soft wide'):'')+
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
    toggle('remind','Send reminder',t.remind)+toggle('strict','Strict block',t.strict)+
    '<p>Strict routines use your Shield list from the scheduled time or first action until completion or midnight. '+(enabled()?'':'Enable Shield to enforce this.')+'</p>'+
    btn('save','Save routine','primary')+(find(t.id)?btn('remove:'+t.id,'Delete routine','manage danger'):''),'edit')
  $('kind').onchange=goalFields;goalFields()
}
function goalFields(){
  const k=$('kind').value,t=draft,knew=k!==t.kind
  $('goalFields').innerHTML=k==='check'?'':k==='timer'?field('Duration in minutes','goal',knew?25:t.goal/60,'number','min="1" max="720"'):'<div class="row">'+field('Goal','goal',knew?8:t.goal,'number')+field('Per tap','step',knew?1:t.step,'number')+field('Unit','unit',t.unit||'cups','text','maxlength="12"')+'</div>'
}
function saveTask(){
  const t={...draft,name:$('name').value.trim(),time:$('time').value,kind:$('kind').value,strict:$('strict').checked,remind:$('remind').checked,goal:1,step:1,unit:''}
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
  let old=find(t.id)
  if(old&&(locked().includes(old)||live(old)))return tell('Finish the active routine first.')
  if(old){
    if(old.kind!==t.kind||old.unit!==t.unit)delete record(today).values[t.id]
    else if(value(old)>t.goal)record(today).values[t.id]=t.goal
    Object.assign(old,t)
  }else state.plan.push(t)
  filter='All';selected=today;page='today'
  commit(t.strict&&!enabled()?'Routine saved. Set up Shield to block distractions.':'Routine saved')
}
function templates(){
  show('Your routines','<p>Tap a routine to edit its schedule. Changes apply from today.</p>'+
    state.plan.map(t=>btn('edit:'+t.id,badge(t.icon)+'<span class="copy">'+esc(t.name)+'<small>'+time(t.time)+' · '+(t.days.length===7?'Daily':week.filter((_,i)=>t.days.includes(i)).join(', '))+'</small></span>'+svg('right',17),'line')).join('')+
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
    '<p>Alerts at routine start, timer completion and review time. Strict routines with reminders get a second nudge after 15 minutes.</p>'+
    '<h3>Android access</h3>'+permission('notifications','Notifications','Routine and review alerts')+permission('exact','Alarms & reminders','Without access, alerts may arrive late.')+permission('usage','Usage access','Screen time and unlocks')+permission('service','Accessibility','Daymark Shield')+
    (access.notifications?btn('grant:test','Send a test notification','manage'):'')+
    '<h3>Personalize</h3>'+btn('templates','Manage routines'+svg('right',18),'line')+btn('examples','Browse examples'+svg('right',18),'line')+
    '<p>Daymark 1.0 · Saved on this device only. Uninstalling clears your history.</p>','settings')
}
function shield(){
  const locks=locked()
  return '<h1>Shield</h1><div class="panel pad"><div class="row"><h2>'+svg('shield')+(enabled()?locks.length?'Blocking now':'Ready':state.armed?'Setup needed':'Shield off')+'</h2>'+
    btn('arm',state.armed?'Turn off':'Enable','soft')+'</div><p>Strict routines block your list when due or started early. Pausing keeps the block. Finish every active goal to unlock, or wait until local midnight.</p>'+
    (locks.length?'<div class="warn">'+locks.map(t=>esc(t.name)).join(' · ')+'</div>'+btn('exit','Emergency exit','manage danger'):'')+
    permission('service','Daymark Shield','Allow in Android Accessibility')+
    '<p>Returns you Home after a match. Android settings, home and calling remain accessible.</p></div>'+
    '<h2 class="space">Distractions</h2><div class="panel pad">'+btn('apps',svg('phone')+'Blocked apps <em>'+state.apps.length+'</em>'+svg('right',16),'line')+
    '<h3>Blocked sites</h3>'+state.sites.map((host,i)=>'<div class="row domain">'+esc(host)+icon('siteRemove:'+i,'close','Remove '+host)+'</div>').join('')+
    '<div class="row"><input type="url" id="site" placeholder="example.com" aria-label="Website domain">'+btn('siteAdd','Add','soft')+'</div>'+
    '<p>Includes subdomains. Works only with visible, recognized address bars in Chrome, Brave, Edge and Firefox. Hidden bars and private or embedded tabs can slip through. Block the browser app for stronger coverage.</p></div>'+
    '<h2 class="space">Strict routines</h2><div class="panel pad">'+(state.plan.filter(t=>t.strict).map(t=>btn('edit:'+t.id,esc(t.name)+'<em>'+time(t.time)+'</em>'+svg('right',16),'line')).join('')||'<p>No strict routines yet.</p>')+btn('templates','Manage routines','manage')+'</div>'
}
function appList(){
  if(!phone)return tell('App selection is available in the Android app.')
  apps=JSON.parse(phone.apps()).sort((a,b)=>a.name.localeCompare(b.name))
  for(const pkg of state.apps)if(!apps.some(a=>a.pkg===pkg))apps.unshift({name:pkg,pkg})
  show('Blocked apps','<input type="search" id="search" placeholder="Find an app" aria-label="Find an app"><div id="choices"></div>'+btn('close','Done','primary'),'apps')
  $('search').oninput=choices;choices()
}
function choices(){
  $('choices').innerHTML=apps.map(({pkg,name},i)=>name.toLowerCase().includes($('search').value.toLowerCase())?toggle('pkg'+i,esc(name),state.apps.includes(pkg)):'').join('')||'<p>No apps found.</p>'
}
function emergency(){
  escapeTime=Date.now()+20000
  show('End active blocks?','<p>This releases all current blocks for today. Other scheduled blocks still apply. The exit and reason will appear in your review.</p><textarea rows="3" id="reason" placeholder="Why do you need access?" maxlength="140"></textarea>'+btn('release','Wait 20 seconds','soft wide danger')+btn('close','Keep blocking','primary'),'exit')
}
function grant(key){
  if(!phone)return tell('Open the Android app to grant device permissions.')
  if(key==='service'&&!access.service){
    show('Enable Daymark Shield','<p>Android Accessibility can read screen content and act on your behalf. While a strict routine is active, Daymark checks the foreground app and supported browser address bars against your list. A match sends you Home.</p><p>Daymark never saves browser addresses it reads or sends data off your phone. You can revoke access at any time.</p><p>In Accessibility, choose Daymark Shield under installed apps and enable it.</p>'+btn('agree','Agree and open Accessibility','primary')+btn('close','Cancel','manage'));return
  }
  phone.request(key)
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
  let n=summary.reduce((n,s)=>n+s.ts.length,0),c=summary.reduce((n,s)=>n+s.count,0),total=summary.reduce((n,s)=>n+s.seconds,0)
  return '<h1>Insights</h1><section class="panel pad"><h2>Last 7 days</h2><p>'+c+' of '+n+' routines complete · '+mins(total)+' focused</p><div class="chart">'+summary.map((s,i)=>btn('review:'+days[i],'<b>'+(s.ts.length?s.pct+'%':'–')+'</b><i style="height:'+(s.ts.length?Math.max(3,s.pct):0)+'px"></i>'+week[date(days[i]).getDay()],days[i]===today?'current':'')).join('')+'</div></section>'+
    btn('review:'+today,svg('moon')+'Evening review'+svg('right',16),'banner')+
    '<h2 class="space">Screen time today</h2>'+breakdown(usage(today))
}
function review(d=today){
  if(d>today)return tell('Future routines can be changed in Settings.')
  let s=stats(d),day=record(d),u=usage(d),waste=u?.apps.filter(a=>state.apps.includes(a.pkg)).reduce((n,a)=>n+a.ms,0)
  const msg=!s.ts.length?'No routines scheduled.':s.count===s.ts.length?'Every routine completed.':s.count===0?'Nothing checked off. What got in the way?':(s.ts.length-s.count)+' unfinished. What will you change tomorrow?'
  show('Evening review','<p>'+pretty(d)+'</p><h1>'+s.count+' / '+s.ts.length+' complete</h1><h3>'+msg+'</h3>'+
    '<div class="recap"><div class="row">Focus time <b>'+mins(s.seconds)+'</b></div><div class="row">Timed goals remaining <b>'+mins(s.target-s.seconds)+'</b></div>'+
    (u?'<div class="row">Screen time <b>'+mins(u.total/1000)+'</b></div>'+(state.apps.length?'<div class="row">Apps on your block list <b>'+mins(waste/1000)+'</b></div>':''):permission('usage','Screen time','Usage access needed'))+'</div>'+
    s.ts.map(t=>'<div class="row result '+(done(t,d)?'good':'')+'">'+esc(t.name)+(done(t,d)?svg('check',19):d===today?'Open':svg('close',19))+'</div>').join('')+
    Object.values(day.exits).map(reason=>'<p class="warn">Emergency exit · '+esc(reason)+'</p>').join('')+
    (d===today?'<label>Tomorrow’s first step<textarea rows="3" maxlength="500" id="note" placeholder="At 7 AM I will…">'+esc(day.note)+'</textarea></label>'+btn('note','Save reflection','primary')+(record(shift(d,-1)).note?'<p>Yesterday’s plan · '+esc(record(shift(d,-1)).note)+'</p>':''):'<p>'+esc(day.note)+'</p>'),'review')
}
window.openReview=()=>review()
function calendar(){
  show('Choose a date',field('Date','date',selected,'date')+btn('jump','Show day','primary')+btn('today','Back to today','manage'))
}
function changedBlocked(){if(locked().length){tell('Finish protected routines or use Emergency exit first.');return true}return false}
function handle(action,b){
  const [a,id]=action.split(':'),t=find(id)
  if(['today','focus','insights','shield'].includes(a)){screenDate=null;return go(a)}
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
      record(today).values[id]=t.kind==='count'?Math.max(0,value(t)-t.step):0;commit('Progress updated');break
    case 'templates':templates();break
    case 'examples':examples();break
    case 'example':case 'add':case 'timer':{
      let x=clone(starters[id??(a==='timer'?2:0)])
      if(a!=='example'){x.name='';x.icon=a==='timer'?'study':'star';x.time='08:00';x.goal=a==='timer'?1500:1;x.strict=a==='timer'}
      x.id='r'+Date.now();form(x);break
    }
    case 'edit':if(live(t)||locked().includes(t))return tell('Finish this routine or release its block first.');form(clone(t));break
    case 'badge':draft.icon=id;b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('picked',x===b));break
    case 'weekday':draft.days=draft.days.includes(id)?draft.days.replace(id,''):draft.days+id;b.classList.toggle('picked');break
    case 'save':saveTask();break
    case 'remove':case 'clear':
      if(a==='clear'&&(state.session||locked().length))return tell('Finish active sessions and blocks first.')
      show(a==='clear'?'Clear your routine list?':'Delete '+t.name+'?','<p>This removes '+(t?'the routine':'all routines')+' from today and future days. Earlier days stay in your history.</p>'+btn('confirm:'+(id||'all'),'Confirm deletion','soft wide danger')+btn('close','Cancel','manage'));break
    case 'confirm':
      if(locked().some(x=>id==='all'||x.id===id)||state.session&&(id==='all'||state.session.id===id))return tell('Active routines cannot be removed.')
      state.plan=state.plan.filter(x=>id!=='all'&&x.id!==id);commit('Routine list updated');break
    case 'settings':settings();break
    case 'grant':grant(id);break
    case 'agree':hide();phone.request('service');break
    case 'arm':
      if(state.armed&&changedBlocked())return
      if(!state.armed&&!(state.apps.length+state.sites.length))return tell('Select apps or add a website first.')
      if(!state.armed&&!access.service)return grant('service')
      state.armed=!state.armed;commit();break
    case 'apps':appList();break
    case 'siteAdd':{
      let v=$('site').value.trim()
      try{
        let url=new URL(v.includes('://')?v:'https://'+v)
        let host=url.hostname.replace(/^www\./,'').replace(/\.$/,'')
        if(!/^[a-z\d-]+(\.[a-z\d-]+)+$/.test(host)||!/^https?:$/.test(url.protocol)||url.username||url.password)throw Error()
        if(!state.sites.includes(host))state.sites.push(host)
        commit('Domain added')
      }catch{tell('Enter a domain such as example.com.')}
      break
    }
    case 'siteRemove':if(!changedBlocked()){state.sites.splice(+id,1);commit()}break
    case 'exit':emergency();break
    case 'release':
      if(Date.now()<escapeTime)return tell('Wait for the countdown to finish.')
      if(!$('reason').value.trim())return tell('Enter a reason for the exit.')
      for(const t of locked())record(today).exits[t.id]=$('reason').value.trim()
      commit('Exit recorded');break
    case 'review':review(id);break
    case 'note':record(today).note=$('note').value.trim();commit('Reflection saved');break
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
  if(el.id==='alerts'||el.id==='night'){
    if(el.id==='night'&&!el.value){el.value=state.night;return}
    state[el.id]=el.id==='night'?el.value:el.checked;persist();render()
    if(el.id==='alerts'&&el.checked&&!access.notifications)grant('notifications')
  }
})
let lastMinute=Math.floor(Date.now()/60000)
setInterval(()=>{
  if(today!==nowKey()){refresh();return}
  let min=Math.floor(Date.now()/60000)
  if(settle()){persist();if(dialog!=='edit'&&dialog!=='review')hide();render()}
  if(min!==lastMinute){
    lastMinute=min;screenDate=null
    if(!$('site')?.value&&document.activeElement?.id!=='site')render()
  }
  if(state.session){
    const t=find(state.session.id),v=value(t)
    for(const id of ['remaining','mini'])if($(id))$(id).textContent=clock(t.goal-v)
    if($('ring'))$('ring').style.setProperty('--progress',360*v/t.goal+'deg')
  }
  if(dialog==='exit'){
    const sec=Math.ceil((escapeTime-Date.now())/1000)
    document.querySelector('[data-act=release]').textContent=sec>0?'Wait '+sec+' seconds':'Release current blocks'
  }
},500)
refresh()
