import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createHumanExplorer } from "../src/world/human.js";
import { createFollowCamera } from "../src/world/followCamera.js";
import { createCabinetGame } from "../src/world/minigames.js";
import { BOUNDS, CABINETS, COLLIDERS, SPAWN, arcadeFov, cabinetAt, localPoint, nearExit, obscuresPlayer } from "../src/world/arcade/layout.js";

test("all four decks are reachable, solid, and selectable only from the aisle",()=>{
  const human = createHumanExplorer();
  assert.equal(cabinetAt(SPAWN),null);
  for(const def of CABINETS) {
    const p=localPoint(def,0,4.7);
    human.spawn(p.x,0,p.z,0);
    for(let i=0;i<70;i++) human.update(1/60,{forward:true},def.yaw+Math.PI,()=>0,COLLIDERS,BOUNDS);
    assert.equal(cabinetAt(human.position),def);
    assert.ok(Math.hypot(human.position.x-def.x,human.position.z-def.z)>1.53);
    assert.equal(cabinetAt(localPoint(def,0,-1.67)),null);
  }
  assert.equal(nearExit({x:0,z:BOUNDS.minZ}),true);
  assert.equal(nearExit(SPAWN),false);
});

test("arrival frames the cabinet row at desktop, portrait and landscape sizes",()=>{
  for (const aspect of [16/9,912/989,390/844,844/390]) {
    const camera=new T.PerspectiveCamera(arcadeFov(aspect),aspect,.15,2400);
    const follow=createFollowCamera(camera,{addEventListener(){}});
    const player=new T.Vector3(SPAWN.x,.05,SPAWN.z);
    follow.alignTo(0);
    follow.enterIndoor();
    follow.snap(player,2.45);
    follow.update(0,player,0,new T.Vector2(),{indoor:true,arcade:true});
    camera.updateMatrixWorld();
    for(const d of CABINETS) {
      assert.equal(obscuresPlayer(d,camera.position,player),false);
      for(const offset of [-1.34,1.34]) {
        const {x,z}=localPoint(d,offset,1);
        const screen=new T.Vector3(x,4.3,z).project(camera);
        assert.ok(Math.abs(screen.x)<1 && Math.abs(screen.y)<1, d.id+" "+aspect+" "+screen.x);
      }
    }
  }
});

test("games use their physical cabinet titles and reset independently",()=>{
  for(const d of CABINETS) {
    const play=createCabinetGame(d.id), demo=createCabinetGame(d.id);
    assert.equal(play.title,d.label);
    for(let i=0;i<120;i++) play.update(1/60,{action:true,tap:{action:i===0}});
    assert.equal(demo.score,0);
    play.reset();
    assert.equal(play.score,0);
    assert.equal(play.dead,false);
  }
});

test("fractional points accrue at 30, 60 and 120 updates per second",t=>{
  t.mock.method(Math,"random",()=>.87);
  for(const hz of [30,60,120]) {
    for(const [id,points] of [["hopper",15],["racer",56]]) {
      const game=createCabinetGame(id);
      for(let i=0;i<hz;i++) game.update(1/hz,{});
      assert.equal(game.score,points);
    }
  }
});
