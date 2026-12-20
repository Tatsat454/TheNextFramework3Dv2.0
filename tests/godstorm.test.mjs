import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createBattle, GATE, inCloud, REVEAL, FALL } from "../src/world/godstorm/battle.js";
import { makeTitan, makeZeus, carvedMaterial } from "../src/world/godstorm/sculpt.js";
import { createDirector, performancePose, pickThrow } from "../src/world/godstorm/director.js";
import { createTerrain } from "../src/world/terrain.js";
import { createVehicle } from "../src/world/vehicle.js";
import { stormEffects } from "../src/world/godstorm/effects.js";
import { stormAudio } from "../src/world/godstorm/audio.js";

import { danger, telegraph, OPEN } from "../src/world/godstorm/patterns.js";
import { createRealm, realmHeight } from "../src/world/godstorm/realm.js";
import { createHazards } from "../src/world/godstorm/hazards.js";

const terrain=createTerrain();
const frame=(battle,count,input={})=>{
  for(let i=0;i<count;i++) battle.tick(1/60,input);
};

test("the original UFO reaches the cloud by climbing and flying from spawn",async()=>{
  const {spawn}=terrain.features;
  const vehicle=await createVehicle({
    spawn:{x:spawn.x,z:spawn.z+5},heading:Math.PI,groundHeight:terrain.heightAt,terrain,
    colliders:[],particles:{emit(){}},
  });
  const heading=Math.atan2(GATE.x-vehicle.position.x,GATE.z-vehicle.position.z);
  const move=(n,input)=>{for(let i=0;i<n;i++)vehicle.update(1/60,input,{heading});};
  assert.equal(inCloud(vehicle.position),false);
  assert.equal(vehicle.cycleRide().id,"ufo");
  assert.equal(inCloud(vehicle.position),false);
  move(115,{jump:true});
  move(25,{});
  assert.equal(inCloud(vehicle.position),false);
  move(790,{forward:true});
  assert.equal(inCloud(vehicle.position),true);
  assert.equal(inCloud({...GATE,y:terrain.heightAt(GATE.x,GATE.z)}),false);
  assert.equal(inCloud({...GATE,z:GATE.z+25}),false);
});

test("intro, skip and reduced motion all settle on the same idle battle camera",()=>{
  const b=createBattle(realmHeight);
  frame(b,1,{skip:true});
  assert.equal(b.reveal,REVEAL);
  b.reset();
  assert.equal(b.attack,null);
  frame(b,420);
  assert.equal(b.phase,"fight");
  assert.equal(b.elapsed,0);
  assert.equal(b.incoming,null);
  b.reset(false);
  assert.equal(b.reveal,REVEAL);
  assert.equal(b.phase,"fight");
  assert.ok(b.titans.every(t=>t.y===realmHeight(t.x,t.z) && t.y>0));
});
const throwAt=(b,target,core=true)=>{
  const point={x:target.x,y:target.y+11*target.size,z:target.z};
  frame(b,1,{aim:{target,point,core}});
};

test("an aimed throw leaves the hand, travels, lands once and only then reforms",()=>{
  const events=[];
  const b=createBattle(realmHeight,id=>events.push(id));
  const hero=makeZeus(new T.Group(),carvedMaterial());
  b.reset(false);
  const target=b.titans[1];
  target.open=OPEN;
  b.nextShot=10;
  frame(b,62,{fire:true});
  assert.equal(b.charge,1);
  assert.equal(target.hp,target.max);
  throwAt(b,target);
  frame(b,12);
  hero.pose(0,performancePose(b,{}));
  const wind=hero.hand.getWorldPosition(new T.Vector3());
  assert.ok(hero.weapon.visible);
  frame(b,2);
  hero.pose(0,performancePose(b,{}));
  const release=hero.hand.getWorldPosition(new T.Vector3());
  assert.ok(release.y>3.6 && release.z>2,"bolt releases above the belt and in front of Zeus");
  assert.ok(wind.distanceTo(hero.hand.getWorldPosition(new T.Vector3()))>2);
  assert.equal(hero.weapon.visible,false);
  assert.equal(target.hp,target.max);
  assert.deepEqual(events,["charged","release"]);
  frame(b,45);
  hero.pose(0,performancePose(b,{}));
  assert.ok(hero.weapon.visible);
  assert.equal(target.hp,target.max-4);
  assert.deepEqual(events,["charged","release","strike"]);
});

