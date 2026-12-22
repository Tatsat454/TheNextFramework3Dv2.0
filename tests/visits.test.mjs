import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createEntrance, arcadeDoors, templeDoors } from "../src/world/doors.js";
import { createTerrain } from "../src/world/terrain.js";
import { createIslandLife } from "../src/world/islandLife.js";
import { createVehicle } from "../src/world/vehicle.js";
import { makeRoom } from "../src/world/village/room.js";
import { residents } from "../src/world/village/story.js";

const terrain=createTerrain();
const colliders=[];
const {homes}=createIslandLife(terrain,colliders,[]);
const {areas,lighthouse}=terrain.features;
colliders.push({...lighthouse,radius:3.4});
const car=await createVehicle({spawn:terrain.features.spawn,groundHeight:terrain.heightAt,
  terrain,colliders,particles:{emit(){}}});

test("all eleven doors are reachable with the actual terrain, kart and building collisions",()=>{
  assert.deepEqual(homes.map(h=>h.id).sort(),Object.keys(residents).sort());
  for(const home of homes){
    const approach=home.at(home.threshold+7.5);
    car.teleport(approach.x,approach.z,home.heading);
    let entered=false;
    for(let i=0;i<170;i++){
      car.update(1/60,{forward:true},{heading:home.heading});
      if(home.approach(car.position,1/60,false)){entered=true;break;}
    }
    assert.ok(entered,home.id);
    assert.equal(home.approach(car.position,1/60,false),false);
    assert.equal(home.approach({...home.returnPose,y:terrain.heightAt(home.returnPose.x,home.returnPose.z)},1/60,false),false);
  }
});

test("each resident has an independent greeting, a usable object and a visible reveal",()=>{
  for(const [id,info] of Object.entries(residents)){
    const room=makeRoom(id);
    const secret=room.scene.getObjectByName("Little secret").parent;
    room.update(0,1/60,-1,false);
    assert.equal(secret.visible,false);
    assert.equal(room.interact(0),info.hint);
    assert.equal(room.interact(0),info.hello);
    assert.equal(room.interact(1),info.found);
    assert.equal(room.interact(0),info.after);
    room.update(0,1/60,1,true);
    assert.equal(secret.visible,true);
    assert.equal(secret.scale.x,1);
    room.dispose();
  }
});

for(const area of areas.slice(0,3)){
  test(area.id+" enters from the front, ignores side passes and flyovers, and rearms on departure",()=>{
    let amount=0;
    const tick=createEntrance(area,k=>{amount=k;});
    function at(front,side=0,height=1,reduced=false){
      const {x,z}=area.direction;
      return tick({x:area.x-front*x+side*z,y:area.y+height,z:area.z-front*z-side*x},1/60,reduced);
    }
    const limit={isle:16,market:11,stones:5.5}[area.id];
    for(let i=40;i>=-3;i--) assert.equal(at(i,0,12),false);
    assert.equal(amount,0);
    for(let i=6;i>=-6;i--)assert.equal(at(limit-.2,i),false);
    at(43,0,1,true);
    assert.equal(amount,0);
    assert.equal(at(limit+4),false);
    assert.ok(amount>0 && amount<1);
    assert.equal(at(limit-.8),true);
    assert.equal(amount,1);
    assert.equal(at(limit),false);
    assert.equal(at(-limit),false);
    assert.ok(amount>0 && amount<1);
    at(43,0,1,true);
    assert.equal(amount,0);
    at(limit+3,0,1,true);
    assert.equal(amount,1);
    assert.equal(at(limit),true);
  });
}

async function model(file){
  const data=await readFile(new URL("../public/"+file+".glb",import.meta.url));
  return (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
}
test("the temple separates only two panels and two inlays from the real exterior",async()=>{
  const root=await model("temple");
  root.traverse(o=>{if(o.isMesh && o.geometry.index)o.geometry=o.geometry.toNonIndexed();});
  const move=templeDoors(root);
  for (const name of ["Temple_Gold_Trim","Temple_Bronze_Wood"]){
    const original=root.getObjectByName(name).geometry;
    assert.equal(original.attributes.position.count-original.index.count,72);
  }
  const pivots=root.children.slice(-2);
  for(const pivot of pivots) assert.equal(pivot.children[0].geometry.index.count,36);
  move(1);
  assert.ok(pivots[1].rotation.y<0);
  move(0);
  assert.ok(pivots[1].rotation.y>0);
});
test("arcade panels, center rail and handles return to their original positions",async()=>{
  const root=await model("PS5_Arcade_Building");
  const move=arcadeDoors(root);
  const handle=root.getObjectByName("Door_handle_-1");
  const pane=root.getObjectByName("Glass_door_1");
  const x=handle.position.x;
  move(1);
  assert.ok(handle.position.x<-1 && !pane.visible);
  assert.ok(root.getObjectByName("Door_center_mullion").position.x>1);
  move(0);
  assert.equal(handle.position.x,x);
  assert.equal(pane.scale.x,1);
});
