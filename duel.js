/* Private duels. Only the host resolves shots and changes scores. */
const duel=(()=>{
 const rival=player.clone(),shade=shadow();
 rival.visible=shade.visible=false;
 scene.add(rival);
 const rifle=gun.clone(), flash=rifle.children[gun.children.indexOf(flare)];
 flash.visible=false;
 rival.add(rifle);rifle.position.set(.45,1.19,-.68);
 const knife=knives[0].clone();
 rival.add(knife);knife.position.copy(rifle.position);knife.rotation.x=-.62;
 box(rival,0,2.18,0,.55,.06,.09,pink,true);
 const prefix='lousen-v3-', valid=/^[0-9A-F]{8}$/;
 let peer,link,timeout,heartbeat,host,code='',connected=false,me=false,other=false;
 let round=0,score,health,deadline=Infinity,lastSent=0,lastShot=0,result='';
 let opponent='',latency=0,lastSeen=0,roomMap=0,handshake=false;
 const side=()=>host?0:1;
 const live=()=>connected&&me&&other&&!frozen&&performance.now()>=deadline;
 const status=t=>$('status').textContent=t;
 function menu(){
   const selected=$('mode').value==='duel',busy=!!peer;
   $('room').hidden=!busy;
   $('modes').hidden=busy;
   $('joinRow').hidden=!selected||busy;
   $('copy').hidden=!host||!code;
   $('roomCode').textContent=code||'…';
   $('start').disabled=busy&&!connected;
   $('eyebrow').textContent=busy?'Дуэль   /   1×1':'Выбор режима';
   $('selfName').textContent=ui.nickname()+' · ты';
   $('opName').textContent=opponent||'Свободное место';
   $('selfState').textContent=me?'Готов':host?'Хост':'Гость';
   $('opState').textContent=!connected?'Ожидание':other?'Готов':'В лобби';
   $('selfState').classList.toggle('ready',me);
   $('opState').classList.toggle('ready',other);
   if(busy){
     $('title').textContent=result?result.split('  ')[0]:'Лобби';
     $('desc').textContent=result||'Оба игрока нажимают «Готов». Пауза действует для двоих.'
   }
   if(selected)$('action').textContent=connected?(result?'РЕВАНШ':'ГОТОВ'):busy?(host&&code?'ЖДЁМ ИГРОКА':'ПОДКЛЮЧЕНИЕ…'):$('code').value.trim()?'ВОЙТИ В КОМНАТУ':'СОЗДАТЬ КОМНАТУ'
 }
 function close(reason=''){
   clearTimeout(timeout);clearInterval(heartbeat);clearTimeout(transition);fast=null;frozen=false;
   const old=peer;
   link=peer=null;code=result=opponent='';connected=me=other=handshake=false;
   round=latency=0;deadline=Infinity;
   rival.visible=shade.visible=false;
   old?.destroy();
   if(mode==='duel'){
     mode='';
     if(active){document.exitPointerLock?.();pause()}
   }
   status(reason);refresh()
 }
 function send(data){
   if(!link?.open)return;
   if(data.type==='move'&&link.dataChannel?.bufferedAmount>8192)return;
   link.send(data)
 }
 function rename(){
   menu();
   send({type:'profile',name:ui.nickname()})
 }
 function open(id=''){
   if(peer)return;
   if(!window.Peer||!window.RTCPeerConnection)return status('Открой игру в браузере с поддержкой WebRTC.');
   host=!id;roomMap=mapId;
   const room=id||crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase();
   status('Связываемся с PeerJS…');
   let current;
   try{current=peer=new Peer(host?prefix+room:undefined,{secure:true})}
   catch{return close('Не удалось запустить WebRTC.')}
   ui.map(roomMap,true);menu();
   const fail=msg=>{if(peer===current)close(msg)};
   const retry='Нет связи с PeerJS. Проверь интернет и повтори попытку.';
   timeout=setTimeout(()=>fail(retry),12000);
   current.on('error',e=>{
     if(!connected)fail(e.type==='peer-unavailable'?'Комната не найдена. Проверь код и версию игры.':
       link?'Не удалось связаться с игроком. Попробуйте другую сеть.':retry)
   });
   current.on('disconnected',()=>{
     if(!connected)fail('Связь с сервером потеряна. Попробуй ещё раз.')
   });
   current.on('open',()=>{
     if(peer!==current||connected)return;
     code=room;menu();
     if(host){clearTimeout(timeout);status('Пригласи друга по ссылке или коду.')}
     else bind(current.connect(prefix+room,{reliable:true,serialization:'json'}))
   });
   current.on('connection',c=>{
     if(peer!==current||!host||link){c.on('open',()=>{c.send({type:'full'});setTimeout(()=>c.close(),300)});return}
     bind(c)
   });
   function bind(c){
     link=c;
     status('Соединяем игроков…');
     clearTimeout(timeout);
     timeout=setTimeout(()=>fail('Нет ответа от игрока. Повторите попытку или смените сеть.'),15000);
     c.on('open',()=>{
       if(c!==link)return;
       handshake=true;movementChannel(c);
       send({type:'hello',name:ui.nickname(),map:roomMap})
     });
     c.on('data',msg=>{
       if(link!==c||!msg)return;
       if(msg.type==='full')return fail('Комната уже занята.');
       if(msg.type==='hello'&&handshake&&!connected){
         if(!host){
           if(!Number.isInteger(msg.map)||!maps[msg.map])return fail('Обнови страницу игры.');
           roomMap=msg.map;ui.map(roomMap,true)
         }
         opponent=String(msg.name||'Игрок').slice(0,14);
         connected=true;clearTimeout(timeout);
         status('Соперник подключился.');menu();
         lastSeen=performance.now();send({type:'ping',at:lastSeen});
         heartbeat=setInterval(()=>{
           const now=performance.now();
           if(now-lastSeen>16000)return fail('Связь с игроком потеряна. Создайте новую комнату.');
           send({type:'ping',at:now})
         },2000);
         return
       }
       if(!connected)return;
       lastSeen=performance.now();
       if(msg.type==='ping')return send({type:'pong',at:msg.at});
       if(msg.type==='pong'&&Number.isFinite(msg.at)){latency=clamp(Math.round(lastSeen-msg.at),1,9999);return}
       if(msg.type==='profile'){opponent=String(msg.name||'Игрок').slice(0,14);menu();return}
       receive(msg)
     });
     c.on('close',()=>fail('Соединение закрыто. Создай новую комнату.'));
     c.on('error',()=>fail('Ошибка соединения. Попробуйте другую сеть.'))
   }
 }

 $('code').oninput=()=>menu();
 function join(){
   const id=$('code').value.trim().toUpperCase();
   if(!valid.test(id))return status('Введи 8 символов кода комнаты.');
   open(id)
 }
 $('join').onclick=join;
 $('code').onkeydown=e=>{if(e.key==='Enter')join()};
 $('leave').onclick=()=>close();
 $('copy').onclick=async()=>{
   const url=location.href.split(/[?#]/)[0]+'?v=4#duel='+code;
   try{
     if(location.protocol==='file:')throw Error();
     await navigator.clipboard.writeText(url);status('Ссылка скопирована.')
   }catch{status('Передай другу код комнаты.')}
 };
 $('mode').addEventListener('change',()=>{if($('mode').value!=='duel'){if(peer)close();else status('')}});
 const invite=location.hash.slice(6).toUpperCase();
 if(location.hash.startsWith('#duel=')&&valid.test(invite)){
   $('mode').value='duel';$('code').value=invite;status('Нажми «Войти», чтобы подключиться.');
   history.replaceState(null,'',location.href.split('#')[0])
 }
 function ready(value){
   me=value;send({type:'ready',value});sync()
 }
 function sync(){
   menu();if(frozen)return;deadline=Infinity;
   if(!me||!other){
     status(result|| (other?'Соперник готов.':'Ожидание готовности соперника.'));return
   }
   if(host){
     if(!round||result){score=[0,0];startRound()}
     else{send({type:'resume'});countdown()}
   }
 }
 function countdown(){
   deadline=performance.now()+3000-(host?0:Math.min(125,latency/2));reportUntil=0;lastShot=0;notice=0;result='';
   fire=alt=queued=false;tap=0
 }
 function startRound(){
   send({type:'round',round:round+1,score});
   spawnPair(round+1)
 }
 function spawnPair(n){
   round=n;health=[100,100];frozen=false;resetTracks();reset();
   const sign=(host?1:-1)*(round%2?1:-1);
   p.set(-sign*3.2,0,sign*11.5);yaw=sign>0?0:PI;
   rival.position.set(-p.x,0,-p.z);rival.rotation.y=sign>0?PI:0;
   rival.scale.y=1;rifle.visible=true;knife.visible=false;
   countdown()
 }
 function end(){
   frozen=false;result=(score[side()]===5?'Победа':'Поражение')+'  '+score[side()]+' : '+score[1-side()];
   me=other=false;deadline=Infinity;
   if(active){document.exitPointerLock?.();pause()}
   status(result);menu()
 }
 const own=new Combat.Track(),remote=new Combat.Track();
 const limits=[new Combat.Limiter(),new Combat.Limiter()];
 let serial=0,confirmed=0,frozen=false,transition,fast=null,report='',reportUntil=0;
 let remoteClock=null;
 const rivalLegs=legs.map(leg=>rival.children[player.children.indexOf(leg)]);
 // Negotiated SCTP stream on the same WebRTC connection. Old movement frames
 // can expire, while shots, damage, round changes and readiness stay reliable.
 function movementChannel(c){
   try{
     const channel=c.peerConnection.createDataChannel('movement',{negotiated:true,id:42,ordered:false,maxRetransmits:0});
     fast=channel;
     channel.onmessage=e=>{
       if(c!==link||!connected||typeof e.data!=='string'||e.data.length>1024)return;
       try{const msg=JSON.parse(e.data);if(msg?.type==='move')receive(msg)}catch{}
     }
   }catch{fast=null}
 }
 function poseNow(t){
   return {t,x:p.x,y:p.y,z:p.z,yaw,pitch,height:player.scale.y,blade,third:$('view').selectedIndex===1}
 }
 function resetTracks(){
   own.reset();remote.reset();serial=confirmed=lastSent=0;remoteClock=null;
   for(const limiter of limits)limiter.reset()
 }
 function snapshot(now){
   const pose=poseNow(now);
   const msg={type:'move',round,pose};
   if(fast?.readyState==='open'){
     if(fast.bufferedAmount>4096)return;
     fast.send(JSON.stringify(msg))
   }else send(msg);
   own.push(pose,now);lastSent=now
 }
 function validRemote(a,now){
   if(!Combat.validPose(a,remote.latest,solids))return false;
   // Compare elapsed time, not the absolute clocks of the two PCs.
   if(remoteClock===null)remoteClock=now-a.t;
   const lag=now-a.t-remoteClock;
   if(lag< -300||lag>500)return false;
   remoteClock=Math.min(remoteClock+.2,now-a.t);
   return true
 }
 function finishRound(){
   if(!host||!connected||!frozen)return;
   if(Math.max(...score)===5){send({type:'end',score,round});end()}
   else startRound()
 }
 function confirm(m){
   if(m.id<=confirmed)return;
   confirmed=m.id;
   const mine=m.attacker===side();
   if(!mine){
     lastShot=performance.now();flash.visible=true;sound(m.weapon?320:108,.08,'triangle');
     if(!m.weapon)tracer(rifle.localToWorld(new V(0,.07,-.49)),new V(...m.end),pink)
   }
   if(!m.damage)return;
   hp=m.health[side()];health=m.health;
   if(mine){
     hit=.17;burst(new V(...m.end),m.part==='head'?amber:pink,9);
     sound(m.part==='head'?1600:825,.095);
     report=(m.part==='head'?'В ГОЛОВУ':m.part==='legs'?'В НОГИ':m.part==='knife'?'КЛИНОК':'В КОРПУС')+'  −'+m.damage;
     reportUntil=performance.now()+620
   }else{hurt=.65;sound(78,.2)}
   if(!health[1-m.attacker]){
     frozen=true;score=m.score;
     say(mine?(m.part==='head'?'ХЕДШОТ':'ФРАГ'):'ТЕБЯ УСТРАНИЛИ',1);
     if(host)transition=setTimeout(finishRound,720)
   }
 }
 function adjudicate(attacker,msg){
   if(!host||!live()||!msg.pose||typeof msg.pose.blade!=='boolean'||msg.pose.blade!==(msg.weapon!==0))return;
   const now=performance.now(),from=msg.pose;
   let to;
   if(attacker===1){
     if(!remote.latest||!validRemote(from,now))return;
     to=Combat.rewind(own,msg.view,now,latency);
   }else to=remote.shown;
   if(!to||!limits[attacker].accept(msg,now))return;
   if(attacker===1)remote.push(from,now);
   const shot=Combat.resolve(from,to,msg.weapon,solids);
   const next=health.slice(),scores=score.slice();
   next[1-attacker]=Math.max(0,next[1-attacker]-shot.damage);
   if(!next[1-attacker])scores[attacker]++;
   const event={type:'impact',round,id:confirmed+1,attacker,weapon:msg.weapon,
     part:shot.part,damage:shot.damage,end:shot.end.toArray(),health:next,score:scores};
   send(event);confirm(event)
 }
 function shoot(weapon){
   if(!live()||!remote.shown)return;
   const pose=poseNow(performance.now());
   const msg={type:'shot',round,id:++serial,weapon,pose,view:remote.shown.t};
   // Immediate local feedback only. A hit marker requires the host's decision.
   if(!weapon){
     const preview=Combat.resolve(pose,remote.shown,0,solids);
     const muzzle=player.visible?gun.localToWorld(new V(0,.07,-.48)):new V(.49,-.42,.92).unproject(cam);
     tracer(muzzle,preview.end,lime)
   }
   if(host)adjudicate(0,msg);
   else send(msg)
 }
 function pair(v,max){return Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=max)}
 function receive(m){
   if(m.type==='ready'){
     other=m.value===true;sync();return
   }
   if(!host){
     if(m.type==='round'&&pair(m.score,5)&&m.round===round+1){
       score=m.score;spawnPair(m.round);return
     }
     if(m.type==='resume'&&me&&other&&round){countdown();return}
     if(m.type==='end'&&pair(m.score,5)&&m.round===round){score=m.score;end();return}
   }
   if(m.round!==round||!round)return;
   if(!host&&m.type==='impact'&&pair(m.health,100)&&pair(m.score,5)&&Number.isSafeInteger(m.id)&&
       [0,1].includes(m.attacker)&&Array.isArray(m.end)&&m.end.length===3&&m.end.every(Number.isFinite)){
     confirm(m);return
   }
   if(!me||!other||frozen)return;
   if(m.type==='move'){
     const now=performance.now();
     if(validRemote(m.pose,now))remote.push(m.pose,now)
   }
   if(host&&m.type==='shot')adjudicate(1,m)
 }
 function publish(){const now=performance.now();if(round&&!frozen&&me&&other&&now-lastSent>=15)snapshot(now)}
 function tick(now,dt){
   rival.visible=shade.visible=!!round;
   flash.visible=lastShot>0&&now-lastShot<75;
   knife.rotation.z=-1.3*sat(1-(now-lastShot)/260);
   if(!round||frozen)return;
   const stamp=performance.now();

   const shown=remote.show(stamp);
   if(!shown)return;
   const stride=Math.min(.65,Math.hypot(shown.x-rival.position.x,shown.z-rival.position.z)/Math.max(dt,.001)*.055);
   rivalLegs.forEach((leg,i)=>leg.rotation.x=(i?1:-1)*stride*Math.sin(now*.016));
   rival.position.set(shown.x,shown.y,shown.z);
   rival.rotation.y=shown.yaw;rival.scale.y=shown.height;
   rifle.rotation.x=shown.pitch*.55;
   knife.visible=!!shown.blade;rifle.visible=!knife.visible;
   placeShadow(shade,rival.position)
 }

 function hud(){
   $('score').textContent=opponent;
   $('myScore').textContent=round?score[side()]:0;
   $('theirScore').textContent=round?score[1-side()]:0;
   $('netStat').textContent=latency?latency+' мс':'';
   $('damage').textContent=performance.now()<reportUntil?report:'';
   if(!live()&&!frozen)say(!me||!other||deadline===Infinity?'ЖДЁМ СОПЕРНИКА':String(Math.max(1,Math.ceil((deadline-performance.now())/1000))),.22)
 }
 addEventListener('pagehide',()=>close());
 return {menu,open,close,ready,shoot,tick,hud,rename,publish,
   get stats(){return [opponent,score?.[side()]||0,score?.[1-side()]||0]},
   get frozen(){return frozen},get realtime(){return fast?.readyState==='open'},get busy(){return !!peer},get live(){return live()},get connected(){return connected}}
})();