test("manual aim uses the actual meshes, ignoring hidden dimensions and empty sky",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  const scene=new T.Group(),camera=new T.PerspectiveCamera(52,16/9,.1,1000);
  const actors=b.titans.map((t,i)=>makeTitan(scene,t,i));
  b.titans[1].open=3;
  b.nextShot=8;
  actors.forEach((a,i)=>a.pose(0,b.titans[i],null,b.player));
  actors[0].root.visible=actors[2].root.visible=false;
  createDirector(camera,realmHeight).frame(b,0,0,false);
  const aim=actors[1].core.getWorldPosition(new T.Vector3()).project(camera);
  const shot=pickThrow(camera,actors,b.titans,aim.x,aim.y);
  assert.equal(shot.target,b.titans[1]);
  assert.ok(shot.core);
  const miss=pickThrow(camera,actors,b.titans,.93,.91);
  assert.equal(miss.target,null);
  frame(b,1,{aim:miss});
  frame(b,70);
  assert.ok(b.titans.every(t=>t.hp===t.max));
  frame(b,1,{aim:shot});
  frame(b,70);
  assert.equal(b.titans[1].hp,b.titans[1].max-2);
  assert.equal(b.selected,1);
});

test("Atlas locks a boulder, blocks early shots and opens only after a dodge",()=>{
  const events=[];
  const b=createBattle(realmHeight,id=>events.push(id));
  b.reset(false);
  const target=b.titans[1];
  throwAt(b,target);
  frame(b,76);
  assert.equal(b.incoming.kind,"boulder");
  assert.equal(target.hp,target.max);
  assert.ok(events.includes("guard"));
  const y=b.incoming.y;
  frame(b,41,{right:true});
  assert.equal(b.incoming.y,y);
  frame(b,115);
  assert.equal(b.player.hp,3);
  assert.equal(b.player.charged,true);
  throwAt(b,target,false);
  frame(b,64);
  assert.equal(target.hp,target.max,"armor still protects limbs");
  assert.ok(events.includes("armor"));
  throwAt(b,target);
  frame(b,65);
  assert.equal(target.hp,target.max-3);
  assert.equal(target.open,0);
  assert.equal(b.player.charged,false);
});

test("steep diving strike keeps the camera upright and recovers without repeating damage",()=>{
  for(const aspect of [16/9,390/844]) {
    const b=createBattle(realmHeight);
    b.reset(false);
    b.selected=2;
    Object.assign(b.player,{x:0,y:49,z:-6});
    const camera=new T.PerspectiveCamera(52,aspect,.1,1000);
    const director=createDirector(camera,realmHeight);
    director.frame(b,0,0,false);
    const target=b.titans[2],dir=new T.Vector3();
    target.open=OPEN;
    for(let i=0;i<90;i++) {
      frame(b,1,{dive:true});
      director.frame(b,1/60,i/60,false);
      camera.getWorldDirection(dir);
      assert.ok(Math.abs(dir.y)<.81 && dir.z<0);
      const center=new T.Vector3(target.x,target.y+target.size*11,target.z).project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1 && center.z<1);
    }
    assert.equal(target.hp,target.max-3);
    assert.ok(b.diveWait>0 && !b.attack);
    assert.ok(b.player.y>35);
    const fov=camera.fov;
    director.impact(.8,true);
    director.frame(b,.08,2,false);
    assert.ok(camera.fov<fov);
    director.frame(b,.12,2.12,false);
    assert.equal(camera.fov,fov);
  }
});

