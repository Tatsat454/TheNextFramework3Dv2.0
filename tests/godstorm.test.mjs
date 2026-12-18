import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createBattle, GATE, inCloud, REVEAL, FLIGHT } from "../src/world/godstorm/battle.js";
import { makeTitan, makeZeus, carvedMaterial } from "../src/world/godstorm/sculpt.js";
import { createDirector, performancePose, pickThrow } from "../src/world/godstorm/director.js";
import { createTerrain } from "../src/world/terrain.js";
import { createVehicle } from "../src/world/vehicle.js";
import { stormEffects } from "../src/world/godstorm/effects.js";
import { stormAudio } from "../src/world/godstorm/audio.js";

const terrain=createTerrain();
const frame=(battle,count,input={})=>{
  for(let i=0;i<count;i++) battle.tick(1/60,input);
};

test("the original UFO reaches the cloud by climbing and flying from spawn",async()=>{
  const {spawn}=terrain.features;
  const vehicle=await createVehicle({
    spawn:{x:spawn.x+2,z:spawn.z+5},heading:Math.PI,groundHeight:terrain.heightAt,terrain,
    colliders:[],particles:{emit(){}},
  });
  const move=(n,input)=>{for(let i=0;i<n;i++)vehicle.update(1/60,input,{heading:Math.PI});};
  assert.equal(inCloud(vehicle.position),false);
  assert.equal(vehicle.cycleRide().id,"ufo");
  assert.equal(inCloud(vehicle.position),false);
  move(85,{jump:true});
  move(25,{});
  assert.equal(inCloud(vehicle.position),false);
  move(76,{forward:true});
  assert.equal(inCloud(vehicle.position),true);
  assert.equal(inCloud({...GATE,y:terrain.heightAt(GATE.x,GATE.z)}),false);
  assert.equal(inCloud({...GATE,z:GATE.z+25}),false);
});

test("intro, skip and reduced motion all settle on the same idle battle camera",()=>{
  const b=createBattle(terrain.heightAt);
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
  assert.ok(b.titans.every(t=>t.y===terrain.heightAt(t.x,t.z) && t.y>0));
});
const throwAt=(b,target,core=true)=>{
  const point={x:target.x,y:target.y+11*target.size,z:target.z};
  frame(b,1,{aim:{target,point,core}});
};

test("an aimed throw leaves the hand, travels, lands once and only then reforms",()=>{
  const events=[];
  const b=createBattle(terrain.heightAt,id=>events.push(id));
  const hero=makeZeus(new T.Group(),carvedMaterial());
  b.reset(false);
  const target=b.titans[1];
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

test("manual aim uses the actual meshes, including an off-lock core and empty sky",()=>{
  const b=createBattle(terrain.heightAt);
  b.reset(false);
  const scene=new T.Group(),camera=new T.PerspectiveCamera(52,16/9,.1,1000);
  const actors=b.titans.map((t,i)=>makeTitan(scene,t,i));
  actors.forEach((a,i)=>a.pose(0,b.titans[i],0,b.player));
  createDirector(camera,terrain.heightAt).frame(b,0,0,false);
  const aim=actors[0].core.getWorldPosition(new T.Vector3()).project(camera);
  const shot=pickThrow(camera,actors,b.titans,aim.x,aim.y);
  assert.equal(shot.target,b.titans[0]);
  assert.ok(shot.core);
  const miss=pickThrow(camera,actors,b.titans,.93,.91);
  assert.equal(miss.target,null);
  frame(b,1,{aim:miss});
  frame(b,70);
  assert.ok(b.titans.every(t=>t.hp===t.max));
  frame(b,1,{aim:shot});
  frame(b,70);
  assert.equal(b.titans[0].hp,b.titans[0].max-2);
  assert.equal(b.selected,1);
});

test("a vertical dodge clears a meteor and empowers exactly one throw",()=>{
  const b=createBattle(terrain.heightAt);
  b.reset(false);
  frame(b,163,{forward:true});
  const y=b.incoming.y;
  frame(b,41,{up:true});
  assert.equal(b.incoming.y,y);
  frame(b,Math.ceil(FLIGHT*60));
  assert.equal(b.player.hp,3);
  assert.equal(b.player.charged,true);
  const target=b.titans[b.selected];
  throwAt(b,target,false);
  frame(b,64);
  assert.equal(target.hp,target.max-2);
  assert.equal(b.player.charged,false);
});

test("steep diving strike keeps the camera upright and recovers without repeating damage",()=>{
  for(const aspect of [16/9,390/844]) {
    const b=createBattle(terrain.heightAt);
    b.reset(false);
    b.select(2);
    Object.assign(b.player,{x:36,y:49,z:1});
    const camera=new T.PerspectiveCamera(52,aspect,.1,1000);
    const director=createDirector(camera,terrain.heightAt);
    director.frame(b,0,0,false);
    const target=b.titans[2],dir=new T.Vector3();
    for(let i=0;i<90;i++) {
      frame(b,1,{dive:true});
      director.frame(b,1/60,i/60,false);
      camera.getWorldDirection(dir);
      assert.ok(Math.abs(dir.y)<.81 && dir.z<0);
      const center=new T.Vector3(target.x,target.y+target.size*11,target.z).project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1 && center.z<1);
    }
    assert.equal(target.hp,target.max-4);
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
  const b=createBattle(terrain.heightAt,id=>events.push(id));
  for(const skip of [false,true]) {
    events.length=0;
    b.reset(false);
    for(let n=0;n<2400 && b.phase==="fight";n++){
      const input={fire:true};
      if(b.incoming) input[b.incoming.y<31?"up":"down"]=true;
      if(!b.attack && b.charge>=1) {
        const target=b.titans[b.selected];
        input.aim={target,core:true,point:{x:target.x,y:target.y+12,z:target.z}};
      }
      b.tick(1/60,input);
    }
    assert.equal(b.phase,"finale");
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

test("orbit movement respects the island boundary and changing locks ignores fallen Titans",()=>{
  const b=createBattle(terrain.heightAt);
  b.reset(false);
  b.select(0);
  for(let i=0;i<2;i++){
    frame(b,61,{fire:true});
    throwAt(b,b.titans[0]);
    frame(b,62);
  }
  assert.equal(b.selected,1);
  b.cycle();
  assert.equal(b.selected,2);
  b.cycle();
  assert.equal(b.selected,1);
  frame(b,202,{backward:true,down:true});
  assert.ok(b.player.z<=41 && b.player.y>=13);
});


test("Zeus and three Titans use finite arm pivots and bounded merged geometry",()=>{
  const scene=new T.Group();
  const hero=makeZeus(scene,carvedMaterial());
  const b=createBattle(terrain.heightAt);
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
  assert.ok(calls<=22 && faces<18000);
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
