import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createBattle, rank, GATE, inCloud, REVEAL, FALL, HEARTS, AID, ROAR, WIND, DASH_WAIT, REFUND } from "../src/world/godstorm/battle.js";
import { makeZeus, carvedMaterial } from "../src/world/godstorm/sculpt.js";
import { makeTitan } from "../src/world/godstorm/titans.js";
import { createDirector, performancePose, pickThrow } from "../src/world/godstorm/director.js";
import { createTerrain } from "../src/world/terrain.js";
import { createVehicle } from "../src/world/vehicle.js";
import { stormEffects } from "../src/world/godstorm/effects.js";
import { LINES, stormAudio } from "../src/world/godstorm/audio.js";
import { acting, canReturn, danger, impact, lateral, nextTurn, path, telegraph, warning, CEILING, FLOOR, OPEN, RANGE } from "../src/world/godstorm/patterns.js";
import { createRealm, realmHeight } from "../src/world/godstorm/realm.js";
import { createHazards } from "../src/world/godstorm/hazards.js";

const terrain=createTerrain();
const frame=(battle,count,input={})=>{
  for(let i=0;i<count;i++) battle.tick(1/60,input);
};
const aimAt=(t,core=true)=>({target:t,core,point:{x:t.x,y:t.y+t.size*11,z:t.z}});
// A started fight with the Titan holding still, unless a test gives it an attack.
function duel(round=0,event) {
  const b=createBattle(realmHeight,event);
  b.reset(false,round);
  Object.assign(b,{started:true,nextTurn:1e9});
  return {b,t:b.titans[b.selected],p:b.player};
}
function attack(b,kind,options) {
  const s=telegraph(b.titans[b.selected],b.player,kind,options);
  b.shots.push(s);
  return s;
}
const KINDS={1:["boulder","quake","fist"],2:["ice","wisps","ray","blizzard","zero"],0:["salvo","eruption","rush","embers","breath","nova"]};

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

test("intro, skip and reduced motion all settle on the same idle battle",()=>{
  const b=createBattle(realmHeight);
  frame(b,1,{skip:true});
  assert.equal(b.reveal,REVEAL);
  b.reset();
  frame(b,420);
  assert.equal(b.phase,"fight");
  assert.equal(b.elapsed,0,"Atlas waits for the first move");
  assert.equal(b.shots.length,0);
  b.reset(false);
  assert.equal(b.phase,"fight");
  assert.ok(b.titans.every(t=>t.y===realmHeight(t.x,t.z) && t.y>0));
});

test("holding fire throws a steady stream that always does something",()=>{
  const events=[],{b,t}=duel(0,(id,who,damage)=>events.push([id,damage]));
  const hero=makeZeus(new T.Group(),carvedMaterial());
  frame(b,Math.ceil(WIND*60)-1,{fire:true,aim:aimAt(t,false)});
  hero.pose(0,performancePose(b,{}));
  assert.ok(hero.weapon.visible);
  frame(b,2,{fire:true,aim:aimAt(t,false)});
  hero.pose(0,performancePose(b,{}));
  const release=hero.hand.getWorldPosition(new T.Vector3());
  assert.ok(release.y>3.6 && release.z>2,"bolts leave above the belt and in front of Zeus");
  assert.equal(t.hp,t.max,"and still have to travel");
  frame(b,120,{fire:true,aim:aimAt(t,false)});
  const thrown=events.filter(e=>e[0]==="release").length;
  assert.ok(thrown>=7 && thrown<=9);
  assert.ok(t.hp<t.max && t.stagger>0,"armour takes chip damage and builds stagger");
  frame(b,60);
  assert.equal(b.bolts.length,0);
  assert.equal(events.filter(e=>e[0]==="strike").length,events.filter(e=>e[0]==="release").length);
});

