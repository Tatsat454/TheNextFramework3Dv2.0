import { test } from "node:test";
import assert from "node:assert/strict";
import { createOnFoot } from "../src/world/onFoot.js";
import { exitPose } from "../src/world/doors.js";
import { createVehicle } from "../src/world/vehicle.js";
import { createTerrain } from "../src/world/terrain.js";
import { createIslandLife } from "../src/world/islandLife.js";
import { createRoomWalk } from "../src/world/village/navigation.js";
import { residents } from "../src/world/village/story.js";
import { createFollowCamera } from "../src/world/followCamera.js";
import { createLetters } from "../src/world/letters.js";
import { Box3, PerspectiveCamera, Vector3 } from "three";

const terrain=createTerrain();
const {spawn,lighthouse,areas}=terrain.features;
const start={x:spawn.x,z:spawn.z+5,heading:Math.PI};
const obstacles=[];
const {homes}=createIslandLife(terrain,obstacles,[]);
obstacles.push({...lighthouse,radius:3.4},{x:areas[0].x,z:areas[0].z-3,radius:6.25});

async function setup(){
  const vehicle=await createVehicle({terrain,spawn:start,groundHeight:terrain.heightAt,colliders:obstacles,particles:{emit(){}}});
  const foot=createOnFoot({vehicle,terrain,groundHeight:terrain.heightAt,colliders:obstacles,spawn:start});
  return {foot,vehicle};
}
test("arrival on foot, boarding, parking, walking away, returning and taking flight",async()=>{
  const {foot,vehicle}=await setup();
  assert.ok(foot.walking && foot.group.visible && foot.nearKart());
  assert.ok(vehicle.position.distanceTo(foot.actor.position)>2);
  assert.ok(foot.toggle());
  assert.equal(foot.actor,vehicle);
  assert.equal(foot.group.visible,false);
  vehicle.update(1/60,{forward:true},{heading:vehicle.heading});
  assert.ok(foot.toggle());
  assert.equal(vehicle.speed,0);
  const parked=vehicle.position.clone();
  for(let i=0;i<90;i++)foot.update(1/60,{forward:true},Math.PI);
  assert.ok(!foot.nearKart());
  assert.equal(foot.toggle(),false);
  assert.deepEqual(vehicle.position,parked);
  foot.returnToKart();
  assert.ok(foot.nearKart());
  const actor=foot.actor.position.clone();
  foot.boardForFlight();
  assert.equal(vehicle.cycleRide().id,"ufo");
  assert.equal(vehicle.position.x,actor.x);
  assert.equal(vehicle.position.z,actor.z);
  assert.equal(foot.toggle(),false);
});

test("a straight walk from each named preview enters the matching house and leaves the kart parked",async()=>{
  const {foot,vehicle}=await setup();
  const follow=createFollowCamera(new PerspectiveCamera(40,1,.5,2400),{addEventListener(){}});
  for(const site of homes){
    const name=residents[site.id].name;
    foot.walkFrom({...site.at(site.threshold+7.5),heading:site.heading},true);
    const parked=vehicle.position.clone();
    const human=foot.actor;
    follow.alignTo(site.heading);
    follow.snap(human.position,1.5);
    let entered;
    for(let i=0;i<150;i++){
      follow.update(1/60,human.position,human.heading,human.velocity,{walking:true,groundHeight:terrain.heightAt});
      foot.update(1/60,{forward:true},follow.lookHeading());
      entered=homes.find(h=>h.approach(human.position,1/60,false));
      if(entered)break;
    }
    assert.equal(entered?.id,site.id,name);
    foot.walkFrom(site.returnPose);
    assert.equal(site.approach(human.position,1/60,false),false);
    assert.deepEqual(vehicle.position,parked);
  }
});

test("every exit faces down the road, with a clear camera and forward movement away from the door",async()=>{
  const {foot}=await setup();
  const exits=homes.map(h=>({name:h.id,center:h.at(0),pose:h.returnPose}));
  for(const [id,dist] of [["stones",14],["isle",14.2*1.35],["market",13.5*1.85]]){
    const center=areas.find(a=>a.id===id);
    exits.push({name:id,center,pose:exitPose(center,dist)});
  }
  for(const {name,center,pose} of exits){
    const camera=new PerspectiveCamera(40,16/9,.5,2400);
    const follow=createFollowCamera(camera,{addEventListener(){}});
    foot.walkFrom(pose);
    const actor=foot.actor;
    const dist=Math.hypot(pose.x-center.x,pose.z-center.z);
    const forward=p=>((p.x-center.x)*(pose.x-center.x)+(p.z-center.z)*(pose.z-center.z))/dist;
    follow.setDoorway(pose);
    follow.alignTo(actor.heading);
    follow.snap(actor.position,1.5);
    for(let i=0;i<45;i++){
      follow.update(1/60,actor.position,actor.heading,actor.velocity,{walking:true,groundHeight:terrain.heightAt});
      assert.ok(forward(camera.position)>=dist-pose.clearance-.001,name+" camera crossed the facade");
      assert.ok(forward(camera.position)<forward(actor.position),name+" camera faces the building");
      foot.update(1/60,{forward:true},follow.lookHeading());
    }
    assert.ok(forward(actor.position)>dist+2,name+" failed to walk away");
  }
});