test("a full round, last Titan finisher, skip, replay and idle defeat",()=>{
  const events=[];
  const b=createBattle(realmHeight,id=>events.push(id));
  for(const skip of [false,true]) {
    events.length=0;
    b.reset(false);
    for(let n=0;n<5400 && b.phase==="fight";n++){
      const input={fire:true};
      const s=b.incoming;
      if(s && danger(s,b.player)) {
        if(s.shape==="plane" || s.shape==="fan") input.dash=1;
        else input.right=true;
      }
      if(!b.attack && b.charge>=1 && b.titans[b.selected].open>0) {
        const target=b.titans[b.selected];
        input.aim={target,core:true,point:{x:target.x,y:target.y+12,z:target.z}};
      }
      b.tick(1/60,input);
    }
    assert.equal(b.phase,"finale");
    assert.equal(events.filter(e=>e==="rupture").length,2);
    assert.equal(b.incoming,null);
    assert.equal(b.player.hp,3);
    assert.ok(b.titans.every(t=>t.hp===0));
    frame(b,100);
    assert.equal(b.last.fall,0);
    assert.equal(events.filter(e=>e==="break").length,2);
    frame(b,skip?1:235,{skip});
    assert.equal(b.phase,"victory");
    assert.equal(b.last.fall,1);
    assert.equal(events.filter(e=>e==="break").length,3);
    assert.equal(events.filter(e=>e==="victory").length,1);
  }
  b.reset(false);
  assert.ok(b.titans.every(t=>t.hp===t.max && t.fall===0));
  assert.equal(b.combo,0);
  frame(b,1,{fire:true});
  frame(b,900);
  assert.equal(b.player.hp,0);
  assert.equal(b.phase,"defeat");
  b.reset(false);
  assert.equal(b.player.hp,3);
  assert.equal(b.attack,null);
  assert.equal(b.incoming,null);
});

test("crossing to Rime resets flight and ignores actions until the reveal ends",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  b.nextShot=30;
  b.titans[1].hp=3;
  b.titans[1].open=OPEN;
  frame(b,1,{dive:true});
  frame(b,50);
  assert.equal(b.falling,b.titans[1]);
  frame(b,Math.ceil(FALL*60));
  assert.equal(b.selected,2);
  assert.ok(b.crossing>0 && b.ultReady);
  frame(b,23,{dive:true,fire:true,dash:1});
  assert.equal(b.charge,0);
  assert.equal(b.attack,null);
  assert.equal(b.dash,null);
  frame(b,1,{skip:true});
  assert.equal(b.crossing,0);
  frame(b,202,{backward:true});
  assert.ok(b.player.z<=41 && b.player.y>=13);
});

test("Zeus and three Titans use finite arm pivots and bounded merged geometry",()=>{
  const scene=new T.Group();
  const hero=makeZeus(scene,carvedMaterial());
  const b=createBattle(realmHeight);
  const models=b.titans.map((t,i)=>makeTitan(scene,t,i));
  for(const t of [0,.25,.5,1]) {
    hero.pose(t,{wind:t,bank:t-.5});
    models.forEach((m,i)=>m.pose(t,b.titans[i],t));
    scene.updateMatrixWorld();
    assert.ok(hero.hand.getWorldPosition(new T.Vector3()).toArray().every(Number.isFinite));
  }
  let calls=0,faces=0;
  scene.traverse(o=>{
    if(!o.isMesh) return;
    calls++;
    faces+=(o.geometry.index?.count ?? o.geometry.attributes.position.count)/3;
    o.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
  });
  assert.ok(calls<=28 && faces<18000);
});

test("audio defaults to quiet when the island is muted and follows pause",()=>{
  const music={muted:true,paused:false};
  const s=stormAudio(music);
  assert.equal(s.audible,false);
  music.muted=false;
  assert.equal(s.audible,true);
  music.paused=true;
  assert.equal(s.audible,false);
  s.cue("strike");
  s.stop();
});

