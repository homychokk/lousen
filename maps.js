// The race stays on the original course so recorded ghosts remain valid.
const maps=[
 {name:'После заката',root:classic,solids,pads,fog:0xad6198,floor:0xffffff},
 {name:'Полюс',root:group(),solids:[],pads:[],fog:0x32669c,floor:0x86dfff},
 {name:'Реактор',root:group(),solids:[],pads:[],fog:0x9a4531,floor:0xffbc92}
];
let mapId=0;
function buildMap(id){
 const level=maps[id], root=level.root, details=group(root);
 const ice=id===1, edge=ice?cyan:0xff7626, accent=ice?0x9977ff:0xffdb40;
 const base=ice?0x233d67:0x412032, top=ice?0x92c9dc:0x6e5362;
 const shadowMap=paint(128,128,c=>{c.shadowBlur=10;c.shadowColor='#000';c.fillRect(12,12,104,104)});
 const shadowMat=new T.MeshBasicMaterial({map:shadowMap,opacity:.6,transparent:true,depthWrite:false});
 function cover(x,z,w,d,h,c=edge){
   const b=box(root,x,h/2,z,w,h,d,base);
   level.solids.push(b);
   box(details,x,h-.1,z,w+.035,.2,d+.035,top);
   box(details,x,h-.33,z,w+.05,.12,d+.05,c,true);
   box(details,x,.12,z,w+.08,.22,d+.08,dark);
   for(const a of [-1,1])for(const t of [-1,1]){
     const px=x+a*(w/2-.17),pz=z+t*(d/2-.17);
     box(details,px,h/2,pz,.44,h,.44,metal);
     box(details,px,h*.61,pz,.45,h*.42,.45,c,true)
   }
   for(let j=1;j<Math.max(w,d)/2;j++){
     const along=w>d;
     box(details,along?x-w/2+j*2:x,h*.45,along?z:z-d/2+j*2,along?.09:w+.025,h*.72,along?d+.025:.09,dark)
   }
   if(w<30&&d<30){
     const shade=new T.Mesh(new T.PlaneGeometry(w+1.6,d+1.6),shadowMat);
     shade.position.set(x-.26,.018,z+.24);shade.rotation.x=-PI/2;root.add(shade)
   }
 }
 function pad(x,z){
   level.pads.push({x,z});
   box(details,x,.03,z,4,.05,4,lime,true);
   box(details,x,.06,z,3.8,.03,3.8,dark);
   for(let j=-1;j<=1;j++)for(let t of [-1,1]){
     box(details,x+t*.5,.09,z+j*.82,1.2,.02,.24,lime,true).rotation.y=-t*.5
   }
   halo(root,x,.2,z,5,1.15,lime,.36)
 }
 const name=ice?'P O L A R':'REACTOR';
 const label=paint(1024,180,c=>{
   c.fillStyle='#10152a';c.fillRect(0,0,1024,180);
   c.fillStyle=ice?'#78faff':'#ffb34e';c.font='italic 1000 140px Arial';c.textAlign='center';c.fillText(name,512,140);
   for(let i=0;i<5;i++){c.fillRect(12+i*16,18,8,144);c.fillRect(1004-i*16,18,8,144)}
 });
 const material=new T.MeshBasicMaterial({map:label});
 for(let s of [-1,1]){
   cover(30*s,0,1,61,4);cover(0,30*s,60,1,4);
   const screen=new T.Mesh(new T.PlaneGeometry(14,2.45),material);
   screen.position.set(0,1.9,-29.4*s);screen.rotation.y=s>0?0:PI;root.add(screen);
   for(let j=0;j<20;j++){
     box(details,s*27,.022,j*2.7-26,.13,.02,1.65,edge,true);
     box(details,j*2.7-26,.022,s*27,1.65,.02,.13,edge,true)
   }
   if(ice){
     // Twin offset sled lanes, steps and two high decks.
     cover(s*6,s*3,3,11,2.7);
     cover(s*12,s*7,5,5,1.35,accent);
     cover(s*19,s*4,5,12,4.6);
     cover(s*8,-s*16,10,3,2,accent);
     cover(s*18,-s*17,4,8,3.6);
     cover(s*2,s*22,6,3,1.2,accent);
     pad(s*13,s*1);pad(s*19,-s*6);pad(s*7,s*16);
     for(let i=0;i<12;i++){
       let x=s*(34+i%3*3),z=(i-6)*7,h=8+(i*17%13);
       let peak=mesh(root,new T.ConeGeometry(4,h,5),0x6c92c5,x,h*.5-2,z);
       peak.rotation.z=.24*s;
       box(details,x,h*.6,z,.13,h,.13,cyan,true)
     }
     for(const x of [-3,3])box(details,x,.024,0,.07,.02,56,cyan,true)
   }else{
     // Inner four pillars and stepped outer flanks surround the core.
     for(let t of [-1,1]){
       cover(s*7,t*7,4,4,4.5,t===s?edge:accent);
       cover(s*16,t*14,8,4,2.9);
       cover(s*19,t*19,4,5,1.45,accent);
       pad(s*12,t*9)
     }
     cover(s*21,0,5,14,5,accent);
     cover(s*5,s*19,9,3,1.4);
     cover(s*13,0,3,6,1.3,accent);
     pad(s*25,s*10);
     for(let j=0;j<9;j++){
       const x=35*s,z=(j-4)*9,h=12+(j*19%14);
       box(details,x,h*.5-4,z,4,h,4,base);
       for(let k=0;k<4;k++)box(details,x,h-5-k,z,4.05,.26,4.05,edge,true);
       halo(root,x,h-5,z,10,8,edge,.55)
     }
   }
 }
 for(const rad of [3.7,4,11.5]){
   const ring=tor(root,0,.026,0,rad,.03,rad>4?accent:edge);
   ring.rotation.x=PI/2
 }
 if(!ice){
   for(let i=0;i<32;i++){
     let a=i*PI/16;
     box(details,Math.sin(a)*4.6,.03,Math.cos(a)*4.6,.26,.02,.7,accent,true).rotation.y=a
   }
   for(let j=0;j<3;j++){
     const ring=tor(root,0,21+j*1.6,0,8-j*1.3,.24,j===1?accent:edge);
     ring.rotation.x=PI/2
   }
   for(let i=0;i<16;i++){
     const a=i*PI/8;
     box(details,Math.sin(a)*8,21,Math.cos(a)*8,1,1.4,1,metal).rotation.y=a
   }
 }
 batch(details);root.visible=false
}
function selectMap(id){
 if(!maps[id]||id===mapId)return;
 if(id&&!maps[id].solids.length)buildMap(id);
 maps[mapId].root.visible=false;
 mapId=id;
 const level=maps[id];
 level.root.visible=true;solids=level.solids;pads=level.pads;
 scene.fog.color.setHex(level.fog);
 floorMesh.material.color.setHex(level.floor);
 sky.material.uniforms.zone.value=id;
 city.visible=id!==1;
 level.root.updateMatrixWorld(true)
}
const mini=$('mini').getContext('2d');
function minimap(){
 const c=mini;
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,240,240);
 c.translate(120,120);c.rotate(yaw);c.scale(4.5,4.5);c.translate(-p.x,-p.z);
 c.fillStyle='#cbd3ff55';
 for(const m of solids)c.fillRect(m.position.x-m.scale.x/2,m.position.z-m.scale.z/2,m.scale.x,m.scale.z);
 c.fillStyle='#b4fd5c88';
 for(const a of pads)c.fillRect(a.x-1.6,a.z-1.6,3.2,3.2);
 if(mode==='arena')for(const b of bots){
   c.fillStyle=b.heavy?'#ffbf57':'#ff427b';
   c.beginPath();c.arc(b.position.x,b.position.z,.95,0,tau);c.fill()
 }
 if(mode==='race'&&!finished){
   const q=gates[gate].position;c.strokeStyle='#4ff';c.lineWidth=.85;
   c.beginPath();c.arc(q.x,q.z,2,0,tau);c.stroke()
 }
 c.setTransform(1,0,0,1,120,120);
 c.fillStyle='#c4ff48';c.beginPath();c.moveTo(0,-12);c.lineTo(9,9);c.lineTo(0,5);c.lineTo(-9,9);c.fill()
}
