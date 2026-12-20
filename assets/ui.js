const paths={
 help:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 116 0c0 3-3 2-3 5M12 17h.01',
 sun:'M3 18h18M6 21h12M7 15a5 5 0 0110 0M12 3v4m-8 1 2 2m14-2-2 2M2 14h2m16 0h2',
 water:'M12 2C9 7 5 11 5 15a7 7 0 0014 0c0-4-4-8-7-13zM9 15q0 2 2 3',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 study:'M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6m4-3v8',
 move:'M3 8l5-5m8 18 5-5M2 5l3-3m14 20 3-3M5 9l4-4 10 10-4 4zM7 3l-4 4m14 14 4-4',
 moon:'M20 15A9 9 0 019 4a9 9 0 1011 11zM17 3v6m-3-3h6',
 journal:'M16 3l5 5-12 12-6 1 1-6zM13 6l5 5M4 15l5 5',
 music:'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 3 0 11-7 0 3.5 3 0 017 0M21 15a3.5 3 0 11-7 0 3.5 3 0 017 0',
 leaf:'M21 3c-1 9 1 17-10 17A7 7 0 014 13C4 4 15 7 21 3zM3 22l12-12',
 star:'M12 2l3 7 7 .6-5 5 1.5 7.4-6.5-4-6.5 4L7 14.6l-5-5L9 9z',
 bell:'M4 17h16l-2-4V9a6 6 0 10-12 0v4zM10 20q2 3 4 0M12 2v1',
 settings:'M10 2h4l.6 2.3 2.3 1.4 2.4-.5 2 3.5-1.7 1.8v3l1.7 1.8-2 3.5-2.4-.5-2.3 1.4L14 22h-4l-.6-2.3-2.3-1.4-2.4.5-2-3.5 1.7-1.8v-3L2.7 8.7l2-3.5 2.4.5 2.3-1.4zM15.5 12a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0',
 today:'M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M7 2v4m10-4v4M3 9h18M8.5 15l2.5 2.5 5-5',
 focus:'M20 13a8 8 0 11-16 0 8 8 0 0116 0M10 2h4M12 13l3-4M18 6l2-2',
 insights:'M4 20V10m8 10V4m8 16v-7',
 shield:'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8.5 12l2.5 2.5 5-5',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',check:'M5 12l5 5 10-10',close:'M6 6l12 12M6 18L18 6',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',play:'M7 4l12 8-12 8z',pause:'M8 5v14M16 5v14',
 clock:'M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 7v5l3 2',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
 lock:'M6 10h12q2 0 2 2v8H4v-8q0-2 2-2M8 10V7a4 4 0 118 0v3m-4 4v2',
 list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
 filter:'M3 7h9m4 0h5M3 17h4m4 0h10M12 5h4v4h-4zM7 15h4v4H7z'
}
const colors={
  sun:['#423322','#ffbf61'],move:['#452a29','#ff967c'],water:['#153550','#72c8ff'],
  study:['#312c50','#b3a2ff'],book:['#153a37','#70dbca'],moon:['#20355e','#aac5ff'],
  music:['#402840','#ff9ccc'],journal:['#3c321f','#f9cf78'],leaf:['#173b30','#66e19d'],star:['#412d24','#ffaa69']
}
const svg=(key,w=22)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="'+(key==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(key==='insights'?3:1.85)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
const badge=k=>'<span class="badge" style="background:'+colors[k][0]+';color:'+colors[k][1]+'">'+svg(k,24)+'</span>'
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(a,label,cl='',title='')=>'<button type="button" data-act="'+esc(a)+'" class="'+cl+'" '+(title?'aria-label="'+esc(title)+'"':'')+'>'+label+'</button>'
const icon=(a,key,label,cl='ico',size=21)=>btn(a,svg(key,size),cl,label)
const logo='<svg width="32" height="32" viewBox="0 0 48 48"><rect width="48" height="48" rx="14" fill="#315dee"/><circle cx="15" cy="14" r="6" fill="#ffce67"/><path fill="white" d="M4 35L16 21L21 26L32 12L45 35H38L31 23L21 35L16 30L12 35Z"/></svg>'
const starters=[
 ['Wake up early','sun','06:00'],['Morning workout','move','06:30',20],['Study','study','09:00',60,true],
 ['Drink water','water','12:00',0,false,'ml',2500,250],['Read a book','book','20:00',0,false,'pages',10,1],
 ['Journal','journal','21:00'],['Learn a language','study','07:30',20],['Meditate','leaf','07:00',8],
 ['Practice guitar','music','18:00',20],['Plan tomorrow','journal','21:15'],['Sleep on time','moon','22:00'],
 ['Learn something new','star','16:00'],['Offline break','leaf','14:00',30,true]
].map(([name,icon,time,min,strict=false,unit,goal,step],i)=>({id:'s'+i,name,icon,time,days:'0123456',kind:min?'timer':unit?'count':'check',goal:min?min*60:goal||1,unit:unit||'',step:step||1,strict,remind:true}))
const exampleCategories=['wake','fitness','tech','nutrition','hobby','reflection','english','general','hobby','general','sleep','hobby','general']
starters.forEach((t,i)=>t.category=exampleCategories[i])
