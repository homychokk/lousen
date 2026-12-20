const ui=(()=>{
 const tabs={play:'playtab',arsenal:'arsenalTab',settings:'settingtab',keyshelp:'keytab'};
 const modes={
  duel:['Дуэль','Один на один с другом. Побеждает первый, кто наберёт 5 фрагов.','1V1  /  ОНЛАЙН'],
  arena:['Арена','Отбивайся от дронов. Фраг в воздухе или ножом сразу возвращает рывок.','ПРОТИВ БОТОВ'],
  race:['Гонка','Пройди 16 колец на время. Каждое кольцо восстанавливает прыжок и рывок.','НА ВРЕМЯ'],
  zen:['Фристайл','Тренируй прыжки, отскоки от стен и подкаты. Без таймера и противников.','ТРЕНИРОВКА']
 };
 let chosen=0,locked=false;
 try{
   chosen=Number(localStorage.lousenMap)||0;
   if(!Number.isInteger(chosen)||!maps[chosen])chosen=0;
   $('nick').value=localStorage.lousenNick||''
 }catch{}
 if(!$('nick').value)$('nick').value='Игрок '+Math.floor(100+Math.random()*900);
 const nickname=()=>$('nick').value.trim().slice(0,14)||'Игрок';
 $('nick').onchange=()=>{
   $('nick').value=nickname();
   try{localStorage.lousenNick=nickname()}catch{}
   duel.rename()
 };
 function tab(name){
   showView(false);
   for(const [panel,id] of Object.entries(tabs)){
     $(panel).hidden=panel!==name;
     $(id).classList.toggle('chosen',panel===name)
   }
   $('menu').classList.toggle('equip',name==='arsenal');
   $('back').hidden=name==='play';
   $('menu').scrollTop=0
 }
 for(const [panel,id] of Object.entries(tabs))$(id).onclick=()=>tab(panel);
 $('back').onclick=()=>tab('play');
 function map(id,lock=false){
   locked=lock;
   selectMap(id);
   $('mapName').textContent=maps[id].name;
   $('mapLabel').textContent=$('mode').value==='race'?'ТРАССА':lock?'КАРТА ЛОББИ':'КАРТА  /  0'+(id+1);
   $('mapRow').style.backgroundImage='linear-gradient(90deg,#0d0e25f5,#131331ad 48%,#15152b11 80%,#13132e99),url(map'+id+'.jpg)';
   $('prevMap').disabled=$('nextMap').disabled=lock
 }
 function cycle(step){
   if(locked)return;
   chosen=(mapId+step+maps.length)%maps.length;
   try{localStorage.lousenMap=chosen}catch{}
   map(chosen);refresh()
 }
 $('prevMap').onclick=()=>cycle(-1);$('nextMap').onclick=()=>cycle(1);
 for(const button of document.querySelectorAll('[data-mode]'))button.onclick=()=>{
   $('mode').value=button.dataset.mode;
   $('mode').dispatchEvent(new Event('input'));
   $('mode').dispatchEvent(new Event('change'))
 };
 function update(){
   $('restart').hidden=!mode||mode==='duel'||mode!==$('mode').value||playedMap!==mapId||finished;
   const selected=$('mode').value;
   if(selected==='race')map(0,true);
   else if(!duel.busy)map(chosen);
   const [name,desc,foot]=modes[selected];
   $('title').textContent=name;$('desc').textContent=desc;$('footNote').textContent=foot;
   for(const b of document.querySelectorAll('[data-mode]')){
     b.classList.toggle('selected',b.dataset.mode===selected);
     b.setAttribute('aria-pressed',String(b.dataset.mode===selected))
   }
   $('action').textContent=mode===selected&&playedMap===mapId&&!finished?'ПРОДОЛЖИТЬ':'ИГРАТЬ';
   $('record').textContent=selected==='arena'?'Лучшая серия  ×'+best:selected==='race'&&lap?'Лучший круг   '+lap.toFixed(2)+' с':''
 }
 $('restart').onclick=()=>{reset();$('start').click()};
 $('fullscreen').onclick=async()=>{
   try{
     if(document.fullscreenElement)await document.exitFullscreen();
     else await document.documentElement.requestFullscreen()
   }catch{$('error').textContent='Для полноэкранного режима нажми F11.'}
 };
 document.addEventListener('fullscreenchange',()=>{
   $('fullscreen').title=document.fullscreenElement?'Выйти из полного экрана':'Полный экран'
 });
 return {tab,map,nickname,refresh:update}
})();

const pc=(()=>{
 let aim=0,frames=0,stamp=0,rate=0;
 function resetAim(){aim=0}
 function clear(){resetAim();$('board').hidden=true;$('damage').textContent=''}
 function tick(now,dt){
   const zoom=active&&!blade&&alt&&inspect<=0&&+$('zoom').value>1;
   aim+=((zoom?1:0)-aim)*(1-Math.exp(-dt*20));
   if(blade)aim=0;
   frames++;
   if(now-stamp>500){rate=Math.round(frames*1000/(now-stamp));stamp=now;frames=0}
 }
 function hud(){
   $('focus').style.opacity=aim*.58;
   $('fpsText').textContent=+$('fps').value?rate+' FPS':'';
   if($('board').hidden)return;
   $('boardMode').textContent=$('mode').selectedOptions[0].text;
   $('boardMap').textContent=maps[mapId].name;
   $('boardMe').textContent=ui.nickname()+' · ты';
   const [other,ours,theirs]=duel.stats;
   $('boardMine').textContent=mode==='duel'?ours:mode==='arena'?kills+' фр.':mode==='race'?clock.toFixed(2)+' с':Math.round(Math.hypot(vel.x,vel.z)*3.6)+' км/ч';
   $('boardThem').textContent=mode==='duel'?other:mode==='arena'?'Рекорд серии':mode==='race'?'Лучший круг':'Прыжки подряд';
   $('boardTheirs').textContent=mode==='duel'?theirs:mode==='arena'?best:mode==='race'?(lap?lap.toFixed(2)+' с':'—'):hops
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&active){document.exitPointerLock?.();pause()}
 });
 return {tick,hud,clear,resetAim,get aim(){return aim},get scale(){return 1-aim*(1-1/+$('zoom').value)}}
})();
