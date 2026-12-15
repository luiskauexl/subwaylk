'use strict';
const $=id=>document.getElementById(id),canvas=$('world'),ctx=canvas.getContext('2d',{alpha:false})
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b)),PI=Math.PI
let W,H=800,mid,base,skyline,focal,pan,road,cam,menuView,curve,dist,wallTime
const sprites=[],model=new Worker('/play/model.js')
model.onmessage=({data:{pose,W,H,buf}})=>{
 const c=document.createElement('canvas');c.width=W;c.height=H
 c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf),W,H),0,0)
 sprites[pose]=c
 if(pose===17)modelReady()
}
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1,1450/h)
 if(!w||!h)return
 H=clamp(400*h/w,490,890);W=H*w/h;mid=W/2
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
 ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
}
new ResizeObserver(resize).observe(canvas);resize()
function poly(fill,...pts){
 ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(pts[0],pts[1])
 for(let i=2;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1])
 ctx.closePath();ctx.fill()
}
function box(fill,x,y,w,h){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
function oval(fill,x,y,w,h){ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(x,y,Math.abs(w),Math.abs(h),0,0,2*PI);ctx.fill()}
function roundBox(fill,x,y,w,h,r){
 ctx.fillStyle=fill;ctx.beginPath()
 if(ctx.roundRect)ctx.roundRect(x,y,w,h,r)
 else ctx.rect(x,y,w,h)
 ctx.fill()
}
function line(fill,w,...pts){
 ctx.lineWidth=w;ctx.strokeStyle=fill;ctx.beginPath();ctx.moveTo(pts[0],pts[1])
 for(let i=2;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1])
 ctx.stroke()
}
function grad(y,h,...colors){
 const g=ctx.createLinearGradient(0,y,0,y+h)
 colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));return g
}
function at(z){
 const k=focal/(cam+Math.max(-cam+.2,z)),bend=curve*z*z*.00083
 return {x:mid+(bend-pan)*k,y:skyline+road*k,k}
}
function ground(a,b,x,r,c,y=0){
 poly(c,a.x+a.k*x,a.y-a.k*y,a.x+a.k*r,a.y-a.k*y,b.x+b.k*r,b.y-b.k*y,b.x+b.k*x,b.y-b.k*y)
}
function side(a,b,x,y,h,c){
 const u=a.x+a.k*x,v=b.x+b.k*x
 poly(c,u,a.y-y*a.k,v,b.y-y*b.k,v,b.y-(y+h)*b.k,u,a.y-(y+h)*a.k)
}
function sky(){
 box(grad(0,skyline,'#198cf7','#48c9ff','#ffe7b6'),0,0,W,skyline+4)
 const sun=mid+W*.32
 const light=ctx.createRadialGradient(sun,skyline*.54,5,sun,skyline*.54,120)
 light.addColorStop(0,'#fffadebf');light.addColorStop(1,'#fff4b000')
 box(light,0,0,W,skyline)
 for(let i=0;i<6;i++){
  let x=((W*1.9+i*153+wallTime*.003)%(W+204))-100,y=skyline*(.25+(i*17%7)/14)
  for(let j=0;j<5;j++)oval('#fffdf1bf',x+j*16,y-j%3*5,22-j,6+j%3*5)
 }
 const c=mid+curve*28
 for(let s of [-1,1]){
  poly('#83b7d5',c-170*s,skyline,c-130*s,skyline-58,c-74*s,skyline-30,c-25*s,skyline-47,c+60*s,skyline-9,c+110*s,skyline)
 }
 for(let i=-10;i<=10;i++){
  let x=c+i*21,h=20+17*Math.sin(i*8)
  box(i%2?'#9dc1d0':'#aac3ca',x,skyline-h,22,h+2)
  box('#ffca95',x,skyline-h,22,3)
 }
 for(let i=-2;i<=2;i++){
  let x=c-32+i*9,y=skyline-64+Math.abs(i)*9
  poly('#d69c78',x-6,skyline,x-2,y,x+2,y,x+6,skyline)
  poly('#ffdaa2',x,y,x+2,y,x+6,skyline,x,skyline);oval('#feb952',x,y,2.8,4)
  for(let k=0;k<3;k++)box('#8d7d82',x-1,y+10+7*k,2,5)
 }
}
const paint=['#ea8154','#e2b261','#ef9960','#cf6064','#ebb366','#5fb0ba','#faa267','#da7070']
function buildings(z,i,s){
 const a=at(z),b=at(z+8.05),color=paint[(i+17+(s+1)*2)%8],h=10+(i*35+s*5+49)%8
 const x=s*(6.3+(i%3)*.4),edge=a.x+x*a.k,far=b.x+x*b.k
 if((far<0&&s<0)||(far>W&&s>0))return
 side(a,b,x,0,h,color)
 const t=a.y-h*a.k
 box(s===1?'#ffda92':'#c9624f',edge,t,s*7*a.k,a.y-t)
 box('#fbce91',edge,t,s*7*a.k,.33*a.k)
 side(a,b,x,.2,2.4,'#975057')
 for(let n=3;n<h-1;n+=3.2){
  side(a,b,x,n-.35,.2,'#ffdaa1')
  for(let j=0;j<3;j++){
   const r=at(z+.42+j*2.56),q=at(z+1.96+j*2.56)
   side(r,q,x,n,2.12,'#ffdaa8');side(r,q,x,n+.11,1.82,'#3a516f')
   side(r,q,x,n+.3,1.2,'#327e9d');side(r,q,x,n+1.12,.09,'#a2dad9')
   if(z<32){
    side(r,q,x-.26*s,n,.82,'#44375eaa')
    side(r,q,x-.27*s,n+.8,.094,'#382b50');side(r,q,x-.38*s,n-.2,.24,'#f5b57b')
    if((j+i)%3===0){side(r,q,x-.4*s,n+.18,.36,'#44804a');side(r,q,x-.4*s,n+.05,.23,'#bc5138')}
   }
  }
 }
 side(a,b,x,h-.3,.5,'#fff3bf');side(a,b,x,h+.2,.2,'#cb5a46')
 if(s>0)side(a,b,x,0,h,'#67226424')
}
function palm(x,y,k,s){
 ctx.save();ctx.translate(x,y);ctx.scale(k*s,k)
 poly('#9a4934',-.15,0,.18,0,.06,-3.2,.44,-6.25,.18,-6.25,-.29,-3.2)
 for(let i=0;i<13;i++)box('#da8960',-.125+i*i*.002,-i*.47,.18,.16)
 ctx.translate(.3,-6.16)
 for(let i=0;i<9;i++){
  ctx.save();ctx.rotate((i-4)*.62)
  const l=1.9+i%3*.44
  poly(i%2?'#18815c':'#167359',0,0,l*.35,-.49,l*.79,-.32,l,.41,l*.64,.02,l*.6,.21,l*.45,0,l*.36,.21)
  poly(i%2?'#70bb44':'#a4d639',0,0,l*.36,-.56,l*.79,-.32,l,.41,l*.73,-.13,l*.36,-.24)
  ctx.restore()
 }
 oval('#80502e',0,0,.24,.24);ctx.restore()
}
function district(){
 for(let i=Math.floor((dist+96)/8);i>=Math.floor(dist/8);i--){
  const z=i*8-dist
  for(let s of [-1,1])buildings(Math.max(-cam+.5,z),i,s)
 }
 for(let i=Math.floor((dist+92)/8);i>=Math.floor(dist/8);i--){
  const z=i*8-dist
  if(z< -cam+1)continue
  const a=at(z),b=at(z+8.1)
  for(let s of [-1,1]){
   ground(a,b,4.12*s,10*s,'#cb9479',.49)
   side(a,b,s*4.12,0,1.85,'#c46960')
   side(a,b,s*4.12,.16,1.4,(i%2)?'#eb9965':'#e88960')
   side(a,b,s*4.12,1.78,.2,'#ffd59c')
   const u=a.x+s*4.12*a.k
   box('#ffbe87',u-.13*a.k,a.y-2.15*a.k,.26*a.k,2.1*a.k)
   if((i+s+12)%3===0)palm(a.x+4.84*s*a.k,a.y-1.1*a.k,a.k,s)
  }
  if(i%3===2&&z> -1){
   for(let s of [-1,1]){
    const x=a.x+4.06*s*a.k
    box('#393e59',x-.08*a.k,a.y-6.4*a.k,.16*a.k,5.4*a.k)
    line('#424762',.12*a.k,x,a.y-4.8*a.k,x-s*a.k,a.y-6.1*a.k)
    box('#e8ae54',x-.1*a.k,a.y-3.5*a.k,.2*a.k,.42*a.k)
   }
   box('#454766',a.x-4.4*a.k,a.y-6.25*a.k,8.8*a.k,.22*a.k)
   const prev=at(z+24)
   for(let s of [-1,1])line('#393b5f',Math.max(.7,.035*a.k),a.x+2.6*s*a.k,a.y-6.08*a.k,prev.x+2.6*s*prev.k,prev.y-6.08*prev.k)
  }
 }
}
function tracks(){
 box(grad(skyline,H-skyline,'#deb0a5','#ae7060','#8b544e'),0,skyline,W,H-skyline)
 const n=Math.floor(dist/1.32)
 let b=at(112)
 for(let i=n+78;i>=n-5;i--){
  const z=i*1.32-dist
  if(z< -cam+1)break
  const a=at(z),r=at(z+.255)
  if(i%2)ground(a,b,-4.25,4.25,'#ffce9a1c')
  if(z<48){
   ground(a,r,-4.25,4.25,'#592f3b50')
   for(let j=-3;j<4;j++){
    let x=j*1.25+(i%2?.65:0)
    ground(a,b,x,x+.033,'#7b3d453f')
   }
   for(let x of [-2.55,0,2.55]){
    ground(a,r,x-.94,x+.94,'#6f3931',.055)
    ground(a,r,x-.92,x+.92,'#bb804e',.11)
    ground(a,b,x-.75,x-.5,'#572e3766');ground(a,b,x+.46,x+.71,'#572e3766')
   }
  }
  for(let x of [-3.13,-1.97,-.58,.58,1.97,3.13]){
   ground(a,b,x-.085,x+.085,'#465262',.16)
   ground(a,b,x-.065,x+.05,'#c4dbe2',.21)
   if(z<28)ground(a,b,x+.035,x+.066,'#fff1bb',.21)
  }
  if(i%19===0)ground(a,b,-4.6,4.6,'#52305631',.24)
  b=a
  if(a.y>H+90)break
 }
}
function token(x,y,k,id){
 ctx.save();ctx.translate(x,y);ctx.scale(k*(.34+.66*Math.abs(Math.cos(wallTime*.004+id*.45))),k)
 oval('#de7103',0,.035,.39,.397);oval('#ffde24',0,0,.375,.375)
 oval('#f08206',0,0,.312,.312);oval('#ffba0b',0,.025,.289,.282)
 const star=[]
 for(let i=0;i<10;i++){let f=i*PI/5,r=i%2?.119:.245;star.push(Math.sin(f)*r,-Math.cos(f)*r)}
 poly('#fff583',...star);oval('#fff8c9',-.19,-.25,.06,.038);ctx.restore()
}
function train(o,z,a,x){
 const k=a.k,b=at(z+o.len),r=o.lane*2.55,main=o.kind==='fast'?'#b72746':'#e94c23'
 ground(a,b,r-1.26,r+1.26,'#45263877',.26)
 const s=r<pan?1:-1,t=r+s*1.095
 side(a,b,t,.32,3.22,'#c1c5ca')
 side(a,b,t,2.98,.58,main);side(a,b,t,.55,.32,'#273955')
 for(let j=.48;j<o.len-1.4;j+=2.05){
  const m=at(z+j),l=at(z+j+1.65)
  side(m,l,t,1.25,1.58,'#263554');side(m,l,t,1.38,1.29,'#337bb1');side(m,l,t,1.39,.56,'#519be0')
  if(j>o.len/2&&j<o.len/2+2.1)side(m,l,t,.93,1.87,'#55607e')
 }
 ground(a,b,r-1.07,r+1.07,'#555265',3.45)
 ctx.save();ctx.translate(x,a.y);ctx.scale(k,k)
 roundBox('#30314b',-1,-.87,2,.7,.15)
 roundBox('#6d3649',-1.13,-3.57,2.26,3.13,.23)
 roundBox(main,-1.1,-3.55,2.2,2.99,.22)
 roundBox('#fff2db',-1.04,-3.42,2.08,2.4,.23)
 roundBox('#182744',-.97,-3.37,1.94,1.88,.2)
 roundBox(grad(-3,1.5,'#123365','#2463bc','#69ceff'),-.88,-2.93,1.76,1.33,.11)
 poly('#c9ffff55',-.86,-1.85,-.45,-2.92,-.12,-2.92,-.6,-1.61,-.86,-1.61)
 roundBox('#ffbc53',-.43,-3.23,.86,.14,.07)
 for(let s of [-1,1]){oval('#80504c',s*.72,-1.2,.23,.18);oval('#fffecd',s*.72,-1.22,.195,.14)}
 box('#442d47',-.48,-.88,.96,.22);box('#fca039',-.98,-.58,1.96,.08)
 ctx.restore()
}
function obstacle(o,z){
 if(z< -o.len-1||z>91||o.gone||z< -cam+1)return
 const a=at(z),k=a.k,x=a.x+o.lane*2.55*k,y=a.y
 if(o.kind==='coin')return token(x,y-k*(1.05+.062*Math.sin(wallTime*.006+o.id)),k,o.id)
 if(o.kind==='train'||o.kind==='fast')return train(o,z,a,x)
 const tall=o.kind==='high',top=tall?2.96:1.32,bottom=tall?1.24:.45
 ctx.save();ctx.translate(x,y);ctx.scale(k,k)
 oval('#4b2c4488',0,-.18,1.3,.19)
 for(let s of [-1,1]){
  box('#51354a',s*.93-.077,-top,.154,top-.14)
  box('#f6bd54',s*.93-.04,-top,.079,top-.21)
  roundBox('#d84a2a',s*.93-.24,-.35,.48,.19,.05)
  oval('#eb4a19',s*.93,-top-.065,.138,.15);oval('#fff7a4',s*.93,-top-.1,.077,.078)
 }
 roundBox('#722935',-1.16,-top,2.32,top-bottom+.06,.07);box('#fff3dc',-1.11,-top+.05,2.22,top-bottom-.05)
 for(let j=-1;j<1;j+=.56)poly('#ef3a2a',j,-bottom,j+.25,-bottom,j+.48,-top+.05,j+.23,-top+.05)
 if(tall){roundBox('#104083',-.49,-2.68,.98,1.14,.19);line('#fffcdd',.14,0,-2.54,0,-1.72,-.32,-2.04);line('#fffcdd',.14,0,-1.72,.32,-2.04)}
 ctx.restore()
}
function hero(p,z=0){
 const a=at(z),k=a.k,foot=menuView?H*(H<580?.72:H<700?.615:.648):a.y-k*.21
 const x=a.x+p.x*2.55*k,h=menuView?Math.min(H*.285,W*.56):k*2.53
 oval('#32183959',x,foot,h*.34,h*.065)
 oval('#3218396b',x,foot,h*.235,h*.038)
 const rolling=p.roll>0,pose=menuView?17:p.y>.1?16:!p.running?18:Math.floor(dist*3.7)%16
 const img=sprites[pose]||sprites[0]||sprites[17]
 if(!img)return
 ctx.save();ctx.translate(x,foot-p.y*k)
 if(menuView)ctx.translate(0,Math.sin(wallTime*.003)*1.8)
 if(p.inv>0&&Math.sin(wallTime*.036)>0)ctx.globalAlpha=.55
 if(p.dead){ctx.translate(0,-h*.08);ctx.rotate(-1.22);ctx.scale(.96,.86)}
 else if(rolling){ctx.translate(0,-h*.235);ctx.rotate((.62-p.roll)*Math.PI*2/.62);ctx.scale(1.04,.48);ctx.translate(0,h*.5)}
 else ctx.rotate(clamp((p.target-p.x)*.26,-.25,.25))
 ctx.drawImage(img,-h*.585,-h*1.20,h*1.17,h*1.316);ctx.restore()
}
function drawWorld(time,menu,p,m,items){
 wallTime=time;menuView=menu;dist=m;curve=Math.sin(m*.009+1.45)*.91
 cam=8.2;focal=Math.min(W*.146,H*.077)*cam;skyline=H*(menu?.32:.298)
 base=H*(menu?.655:.8);road=(base-skyline)*cam/focal;pan=p.x*.48*2.55
 sky();tracks();district()
 const haze=grad(skyline-40,115,'#ffe1ae00','#ffedc37a','#ffedc300')
 box(haze,0,skyline-40,W,115)
 let done=false
 for(let j=items.length-1;j>=0;j--){
  const o=items[j],z=o.z-m
  if(!done&&z<-.15){hero(p);done=true}
  obstacle(o,z)
 }
 if(!done)hero(p)
}
