'use strict'
// Build each time-of-day landscape once. A fixed seed keeps the ridges stable across renders.
const paintings=new Map()
function paint(){
 const canvas=$('landscape')
 if(!canvas)return
 const hour=new Date().getHours(),night=hour>=19||hour<6
 const key=night?'night':hour<12?'sunrise':'sunset'
 const ctx=canvas.getContext('2d')
 if(!ctx)return
 if(paintings.has(key)){ctx.drawImage(paintings.get(key),0,0);return}
 const c=document.createElement('canvas')
 c.width=1000;c.height=600
 const g=c.getContext('2d')
 let seed=990
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function grad(y,end,colors){
  const brush=g.createLinearGradient(0,y,0,end)
  colors.forEach((color,i)=>brush.addColorStop(i/(colors.length-1),color))
  g.fillStyle=brush
 }
 grad(0,390,night?['#0d1428','#393868','#9883ad','#ffab86']:hour<12?['#39415a','#d08073','#ffb06f','#ffe1af']:['#472b4a','#bd5f63','#ff9060','#ffd195'])
 g.fillRect(0,0,1000,600)
 for(let i=0;i<170;i++){
  g.fillStyle='rgba(255,244,216,'+random()*.8+')'
  g.fillRect(random()*1000,random()*(night?270:110),2,2)
 }
 const glow=g.createRadialGradient(756,198,61,756,198,312)
 glow.addColorStop(0,night?'#cfceff5c':'#ffda79ac');glow.addColorStop(1,'#ff9d5500')
 g.fillStyle=glow;g.fillRect(0,0,1000,600)
 g.fillStyle=night?'#fff9ef':'#fff2c5';g.beginPath();g.arc(756,198,72,0,Math.PI*2);g.fill()
 for(let i=0;i<75;i++){
  g.fillStyle='rgba(255,231,191,'+random()*.17+')'
  g.fillRect(random()*1000,128+random()*156,random()*155,random()*3)
 }
 function pine(x,y,h){
  g.fillRect(x-h*.012,y-h,h*.024,h+3)
  for(let j=0;j<18;j++){
   const u=j/20,w=h*(.014+u*.16)*(.68+random()*.5)
   g.beginPath();g.moveTo(x,y-h+u*h-h*.1);g.lineTo(x-w,y-h+u*h+h*.14);g.lineTo(x+w,y-h+u*h+h*.15);g.fill()
  }
 }
 function ridge(heights,color,trees){
  g.fillStyle=color
  let noise=0
  for(let x=0;x<1000;x++){
   let k=x/100,i=Math.floor(k)
   noise=noise*.94+(random()-.5)*6
   const y=heights[i]+(heights[i+1]-heights[i])*(k-i)+noise+5*Math.sin(x/9)
   g.fillRect(x,y,1.3,600-y)
   if(trees&&random()<.29)pine(x,y+4,(.1+random()**3)*trees)
  }
 }
 ridge([140,220,160,239,212,258,211,274,251,206,138],night?'#676090':'#cb7466')
 ridge([260,202,249,209,262,315,255,306,274,238,218],night?'#4f4974':'#9c5359')
 ridge([235,303,213,298,320,365,318,342,315,300,239],night?'#393858':'#703d50',18)
 ridge([280,238,300,339,375,411,387,418,380,346,280],'#35263e',35)
 ridge([365,343,377,434,462,502,468,509,471,410,352],'#171823',83)
 pine(960,420,235);pine(913,445,159);pine(853,493,128)
 const pixels=g.getImageData(0,0,1000,600)
 for(let i=0;i<pixels.data.length;i+=4){
  let v=(random()-.5)*15
  for(let j=0;j<3;j++)pixels.data[i+j]+=v
 }
 g.putImageData(pixels,0,0)
 paintings.set(key,c);ctx.drawImage(c,0,0)
}
