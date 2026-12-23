'use strict'
const points=d=>tasks(d).reduce((sum,t)=>sum+(done(t,d)?10+(t.kind==='timer'&&t.bonus&&value(t,d)>=t.bonus?5:0):0),0)
const star='<svg width="19" height="19" viewBox="0 0 24 24"><path fill="currentColor" d="M12 1l3.3 7 7.7 1-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.7-1z"/></svg>'
function awards(){
 const days=Array.from({length:7},(_,i)=>shift(selected,i-6))
 const total=days.reduce((n,d)=>n+points(d),0)
 show('Your rewards',rewardGoal()+'<div class="medal">'+star+total+' XP</div><p>Last seven days through '+pretty(selected)+'. Each finished routine earns 10 XP. Reaching bonus adds 5 XP.</p>'+
 [[10,'First step'],[50,'Finding a rhythm'],[100,'On a roll'],[250,'Mountain climber'],[500,'Summit']].map(([n,title])=>'<div class="line '+(n<=total?'earned':'muted')+'">'+star+title+'<em>'+(total>=n?'Earned':n-total+' XP left')+'</em></div>').join('')+btn('close','Back','primary'))
}
function celebrate(t){
 const el=$('toast')
 tell('★  '+t.name+' · '+(level(t)==='Bonus'?15:10)+' XP today')
 el.classList.add('won')
 setTimeout(()=>el.classList.remove('won'),3100)
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 for(let i=0;i<30;i++){
  const dot=document.createElement('i')
  dot.className='spark';dot.style.background=['#ffda85','#75ebca','#b49bff','#85beff'][i%4]
  document.body.append(dot)
  dot.animate([{transform:'translate(0,0)'},{transform:'translate('+(Math.random()*104-52)+'vw,'+(-15-45*Math.random())+'vh) rotate(260deg)',offset:.6},{opacity:0,transform:'translate('+(Math.random()*114-57)+'vw,10vh) rotate(540deg)'}],{duration:1050+Math.random()*450,easing:'ease-out'}).onfinish=()=>dot.remove()
 }
}
const protectedTimer=t=>withShield&&state.armed&&blockMode(t)!=='off'&&value(t)<blockGoal(t)
function finish(t){
 if(!t||!tasks().includes(t))return
 if(live(t))settle(true)
 if(record(today).pause?.id===t.id)delete record(today).pause

 if(t.kind!=='timer')return mark(t,t.goal)
 commit()
 const current=value(t)
 show('Finish '+t.name,'<p>'+mins(current)+' logged today. Choose the total you actually completed.</p>'+
 (protectedTimer(t)?'<p>Shield requires timed progress. Your time is saved.</p>':
 [[threshold(t),'Minimum'],[t.goal,'Standard'],[t.bonus,'Bonus']].filter(([n],i)=>n>current&&(i||n<t.goal)).map(([n,name])=>btn('mark:'+t.id+','+n,svg('check',18)+name+' · '+mins(n),'soft wide')).join('')+
 btn('offline:'+t.id,'Add exact minutes','manage'))+
 btn('keep',current?'Keep '+mins(current)+' & exit':'Exit timer','primary'))
}
function mark(t,n){
 if(!t||!tasks().includes(t)||live(t)||t.kind==='timer'&&protectedTimer(t))return
 const r=record(today)
 if(r.pause?.id===t.id)delete r.pause
 if(r.skips)delete r.skips[t.id]
 r.before??={};r.before[t.id]=value(t)
 r.values[t.id]=Math.max(value(t),n)
 commit();if(page!=='today')go('today');celebrate(t)
}
let cycleFirst='read'
function cycleSetup(){
 const options=tasks().filter(t=>t.kind==='timer')
 if(!options.length)return show('Read & enjoy','<p>Add a timed routine for reading or study first.</p>'+btn('timer','Create timer','primary'))
 const best=options.find(t=>/read|study|technical/i.test(t.name))||options[0]
 cycleFirst=state.preset?.first==='enjoy'?'enjoy':'read'
 show('Read & enjoy','<p>Alternate reading and guilt-free breaks at your own pace. Only reading counts toward the routine.</p>'+
 choose('bookTask','Log reading under',Object.fromEntries(options.map(t=>[t.id,t.name])),best.id)+
 '<div class="row">'+field('Read · min','workM',state.preset?.work||20,'number')+field('Enjoy · min','restM',state.preset?.rest||5,'number')+'</div>'+
 field('Rounds','rounds',state.preset?.rounds||3,'number')+
 '<label>Start with</label><div class="segments startOrder">'+btn('cycleOrder:read','Read first',cycleFirst==='read'?'picked':'')+btn('cycleOrder:enjoy','Enjoy first',cycleFirst==='enjoy'?'picked':'')+'</div>'+
 '<p>Each phase starts with a tap. A round can extend your normal goal.</p>'+btn('beginCycle',cycleFirst==='enjoy'?'Start enjoying':'Start reading','primary'))
}
function cyclePanel(){
 const c=state.cycle
 if(!c)return state.session?'':btn('cycle',svg('book',18)+'Read & enjoy'+svg('right',16),'cycle')
 const remaining=Math.max(0,Math.ceil(((state.breakEnd||0)-Date.now())/1000))
 if(c.single)return '<div class="panel pad phase"><h2>'+(remaining?'Enjoy your break':'Break complete')+'</h2><div class="restArt"><strong id="restClock">'+clock(remaining)+'</strong></div><p>'+esc(find(c.id).name)+' · '+mins(value(find(c.id)))+' saved</p>'+(guidedNote(find(c.id))?'<p class="resumeCue">'+esc(guidedNote(find(c.id)))+'</p>':'')+
 '<div class="extendRow">'+btn('extendEnjoy:2','+2 min','soft')+btn('extendEnjoy:5','+5 min','soft')+'</div>'+
 (c.limit>value(find(c.id))?btn('restDone:resume',remaining?'End break & resume':'Resume timer','primary'):'')+btn('restDone',remaining?'End break':'Back to today','soft wide')+'</div>'
 const read=c.step==='read',rest=c.step==='rest'
 const nextNum=c.first==='enjoy'?c.index:c.index+1
 return '<div class="panel pad phase"><div class="row"><b>Round '+c.index+' / '+c.rounds+'</b>'+btn('endCycle','End mode','textBtn')+'</div><h2>'+(read?'Reading':rest?'Reading complete':remaining?'Enjoy your break':'Enjoy time complete')+'</h2>'+
 (read?(state.session?'':btn('resumeCycle','Resume reading','primary')):rest?
 '<p>'+esc(find(c.id).name)+' · '+mins(value(find(c.id)))+' logged today. Start enjoying or add a few more minutes.</p>'+
 btn('rest','Enjoy '+c.rest+' min','primary')+
 '<div class="extendRow">'+btn('extendRead:2','+2 min read','soft')+btn('extendRead:5','+5 min read','soft')+'</div>':
 '<div class="restArt"><strong id="restClock">'+clock(remaining)+'</strong></div><p>'+(remaining?['Stretch or take a short walk.','Enjoy a song or a little screen time.','Get a drink and rest your eyes.'][(c.index-1)%3]:'Ready for Round '+nextNum+', or continue enjoying a few more minutes?')+'</p>'+
 (remaining?'<div class="extendRow">'+btn('extendEnjoy:2','+2 min','soft')+btn('extendEnjoy:5','+5 min','soft')+'</div>'+btn('nextRead','Skip rest & read','primary'):
 btn('nextRead',c.first==='enjoy'?'Start reading':'Start next round','primary')+'<div class="extendRow">'+btn('extendEnjoy:2','+2 min enjoy','soft')+btn('extendEnjoy:5','+5 min enjoy','soft')+'</div>'))+'</div>'
}
function readRound(){
 const c=state.cycle,t=find(c.id)
 if(!t||state.session)return
 c.step='read';c.limit=value(t)+c.work*60
 run(t,c.limit)
}
function completeRound(t){
 const c=state.cycle
 if(!c||c.id!==t.id||value(t)<c.limit)return
 if(c.index===c.rounds){delete state.cycle;tell('All rounds complete · '+mins(c.work*c.rounds*60)+' read')}
 else{c.step='rest';if(!done(t))tell('Reading complete · start enjoying or add extra time')}
}
function flowAction(a,id,t,b){
 switch(a){
 case 'finish':finish(t);break
 case 'keep':hide();go('today');break
 case 'awards':awards();break
 case 'mark':{const [key,n]=id.split(',');mark(find(key),+n);break}
 case 'revert':{
   const r=record(today);if(live(t)||r.before?.[id]==null)return
   r.values[id]=r.before[id];delete r.before[id];commit('Previous progress restored');break
 }
 case 'cycle':cycleSetup();break
 case 'cycleOrder':{
   cycleFirst=id==='enjoy'?'enjoy':'read'
   b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('picked',x===b))
   const goBtn=document.querySelector('[data-act="beginCycle"]')
   if(goBtn)goBtn.textContent=cycleFirst==='enjoy'?'Start enjoying':'Start reading'
   break
 }
 case 'beginCycle':{
   const [work,rest,rounds]=['workM','restM','rounds'].map(k=>Number($(k).value))
   if(![work,rest,rounds].every(n=>Number.isInteger(n)&&n>=1)||work>120||rest>60||rounds>12)return tell('Use 1–120 reading minutes, 1–60 break minutes and 1–12 rounds.')
   state.preset={work,rest,rounds,first:cycleFirst}
   if(cycleFirst==='enjoy'){
     delete record(today).receipt
     state.cycle={work,rest,rounds,first:'enjoy',id:$('bookTask').value,index:1,date:today,step:'enjoy'}
     state.breakEnd=Date.now()+60000*rest
     commit();go('focus');break
   }
   state.cycle={work,rest,rounds,first:'read',id:$('bookTask').value,index:1,date:today};readRound();break
 }
 case 'resumeCycle':run(find(state.cycle.id),state.cycle.limit);break
 case 'rest':
   if(state.cycle.first==='enjoy'&&state.cycle.step!=='enjoy')state.cycle.index++
   state.cycle.step='enjoy';state.breakEnd=Date.now()+60000*state.cycle.rest;commit();go('focus');break
 case 'extendRead':{
   const extra=Number(id)||5,c=state.cycle,target=c&&find(c.id)
   if(!c||!target||state.session)return
   c.step='read';c.limit=value(target)+extra*60;run(target,c.limit);break
 }
 case 'extendEnjoy':{
   const extra=Number(id)||5,c=state.cycle
   if(!c)return
   c.step='enjoy';state.breakEnd=Math.max(Date.now(),state.breakEnd||0)+extra*60000;commit('Added '+extra+' min');break
 }
 case 'nextRead':delete state.breakEnd;if(state.cycle.first!=='enjoy')state.cycle.index++;readRound();break
 case 'endCycle':if(state.session)settle(true);delete state.cycle;delete state.breakEnd;delete record(today).receipt;commit('Mode ended · reading saved');go('today');break
 case 'overlay':phone?.request('overlay');break
 default:learningAction(a,id,b)
 }
}
window.showFocus=()=>go('focus')