test("lightning flies in a straight line and holds its release orientation through impact",()=>{
  const stage=new T.Group(),hand=new T.Group(),weapon=new T.Group();
  weapon.name="Golden bolt";
  hand.add(weapon);
  const effects=stormEffects(stage,weapon);
  const missile=stage.getObjectByName("Golden bolt");
  const start=new T.Vector3(0,3,0);
  for(const [power,end] of [[0,[0,3,-50]],[1,[21,18,-36]],[2.4,[-16,-11,25]]]) {
    hand.rotation.set(.3,power,-.31);
    weapon.rotation.y=.15;
    weapon.scale.setScalar(1);
    const release=weapon.getWorldQuaternion(new T.Quaternion());
    // The rig hides the held weapon on the release frame.
    weapon.scale.setScalar(0);
    const target=new T.Vector3(...end);
    effects.launch(start,target,power);
    for(const u of [0,.1,.25,.5,.75,.99]) {
      hand.rotation.y+=.4;
      effects.update(1/60,u,u,false,0);
      assert.ok(missile.visible);
      assert.ok(missile.position.distanceTo(start.clone().lerp(target,u))<1e-6);
      assert.ok(release.angleTo(missile.quaternion)<1e-6);
    }
    effects.update(1/60,1,1,false,0);
    assert.equal(missile.visible,false);
  }
});
test("attack volumes have distinct safe routes and use fixed marks",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  const {player:p,titans:[cinder,atlas,rime]}=b;
  const rise={...p,y:p.y+14},strafe={...p,x:p.x+24};
  const rock=telegraph(atlas,p),wave=telegraph(atlas,p),fist=telegraph(atlas,p,true);
  const salvo=telegraph(cinder,p),vent=telegraph(cinder,p),rush=telegraph(cinder,p,true);
  const spears=telegraph(rime,p),cage=telegraph(rime,p);
  const moves=[rock,wave,fist,salvo,vent,rush,spears,cage];
  assert.equal(new Set(moves.map(s=>s.kind)).size,8);
  for(const s of moves) {
    assert.ok(danger(s,p));
    assert.equal(danger(s,rise),s.shape==="column");
    assert.equal(danger(s,strafe),s.shape==="plane");
    assert.ok(s.duration>s.tell && s.tell>.8);
  }
  assert.ok(danger(spears,{...p,x:p.x+10*spears.dz,z:p.z-10*spears.dx}));
  p.y+=14;
  assert.equal(rock.y,23);
  assert.equal(danger(rock,p),false);
});

test("a wounded boss must finish its combo before the counter window opens",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  const t=b.titans[1];
  t.hp=4;
  frame(b,68,{fire:true});
  assert.equal(b.incoming.kind,"boulder");
  frame(b,147,{right:true});
  assert.ok(b.followUp && !b.incoming);
  frame(b,24);
  assert.equal(b.incoming.kind,"fist");
  assert.equal(t.open,0);
  frame(b,130,{left:true});
  assert.ok(t.open>0);
  assert.equal(b.player.hp,3);
  frame(b,Math.ceil(OPEN*60));
  assert.equal(t.open,0);
  assert.equal(b.player.charged,false);
  b.reset(false);
  assert.ok(b.titans.every(a=>!a.open&&!a.rebound&&!a.turn));
});

test("a killing blow retires the attack and keeps the camera on the collapse",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  const t=b.titans[1];
  t.hp=1;
  t.open=1;
  b.nextShot=0;
  frame(b,1,{fire:true});
  assert.equal(b.incoming.from,t);
  throwAt(b,t);
  frame(b,54);
  assert.equal(b.falling,t);
  assert.equal(b.incoming,null);
  assert.equal(b.selected,1);
  frame(b,116);
  assert.equal(t.fall,1);
  assert.equal(b.player.hp,3);
  assert.equal(b.selected,2);
});

