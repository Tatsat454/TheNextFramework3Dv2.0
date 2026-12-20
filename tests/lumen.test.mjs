import test from "node:test";
import assert from "node:assert/strict";
import { createTerrain, GRID, WORLD_SIZE } from "../src/world/terrain.js";
import { createVehicle } from "../src/world/vehicle.js";
import { STORM_GATE } from "../src/world/layout.js";

const terrain = createTerrain();
const {features, heightAt, waterAt, mesh} = terrain;

test("700-unit world has navigable offshore land inside its flight boundary", () => {
  assert.equal(WORLD_SIZE,700);
  const half = WORLD_SIZE/2;
  for (let u=-half; u<=half; u+=5) {
    for (const edge of [-half+3,half-3]) {
      assert.ok(heightAt(u,edge)<0 && heightAt(edge,u)<0);
    }
  }
  for (const [x,z] of [[-319,-14],[307,74],[217,-227],[-58,263]]) {
    assert.ok(heightAt(x,z)>0,`offshore land missing at ${x}, ${z}`);
  }
});

test("the four checkpoint arrivals have dry, level approaches", () => {
  assert.equal(features.areas.length,4);
  for (const a of features.areas) {
    const x=a.x-a.direction.x*(a.radius-3);
    const z=a.z-a.direction.z*(a.radius-3);
    assert.ok(Math.abs(heightAt(x,z)-a.height)<.05,a.name);
    assert.ok(heightAt(x,z)>waterAt(x,z),a.name);
    assert.ok(terrain.slopeAt(x,z)<.02,a.name);
  }
  assert.equal(heightAt(0,0),10);
  assert.equal(heightAt(-107,-124),36);
  assert.ok(heightAt(202,59)<0,"the lotus lagoon still holds water");
});

test("all nine roads stay dry, surfaced and below a 22% grade", () => {
  assert.equal(features.paths.length,9);
  for(const [name,path] of Object.entries(features.roads)){
    for(let i=1;i<path.length;i++){
      const a=path[i-1], b=path[i];
      const span=Math.hypot(a.x-b.x,a.z-b.z);
      const n=Math.ceil(span/.65);
      let last=heightAt(a.x,a.z);
      for(let j=1;j<=n;j++){
        const x=a.x+(b.x-a.x)*j/n, z=a.z+(b.z-a.z)*j/n;
        const h=heightAt(x,z);
        const location=`${name} at ${x},${z}`;
        assert.ok(h>waterAt(x,z) && terrain.pathAt(x,z)>.5,location);
        assert.ok(Math.abs(h-last)<.22*span/n,location);
        last=h;
      }
    }
  }
});

test("the bridge crosses a carved river and both waterfall drops clear the rock", () => {
  const {a,b}=features.bridge;
  assert.ok(Math.abs(heightAt(a.x,a.z)-heightAt(b.x,b.z))<.1);
  const x=(a.x+b.x)/2, z=(a.z+b.z)/2;
  assert.ok(waterAt(x,z)<a.y-2 && waterAt(x,z)>heightAt(x,z)+1);
  for (const p of [...features.cascade,...features.river]) {
    assert.ok(heightAt(p.x,p.z)<p.y,`channel obstruction near ${p.x}, ${p.z}`);
  }
  assert.ok(Math.abs(STORM_GATE.x-features.cascade.at(-1).x)<10);
});

test("UFO descent stops above the ocean and elevated river",async()=>{
  const v=await createVehicle({spawn:features.spawn,groundHeight:heightAt,terrain,colliders:[],particles:{emit(){}}});
  v.cycleRide();
  for(const [x,z] of [[-324,305],[70,40]]) {
    v.teleport(x,z,Math.PI);
    for(let i=0;i<180;i++)v.update(1/60,{down:true},{heading:Math.PI});
    assert.ok(Math.abs(v.position.y-waterAt(x,z)-1.6)<.01);
  }
});

test("terrain tiles share buffers and skip more than half the original grid faces",()=>{
  const base=mesh.children[0].geometry;
  let triangles=0;
  for(const {geometry:g} of mesh.children) {
    assert.equal(g.attributes.position,base.attributes.position);
    assert.equal(g.attributes.normal,base.attributes.normal);
    assert.ok(g.boundingSphere.radius<75);
    triangles+=g.index.count/3;
  }
  assert.ok(triangles>0 && triangles<(GRID-1)**2);
});