function rewardBalance(){
 return Object.keys(state.history).reduce((sum,d)=>sum+points(d),0)-(state.claims||[]).reduce((n,r)=>n+r.price,0)
}
function rewardGoal(){
 const r=state.reward,credit=rewardBalance(),last=state.claims?.at(-1)
 return '<div class="rewardGoal">'+(r?'<div class="row"><b>'+esc(r.name)+'</b>'+btn('rewardEdit','Edit','textBtn')+'</div><div class="track"><i style="width:'+Math.max(0,Math.min(100,credit/r.price*100))+'%"></i></div><small>'+credit+' / '+r.price+' XP available</small>'+
 (credit>=r.price?btn('claim','Redeem my reward','primary'):''):lineButton('rewardEdit','star','Choose a reward',credit+' XP available to spend'))+
 (last?'<p>Last redeemed · '+esc(last.name)+' · '+pretty(last.date)+'</p>':'')+'</div>'
}
function rewardAction(a,b){
 if(a==='rewardEdit'){
  show('Personal reward',field('Something to look forward to','prize',state.reward?.name||'','text','maxlength="65" placeholder="A new book"')+
   field('Cost in XP','price',state.reward?.price||100,'number')+'<p>All recorded days count toward this balance. Redeeming spends points and records the reward here. Arrange the treat yourself.</p>'+btn('saveReward','Save reward','primary'))
 }else if(a==='saveReward'){
  const name=$('prize').value.trim(),price=Number($('price').value)
  if(!name||!Number.isInteger(price)||price<1||price>100000)return tell('Enter a name and a cost between 1 and 100,000 XP.')
  state.reward={name,price};persist();awards()
 }else if(state.reward&&rewardBalance()>=state.reward.price){
  if(!b.dataset.confirm){b.dataset.confirm=1;b.textContent='Confirm spending '+state.reward.price+' XP';return}
  state.claims??=[];state.claims.push({...state.reward,date:today});delete state.reward
  persist();awards();tell('Reward redeemed · enjoy it!')
 }
}