test("filling the stagger bar opens the core for many hits, then it closes",()=>{
  const events=[],{b,t}=duel(0,id=>events.push(id));
  t.stagger=99;
  attack(b,"boulder");
  frame(b,30,{fire:true,aim:aimAt(t)});
  assert.ok(t.open>0);
  assert.equal(b.shots.length,0,"staggering also cancels the attack");
  const before=t.hp;
  frame(b,120,{fire:true,aim:aimAt(t)});
  assert.ok(before-t.hp>=30,"six or more core hits in two seconds");
  assert.ok(t.open>0);
  const closed=before-t.hp;
  frame(b,Math.ceil(OPEN*60));
  assert.equal(t.open,0);
  assert.equal(t.stagger,0);
  assert.ok(events.includes("recover"));
  const armoured=t.hp;
  frame(b,120,{fire:true,aim:aimAt(t)});
  assert.ok(armoured-t.hp<closed/2,"the core is worth waiting for");
});

test("every attack hits a player who stays put and has a way out",()=>{
  const ways={up:{up:true},down:{down:true},left:{left:true},right:{right:true}};
  for(const round of [0,1,2]) for(const kind of KINDS[[1,2,0][round]]) {
    const run=input=>{
      const {b,p}=duel(round);
      const s=attack(b,kind);
      for(let i=0;i<60*9 && (b.shots.length || i<2);i++) b.tick(1/60,typeof input==="function"?input(s,p,b):s.age>=s.lock?input:{});
      return HEARTS-p.hp;
    };
    assert.ok(run({})>=1,kind+" punishes standing still");
    if(["wisps","embers"].includes(kind)) {
      const shooter=(s,p,b)=>{
        const orb=b.shots.filter(o=>o.shape==="orb").sort((x,y)=>impact(x,p)-impact(y,p))[0];
        return orb?{fire:true,left:true,aim:{shot:orb,target:null,core:false,point:{x:orb.x,y:orb.y,z:orb.z}}}:{};
      };
      assert.ok(run(shooter)<=1,kind+" can be shot down");
    } else if(["zero","nova"].includes(kind)) {
      const seek=(s,p)=>({right:lateral(s,p)<-1,left:lateral(s,p)>1,up:p.y<s.y-1,down:p.y>s.y+1});
      assert.equal(run(seek),0,kind+" has a reachable safe ring");
    } else assert.ok(Object.values(ways).some(way=>run(way)===0),kind+" can be flown out of after it locks");
  }
});

test("marks follow Zeus until they lock, and a leading mark is beaten by turning back",()=>{
  const {b,p}=duel(0);
  const s=attack(b,"fist");
  while(s.age<s.lock) b.tick(1/60,{right:true});
  assert.ok(Math.abs(lateral(s,p))<4,"it kept up");
  const spot=s.angle;
  frame(b,20,{right:true});
  assert.equal(s.angle,spot,"and then stayed where it was");
  const outcome=second=>{
    const {b,p}=duel(0);
    const s=attack(b,"fist",{lead:1});
    frame(b,20,{right:true});
    while(b.shots.length) b.tick(1/60,s.age<s.lock?{right:true}:second);
    return p.hp;
  };
  assert.equal(outcome({right:true}),HEARTS-1);
  assert.equal(outcome({left:true}),HEARTS);
});

test("a dash passes through an impact, and a late one slows time and overcharges",()=>{
  for(const [left,dodges,perfect] of [[.12,true,true],[.9,false,false]]) {
    const {b,t,p}=duel(0);
    const s=attack(b,"quake");
    Object.assign(s,{age:s.duration-left,lock:0});
    const stagger=t.stagger;
    // Sideways never leaves a shockwave. Only the dash itself can save Zeus.
    frame(b,1,{dash:1,right:true});
    assert.equal(b.perfects,Number(perfect));
    assert.equal(b.slow>0,perfect);
    assert.equal(b.overcharge>0,perfect);
    assert.equal(b.dashWait,perfect?REFUND:DASH_WAIT,"a perfect dodge is ready again sooner");
    frame(b,70);
    assert.equal(p.hp,dodges?HEARTS:HEARTS-1);
    assert.equal(t.stagger>stagger,dodges);
  }
  const {b}=duel(0);
  frame(b,1,{dash:1,right:true});
  const first=b.dash;
  frame(b,10,{dash:1,left:true});
  assert.equal(b.dash,first,"the cooldown stops a second dash");
  frame(b,Math.ceil(DASH_WAIT*60)-10);
  frame(b,1,{dash:1,left:true});
  assert.ok(b.dash && b.dash!==first);
});

