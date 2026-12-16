const withShield=false
const locked=()=>[]
const enabled=()=>false
const changedBlocked=()=>false
function modeAction(){}
function modeTick(){}
function shield(){
  const u=usage(today)
  const watched=u?.apps.filter(a=>state.apps.includes(a.pkg))||[]
  const seconds=watched.reduce((total,a)=>total+a.ms/1000,0)
  return '<h1>Distractions</h1><div class="panel pad"><h2>'+svg('phone')+'Selected apps today</h2>'+
    (u&&state.apps.length?'<h1 class="space">'+mins(seconds)+'</h1>'+watched.sort((a,b)=>b.ms-a.ms).map(a=>'<div class="row result">'+esc(a.name)+'<b>'+mins(a.ms/1000)+'</b></div>').join(''):'<p>Choose the apps you want to track separately in your evening review.</p>')+
    btn('apps','Choose apps <em>'+state.apps.length+' selected</em>'+svg('right',16),'line')+
    (!u?permission('usage','Usage access','Required for screen time estimates'):'')+'</div>'+
    '<h2 class="space">Pause apps during study</h2><div class="panel pad"><p>Daymark Tracker measures time. It cannot block apps or websites.</p>'+
    '<p>On supported phones, open Android Settings, choose Digital Wellbeing and then Focus mode. Select distracting apps and set a schedule that matches your study time.</p>'+
    '<p>Android manages those pauses separately. They end on its schedule, even if a routine is unfinished.</p>'+
    btn('grant:settings','Open Android Settings','soft wide')+'</div>'+
    '<h2 class="space">Today’s focus timers</h2><div class="panel pad">'+(tasks().filter(t=>t.kind==='timer').map(t=>btn('details:'+t.id,esc(t.name)+'<em>'+time(t.time)+' · '+mins(t.goal)+'</em>'+svg('right',16),'line')).join('')||'<p>No timers today.</p>')+btn('timer','New timer','manage')+'</div>'
}
function grant(key){
  if(!phone)return tell('Open the Android app to grant device permissions.')
  phone.request(key)
}
