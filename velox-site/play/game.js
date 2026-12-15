'use strict';
const prefs={
 get(k,d){try{return JSON.parse(localStorage.getItem('vx.web.'+k))??d}catch{return d}},
 set(k,v){try{localStorage.setItem('vx.web.'+k,JSON.stringify(v))}catch{}}
}
let gear=prefs.get('gear',8),best=prefs.get('best',0),audioOn=prefs.get('sound',true),unlocked=best>0
let mode='menu',state='menu',round=1,points=[0,0],pace='N',variant='N',opponent='',paused=false,mask=-1
let player,foe,track,elapsed=0,startAt=0,distNow=0,breakUntil=0,noticeUntil=0,finishAt=0,closeFn,access=null
let nextMode='',lastRender=0
function modelReady(){
 $('loading').hidden=true
 for(const k of ['soloBtn','botBtn','netBtn'])$(k).disabled=false
}
for(const k of ['soloBtn','botBtn','netBtn'])$(k).disabled=true
$('loading').hidden=false
function modelError(){
 if(sprites[17])return
 $('loading').textContent='Toque para recarregar o personagem'
 $('loading').onclick=()=>location.reload()
}
model.onerror=modelError
setTimeout(modelError,15000)
const label=(id,s)=>{s=String(s);if($(id).textContent!==s)$(id).textContent=s}
const show=(id,yes=true)=>$(id).hidden=!yes
const setGear=bits=>{if(mask!==bits){mask=bits;model.postMessage(bits)}}
const fmt=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60,Math.floor(ms/10)%100].map(n=>String(n).padStart(2,'0')).join(':').replace(/:(\d\d)$/,'.$1')
const distanceAt=t=>pace==='B'?t*.0275:Math.min(t,180000)*.01375*(1+Math.min(t,180000)/360000)+Math.max(0,t-180000)*.0275
const speedAt=t=>pace==='B'?27.5:13.75*(1+Math.min(t/180000,1))
const meters=n=>Math.floor(n).toLocaleString('pt-BR')+' m'
const fresh=()=>({x:0,target:0,y:0,v:0,inv:0,roll:0,dead:false,running:false,hits:0,coins:0,stopTime:0,why:'',lastAI:-500})
const sounds={},refs=['coin','run_jump','run_roll','swishCShort','death','stumble','trainPass']
let ac
function initAudio(){
 try{
  if(!audioOn)return
  if(!ac){
   ac=new(window.AudioContext||window.webkitAudioContext)()
   refs.forEach(k=>fetch('/play/'+k+'.mp3').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).then(d=>sounds[k]=d).catch(()=>{}))
  }
  if(ac.state==='suspended')ac.resume().catch(()=>{})
 }catch{}
}
document.addEventListener('pointerdown',initAudio,{passive:true})
function fx(key){
 if(!audioOn||!ac||!sounds[key])return
 const s=ac.createBufferSource(),g=ac.createGain()
 g.gain.value=key==='trainPass'?.17:.43;s.buffer=sounds[key];s.connect(g);g.connect(ac.destination);s.start()
}
function soundIcon(){
 $('audio').firstChild.firstChild.setAttribute('href',audioOn?'#sound':'#mute')
 $('audio').setAttribute('aria-pressed',String(audioOn))
}
$('audio').onclick=()=>{audioOn=!audioOn;prefs.set('sound',audioOn);soundIcon();if(audioOn)initAudio()}
soundIcon()
function hideCard(){show('shade',false);closeFn=null}
function card(k,title,close=lobby){
 label('heading',title);label('kicker',k);$('content').replaceChildren()
 closeFn=close;show('close',!!close);show('shade')
}
function add(tag,txt,css='',parent=$('content')){
 const el=document.createElement(tag);el.textContent=txt;el.className=css;parent.append(el);return el
}
function note(txt){return add('p',txt)}
function button(txt,fn,css='action play',parent){
 const el=add('button',txt,css,parent);el.onclick=fn;return el
}
function choice(title,items,selected,change){
 const row=add('div','');add('span',title,'label',row)
 const wrap=add('div','','tabs',row)
 items.forEach(([v,s])=>{
  const b=button(s,()=>{change(v);[...wrap.children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)))},'',wrap)
  b.setAttribute('aria-pressed',String(v===selected))
 })
}
$('close').onclick=()=>closeFn?.()
$('helpBtn').onclick=()=>help()
function help(){
 card('Barcelona • Rota Web','Como jogar',hideCard)
 const g=add('div','','guide')
 for(const [keys,text] of [['← →','Mude de trilho'],['↑','Pule as barreiras baixas'],['↓','Role sob as placas altas']]){
  add('b',keys,'',g);add('span',text,'',g)
 }
 note('Deslize o dedo pela pista ou use as setas e WASD. Desvie dos trens mudando de trilho.')
 note('Solo • Pegue moedas e bata seu recorde. Termine uma corrida para liberar o X1.')
 note('X1 • Evite moedas. Uma moeda ou duas batidas encerram sua corrida. Quem durar mais vence o ponto. O primeiro a fazer três pontos vence a série.')
 button('Jogar Solo',solo)
}
$('closet').onclick=()=>{
 card('Personalização • Treino','Acessórios',hideCard)
 note('Escolha o visual para o treino X1. A capa e as asas ocupam o mesmo espaço.')
 const items=['Capa do Brasil','Coroa solar','Fone V','Asas rubi']
 const buttons=items.map((s,i)=>button(s,()=>{
  gear^=2<<i
  if(i===0)gear&=~16
  if(i===3)gear&=~2
  prefs.set('gear',gear);setGear(gear);sync()
 },'flat'))
 function sync(){buttons.forEach((el,i)=>{const yes=!!(gear&(2<<i));el.textContent=(yes?'✓  ':'')+items[i];el.setAttribute('aria-pressed',String(yes))})}
 sync();button('Concluir',hideCard)
}
function lobby(){
 net.stop();paused=false;hideCard();show('menu');show('hud',false);setGear(gear)
 label('best',meters(best));$('glow').style.opacity=0
 mode=state='menu';player=fresh();foe=fresh();elapsed=0;round=1;points=[0,0]
}
function setup(kind){
 nextMode=kind
 if(!unlocked){
  card('Primeira corrida','Libere o X1',hideCard)
  note('Termine uma corrida Solo para aprender os controles e liberar o X1 Bot e o X1 Online.')
  note('Deslize para os lados para desviar dos trens, para cima para pular e para baixo para rolar.')
  button('Começar Solo',solo);return
 }
 card('Barcelona • Melhor de 5',kind==='bot'?'X1 Bot':'X1 Online',lobby)
 if(kind==='online')note(access?'Discord conectado • '+access.profile.name:'Entre com o Discord e participe do servidor oficial. A fila é exclusiva da versão Web.')
 choice('Partida',[['N','Normal'],['T','Treino']],variant,v=>variant=v)
 choice('Velocidade',[['N','Normal'],['B','Blitz']],pace,v=>pace=v)
 note('Evite moedas e a segunda batida. No Blitz, a corrida começa na velocidade máxima. No Treino, você usa os acessórios.')
 if(kind==='bot')button('Iniciar X1',botStart)
 else net.options()
}
$('soloBtn').onclick=()=>{nextMode='';solo()}
$('botBtn').onclick=()=>setup('bot')
$('netBtn').onclick=()=>setup('online')
function notice(text,ms=1300){label('notice',text);noticeUntil=performance.now()+ms}
function makeCourse(seed,solo){
 let id=0,rng=seed|0,cursor=pace==='B'?64:40,row=0
 const list=[],rand=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return (rng>>>0)/4294967296}
 function place(kind,lane,z,len=.55){
  list.push({kind,lane,z,len,id:id++,hit:0,origin:z,gone:false})
 }
 function coins(lane,z,n){for(let i=0;i<n;i++)place('coin',lane,z+i*1.68,.26)}
 if(solo)coins(0,12,6)
 function extend(d){
  while(cursor<d+165){
   const z=cursor,lanes=[-1,0,1],a=lanes.splice(Math.floor(rand()*3),1)[0],b=lanes.splice(Math.floor(rand()*2),1)[0],c=lanes[0]
   const q=rand(),fast=pace==='B'
   let gap=fast?37:Math.min(38,25+z*.014)
   if(solo&&row<3){
    if(row<2){for(const l of [-1,0,1])place(row?'high':'low',l,z)}
    else {place('train',0,z,12);coins(-1,z,5)}
    gap=33
   }else if(q<.26){
    place(rand()<.55?'train':'fast',a,z,12)
    if(rand()<.75)place('train',b,z+1,10)
    if(solo)coins(c,z,6)
    gap+=5
   }else if(q<.49){
    const type=rand()<.5?'high':'low'
    for(const l of [-1,0,1])place(type,l,z)
    if(solo)coins(a,z+6,5)
   }else if(q<.78){
    place('train',a,z,11);place(rand()<.5?'low':'high',b,z+.2)
    coins(c,z,solo?5:3)
   }else{
    coins(a,z,5);if(!solo&&rand()>.45)coins(b,z,4)
    else place('low',b,z+1)
    if(!solo&&row>3)place('high',c,z+2)
   }
   if(!solo&&row===0&&list.every(o=>o.lane!==0))place('low',0,z)
   row++;cursor+=gap+rand()*5
  }
 }
 extend(0)
 let hash=2166136261
 for(const c of JSON.stringify(list))hash=Math.imul(hash^c.charCodeAt(0),16777619)
 function update(d){
  extend(d)
  for(const o of list){
   if(o.kind==='fast'){
    const dz=o.origin-d
    o.z=o.origin-clamp(58-dz,0,60)*.19
    if(dz<16&&!o.played){fx('trainPass');o.played=true}
   }
  }
  list.sort((a,b)=>a.z-b.z)
  while(list.length&&list[0].z+list[0].len<d-9)list.shift()
 }
 update(0)
 return {list,hash:(hash>>>0).toString(16),update}
}
let plan=null,mem,ints
loadPlanner()
async function loadPlanner(){
 try{
  const result=await WebAssembly.instantiate(await(await fetch('/play/elite.wasm')).arrayBuffer())
  const lib=result.instance.exports
  lib.memory.grow(2);mem=new Float32Array(lib.memory.buffer);ints=new Int32Array(lib.memory.buffer)
  plan=lib.VXPlan
 }catch{}
}
function ai(p,t,items,d){
 const speed=speedAt(t),k=262144,a=k+16,b=a+128*9,h=b+192*3
 if(t-p.lastAI<(pace==='B'?19:28))return
 p.lastAI=t
 if(!plan){
  const o=items.find(o=>o.z>d&&o.z-d<.43*speed&&o.lane===p.target)
  if(o)move(p,o.kind==='low'?0:o.kind==='high'?1:o.lane===1?2:3)
  return
 }
 mem.set([speed*8,p.x*20,p.y*8,p.v*8,245,18,p.target*20],k)
 ints.set([0,p.target+1,+(p.y>0),+(p.roll>0),+(p.target!==p.x)],k+7)
 let n=0,nc=0
 for(let o of items){
  if(o.z>d+72)break
  if(o.z+o.len<d-.5||o.hit&2)continue
  if(o.kind==='coin'){if(nc<192)mem.set([o.lane*20,7,(o.z-d)*8],b+nc++*3);continue}
  if(n===128)break
  const idx=a+n++*9
  mem.set([o.lane*20,8,o.kind==='high'?9.92:0,o.kind==='low'?10.56:28,(o.z-d)*8,(o.z+o.len-d)*8,o.kind==='fast'?speed*1.52:0],idx)
  ints.set([{train:2,fast:3,low:7,high:8}[o.kind],o.id],idx+7)
 }
 if(t<20)mem.fill(0,h,h+5)
 move(p,plan(4*k,4*a,n,4*b,nc,4*h,t/1000,p.hits))
}
function move(p,action){
 if(p.dead||!p.running||action==null||action===4)return
 let sound=''
 if(action===0&&p.y<=.02&&p.roll<.09){p.v=11.74;p.roll=0;sound='run_jump'}
 if(action===1&&p.roll<=0){p.v=-22;p.roll=.62;sound='run_roll'}
 if(action===2||action===3){
  const target=clamp(p.target+(action===2?-1:1),-1,1)
  if(target!==p.target){p.target=target;sound='swishCShort'}
 }
 if(p===player&&sound)fx(sound)
}
function animate(p,dt){
 p.x+=clamp(p.target-p.x,-dt*6.5,dt*6.5)
 p.y=Math.max(0,p.y+p.v*dt-15.3125*dt*dt)
 p.v=p.y<=0?0:p.v-30.625*dt
 p.roll=Math.max(0,p.roll-dt);p.inv=Math.max(0,p.inv-dt)
}
function collisions(p,t,d,flag){
 if(p.dead)return
 for(const o of track.list){
  const dz=o.z-d
  if(dz>1)break
  const coin=o.kind==='coin',margin=coin?.52:.35
  if(o.hit&flag||dz>margin||dz< -o.len-margin||Math.abs(o.lane-p.x)>(coin?.34:.56))continue
  if(coin&&p.y>1.45||o.kind==='low'&&p.y>1.31||o.kind==='high'&&p.roll>0&&p.y<.18)continue
  o.hit|=flag
  if(coin&&mode==='solo'){o.gone=true;p.coins++;fx('coin');continue}
  if(!coin&&p.inv>0)continue
  if(!coin)p.hits++
  if(p===player){$('glow').style.opacity=.88;setTimeout(()=>$('glow').style.opacity=0,200)}
  if(coin||p.hits>=2||mode==='solo'){
   p.dead=true;p.stopTime=t;p.why=coin?'coin':mode==='solo'?'death':'collision';p.running=false;p.roll=0
   if(p===player){fx('death');finishAt=performance.now();if(mode==='online')net.sample(true)}
   break
  }
  p.inv=1.25
  if(p===player){notice('1ª batida • Mais uma e você cai');fx('stumble')}
 }
}
function prepare(seed){
 hideCard();show('hud');show('menu',false);show('score',mode!=='solo')
 setGear(mode!=='solo'&&variant==='T'?gear:0)
 player=fresh();foe=fresh();track=makeCourse(seed,mode==='solo')
 state='count';elapsed=distNow=finishAt=noticeUntil=0;paused=false
 for(let key of ['count','tip','notice'])label(key,'')
 label('you','Você');label('they',opponent);label('points',points.join(' × '))
 $('stop').firstChild.firstChild.setAttribute('href',mode==='online'?'#x':'#pause')
 startAt=performance.now()+2100
}
function solo(){initAudio();mode='solo';pace='N';round=1;prepare(randomSeed())}
function randomSeed(){return Math.floor(Math.random()*2147483645)+1}
function botStart(){mode='bot';round=1;points=[0,0];opponent='Bot Elite';prepare(randomSeed())}
function soloDone(){
 const record=distNow>best+1,was=unlocked
 best=Math.max(best,Math.floor(distNow));prefs.set('best',best);unlocked=true
 state='result';show('hud',false)
 card('Barcelona • Solo',record?'Novo recorde!':'Fim da corrida')
 add('div',meters(distNow),'value');note(fmt(elapsed)+'  •  '+player.coins+' moedas  •  Recorde de '+meters(best))
 if(!was)note('X1 Bot e X1 Online liberados!')
 if(nextMode||!was)button(nextMode==='online'?'X1 Online':'X1 Bot',()=>{const m=nextMode||'bot';lobby();setup(m)})
 button('Correr de novo',solo,nextMode||!was?'action':'action play')
 button('Voltar ao início',lobby,'flat')
}
function botPoint(now){
 const delta=(player.dead?player.stopTime:elapsed)-(foe.dead?foe.stopTime:elapsed)
 if(Math.abs(delta)>100)points[delta>0?0:1]++
 showBreak(delta>100?1:delta< -100?0:-1,now+2400)
}
function showBreak(win,until){
 state='break';breakUntil=until
 label('points',points.join(' × '));label('notice',win===1?'Seu ponto!':win===0?'Ponto de '+opponent:'Empate')
 label('tip','Você  '+fmt(player.stopTime||elapsed)+'   •   '+opponent+'  '+fmt(foe.stopTime||elapsed))
 noticeUntil=until;label('count','')
}
function botResult(){
 state='result';show('hud',false);card('X1 Bot • Melhor de 5',points[0]===3?'Você venceu!':'Bot venceu')
 add('div',points.join(' × '),'value');button('Jogar de novo',botStart);button('Voltar ao início',lobby,'flat')
}
function pause(){
 if(!['run','count','break'].includes(state)||paused)return
 if(mode==='online'){
  card('X1 Online','Sair da partida?',hideCard)
  note('A partida continua enquanto você decide. Sair dá a vitória ao adversário.')
  button('Continuar',hideCard);button('Abandonar',lobby,'flat')
  return
 }
 paused=true;const at=performance.now()
 function resume(){const t=performance.now();startAt+=t-at;breakUntil+=t-at;paused=false;hideCard()}
 card('Barcelona','Pausa',resume)
 button('Continuar',resume);button('Voltar ao início',lobby,'flat')
}
$('stop').onclick=pause
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode!=='online'&&state!=='break')pause()})
const keys={ArrowUp:0,KeyW:0,Space:0,ArrowDown:1,KeyS:1,ArrowLeft:2,KeyA:2,ArrowRight:3,KeyD:3}
function input(a){if(!paused&&state==='run'&&$('shade').hidden)move(player,a)}
addEventListener('keydown',e=>{
 if(e.repeat)return
 if(e.code==='Escape'){if(!$('shade').hidden)closeFn?.();else pause();return}
 if(e.code in keys&&$('shade').hidden&&state==='run'){e.preventDefault();input(keys[e.code])}
})
const touches=new Map()
canvas.onpointerdown=e=>{touches.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=canvas.onpointerup=e=>{
 const origin=touches.get(e.pointerId)
 if(!origin)return
 const dx=e.clientX-origin[0],dy=e.clientY-origin[1]
 if(Math.max(Math.abs(dx),Math.abs(dy))>=Math.max(13,Math.min(24,canvas.clientWidth*.047))){
  input(Math.abs(dx)>Math.abs(dy)?dx<0?2:3:dy<0?0:1)
  touches.delete(e.pointerId)
 }
 if(e.type==='pointerup')touches.delete(e.pointerId)
}
canvas.onpointercancel=e=>touches.delete(e.pointerId)
function tutorial(d){
 if(d<23)return 'Deslize para os lados  ←  →'
 if(d<41)return '↑  Deslize para cima e pule'
 if(d<74)return '↓  Deslize para baixo e role'
 if(d<107)return '←  Desvie do trem  →'
 return ''
}
const preview=[{kind:'train',z:10,len:12,lane:-1},{kind:'high',z:24,len:.6,lane:1},...Array.from({length:6},(_,i)=>({kind:'coin',lane:1,len:.1,z:9+i*1.6,id:i}))].sort((a,b)=>a.z-b.z)
function advance(now){
 if(state==='count'){
  label('count',startAt===Infinity?'…':Math.max(1,Math.ceil((startAt-now)/1000)))
  label('tip',mode==='solo'?'Pegue as moedas • Desvie dos trens':'Rodada '+round+' • Evite as moedas!')
  if(now>=startAt&&(mode!=='online'||net.canRun())){
   state='run';player.running=!player.dead;foe.running=!foe.dead;label('count','');label('tip','')
  }
 }
 if(state==='break'){
  if(mode==='bot'&&now>=breakUntil){
   if(points.includes(3))botResult()
   else{round++;prepare(randomSeed())}
  }
  return
 }
 if(state!=='run')return
 const target=Math.min(Math.max(elapsed,now-startAt),elapsed+1200)
 while(elapsed<target){
  if(player.dead&&mode==='solo')break
  const dt=Math.min(10,target-elapsed)
  elapsed+=dt;distNow=distanceAt(elapsed);track.update(distNow)
  if(mode==='bot'&&!foe.dead)ai(foe,elapsed,track.list,distNow)
  if(!player.dead){animate(player,dt*.001);collisions(player,elapsed,distNow,1)}
  if(mode==='bot'&&!foe.dead){animate(foe,dt*.001);collisions(foe,elapsed,distNow,2)}
  if(mode==='online'&&player.dead)animate(foe,dt*.001)
 }
 if(mode==='online')net.sample(false)
 if(mode==='solo'){
  if(player.dead){if(now-finishAt>580)soloDone()}
  else label('tip',tutorial(distNow))
 }else{
  if(player.dead)label('tip',(player.why==='coin'?'Moeda!':'Fim da corrida')+' • Assistindo '+opponent)
  else if(foe.dead)label('tip',opponent+' caiu em '+fmt(foe.stopTime))
  if(mode==='bot'&&((player.dead&&foe.dead)||player.dead&&elapsed-player.stopTime>1650||foe.dead&&elapsed-foe.stopTime>1550))botPoint(now)
 }
}
function loop(now){
 requestAnimationFrame(loop)
 if(paused||document.hidden||state==='result')return
 if(mode==='menu'){
  if(now-lastRender<56)return
  lastRender=now;drawWorld(now,true,player,4,preview);return
 }
 if(now-lastRender<10)return
 lastRender=now
 if(mode==='online'&&net.frozen())return
 if(now>=noticeUntil)label('notice','')
 advance(now)
 label('clock',fmt(player.stopTime||elapsed))
 label('meters',meters(distNow)+(mode==='solo'?'':(pace==='B'?' • BLITZ':' • R'+round)))
 label('stat',mode==='solo'?'● '+player.coins:Math.max(0,2-player.hits)+' ♥')
 const watch=mode!=='solo'&&player.dead&&now-finishAt>410&&!foe.dead
 drawWorld(now,false,watch?foe:player,distNow,track.list)
}