test("circling without looking loses to every Titan",()=>{
  for(const round of [0,1,2]) for(const side of ["left","right"]) {
    const b=createBattle(realmHeight);
    b.reset(false,round);
    const t=b.titans[b.selected];
    for(let i=0;i<60*120 && t.hp && b.phase==="fight";i++) b.tick(1/60,{fire:true,[side]:true,aim:aimAt(t)});
    assert.equal(b.phase,"defeat",t.name+" catches a player holding "+side);
  }
});

test("a boulder can be shot back at Atlas for damage and stagger",()=>{
  const events=[],{b,t,p}=duel(0,id=>events.push(id));
  const s=attack(b,"boulder");
  const aim=()=>({shot:s,target:null,core:false,point:{...path(s)}});
  frame(b,10,{fire:true,aim:aim()});
  assert.equal(canReturn(s),false);
  while(!canReturn(s)) b.tick(1/60);
  const hp=t.hp;
  for(let i=0;i<120 && b.shots.length;i++) b.tick(1/60,{fire:true,aim:aim()});
  frame(b,45);
  assert.equal(b.reflects,1);
  assert.ok(events.includes("crack") && events.includes("returned"));
  assert.ok(hp-t.hp>=22 && t.stagger>30);
  assert.equal(p.hp,HEARTS);
});

test("half health starts a second phase with its own turns",()=>{
  const events=[],{b,t}=duel(0,id=>events.push(id));
  const first=[0,1,2,3,4].map(()=>nextTurn(t).map(s=>s.kind).join());
  t.turn=0;
  t.hp=t.max/2+1;
  attack(b,"quake");
  frame(b,30,{fire:true,aim:aimAt(t)});
  assert.equal(t.rage,true);
  assert.ok(t.roar>0);
  assert.equal(b.shots.length,0);
  const hp=t.hp;
  frame(b,30,{fire:true,aim:aimAt(t)});
  assert.equal(t.hp,hp,"no free damage during the roar");
  frame(b,Math.ceil(ROAR*60),{fire:true,aim:aimAt(t)});
  assert.ok(t.hp<hp);
  t.turn=0;
  const second=[0,1,2,3].map(()=>nextTurn(t).map(s=>s.kind).join());
  assert.notDeepEqual(first.slice(0,4),second);
  assert.equal(events.filter(e=>e==="enrage").length,1);
});

test("Stormcall unlocks after Atlas, clears the sky, refills by fighting and later heals",()=>{
  const none=duel(0);
  frame(none.b,2,{ultimate:true});
  assert.equal(none.b.attack,null);
  const {b,t,p}=duel(2);
  p.hp=2;
  attack(b,"eruption");
  attack(b,"breath");
  frame(b,1,{ultimate:true});
  assert.equal(b.attack.kind,"ultimate");
  assert.equal(b.shots.length,0);
  frame(b,80,{ultimate:true});
  assert.equal(p.hp,3);
  assert.equal(t.hp,t.max-42);
  assert.equal(b.ultReady,false);
  assert.equal(b.attack,null);
  let n=0;
  while(!b.ultReady && n++<60*120) { t.hp=t.max;p.hp=3;b.tick(1/60,{fire:true,aim:aimAt(t)}); }
  assert.ok(b.ultReady && n>60*10);
});

