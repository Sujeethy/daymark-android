const withShield=true
const locked=()=>tasks().filter(t=>state.armed&&blockMode(t)!=='off'&&value(t)<blockGoal(t)&&!record(today).exits[t.id]&&(live(t)||record(today).started[t.id]||Date.now()>=+new Date(today+'T'+dayTime(t))))
const enabled=()=>state.armed&&access.service&&(state.apps.length+state.sites.length>0)
function shield(){
  const locks=locked()
  return '<h1>Shield</h1><div class="panel pad"><div class="row"><h2>'+svg('shield')+(enabled()?locks.length?'Blocking now':'Ready':state.armed?'Setup needed':'Shield off')+'</h2>'+
    btn('arm',state.armed?'Turn off':'Enable','soft')+'</div><p>Protection starts when due or started early. Pausing keeps the block until each minimum or standard you chose is met, or midnight.</p>'+
    (locks.length?'<div class="warn">'+locks.map(t=>esc(t.name)).join(' · ')+'</div>'+btn('exit','Emergency exit','manage danger'):'')+
    permission('service','Daymark Shield','Allow in Android Accessibility')+
    '<p>Returns you Home after a match. Android settings, home and calling remain accessible.</p></div>'+
    '<h2 class="space">Distractions</h2><div class="panel pad">'+btn('apps',svg('phone')+'Blocked apps <em>'+state.apps.length+'</em>'+svg('right',16),'line')+
    '<h3>Blocked sites</h3>'+state.sites.map((host,i)=>'<div class="row domain">'+esc(host)+icon('siteRemove:'+i,'close','Remove '+host)+'</div>').join('')+
    '<div class="row"><input type="url" id="site" placeholder="example.com" aria-label="Website domain">'+btn('siteAdd','Add','soft')+'</div>'+
    '<p>Includes subdomains. Works only with visible, recognized address bars in Chrome, Brave, Edge and Firefox. Hidden bars and private or embedded tabs can slip through. Block the browser app for stronger coverage.</p></div>'+
    '<h2 class="space">Protected routines</h2><div class="panel pad">'+(tasks().filter(t=>blockMode(t)!=='off').map(t=>btn('edit:'+t.id,esc(t.name)+'<em>'+time(dayTime(t))+' · '+blockMode(t)+'</em>'+svg('right',16),'line')).join('')||'<p>No strict routines yet.</p>')+btn('templates','Manage routines','manage')+'</div>'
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

function changedBlocked(){if(locked().length){tell('Finish protected routines or use Emergency exit first.');return true}return false}
function modeAction(a,id){
  switch(a){
    case 'agree':hide();phone.request('service');break
    case 'arm':
      if(state.armed&&changedBlocked())return
      if(!state.armed&&!(state.apps.length+state.sites.length))return tell('Select apps or add a website first.')
      if(!state.armed&&!access.service)return grant('service')
      state.armed=!state.armed;commit();break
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
  }
}
function modeTick(){
  if(dialog==='exit'){
    const sec=Math.ceil((escapeTime-Date.now())/1000)
    document.querySelector('[data-act=release]').textContent=sec>0?'Wait '+sec+' seconds':'Release current blocks'
  }
}