test("realm, attacks and elemental deaths stay finite and reuse their meshes",()=>{
  const b=createBattle(realmHeight),scene=new T.Group();
  b.reset(false);
  const camera=new T.PerspectiveCamera(52,16/9,.1,1000);
  const update=createRealm(scene),hazards=createHazards(scene);
  const actors=b.titans.map((t,i)=>makeTitan(scene,t,i));
  const count=scene.children.length;
  const poses=[];
  b.titans.forEach((t,i)=>{
    assert.equal(t.y,realmHeight(t.x,t.z));
    const actor=actors[i];
    for(let n=0;n<3;n++){
      const s=telegraph(t,b.player,n===2);
      for(const f of [0,.22,.5,.68,.995]){
        s.age=f*s.duration;
        actor.pose(s.age,t,s,b.player);
        hazards(s,b.player,actor,s.age);
        update(s.age,camera,0,b.titans,i);
        for(const other of b.titans) assert.equal(scene.getObjectByName(other.realm).visible,other===t);
        scene.updateMatrixWorld();
        scene.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
      }
    }
    t.hp=0;
    t.fall=.58;
    actor.pose(4,t,null,b.player);
    poses.push(actor.core.getWorldPosition(new T.Vector3()).y.toFixed(1));
    t.fall=1;
    actor.pose(5,t,null,b.player);
    assert.equal(actor.root.visible,false);
  });
  assert.equal(new Set(poses).size,3);
  assert.equal(scene.children.length,count);
  b.reset(false);
  actors.forEach((a,i)=>{
    a.pose(0,b.titans[i],null,b.player);
    assert.ok(a.root.visible);
    assert.equal(a.root.scale.x,b.titans[i].size);
  });
});
test("two nearby taps dash once, while single taps, charged releases and drags throw",async()=>{
  const {tapGesture}=await import("../src/world/godstorm/taps.js");
  for(const pointerType of ["mouse","touch"]) {
    const g=tapGesture();
    const e=(timeStamp,clientX=110)=>({timeStamp,clientX,clientY:44,pointerType});
    const shot={point:{x:0,y:30,z:-24},power:0};
    assert.equal(g.start(e(10)),false);
    assert.equal(g.finish(e(62),shot),null);
    assert.equal(g.flush(130),null);
    assert.equal(g.start(e(192,114)),true);
    assert.equal(g.flush(560),null);
    assert.equal(g.start(e(604)),false);
    g.finish(e(670),shot);
    assert.equal(g.flush(930),shot);
    assert.equal(g.flush(960),null);
    g.start(e(1100));
    assert.equal(g.finish(e(2130),shot),shot);
    g.start(e(2400));
    assert.equal(g.finish(e(2440,145),shot),shot);
    g.start(e(2600));
    g.finish(e(2630),shot);
    g.reset();
    assert.equal(g.flush(3000),null);
  }
});

test("perfect dodges need danger and late timing, and dash cooldown prevents repeats",()=>{
  for(const [time,safe,perfect] of [[.12,false,true],[.37,false,false],[.12,true,false]]) {
    const b=createBattle(realmHeight);
    b.reset(false);
    frame(b,68,{fire:true});
    b.incoming.age=b.incoming.duration-time;
    if(safe) b.player.y+=12;
    frame(b,1,{dash:-1});
    assert.equal(!!b.slow,perfect);
    assert.equal(b.perfects,Number(perfect));
    frame(b,35,{dash:-1});
    assert.equal(b.player.hp,3);
    assert.equal(b.dash,null);
    assert.equal(b.slow,0);
    assert.ok(b.dashWait>0);
    assert.ok(Math.abs(b.player.x+17)<1e-5);
    assert.ok(b.titans[b.selected].open>0);
    b.reset(false);
    assert.equal(b.dashWait,0);
    assert.equal(b.perfects,0);
  }
});

