/* Friendly P2P matches. Each player aims locally, the host owns health and rounds. */
const duel=(()=>{
 const rival=player.clone(), shade=shadow(), destination=new V();
 const body=box(scene,0,1,0,.92,1.9,.76,pink);
 body.visible=rival.visible=shade.visible=false;
 scene.add(rival);
 const rifle=gun.clone(), flash=rifle.children[gun.children.indexOf(flare)];
 flash.visible=false;
 rival.add(rifle);rifle.position.set(.45,1.19,-.68);
 const knife=knives[0].clone();
 rival.add(knife);knife.position.copy(rifle.position);knife.rotation.x=-.62;
 box(rival,0,2.18,0,.55,.06,.09,pink,true);
 const prefix='lousen-v1-', valid=/^[0-9A-F]{8}$/;
 let peer,link,timeout,host,code='',connected=false,me=false,other=false;
 let round=0,score,health,deadline=Infinity,lastSent=0,lastShot=0,result='';
 const side=()=>host?0:1;
 const live=()=>connected&&me&&other&&performance.now()>=deadline;
 const status=t=>$('status').textContent=t;
 function menu(){
   const selected=$('mode').value==='duel';
   $('room').hidden=!selected;
   $('joinRow').hidden=!!peer;
   $('invite').hidden=!peer;
   $('copy').hidden=!host||!code;
   $('roomCode').textContent=code;
   $('start').disabled=selected&&!!peer&&!connected;
   if(selected)$('action').textContent=connected?(result?'РЕВАНШ':'ГОТОВ'):peer?'ОЖИДАНИЕ…':'СОЗДАТЬ КОМНАТУ';
 }
 function close(reason=''){
   clearTimeout(timeout);
   const old=peer;
   link=peer=null;code=result='';connected=me=other=false;
   rival.visible=shade.visible=false;
   old?.destroy();
   if(mode==='duel'){
     mode='';
     if(active){document.exitPointerLock();pause()}
   }
   status(reason);menu()
 }
 function send(data){if(link?.open)link.send(data)}
 function open(id=''){
   if(peer)return;
   if(!window.Peer||!window.RTCPeerConnection)return status('Нужен браузер с WebRTC.');
   host=!id;
   const room=id||crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').toUpperCase();
   status('Подключение…');
   let current;
   try{current=peer=new Peer(host?prefix+room:undefined,{secure:true})}
   catch{return close('Не удалось запустить WebRTC.')}
   menu();
   const fail=msg=>{if(peer===current)close(msg)};
   const retry='Нет соединения. Проверьте код или попробуйте другую сеть.';
   timeout=setTimeout(()=>fail(retry),25000);
   current.on('error',e=>{
     if(!connected)fail(e.type==='peer-unavailable'?'Комната не найдена. Проверь код.':retry)
   });
   current.on('disconnected',()=>{
     if(!connected)fail('Связь с сервером потеряна. Попробуй ещё раз.')
   });
   current.on('open',()=>{
     if(peer!==current||connected)return;
     code=room;menu();
     if(host){clearTimeout(timeout);status('Отправь другу ссылку или код.')}
     else bind(current.connect(prefix+room,{reliable:true,serialization:'json'}))
   });
   current.on('connection',c=>{
     if(peer!==current||!host||link){c.close();return}
     bind(c)
   });
   function bind(c){
     link=c;
     clearTimeout(timeout);timeout=setTimeout(()=>fail(retry),25000);
     c.on('open',()=>{
       if(c!==link)return;
       clearTimeout(timeout);connected=true;round=0;deadline=Infinity;
       status('Соперник подключился. Нажми «Готов».');menu()
     });
     c.on('data',msg=>{if(link===c&&connected&&msg)receive(msg)});
     c.on('close',()=>fail('Соединение закрыто. Создай новую комнату.'));
     c.on('error',()=>fail(retry))
   }
 }
 function join(){
   const id=$('code').value.trim().toUpperCase();
   if(!valid.test(id))return status('Введи 8 символов кода комнаты.');
   open(id)
 }
 $('join').onclick=join;
 $('code').onkeydown=e=>{if(e.key==='Enter')join()};
 $('leave').onclick=()=>close();
 $('copy').onclick=async()=>{
   const url=location.href.split('#')[0]+'#duel='+code;
   try{
     if(location.protocol==='file:')throw Error();
     await navigator.clipboard.writeText(url);status('Ссылка скопирована.')
   }catch{status('Передай другу код комнаты.')}
 };
 $('mode').addEventListener('change',()=>{if(peer&&$('mode').value!=='duel')close()});
 const invite=location.hash.slice(6).toUpperCase();
 if(location.hash.startsWith('#duel=')&&valid.test(invite)){
   $('mode').value='duel';$('code').value=invite;status('Нажми «Войти», чтобы подключиться.');
   history.replaceState(null,'',location.href.split('#')[0])
 }
 function ready(value){
   me=value;send({type:'ready',value});sync()
 }
 function sync(){
   deadline=Infinity;
   if(!me||!other){
     status(result|| (other?'Соперник готов.':'Ожидание готовности соперника.'));return
   }
   if(host){
     if(!round||result){score=[0,0];startRound()}
     else{send({type:'resume'});countdown()}
   }
 }
 function countdown(){
   deadline=performance.now()+3000;lastShot=0;notice=0;result='';
   fire=alt=queued=false;tap=0
 }
 function startRound(){
   send({type:'round',round:round+1,score});
   spawnPair(round+1)
 }
 function spawnPair(n){
   round=n;health=[100,100];reset();
   const sign=host?1:-1;
   p.z=sign*12;yaw=host?0:PI;
   destination.set(0,0,-p.z);rival.position.copy(destination);rival.rotation.y=host?PI:0;
   rival.scale.y=1;rifle.visible=true;knife.visible=false;
   countdown()
 }
 function end(){
   result=(score[side()]===5?'Победа':'Поражение')+'  '+score[side()]+' : '+score[1-side()];
   me=other=false;deadline=Infinity;
   if(active){document.exitPointerLock();pause()}
   status(result);menu()
 }
 function apply(next){
   if(next[side()]<hp){hurt=.65;sound(78,.2)}
   if(next[1-side()]<health[1-side()]){hit=.14;burst(body.position,pink,8)}
   health=next;hp=next[side()]
 }
 function damage(attacker,weapon){
   const next=health.slice();
   next[1-attacker]=Math.max(0,next[1-attacker]-[25,50,100][weapon]);
   send({type:'hp',health:next});apply(next);
   if(next[1-attacker])return;
   if(++score[attacker]===5){send({type:'end',score});end()}
   else startRound()
 }
 function shoot(landed,weapon){
   send({type:'shot',round,weapon,landed});
   if(host&&landed)damage(0,weapon)
 }
 function receive(m){
   if(m.type==='ready'){
     other=m.value===true;sync();return
   }
   // A round result can arrive just after the guest presses Esc.
   if(!host){
     if(m.type==='round'&&Array.isArray(m.score)&&m.round===round+1){
       score=m.score;spawnPair(m.round);return
     }
     if(m.type==='resume'&&me&&other){countdown();return}
     if(m.type==='hp'&&Array.isArray(m.health)){apply(m.health);return}
     if(m.type==='end'&&Array.isArray(m.score)){score=m.score;end();return}
   }
   if(!me||!other||m.round!==round)return;
   if(m.type==='move'&&[m.x,m.y,m.z,m.yaw,m.height].every(Number.isFinite)){
     destination.set(clamp(m.x,-29,29),clamp(m.y,0,30),clamp(m.z,-29,29));
     rival.rotation.y=m.yaw;rival.scale.y=clamp(m.height,.57,1);
     knife.visible=!!m.blade;rifle.visible=!knife.visible
   }
   if(m.type==='shot'&&live()&&[0,1,2].includes(m.weapon)){
     const now=performance.now();
     if(now-lastShot<100)return;
     lastShot=now;flash.visible=true;sound(m.weapon?320:108,.08,'triangle');
     if(host&&m.landed)damage(1,m.weapon)
   }
 }
 function tick(now,dt){
   rival.visible=shade.visible=!!round;
   flash.visible=lastShot>0&&now-lastShot<75;
   knife.rotation.z=-1.3*sat(1-(now-lastShot)/260);
   if(!round)return;
   if(now-lastSent>=33&&me&&other){
     lastSent=now;
     send({type:'move',round,x:p.x,y:p.y,z:p.z,yaw,height:player.scale.y,blade})
   }
   rival.position.lerp(destination,1-Math.exp(-32*dt));
   placeShadow(shade,rival.position);
   body.position.copy(rival.position);body.position.y+=.95*rival.scale.y;
   body.scale.y=1.9*rival.scale.y
 }
 function hud(){
   $('score').textContent=round?'ВЫ  '+score[side()]+' : '+score[1-side()]+'  СОПЕРНИК   /   ДО 5':'1 НА 1';
   if(!live())say(!me||!other||deadline===Infinity?'ЖДЁМ СОПЕРНИКА':String(Math.ceil((deadline-performance.now())/1000)),.22)
 }
 addEventListener('pagehide',()=>close());
 return {body,menu,open,close,ready,shoot,tick,hud,get live(){return live()},get connected(){return connected}}
})();