test("the walker cannot climb sheer cliffs or cross submerged terrain",async()=>{
  const {foot}=await setup();
  const original=terrain.waterAt;
  try{
    terrain.waterAt=()=>20;
    foot.update(.03,{forward:true},Math.PI);
    assert.equal(foot.actor.position.z,start.z);
  }finally{terrain.waterAt=original;}
  const {vehicle}=await setup();
  const height=(x,z)=>z<start.z-1?27:10;
  const cliff=createOnFoot({vehicle,terrain,groundHeight:height,colliders:[],spawn:start});
  for(let i=0;i<60;i++)cliff.update(1/60,{forward:true,boost:true},Math.PI);
  assert.ok(cliff.actor.position.z>=start.z-1);
});

test("walk up the falls road, stop at the water and walk back out",async()=>{
  const {foot}=await setup();
  const {x,z}=terrain.features.roads.falls.at(-1);
  const heading=-Math.PI/2;
  foot.walkFrom({x,z,heading},true);
  for(let i=0;i<180;i++)foot.update(1/60,{forward:true},heading);
  const p=foot.actor.position;
  assert.ok(p.x<x-8 && p.x>x-11);
  assert.ok(terrain.waterAt(p.x,p.z)>22);
  assert.ok(terrain.heightAt(p.x,p.z)>=terrain.waterAt(p.x,p.z)-.43);
  for(let i=0;i<150;i++)foot.update(1/60,{backward:true},heading);
  assert.ok(p.x>x,"stuck on the bank");
});

test("the wordmark fits on arrival and the walking lens resets on boarding",async()=>{
  const {foot}=await setup();
  const letters=createLetters({text:"FRAMEWORK",origin:{x:spawn.x,z:spawn.z-7},heightAt:terrain.heightAt});
  letters.update(0,0);
  const box=new Box3().setFromObject(letters.group);
  for(const aspect of [16/9,1,.56]){
    const camera=new PerspectiveCamera(40,aspect,.5,2400);
    const follow=createFollowCamera(camera,{addEventListener(){}});
    const {position,velocity,heading}=foot.actor;
    follow.alignTo(heading);
    follow.snap(position,1.5);
    for(let i=0;i<100;i++)follow.update(1/60,position,heading,velocity,{walking:true,arrival:1});
    camera.updateMatrixWorld();
    for(const x of [box.min.x,box.max.x]){
      const corner=new Vector3(x,box.max.y,box.max.z).project(camera);
      assert.ok(Math.abs(corner.x)<.98 && Math.abs(corner.y)<.98,`cropped at aspect ${aspect}`);
    }
    follow.update(1/60,position,heading,velocity);
    assert.equal(camera.fov,40);
  }
});

test("walk from the robot to the workbench and return door with camera-relative controls",()=>{
  const walk=createRoomWalk();
  walk.reset();
  const move=(input,frames)=>{for(let i=0;i<frames;i++)walk.step(1/60,input,16/9);};
  assert.equal(walk.nearest(),0);
  move({right:true},18);
  move({forward:true},73);
  assert.equal(walk.nearest(),1);
  assert.ok(walk.explorer.position.z>=.22);
  move({backward:true},108);
  assert.equal(walk.nearest(),2);
  assert.equal(walk.inReach(1),false);
  walk.reset();
  assert.equal(walk.nearest(),0);
  move({forward:true},90);
  assert.ok(walk.explorer.position.z>=.22);
  assert.equal(walk.nearest(),1);
});
test("camera orbits do not pass through the roof, walls or planters",()=>{
  const walk=createRoomWalk();
  walk.reset();
  for(const aspect of [.48,1.82]){
    for(const [x,z] of [[-2.4,2.34],[2.45,1.85],[0,5],[4.16,4.6],[0,7.55]]){
      walk.explorer.spawn(x,0,z,Math.PI);
      for(let i=0;i<128;i++){
        walk.look(12,Math.sin(i*.12)*6);
        walk.step(.05,{},aspect);
        const p=walk.camera.position;
        assert.ok(Math.abs(p.x)<4.52 && p.y>.5 && p.y<4.8 && p.z<8.14 && p.z>-2.51);
        for(const plant of [[-4.031,2.343],[4.163,1.851]]){
          assert.ok(p.y>1.85 || Math.hypot(p.x-plant[0],p.z-plant[1])>.51,"camera inside plant");
        }
      }
    }
  }
});