test("a complete dash and Stormcall run visits one dimension at a time and earns the heal",()=>{
  const events=[];
  const b=createBattle(realmHeight,(id,t)=>events.push([id,t?.name]));
  b.reset(false);
  frame(b,1,{ultimate:true});
  assert.equal(b.attack,null);
  let healed=false;
  for(let n=0;n<5000 && b.phase!=="victory";n++) {
    const t=b.titans[b.selected],s=b.incoming;
    const input={fire:true};
    if(b.crossing || b.falling) {
      assert.equal(s,null);
    } else if(s && danger(s,b.player) && s.duration-s.age<.17 && !b.dashWait) {
      input.dash=b.player.x>0?-1:1;
    } else if(t.open>0 && !b.attack && !b.dash) {
      if(b.ultReady) {
        if(b.round===2) b.player.hp=2;
        input.ultimate=true;
      } else if(b.charge>=1) input.aim={target:t,core:true,point:{x:t.x,y:t.y+10,z:t.z}};
    }
    b.tick(1/60,input);
    if(b.round===2 && !b.ultReady && b.player.hp===3) healed=true;
  }
  assert.equal(b.phase,"victory");
  assert.equal(healed,true);
  assert.deepEqual(events.filter(([id])=>id==="arrive").map(e=>e[1]),["Rime","Cinder"]);
  assert.deepEqual(events.filter(([id])=>id==="ultimate").map(e=>e[1]),["Rime","Cinder"]);
  assert.equal(events.filter(([id])=>id==="hit").length,0);
  assert.ok(b.perfects>=7);
  b.reset(false);
  assert.equal(b.round,0);
  assert.equal(b.ultReady,false);
  assert.equal(b.selected,1);
});

test("Stormcall cannot spend a charge against armor, or hit twice",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  b.round=1;
  b.selected=2;
  b.ultReady=true;
  const t=b.titans[b.selected];
  frame(b,1,{ultimate:true});
  assert.equal(b.ultReady,true);
  t.open=OPEN;
  b.nextShot=9;
  frame(b,1,{ultimate:true});
  assert.equal(b.ultReady,false);
  assert.equal(b.attack.kind,"ultimate");
  frame(b,110,{ultimate:true});
  assert.equal(t.hp,t.max-6);
  assert.equal(t.open,0);
  assert.equal(b.attack,null);
});

test("a manual throw released during bolt recovery fires once with its original aim",()=>{
  const events=[];
  const b=createBattle(realmHeight,(id,a)=>{ if(id==="release") events.push(a.point); });
  b.reset(false);
  b.nextShot=10;
  const t=b.titans[b.selected];
  throwAt(b,t);
  frame(b,40);
  assert.ok(b.attack.landed);
  const first=b.attack;
  const point={x:17,y:18,z:-34};
  frame(b,1,{aim:{target:null,point,core:false,power:0}});
  assert.equal(b.attack,first);
  frame(b,90);
  assert.deepEqual(events,[first.point,point]);
  assert.equal(b.attack,null);
  assert.equal(t.hp,t.max);
});

test("Zeus leads climbs with his throwing arm and banks only for lateral dodges",()=>{
  const hero=makeZeus(new T.Group(),carvedMaterial());
  const b=createBattle(realmHeight);
  function pose(input,altitude=23,wave=false){
    b.reset(false);
    b.player.y=altitude;
    if(wave) {
      b.titans[1].turn=1;
      b.incoming=telegraph(b.titans[1],b.player);
    }
    frame(b,9,input);
    const motion=performancePose(b,{});
    hero.pose(0,motion);
    return {...motion,hand:hero.hand.getWorldPosition(new T.Vector3())};
  }
  const up=pose({forward:true},13), down=pose({forward:true},47);
  assert.ok(up.hand.y>down.hand.y+1);
  for(const sign of [-1,1]){
    const vertical=pose({dash:sign},sign>0?23:40,true);
    assert.equal(Math.abs(vertical.bank),0);
    assert.ok(sign*vertical.climb>1);
    const side=pose({dash:sign});
    assert.ok(sign*side.bank>1);
    assert.equal(side.climb,0);
    const forward=pose({dash:sign,forward:sign>0,backward:sign<0});
    assert.ok(sign*forward.fly>1);
    assert.ok(Math.abs(forward.bank)<.001);
  }
});