test("a dive is safe on the way in, hits once and returns to the wall",()=>{
  for(const aspect of [16/9,390/844]) {
    const {b,t,p}=duel(1);
    p.y=CEILING;
    t.open=OPEN;
    const camera=new T.PerspectiveCamera(52,aspect,.1,1000);
    const director=createDirector(camera,realmHeight),dir=new T.Vector3();
    director.frame(b,0,0,false);
    for(let i=0;i<76;i++) {
      frame(b,1,{dive:true});
      if(i===10) Object.assign(attack(b,"ice"),{age:1.5,lock:0,y:p.y});
      director.frame(b,1/60,i/60,false);
      camera.getWorldDirection(dir);
      assert.ok(Math.abs(dir.y)<.85 && dir.z<0);
      const center=new T.Vector3(t.x,t.y+t.size*11,t.z).project(camera);
      assert.ok(Math.abs(center.x)<1 && Math.abs(center.y)<1 && center.z<1);
    }
    assert.equal(t.hp,t.max-34);
    assert.equal(p.hp,HEARTS);
    assert.ok(b.diveWait>0 && !b.attack);
    frame(b,120);
    assert.ok(Math.abs(Math.hypot(p.x-t.x,p.z-t.z)-RANGE)<.5);
  }
});

test("Zeus can circle the whole Titan and never leaves the wall",()=>{
  const {b,t,p}=duel(0);
  let lowest=99,highest=0,back=false;
  for(let i=0;i<60*16;i++) {
    b.tick(1/60,{right:true,up:i%200<100,down:i%200>=100,dash:i%50===0?1:0});
    lowest=Math.min(lowest,p.y);highest=Math.max(highest,p.y);
    back||=p.z<t.z-RANGE*.9;
    assert.ok(Math.abs(Math.hypot(p.x-t.x,p.z-t.z)-RANGE)<1);
  }
  assert.ok(back);
  assert.ok(lowest>=FLOOR && highest<=CEILING && highest-lowest>25);
});

test("defeat keeps your place, the clock and lends a hand",()=>{
  const {b,p}=duel(1);
  b.nextTurn=0;
  b.tick(1/60,{fire:true});
  frame(b,60*60);
  assert.equal(b.phase,"defeat");
  assert.equal(p.hp,0);
  const {elapsed,hurts}=b;
  for(let n=1;n<=AID+1;n++) {
    b.retry();
    assert.equal(b.phase,"fight");
    assert.equal(b.round,1);
    assert.equal(b.titans[1].hp,0,"Atlas stays beaten");
    assert.equal(p.hp,HEARTS+Math.min(n,AID));
  }
  assert.equal(b.elapsed,elapsed);
  assert.equal(b.hurts,hurts);
  b.reset(false);
  assert.equal(p.hp,HEARTS);
  assert.equal(b.elapsed+b.hurts+b.falls+b.round,0);
});

