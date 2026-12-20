import {createLetters} from "../src/world/letters.js";
import {createFlightInput} from "../src/world/flightInput.js";
import test from "node:test";
import assert from "node:assert/strict";
import {createVehicle} from "../src/world/vehicle.js";
import {createTerrain} from "../src/world/terrain.js";

const terrain=createTerrain();
async function aircraft(heading=Math.PI) {
  const v=await createVehicle({
    spawn:{x:0,z:0},heading,groundHeight:terrain.heightAt,terrain,colliders:[],particles:{emit(){}},
  });
  v.cycleRide();
  v.position.y=36;
  return v;
}

function fly(v,input,heading=Math.PI,frames=60,hz=60) {
  const start=v.position.clone();
  for(let n=0;n<frames;n++) v.update(1/hz,input,{heading});
  return v.position.clone().sub(start);
}

test("right and left strafe follow screen space at all four compass headings",async()=>{
  for(const heading of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const v=await aircraft(heading);
    const right=fly(v,{right:true},heading);
    const left=fly(v,{left:true},heading);
    const project=d=>-Math.cos(heading)*d.x+Math.sin(heading)*d.z;
    assert.ok(project(right)>0,"D must move right");
    assert.ok(project(left)<0,"A must move left");
    assert.ok(Math.abs(right.x*Math.sin(heading)+right.z*Math.cos(heading))<1e-6);
  }
});

test("releasing flight controls brakes in place at 30, 60 and 120 Hz",async()=>{
  for(const hz of [30,60,120]){
    const v=await aircraft();
    fly(v,{right:true,forward:true,jump:true},Math.PI,hz,hz);
    assert.ok(v.position.y>46);
    assert.ok(v.velocity.length()<=16.01);
    assert.ok(fly(v,{},Math.PI,hz,hz).length()<.01);
    assert.equal(v.speed,0);
    assert.equal(v.state.vy,0);
  }
});

test("a boost is one burst and switching rides clears residual velocity",async()=>{
  const v=await aircraft();
  fly(v,{action:true},Math.PI,4);
  assert.ok(v.speed>40);
  fly(v,{action:true},Math.PI,45);
  assert.equal(v.speed,0);
  assert.ok(v.state.boostWait>0);
  fly(v,{},Math.PI,1);
  fly(v,{action:true},Math.PI,1);
  assert.equal(v.speed,0);
  fly(v,{},Math.PI,145);
  fly(v,{action:true},Math.PI,1);
  assert.ok(v.speed>40);
  v.cycleRide();
  assert.equal(v.speed,0);
  v.cycleRide();
  assert.equal(v.state.stunt,null);
  assert.equal(v.state.boostWait,0);
});

test("the touch stick supports fine movement and the vertical ceiling and floor hold",async()=>{
  const v=await aircraft();
  const d=fly(v,{steerAxis:.4,throttleAxis:.3},Math.PI);
  assert.ok(d.x>4 && d.x<7 && d.z<-3 && d.z>-5);
  fly(v,{jump:true},Math.PI,480);
  assert.equal(v.position.y,126);
  fly(v,{down:true},Math.PI,610);
  assert.ok(Math.abs(v.position.y-terrain.heightAt(v.position.x,v.position.z)-1.6)<.001);
});

test("touch zones remain independent and cancelled drags never open the menu",()=>{
  const canvas=Object.assign(new EventTarget(),{clientWidth:400,setPointerCapture(){}});
  let menus=0;
  const controls=createFlightInput(canvas,()=>true,()=>menus++);
  function pointer(type,id,x,y) {
    canvas.dispatchEvent(Object.assign(new Event(type),{
      pointerType:"touch",pointerId:id,clientX:x,clientY:y,button:0,
    }));
  }
  pointer("pointerdown",1,120,300);
  pointer("pointerdown",2,380,360);
  pointer("pointermove",1,200,230);
  pointer("pointermove",2,280,300);
  const state={};
  controls.applyTo(state);
  assert.equal(state.jump,true);
  assert.equal(state.steerAxis,1);
  assert.equal(state.throttleAxis,1);
  pointer("pointercancel",1,200,230);
  pointer("pointerup",2,280,300);
  const cleared={};
  controls.applyTo(cleared);
  assert.deepEqual(cleared,{});
  assert.equal(menus,0);
  pointer("pointerdown",3,245,400);
  pointer("pointerup",3,245,400);
  assert.equal(menus,1);
});

test("the tractor beam lifts one letter within reach and returns it to the sign",()=>{
  const sign=createLetters({text:"ABC",origin:{x:0,z:0},heightAt:()=>0});
  const home=sign.group.children[1].position.clone();
  const beam=home.clone();
  beam.y=20;
  sign.update(1/60,beam);
  assert.equal(sign.carrying,false);
  beam.y=9;
  for(let i=0;i<60;i++) {
    beam.x+=.1;
    sign.update(1/60,beam);
  }
  assert.ok(sign.carrying);
  assert.equal(sign.group.children.filter(child=>child.position.y>3).length,1);
  assert.ok(sign.group.children[1].position.x>home.x+4);
  for(let i=0;i<180;i++) sign.update(1/60);
  assert.equal(sign.carrying,false);
  assert.ok(sign.group.children[1].position.distanceTo(home)<.03);
});
