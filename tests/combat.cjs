// Run with node tests/combat.cjs. No additional dependencies.
const assert=require('node:assert/strict');
const T=require('../vendor/three.min.js'),V=T.Vector3;
const C=Function("T","V",require('fs').readFileSync(__dirname+'/../combat.js','utf8')+';return Combat')(T,V);
const shooter={t:1000,x:0,y:0,z:12,pitch:0,yaw:0,height:1},target={...shooter,z:-12,yaw:Math.PI};
const wall={position:new V(0,2,0),scale:new V(6,4,1)};
for(const third of [false,true]){
 for(const [h,part,damage] of [[1.62,'head',100],[1.03,'body',34],[.32,'legs',22],[2.5,'',0]]){
   const shot={...shooter,x:part==="legs"?.18:0,third,pitch:Math.atan((h-1.58-(third?1.1:0))/24)};
   const result=C.resolve(shot,target,0,[]);
   assert.equal(result.part,part);assert.equal(result.damage,damage);
   assert.equal(C.resolve(shot,target,0,[wall]).damage,0)
 }
}
assert.equal(C.resolve(shooter,{...target,height:.57},0,[]).damage,0);
assert.equal(C.resolve({...shooter,height:.57},{...target,height:.57},0,[]).damage,100);
assert.equal(C.resolve(shooter,target,1,[]).damage,0);
for(const [w,d] of [[1,50],[2,100]]){
 const a={...shooter,z:1.5},b={...target,z:-1.5};
 assert.equal(C.resolve(a,b,w,[]).damage,d);
 assert.equal(C.resolve(a,b,w,[wall]).damage,0);
 assert.equal(C.resolve({...a,yaw:Math.PI},b,w,[]).damage,0)
}
const track=new C.Track();
for(let i=0;i<10;i++)track.push({...target,t:900+i*20,x:(i-4.5)*.4},920+i*20);
assert.equal(track.push({...target,t:910},1110),false);
assert.equal(C.resolve(shooter,track.latest,0,[]).damage,0);
assert.equal(C.resolve(shooter,C.rewind(track,990,1100,80),0,[]).damage,100);
assert.equal(C.rewind(track,910,1200,400),null);
assert.equal(C.rewind(track,1090,1100,80),null);
assert.equal(C.rewind(track,910,1100,10),null);
assert.equal(C.validPose({...shooter,x:NaN},null,[]),false);
assert.equal(C.validPose({...shooter,z:0},null,[wall]),false);
assert.equal(C.validPose({...shooter,t:1010},target,[]),false);
const limit=new C.Limiter();
const shot={id:1,pose:shooter,weapon:0};
assert(limit.accept(shot,1000));assert(!limit.accept(shot,1400));
assert(!limit.accept({...shot,id:2,pose:{t:1050}},1400));
assert(!limit.accept({...shot,id:2,pose:{t:1200}},1001));
assert(limit.accept({...shot,id:2,pose:{t:1130}},1130));
assert(!limit.accept({...shot,id:3,pose:{t:1132},weapon:2},1400));
assert(!limit.accept({...shot,id:3,pose:{t:1632},weapon:3},1700));
console.log('PASS zones, cover, slide, third person, melee, lag compensation, rate and replay');