// Scripted players. They see what a person sees: where the marks are and when.
function play(skill,seed) {
  let r=seed;
  const rnd=()=>(r=(r*16807)%2147483647)/2147483647,events=[],seen=new Map();
  const b=createBattle(realmHeight,(id,t)=>events.push([id,t?.name]));
  b.reset(false);
  for(let n=0;n<60*900 && b.phase!=="victory";n++) {
    if(b.phase==="defeat") { b.retry();seen.clear(); }
    const p=b.player,t=b.titans[b.selected],input={fire:true};
    const loose=b.shots.find(s=>s.shape==="orb" || canReturn(s));
    input.aim=loose && (loose.chosen??=rnd()<skill.shoot)?
      {shot:loose,target:null,core:false,point:{x:loose.x,y:loose.y,z:loose.z}}:
      {...aimAt(t,rnd()<skill.core),target:rnd()<skill.aim?t:null};
    for(const s of b.shots.filter(s=>s.shape!=="swarm").sort((a,c)=>impact(a,p)-impact(c,p))) {
      if(!seen.has(s)) seen.set(s,{at:b.elapsed+skill.delay*(.7+.6*rnd()),ok:rnd()<skill.read,dir:rnd()<.5?-1:1});
      const k=seen.get(s);
      if(!k.ok || b.elapsed<k.at || s.age<s.lock*.9 || (!danger(s,p) && s.shape!=="orb")) continue;
      if(skill.dash && impact(s,p)<.22) input.dash=k.dir;
      const lat=lateral(s,p);
      if(s.shape==="plane" || s.shape==="beam" || (s.shape==="fan" && Math.abs(s.tilt)<.5)) input[(p.y>=s.y?p.y<46:p.y<=15)?"up":"down"]=true;
      else if(s.shape==="refuge") Object.assign(input,{right:lat<-2,left:lat>2,up:p.y<s.y-2,down:p.y>s.y+2});
      else input[s.shape==="orb" || Math.abs(lat)<.5?k.dir>0?"right":"left":lat>0?"right":"left"]=true;
      break;
    }
    input.dive=skill.dive && t.open>1;
    input.ultimate=b.ultReady && rnd()<skill.storm;
    b.tick(1/60,input);
    assert.ok([p.x,p.y,p.z].every(Number.isFinite) && p.y>=FLOOR-1e-6);
  }
  return {b,events};
}
const beginner={delay:.55,read:.6,aim:.75,core:.3,shoot:.3,storm:.002};
const average={delay:.4,read:.8,aim:.88,core:.6,shoot:.6,storm:.01,dive:true};
const expert={delay:.28,read:.95,aim:.95,core:.8,shoot:.9,storm:.02,dive:true,dash:true};

test("beginners, average players and experts all finish, at their own pace",()=>{
  const results=[beginner,average,expert].map(skill=>[11,222,3333].map(seed=>play(skill,seed)));
  for(const {b,events} of results.flat()) {
    assert.equal(b.phase,"victory");
    assert.deepEqual(events.filter(([id])=>id==="arrive").map(e=>e[1]),["Rime","Cinder"]);
    assert.equal(events.filter(([id])=>id==="enrage").length>=3,true);
    assert.equal(events.filter(([id])=>id==="finale").length,1);
    assert.ok(b.titans.every(t=>t.hp===0 && t.fall===1));
  }
  const mean=(list,f)=>list.reduce((n,x)=>n+f(x.b),0)/list.length;
  const [slow,middle,fast]=results.map(list=>mean(list,b=>b.elapsed));
  assert.ok(slow>middle && middle>fast);
  assert.ok(middle>100 && middle<300,"two to five minutes for an average run");
  assert.ok(mean(results[1],b=>b.falls)<=2);
  assert.ok(results[2].every(({b})=>["S","A"].includes(rank(b))));
});

test("the finale falls once, can be skipped and replays from a clean slate",()=>{
  const events=[],{b,t}=duel(2,id=>events.push(id));
  t.rage=true;
  t.hp=1;
  frame(b,40,{fire:true,aim:aimAt(t)});
  assert.equal(b.phase,"finale");
  frame(b,60);
  assert.equal(t.fall,0);
  frame(b,1,{skip:true});
  assert.equal(b.phase,"victory");
  assert.equal(t.fall,1);
  assert.equal(events.filter(e=>e==="break").length,1);
  assert.equal(events.filter(e=>e==="victory").length,1);
  b.reset(false);
  assert.ok(b.titans.every(a=>a.hp===a.max && a.fall===0 && !a.rage && !a.stagger));
  assert.equal(b.round,0);
});

test("a beaten Titan collapses, then the next one waits out its entrance",()=>{
  const {b,t,p}=duel(0);
  t.rage=true;
  t.hp=1;
  attack(b,"quake");
  frame(b,40,{fire:true,aim:aimAt(t)});
  assert.equal(b.falling,t);
  assert.equal(b.shots.length+b.bolts.length,0);
  assert.equal(b.selected,1,"the camera stays on the collapse");
  p.hp=3;
  frame(b,Math.ceil(FALL*60));
  assert.equal(b.selected,2);
  assert.equal(p.hp,5,"two hearts back between realms");
  assert.ok(b.crossing>0 && b.ultReady);
  frame(b,23,{dive:true,fire:true,dash:1,aim:aimAt(t)});
  assert.equal(b.attack || b.dash || b.throwing,null);
  frame(b,1,{skip:true});
  assert.equal(b.crossing,0);
});

