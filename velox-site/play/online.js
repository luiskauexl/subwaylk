'use strict';
const net=(()=>{
 const root='https://veloxon-brasil.hyzecloud.app/arena/web',build=200014,course='bcn-w1'
 const invite='https://discord.gg/XACqBJzPr',auth='vx-web-session',pending='vx-web-pending'
 let ws=null,room=null,pingTimer,retryTimer,timeout,session=0,retries=0,heartbeat=0,rtt=120,offset=0
 let connected=false,waiting=false,held=false,readyFor='',agreed='',armedFor='',lastSent=-1000,ended=false
 const read=k=>{try{return JSON.parse(sessionStorage.getItem(k))}catch{return null}}
 const save=(k,v)=>{try{v?sessionStorage.setItem(k,JSON.stringify(v)):sessionStorage.removeItem(k);return true}catch{return false}}
 access=read(auth)
 async function request(path,data){
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),11000)
  try{
   const r=await fetch(root+path,{cache:'no-store',credentials:'omit',signal:stop.signal,...(data?{
    method:'POST',headers:{'Content-Type':'application/json','X-Velox-Web':course},body:JSON.stringify(data)
   }:{})})
   if(!r.ok)throw Error(String(r.status))
   return await r.json()
  }finally{clearTimeout(timer)}
 }
 async function check(){
  const d=await request('/version')
  if(d.build!==build||d.course!==course||d.protocol!==1||d.map!=='barcelona')throw Error('version')
  if(!d.discord)throw Error('disabled')
 }
 function errorPage(msg,retry){
  lobby();card('X1 Online • Web','Conexão',lobby)
  note(msg);button('Tentar novamente',retry);button('Voltar ao início',lobby,'flat')
 }
 function problem(e){
  return ({'429':'Muitas tentativas. Aguarde um minuto e tente de novo.','version':'A pista mudou. Atualize esta página para jogar.','disabled':'O login pelo Discord está indisponível.','storage':'Permita o armazenamento de sessão e abra o jogo em uma aba do navegador.'})[e.message]||'Não foi possível conectar ao servidor do Velox. Confira a internet e tente de novo.'
 }
 function joinLink(){
  const a=add('a','Entrar no servidor oficial','flat')
  a.href=invite;a.target='_blank';a.rel='noopener noreferrer'
 }
 function options(){
  if(!access){
   button('Entrar com Discord',login,'action discord');joinLink()
  }else{
   button('Procurar oponente',search)
   button('Desconectar Discord',()=>{
    const key=access.key;access=null;save(auth,null)
    request('/auth/logout',{key}).catch(()=>{});setup('online')
   },'flat')
  }
 }
 async function login(){
  const id=++session
  card('Discord','Conectando…',lobby);note('Aguardando o servidor do Velox.')
  try{
   await check();if(id!==session)return
   const {authorization_url,pairing,proof}=await request('/auth/begin',{})
   if(id!==session)return
   const url=new URL(authorization_url)
   if(url.origin!=='https://discord.com'||url.pathname!=='/oauth2/authorize')throw Error('invalid')
   if(!save(pending,{pairing,proof,pace,variant,unlocked}))throw Error('storage')
   location.assign(url.href)
  }catch(e){if(id===session)errorPage(problem(e),login)}
 }
 async function returned(){
  if(location.hash!=='#discord')return
  history.replaceState(null,'',location.pathname)
  const d=read(pending)
  if(!d){errorPage('A sessão de login expirou. Volte à aba em que começou ou entre de novo.',login);return}
  const id=++session
  pace=d.pace;variant=d.variant;unlocked=unlocked||d.unlocked
  card('Discord','Verificando…',lobby);note('Confirmando sua participação no servidor oficial.')
  try{
   for(let k=0;k<8;k++){
    const data=await request('/auth/poll',{pairing:d.pairing,proof:d.proof})
    if(id!==session)return
    if(data.status==='pending'){await new Promise(r=>setTimeout(r,950));continue}
    save(pending,null)
    if(data.status==='ok'){
     access={key:data.key,profile:data.profile};save(auth,access);setup('online');return
    }
    if(data.status==='join_required'){
     card('Discord • X1','Entre no servidor',lobby)
     note('Para jogar o X1 Online, entre no servidor oficial do Velox, conclua a verificação e tente novamente.')
     joinLink();button('Verificar novamente',login);return
    }
    errorPage(data.status==='denied'?'Você cancelou a autorização do Discord.':'O Discord não confirmou sua conta. Aguarde um pouco e tente novamente.',login);return
   }
   throw Error('expired')
  }catch(e){if(id===session)errorPage(problem(e),login)}
 }
 function stop(){
  ++session;clearInterval(pingTimer);clearTimeout(timeout);clearTimeout(retryTimer)
  if(ws){
   if(room)send('leave',{mid:room.mid});else send('cancel')
   ws.onclose=ws.onmessage=ws.onopen=null;ws.close();ws=null
  }
  room=null;held=connected=waiting=ended=false;retries=0
  readyFor=armedFor=agreed='';lastSent=-1000
 }
 function send(op,fields){
  if(ws&&ws.readyState===1){ws.send(JSON.stringify({op,...fields}));return true}
  return false
 }
 function searchCard(title,txt){
  card('X1 Online • Barcelona',title,lobby)
  note(txt);button('Cancelar',lobby,'flat')
 }
 async function search(){
  stop();const id=session
  searchCard('Conectando…','Conferindo a versão da pista e sua conta.')
  try{await check();if(id===session)connect(id)}
  catch(e){if(id===session)errorPage(problem(e),()=>setup('online'))}
 }
 function connect(id){
  if(id!==session||!access)return
  const s=new WebSocket(root.replace(/^https/,'wss')+'/v1');ws=s
  timeout=setTimeout(()=>{if(s===ws&&!connected)s.close()},7800)
  s.onopen=()=>send('hello',{course,build,key:access.key})
  s.onmessage=event=>{
   if(s!==ws||id!==session)return
   const data=JSON.parse(event.data)
   if(!connected&&data.e!=='hello')return
   switch(data.e){
    case 'hello':
     clearTimeout(timeout);connected=true;waiting=true;heartbeat=performance.now()
     offset=data.now-performance.now()+rtt/2;ping()
     pingTimer=setInterval(()=>{if(performance.now()-heartbeat>5800)s.close();else ping()},1480)
     break
    case 'pong':
     heartbeat=performance.now()
     if(Date.now()-data.echo<1800){
      rtt=clamp(Date.now()-data.echo,1,1800);offset=data.now-performance.now()+rtt/2
     }
     break
    case 'idle':
     if(room||!waiting){lobby();return}
     waiting=false;send('queue',{mode:variant,pace,map:'barcelona',build});break
    case 'search':
     held=false;retries=0;waiting=false
     searchCard('Procurando…',(variant==='T'?'Treino':'Normal')+' • '+(pace==='B'?'Blitz':'Velocidade normal')+'. Aguarde outro jogador da Web com as mesmas opções.');break
    case 'room':updateRoom(data);break
    case 'motion':
     if(room&&room.round===data.round&&player.dead){
      foe.target=clamp(data.lane,-1,1);foe.running=true
      if(data.pose===1&&foe.y===0)foe.v=10.6
      if(data.pose===2)foe.roll=.22
     }break
    case 'notice':
     if(data.code==='left'&&room?.phase==='result'){showResult(room,true);return}
     if(['invalid','update','map','busy'].includes(data.code))errorPage('Não foi possível sincronizar a partida. Tente novamente.',()=>setup('online'))
     break
   }
  }
  s.onclose=e=>{
   if(ws!==s||session!==id)return
   clearInterval(pingTimer);clearTimeout(timeout);ws=null;connected=false
   if(e.code===4401){
    access=null;save(auth,null);errorPage('Seu acesso expirou. Entre novamente com o Discord.',login);return
   }
   if(e.code===4426){errorPage(problem(Error('version')),()=>location.reload());return}
   if(room?.phase==='result'){showResult(room,true);return}
   if(++retries>3){errorPage('A ligação com o servidor caiu. Tente entrar de novo.',()=>setup('online'));return}
   held=true;readyFor=armedFor=agreed=''
   searchCard('Reconectando…','Tentativa '+retries+' de 3. Aguarde nesta aba.')
   retryTimer=setTimeout(()=>connect(id),500*retries)
  }
 }
 function ping(){send('ping',{sent:Date.now(),rtt:Math.round(rtt)})}
 function fields(){return {mid:room.mid,round:room.round,seed:room.seed}}
 function updateRoom(d){
  const t=performance.now(),before=room,wasHeld=held
  retries=0;waiting=false;held=!!d.hold
  room=d;opponent=d.foe.name;points=d.score;variant=d.mode;pace=d.pace;round=d.round
  if(d.phase==='result'){showResult(d);return}
  if(held){
   card('X1 Online','Reconexão',null);note('Aguardando o adversário voltar. A partida está pausada.');button('Sair da partida',lobby,'flat');return
  }
  if(d.phase==='offer'){
   searchCard('Duelo encontrado','Oponente • '+opponent)
   if(!d.yes&&agreed!==d.mid){agreed=d.mid;send('accept',{mid:d.mid})}
   return
  }
  const key=[d.mid,d.round,d.seed].join('/')
  const freshRound=!before||before.mid!==d.mid||before.round!==d.round||before.seed!==d.seed||mode!=='online'
  if(freshRound){
   mode='online';prepare(d.seed);startAt=Infinity;lastSent=-1000;ended=false;readyFor=armedFor=''
  }else if(wasHeld)hideCard()
  label('points',points.join(' × '));label('they',opponent);label('you',access.profile.name)
  if(d.phase==='load'){
   startAt=Infinity;state='count'
   if(before?.phase==='count')readyFor=armedFor=''
   if(!d.ready&&readyFor!==key){readyFor=key;send('ready',{...fields(),n:1,hash:track.hash})}
   return
  }
  if(d.phase==='count'){
   startAt=d.start-offset
   if(armedFor!==key+d.start){armedFor=key+d.start;send('armed',{...fields(),start:d.start})}
   return
  }
  if(d.phase==='run'){
   if(state==='count'||wasHeld){
    startAt=d.start-offset
    if(freshRound&&d.now-d.start>1500){
     elapsed=d.now-d.start;distNow=distanceAt(elapsed);track.update(distNow)
    }
   }
   if(d.me_out){player.dead=ended=true;player.why=d.me_out.why;player.stopTime=d.me_out.ms}
   else if(player.dead){ended=false;sample(true)}
   if(d.other_out){foe.dead=true;foe.stopTime=d.other_out.ms}
   return
  }
  if(d.phase==='break'){
   hideCard();player.stopTime=d.me_out.ms;foe.stopTime=d.other_out.ms
   readyFor=armedFor='';showBreak(d.rounds.at(-1)[2],t+Math.max(0,d.until-d.now));return
  }
 }
 function showResult(d,left=false){
  state='result';show('hud',false)
  card('X1 Online • Barcelona',d.result==='win'?'Você venceu!':d.result==='loss'?'Você perdeu':'Duelo encerrado')
  add('div',d.score.join(' × '),'value')
  note('Você × '+d.foe.name)
  if(d.why!=='normal')note(({abandon:'Um jogador saiu da partida.',timeout:'Tempo de conexão esgotado.',map:'As pistas ficaram diferentes.',invalid:'Dados de corrida inconsistentes.'})[d.why]||'A partida perdeu a sincronização.')
  if(left)note('O adversário saiu da sala.')
  else if(d.again)note('Aguardando a revanche…')
  else button(d.their_again?'Aceitar revanche':'Revanche',()=>send('again',{mid:d.mid}))
  button('Voltar ao início',lobby,'flat')
 }
 function sample(out){
  if(!connected||!room||room.phase!=='run'||held||ended||(!out&&elapsed-lastSent<125))return
  const t=Math.floor(out?player.stopTime:elapsed)
  const msg={...fields(),t,cm:Math.round(distanceAt(t)*100),speed:Math.floor(speedAt(t)*800),
   lane:Math.round(player.x),pose:player.roll>0?2:player.y>.1?1:0,n:1,hash:track.hash}
  if(out)msg.why=player.why
  if(send(out?'out':'sample',msg)){lastSent=t;if(out)ended=true}
 }
 return {stop,options,returned,sample,canRun:()=>room?.phase==='run',frozen:()=>held||!connected}
})()
lobby();net.returned();requestAnimationFrame(loop)
addEventListener('pageshow',e=>{if(e.persisted)lobby()})