test("a buffered throw never survives a battle reset",()=>{
  const b=createBattle(realmHeight);
  b.reset(false);
  const t=b.titans[b.selected];
  throwAt(b,t);
  frame(b,40);
  throwAt(b,t);
  assert.ok(b.attack.follow);
  b.reset(false);
  frame(b,60,{forward:true});
  assert.equal(b.attack,null);
});
test("Zeus tracks distance and levels out at the target without altitude input",()=>{
  const b=createBattle(realmHeight);
  for(const [index,t] of b.titans.entries()){
    b.reset(false);
    b.selected=index;
    b.nextShot=100;
    const p=b.player;
    frame(b,120,{backward:true});
    const far=p.y;
    frame(b,150,{forward:true});
    assert.ok(p.y>far+6);
    t.open=OPEN;
    frame(b,100);
    assert.ok(Math.abs(p.y+4-t.y-11*t.size)<.1);
    assert.ok(Math.abs(p.vy)<.1);
    assert.equal(b.selected,index);
    assert.equal(t.hp,t.max);
  }
});

test("an automatic climb never dodges for an idle player, a steered dash clears every wave and volley",()=>{
  const b=createBattle(realmHeight);
  for(const [index,t] of b.titans.entries()) for(const y of [15,26,43]) for(const evade of [false,true]){
    b.reset(false);
    b.selected=index;
    b.started=true;
    b.nextShot=0;
    t.turn=index===1?1:0;
    b.player.y=y;
    frame(b,1);
    const shot=b.incoming;
    assert.ok(["quake","ice","salvo"].includes(shot.kind));
    frame(b,50);
    assert.ok(danger(shot,b.player));
    if(evade) frame(b,1,{right:true,dash:1});
    frame(b,30);
    if(evade) {
      assert.ok(b.player.x>6);
      assert.ok((b.player.y-shot.y)*(shot.y>31?-1:1)>shot.radius);
      assert.equal(danger(shot,b.player),false);
    }
    frame(b,Math.ceil((shot.duration-shot.age)*60)+1);
    assert.equal(b.player.hp,evade?3:2);
    assert.equal(t.open>0,evade);
    assert.ok(b.player.y>=13 && b.player.y<=49);
  }
});

test("wide and portrait chase cameras keep every actual core in range during automatic flight",()=>{
  const scene=new T.Group(),b=createBattle(realmHeight);
  const actors=b.titans.map((t,i)=>makeTitan(scene,t,i));
  for(const aspect of [16/9,390/844]){
    const camera=new T.PerspectiveCamera(52,aspect,.5,2400);
    const director=createDirector(camera,realmHeight);
    for(const [i,t] of b.titans.entries()){
      b.reset(false);
      b.selected=i;
      actors.forEach((a,k)=>a.root.visible=k===i);
      t.open=OPEN;
      b.nextShot=10;
      b.player.y=i===1?15:42;
      for(let n=0;n<180;n++) {
        frame(b,1,{forward:n<83,right:n>=83});
        director.frame(b,n?1/60:0,n/60,false);
        if(n%6) continue;
        actors[i].pose(n/60,t,null,b.player);
        const spot=actors[i].core.getWorldPosition(new T.Vector3()).project(camera);
        assert.ok(spot.z<1 && Math.abs(spot.x)<.75 && Math.abs(spot.y)<.75);
        assert.ok(pickThrow(camera,actors,b.titans,spot.x,spot.y).core);
        assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
      }
    }
  }
});

test("the final storm uses the altar once, clears on skip and respects reduced motion",async()=>{
  const {createSmite}=await import("../src/world/godstorm/smite.js");
  const scene=new T.Group(),update=createSmite(scene),b=createBattle(realmHeight);
  const root=scene.getObjectByName("Olympian thunder");
  const count=root.children.length;
  Object.assign(b,{phase:"finale",last:b.titans[0],finish:2.9});
  update(b,false);
  assert.equal(root.visible,true);
  assert.equal(root.position.z,b.last.z);
  scene.updateMatrixWorld();
  scene.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  update(b,true);
  assert.equal(root.visible,false);
  b.tick(0,{skip:true});
  update(b,false);
  assert.equal(root.visible,false);
  b.reset(false);
  update(b,false);
  assert.equal(root.children.length,count);
});