test("aiming picks orbs and boulders first, then the real chest, and can miss",()=>{
  const {b,t,p}=duel(0);
  const scene=new T.Group(),camera=new T.PerspectiveCamera(52,16/9,.1,1000);
  const actors=b.titans.map((d,i)=>makeTitan(scene,d,i));
  actors.forEach((a,i)=>{ a.pose(0,b.titans[i],null,p);a.root.visible=i===1; });
  createDirector(camera,realmHeight).frame(b,0,0,false);
  const at=point=>new T.Vector3(point.x,point.y,point.z).project(camera);
  const chest=at(actors[1].core.getWorldPosition(new T.Vector3()));
  const shot=pickThrow(camera,actors,b.titans,chest.x,chest.y);
  assert.equal(shot.target,t);
  assert.ok(shot.core);
  assert.equal(pickThrow(camera,actors,b.titans,.93,.91).target,null);
  const s=attack(b,"boulder");
  s.age=s.tell+.4;
  const rock=at(path(s));
  assert.equal(pickThrow(camera,actors,b.titans,rock.x+.02,rock.y,b.shots).shot,s);
  assert.equal(pickThrow(camera,actors,b.titans,rock.x+.02,rock.y,[]).shot,undefined);
  // A thumb covers far more than a cursor.
  assert.equal(pickThrow(camera,actors,b.titans,rock.x+.17,rock.y+.1,b.shots).shot===s,false);
  assert.equal(pickThrow(camera,actors,b.titans,rock.x+.17,rock.y+.1,b.shots,.5).shot,s);
});

test("wide and portrait chase cameras keep the core in range from anywhere on the wall",()=>{
  const scene=new T.Group();
  for(const aspect of [16/9,390/844]) for(const round of [0,1,2]) {
    const {b,t,p}=duel(round);
    const actor=makeTitan(scene,t,b.selected);
    const camera=new T.PerspectiveCamera(52,aspect,.5,2400);
    const director=createDirector(camera,realmHeight);
    t.open=OPEN;
    for(let n=0;n<240;n++) {
      t.open=OPEN;
      frame(b,1,{up:n<60,right:n>=60,down:n>=120,dash:n%70===5?1:0});
      director.frame(b,n?1/60:0,n/60,false);
      if(n%6) continue;
      actor.pose(n/60,t,null,p);
      const spot=actor.core.getWorldPosition(new T.Vector3()).project(camera);
      assert.ok(spot.z<1 && Math.abs(spot.x)<.9 && Math.abs(spot.y)<.8);
      const zeus=new T.Vector3(p.x,p.y+3,p.z).project(camera);
      assert.ok(Math.abs(zeus.x)<1 && Math.abs(zeus.y)<1,"Zeus stays on screen");
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
    }
  }
});

test("a stunned Titan never hides its own core, whatever height Zeus is at",()=>{
  for(const round of [0,1,2]) for(const y of [FLOOR,25,CEILING]) {
    const {b,t,p}=duel(round),scene=new T.Group();
    const actor=makeTitan(scene,t,b.selected),camera=new T.PerspectiveCamera(52,16/9,.5,2400);
    const director=createDirector(camera,realmHeight);
    p.y=y;
    for(let i=0;i<90;i++) {
      t.open=OPEN/2;
      frame(b,1);
      director.frame(b,i?1/60:0,i/60,false);
    }
    for(const time of [0,.8,1.6]) {
      actor.pose(time,t,null,p);
      scene.updateMatrixWorld(true);
      const core=actor.core.getWorldPosition(new T.Vector3());
      const ray=new T.Raycaster();
      ray.set(camera.position,core.clone().sub(camera.position).normalize());
      ray.camera=camera;
      const hit=ray.intersectObject(actor.root,true).find(h=>h.object.isMesh);
      assert.ok(!hit || hit.point.distanceTo(core)<t.size*1.2,`${t.name} covers the core from ${y}`);
    }
  }
});

