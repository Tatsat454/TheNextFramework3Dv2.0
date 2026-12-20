import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createTempleOfTribulations } from "../src/world/temple.js";
import { obstructs } from "../src/world/observatory.js";

function harness(reduced = false) {
  globalThis.window = { devicePixelRatio: 1, addEventListener() {}, matchMedia: () => ({ matches: reduced }) };
  const area = { x: -6, z: -154, y: 3, radius: 35, direction: { x: 0, z: 1 } };
  const camera = new THREE.PerspectiveCamera(57, 16/9, .5, 2400);
  camera.position.set(0, 3.9, -16);
  const events = [];
  const hall = createTempleOfTribulations(area, () => 0, [], {}, event => events.push(event));
  const { human, dungeonGroup } = hall;
  const dt = 1 / 60;
  let clock = 0;
  function frames(n, input = {}, heading = 0) {
    for (let i = 0; i < n; i++) {
      hall.updateDungeonPlayer(dt, input, heading);
      hall.update(clock += dt, dt, area, camera);
    }
  }
  function walkTo(x,z) {
    for (let i=0; i<180; i++) {
      const dx = x-human.position.x, dz = z-human.position.z;
      if (Math.hypot(dx,dz)<.35) {
        frames(25);
        return;
      }
      frames(1,{forward:true},Math.atan2(dx,dz));
    }
    assert.fail("Cannot walk to " + [x,z]);
  }
  frames(1);
  assert.equal(hall.openPrompt(), true);
  const {temple} = events.at(-1);
  return {camera, hall, temple, human, events, frames, walkTo, find:name=>dungeonGroup.getObjectByName(name)};
}

test("the reveal hands off smoothly and the plinth blocks walking", () => {
  const {temple,human,frames,hall} = harness();
  assert.ok(temple.revealing);
  assert.equal(temple.camera().handoff,0);
  frames(290);
  assert.ok(temple.camera().handoff > .95);
  frames(10);
  assert.equal(temple.camera(),null);
  frames(120,{forward:true});
  assert.ok(temple.nearMachine);
  assert.ok(Math.abs(human.position.z+2.68)<.001);
  assert.equal(hall.socialState(),null);
  assert.equal(temple.atlas.seen.size,0);
});

test("alignment is reversible, keeps every label in view and never awards a visit", () => {
  const {temple,frames,camera,hall,find} = harness();
  frames(90,{forward:true});
  assert.equal(temple.revealing,false);
  assert.ok(hall.openPrompt());
  frames(130);
  assert.ok(temple.mapReady);
  for (const p of temple.projects) {
    const arm = find("Carrier · "+p.id);
    assert.ok(Math.cos(arm.rotation.y-Math.atan2(p.x,p.z))>.999);
    assert.ok(find("Light path · "+p.id).visible);
  }
  assert.equal(temple.atlas.seen.size,0);
  const shot = temple.camera();
  camera.position.copy(shot.position);
  camera.lookAt(shot.lookAt);
  camera.updateMatrixWorld();
  for (const aspect of [16/9,1,390/844]) {
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    temple.setVisibility(camera);
    for (const {x,z} of temple.projects) {
      const point = new THREE.Vector3(x,0,z).project(camera);
      assert.ok(Math.abs(point.x)<.82 && Math.abs(point.y)<.85);
    }
  }
  assert.ok(hall.openPrompt());
  frames(90);
  temple.setVisibility(camera);
  assert.equal(temple.atlas.aligned,false);
  assert.equal(camera.zoom,1);
  assert.equal(temple.camera(),null);
});

test("walk all five projects, lift the eclipse and return without double counting", () => {
  const {temple,walkTo,frames,hall,find,events}=harness();
  const route=[
    [-6.5,-2.6,"power"],[-5.2,5.8,"pokemon"],[0,7.6,"bellman"],
    [5.2,5.8,"robots"],[6.5,-2.6,"stocks"],
  ];
  for (const [i,[x,z,id]] of route.entries()) {
    walkTo(x,z);
    assert.equal(hall.socialState().project,id);
    assert.ok(find("Star pattern · "+id).visible);
    assert.equal(temple.atlas.seen.size,i+1);
    assert.equal(temple.atlas.visit(id),false);
    assert.equal(temple.atlas.complete,i===4);
  }
  frames(260);
  assert.ok(find("Eclipse shutter").scale.x<.18);
  hall.exitHall();
  assert.equal(events.at(-1).inDungeon,false);
  assert.equal(hall.socialState(),null);
  frames(1);
  assert.ok(hall.openPrompt());
  assert.equal(temple.atlas.seen.size,5);
  assert.equal(temple.nearMachine,false);
});

test("reduced motion skips the intro and freezes the orbits but still permits alignment", () => {
  const {temple,frames,hall,find,human}=harness(true);
  assert.equal(temple.camera(),null);
  frames(1);
  const arm=find("Carrier · power");
  const rotation=arm.rotation.y;
  frames(90,{forward:true});
  assert.equal(rotation,arm.rotation.y);
  hall.openPrompt();
  frames(1);
  assert.ok(temple.mapReady);
  assert.notEqual(rotation,arm.rotation.y);
  frames(1,{backward:true});
  assert.equal(temple.camera(),null);
  frames(220,{backward:true});
  assert.ok(Math.abs(human.position.z+13.32)<.001);
});

test("a cutaway only applies between the visitor and the camera", () => {
  const player=new THREE.Vector3(0,0,3);
  for (const [x,y,z,blocked] of [[0,4,-4,true],[0,5,10,false],[8,4,0,false],[0,20,-2,false]]) {
    assert.equal(obstructs(new THREE.Vector3(x,y,z),player,0,0,2.1,5.3),blocked);
  }
});

test("Bellman replacement removes the baked glyphs and retains the luminous taxi trim",async()=>{
  const {readFile}=await import("node:fs/promises");
  const {GLTFLoader}=await import("three/addons/loaders/GLTFLoader.js");
  const {keepTaxiTrim}=await import("../src/world/observatory/bellman.js");
  const file=await readFile(new URL("../public/statue-bellman.glb",import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),"");
  const geo=scene.getObjectByName("Statue_Glow_Equation").geometry.toNonIndexed();
  const p=geo.attributes.position;
  const before=Array.from({length:p.count},(_,i)=>p.getY(i));
  keepTaxiTrim(geo);
  assert.ok(before.some(y=>y>3) && geo.index.count>0);
  assert.equal(geo.index.count,before.filter(y=>y<2.35).length);
  assert.ok(geo.index.array.every(i=>p.getY(i)<2.35));
});
