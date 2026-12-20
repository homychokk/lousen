// All timestamps in a track belong to its sender. A shot refers to the target
// frame that was actually displayed, so the two PCs need no shared clock.
const Combat=(()=>{
 const bufferMs=36, rewindLimit=250;
 const weapons=[{delay:129,reach:100},{delay:290,reach:3.7},{delay:560,reach:4.6}];
 const zones=[
   ['head',0,1.62,0,.54,.52,.52,100],
   ['body',0,1.04,0,.74,.72,.54,34],
   ['body',-.43,1.19,-.18,.25,.44,.60,34],
   ['body', .43,1.19,-.18,.25,.44,.60,34],
   ['legs',-.18,.35,0,.29,.70,.38,22],
   ['legs', .18,.35,0,.29,.70,.38,22]
 ];
 const xyz=a=>new V(a.x,a.y,a.z);
 const shape=new T.Box3(),ray=new T.Ray(),point=new V(),up=new V(0,1,0);
 const turn=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
 class Track{
   constructor(){this.frames=[];this.shown=null}
   get latest(){return this.frames[this.frames.length-1]}
   reset(){this.frames.length=0;this.shown=null}
   push(a,now){
     if(this.latest&&a.t<=this.latest.t)return false;
     this.frames.push({...a,received:now});
     while(this.frames.length>2&&this.frames[1].t<a.t-650)this.frames.shift();
     return true
   }
   at(t){
     if(!this.latest||!Number.isFinite(t))return null;
     if(t>=this.latest.t)return this.latest;
     for(let i=this.frames.length-1;i>=1;i--){
       const a=this.frames[i-1],b=this.frames[i];
       if(a.t>t)continue;
       const k=(t-a.t)/(b.t-a.t),p={...a,t,yaw:turn(a.yaw,b.yaw,k)};
       for(const key of ['x','y','z','pitch','height'])p[key]=a[key]+(b[key]-a[key])*k;
       return p
     }
     return this.frames[0]
   }
   show(now){
     const a=this.latest;
     if(!a)return null;
     const t=Math.max(this.shown?.t??0,a.t+now-a.received-bufferMs);
     return this.shown=this.at(t)
   }
 }
 // Only rewind inside the window covered by snapshots sent to the guest.
 function rewind(track,t,now,rtt){
   const window=Math.min(rewindLimit,Math.max(100,rtt+bufferMs+45));
   if(!track.latest||!Number.isFinite(t)||t>track.latest.t+.01||t<now-window||t<track.frames[0].t)return null;
   return track.at(t)
 }
 function validPose(a,previous,solids){
   if(!a||![a.x,a.y,a.z,a.t,a.height,a.pitch,a.yaw].every(Number.isFinite)||
     a.t<0||Math.abs(a.x)>29.001||Math.abs(a.z)>29.001||a.y<0||a.y>28||
     a.height<.56||a.height>1||Math.abs(a.pitch)>1.49||Math.abs(a.yaw)>1e6)return false;
   if(previous){
     const dt=Math.abs(a.t-previous.t)/1000;
     if(Math.hypot(a.x-previous.x,a.z-previous.z)>dt*32.5+.55||Math.abs(a.y-previous.y)>dt*36+.75)return false
   }
   return !solids.some(b=>a.y<b.scale.y-.01&&Math.abs(a.x-b.position.x)<b.scale.x/2+.30&&Math.abs(a.z-b.position.z)<b.scale.z/2+.30)
 }
 class Limiter{
   constructor(){this.reset()}
   reset(){this.serial=0;this.next=0;this.budget=0}
   accept(s,now){
     const w=weapons[s.weapon];
     if(!Number.isInteger(s.weapon)||!w||!Number.isSafeInteger(s.id)||s.id<=this.serial||
       !Number.isFinite(s.pose?.t)||s.pose.t+3<this.next||now+55<this.budget)return false;
     this.serial=s.id;this.next=s.pose.t+w.delay;
     this.budget=Math.max(now-25,this.budget)+w.delay;return true
   }
 }
 // Slabs are intersected analytically, independent of render meshes, visibility
 // and triangle winding. Cover wins equal-distance ties.
 function distance(center,size){
   shape.setFromCenterAndSize(center,size);
   if(shape.containsPoint(ray.origin))return 0;
   return ray.intersectBox(shape,point)?ray.origin.distanceTo(point):Infinity
 }
 function cover(origin,dir,solids,max){
   ray.set(origin,dir);
   for(const b of solids)max=Math.min(max,distance(b.position,b.scale));
   return max
 }
 function trace(origin,dir,target,solids){
   let d=cover(origin,dir,solids,100),part='',damage=0;
   // Rotate into the target's local space, preserving distances and slide height.
   ray.set(origin.clone().sub(xyz(target)).applyAxisAngle(up,-target.yaw),dir.clone().applyAxisAngle(up,-target.yaw));
   for(const [name,x,y,z,w,h,depth,value] of zones){
     const k=target.height;
     const near=distance(new V(x,y*k,z),new V(w,h*k,depth));
     if(near<d-.0001){d=near;part=name;damage=value}
   }
   return {part,damage,end:origin.clone().addScaledVector(dir,d)}
 }
 function resolve(from,to,weapon,solids){
   const eye=xyz(from);
   eye.y+=1.58-.73*(1-from.height)/.43;
   const dir=new V(0,0,-1).applyEuler(new T.Euler(from.pitch,from.yaw,0,'YXZ'));
   if(weapon){
     const center=xyz(to);center.y+=to.height;
     const delta=center.clone().sub(eye),d=delta.length();
     const hit=d<=weapons[weapon].reach&&delta.normalize().dot(dir)>(weapon===2?.08:.42)&&cover(eye,delta,solids,d)>=d;
     return {part:hit?'knife':'',damage:hit?(weapon===2?100:50):0,end:center}
   }
   if(from.third){
     const back=dir.clone().negate();back.y+=.26;back.normalize();
     const dist=Math.min(back.y<0?(eye.y-.35)/-back.y:5,Math.max(0,cover(eye,back,solids,4.6)-.22));
     const camera=eye.clone().addScaledVector(back,dist);
     const sight=trace(camera,dir,to,solids);if(!sight.damage)return sight;const aim=sight.end.sub(eye);
     if(aim.dot(dir)>0)dir.copy(aim.normalize())
   }
   return trace(eye,dir,to,solids)
 }
 return {Track,Limiter,rewind,validPose,resolve,weapons}
})();