test("prompts name the nearest attack and point at the safe ring",()=>{
  const {b,p}=duel(1);
  assert.equal(warning([],p),null);
  attack(b,"ice").age=.1;
  const ray=attack(b,"blizzard");
  ray.age=1.2;
  assert.match(warning(b.shots,p).text,/^Frost prison/);
  b.shots=[];
  attack(b,"zero");
  assert.match(warning(b.shots,p).text,/ring [→↗↑↖←↙↓↘]$/);
  assert.equal(acting(b.shots),b.shots[0]);
  // A mark aimed ahead of Zeus is a danger before he is inside it.
  const {b:chase,p:zeus}=duel(0);
  frame(chase,20,{right:true});
  const fist=attack(chase,"fist",{lead:1});
  while(fist.age<fist.tell) chase.tick(1/60,{right:true});
  assert.equal(danger(fist,zeus),false);
  assert.deepEqual(warning(chase.shots,zeus),{text:"Stone fist · Turn back!",danger:true});
  frame(chase,10,{left:true});
  assert.deepEqual(warning(chase.shots,zeus),{text:"Stone fist · Fly sideways",danger:false});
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
  const cost=root=>{
    let calls=0,faces=0;
    root.traverse(o=>{
      if(!o.isMesh) return;
      calls++;
      faces+=(o.geometry.index?.count ?? o.geometry.attributes.position.count)/3;
      o.geometry.computeBoundingSphere();
      assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
    });
    return {calls,faces};
  };
  // Only one Titan is ever on screen with Zeus.
  const zeus=cost(hero.root);
  for(const model of models) {
    const titan=cost(model.root);
    assert.ok(zeus.calls+titan.calls<=24 && zeus.faces+titan.faces<17000);
  }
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
  s.mood("slow");
  s.stop();
});

test("inside the fight, the island's music steps aside and comes back",()=>{
  globalThis.window??={};
  const calls=[],music={muted:false,paused:false,playing:true,
    pause(){calls.push("pause");this.paused=true;this.playing=false;},
    resume(){calls.push("resume");this.paused=false;this.playing=true;}};
  const s=stormAudio(music);
  s.enter();
  assert.equal(s.audible,true,"pausing the island doesn't mute the storm");
  assert.equal(s.toggle(),false);
  assert.equal(s.audible,false);
  s.leave();
  assert.deepEqual(calls,["pause","resume"]);
  const quiet=stormAudio({muted:true,paused:false,playing:false,pause(){assert.fail();},resume(){assert.fail();}});
  quiet.enter();
  assert.equal(quiet.audible,false,"a muted visitor stays muted");
  assert.equal(quiet.toggle(),true);
  quiet.leave();
  quiet.enter(true);
  assert.equal(quiet.audible,true,"a link straight to the fight has sound");
  quiet.leave();
  assert.equal(quiet.audible,false);
});

