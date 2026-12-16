'use strict'
const points=d=>tasks(d).reduce((sum,t)=>sum+(done(t,d)?10+(t.kind==='timer'&&t.bonus&&value(t,d)>=t.bonus?5:0):0),0)
const star='<svg width="19" height="19" viewBox="0 0 24 24"><path fill="currentColor" d="M12 1l3.3 7 7.7 1-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.7-1z"/></svg>'
function scene(s,d){
 const n=s.ts.filter(t=>done(t,d)).length
 const all=s.required.length&&s.count===s.required.length
 return '<div class="vista"><div class="stars"></div>'+btn('awards',star+points(d)+' XP','xp')+
 '<b>'+(d>today?'Your plan':all?'Day complete':n?'Keep going':'A fresh start')+'</b><strong>'+n+' <small>of '+s.ts.length+' done</small></strong>'+
 '<div class="trail"><i style="width:'+100*n/(s.ts.length||1)+'%"></i></div><span>'+s.kept+' / '+s.habits+' habits · '+mins(s.seconds)+' focused</span></div>'
}
function awards(){
 const days=Array.from({length:7},(_,i)=>shift(selected,i-6))
 const total=days.reduce((n,d)=>n+points(d),0)
 show('Your rewards','<div class="medal">'+star+total+' XP</div><p>Last seven days through '+pretty(selected)+'. Each finished routine earns 10 XP. Reaching bonus adds 5 XP.</p>'+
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
 r.before??={};r.before[t.id]=value(t)
 r.values[t.id]=Math.max(value(t),n)
 commit();if(page!=='today')go('today');celebrate(t)
}
function cycleSetup(){
 const options=tasks().filter(t=>t.kind==='timer')
 if(!options.length)return show('Read & enjoy','<p>Add a timed routine for reading or study first.</p>'+btn('timer','Create timer','primary'))
 const best=options.find(t=>/read|study|technical/i.test(t.name))||options[0]
 show('Read & enjoy','<p>Read, take a guilt-free break, then start the next round when ready. Only reading counts toward the routine.</p>'+
 choose('bookTask','Log reading under',Object.fromEntries(options.map(t=>[t.id,t.name])),best.id)+
 '<div class="row">'+field('Read · min','workM',state.preset?.work||20,'number')+field('Enjoy · min','restM',state.preset?.rest||5,'number')+'</div>'+
 field('Rounds','rounds',state.preset?.rounds||3,'number')+'<p>Each phase starts with a tap. A round can extend your normal goal.</p>'+btn('beginCycle','Start reading','primary'))
}
function cyclePanel(){
 const c=state.cycle
 if(!c)return state.session?'':btn('cycle',svg('book',18)+'Read & enjoy'+svg('right',16),'cycle')
 const remaining=Math.max(0,Math.ceil(((state.breakEnd||0)-Date.now())/1000))
 const read=c.step==='read',rest=c.step==='rest'
 return '<div class="panel pad phase"><div class="row"><b>Round '+c.index+' / '+c.rounds+'</b>'+btn('endCycle','End mode','textBtn')+'</div><h2>'+(read?'Reading':rest?'Reading saved':'Enjoy your break')+'</h2>'+
 (read?(state.session?'':btn('resumeCycle','Resume reading','primary')):rest?btn('rest','Enjoy '+c.rest+' min','primary'):
 '<div class="restArt"><strong id="restClock">'+clock(remaining)+'</strong></div><p>'+(remaining?['Stretch or take a short walk.','Enjoy a song or a little screen time.','Get a drink and rest your eyes.'][(c.index-1)%3]:'Break complete. Start when you’re ready.')+'</p>'+btn('nextRead',remaining?'Skip rest & read':'Start next round','primary'))+'</div>'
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
 else c.step='rest'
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
 case 'beginCycle':{
   const [work,rest,rounds]=['workM','restM','rounds'].map(k=>Number($(k).value))
   if(![work,rest,rounds].every(n=>Number.isInteger(n)&&n>=1)||work>120||rest>60||rounds>12)return tell('Use 1–120 reading minutes, 1–60 break minutes and 1–12 rounds.')
   state.preset={work,rest,rounds};state.cycle={work,rest,rounds,id:$('bookTask').value,index:1,date:today};readRound();break
 }
 case 'resumeCycle':run(find(state.cycle.id),state.cycle.limit);break
 case 'rest':state.cycle.step='enjoy';state.breakEnd=Date.now()+60000*state.cycle.rest;commit();go('focus');break
 case 'nextRead':delete state.breakEnd;state.cycle.index++;readRound();break
 case 'endCycle':if(state.session)settle(true);delete state.cycle;delete state.breakEnd;commit('Mode ended · reading saved');go('today');break
 case 'overlay':phone?.request('overlay');break
 default:learningAction(a,id,b)
 }
}
window.showFocus=()=>go('focus')