test("every recording and picture the fight asks for is in the build",async()=>{
  const {access,readFile}=await import("node:fs/promises");
  const names=["atlas","rime","cinder","roar-atlas","roar-rime","roar-cinder"];
  for(const [name,lines] of Object.entries(LINES)) for(const key of Object.keys(lines)) names.push(`say-${name.toLowerCase()}-${key}`);
  const source=await readFile(new URL("../src/world/godstorm/audio.js",import.meta.url),"utf8");
  names.push(...JSON.parse(source.match(/const EFFECTS=(\[.*?\])/)[1]));
  for(const name of names) await access(new URL(`../public/storm/${name}.mp3`,import.meta.url));
  const style=await readFile(new URL("../src/world/godstorm/storm.css",import.meta.url),"utf8");
  const pictures=[...style.matchAll(/url\("(\/storm\/[^"]+)"\)/g)].map(m=>m[1]);
  assert.equal(pictures.length,4);
  for(const picture of pictures) await access(new URL("../public"+picture,import.meta.url));
});

test("bolts overlap in the air, each holding its line and orientation",()=>{
  const stage=new T.Group(),hand=new T.Group(),weapon=new T.Group();
  weapon.name="Golden bolt";
  hand.add(weapon);
  const effects=stormEffects(stage,weapon);
  const missiles=stage.children.filter(o=>o.name==="Golden bolt");
  const start=new T.Vector3(0,3,0);
  const bolts=[[0,3,-50],[21,18,-36],[-16,-11,25]].map(end=>({age:0,travel:1,end:new T.Vector3(...end)}));
  bolts.forEach((bolt,i)=>{ hand.rotation.set(.3,i,-.31);effects.launch(bolt,start,bolt.end,i); });
  const held=missiles.slice(0,3).map(m=>m.quaternion.clone());
  for(const u of [0,.25,.5,.99]) {
    bolts.forEach(bolt=>bolt.age=u);
    hand.rotation.y+=.4;
    effects.update(1/60,u,bolts,false,0);
    bolts.forEach((bolt,i)=>{
      assert.ok(missiles[i].visible);
      assert.ok(missiles[i].position.distanceTo(start.clone().lerp(bolt.end,u))<1e-6);
      assert.ok(held[i].angleTo(missiles[i].quaternion)<1e-6);
    });
  }
  effects.update(1/60,1,[],false,0);
  assert.ok(missiles.every(m=>!m.visible),"bolts cleared by the battle disappear");
});

test("realms, overlapping attacks and elemental deaths stay finite and reuse their meshes",()=>{
  const scene=new T.Group(),camera=new T.PerspectiveCamera(52,16/9,.1,1000);
  const update=createRealm(scene),hazards=createHazards(scene);
  const size=()=>{ let n=0;scene.traverse(()=>n++);return n; };
  const poses=[];
  for(const round of [0,1,2]) {
    const {b,t,p}=duel(round),i=b.selected;
    const actor=makeTitan(scene,t,i);
    const count=size();
    for(const rage of [false,true]) for(const f of [.05,.5,.72,.85,.99]) {
      t.rage=rage;
      b.shots=[];
      for(const kind of KINDS[i]) attack(b,kind).age=f*b.shots.at(-1).duration;
      b.shots.push({shape:"orb",kind:"wisps",from:t,x:1,y:20,z:9,vx:3,vy:1,vz:2,age:f,radius:2,hp:1});
      b.returns=[{age:f*.5,travel:.5,from:{x:0,y:20,z:10},to:{x:0,y:30,z:-20},shot:b.shots[0]}];
      actor.pose(f*3,t,acting(b.shots),p,f);
      actor.settle(1/60);
      hazards(b,actor,f*3,f>.8);
      update(f,camera,0,b.titans,i);
      for(const other of b.titans) assert.equal(scene.getObjectByName(other.realm).visible,other===t);
      scene.updateMatrixWorld();
      scene.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name));
    }
    b.shots=b.returns=[];
    hazards(b,actor,1);
    t.hp=0;
    t.fall=.58;
    actor.pose(4,t,null,p);
    poses.push(actor.core.getWorldPosition(new T.Vector3()).y.toFixed(1));
    t.fall=1;
    actor.pose(5,t,null,p);
    assert.equal(actor.root.visible,false);
    assert.equal(size(),count);
  }
  assert.equal(new Set(poses).size,3);
});

test("the final storm uses the altar once, clears on skip and respects reduced motion",async()=>{
  const {createSmite}=await import("../src/world/godstorm/smite.js");
  const scene=new T.Group(),update=createSmite(scene),b=createBattle(realmHeight);
  const root=scene.getObjectByName("Olympian thunder");
  const count=root.children.length;
  b.reset(false);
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
