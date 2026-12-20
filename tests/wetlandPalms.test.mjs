import test from "node:test";
import assert from "node:assert/strict";
import { Matrix4 } from "three";
import { createTerrain } from "../src/world/terrain.js";
import { createIslandLife } from "../src/world/islandLife.js";
import { createWetlandPalms } from "../src/world/wetlandPalms.js";

const terrain = createTerrain();
const colliders = [];
const keepOut = [];
createIslandLife(terrain, colliders, keepOut);
const before = colliders.length;
const palms = createWetlandPalms(terrain, colliders);

test("the crescent has a clear center and every replacement collider belongs to a visible tree", () => {
  assert.ok(palms.count > 0);
  assert.equal(colliders.length-before, palms.count);
  const pose = new Matrix4();
  for(let i=0;i<palms.count;i++){
    palms.getMatrixAt(i,pose);
    const [x,y,z] = pose.elements.slice(12,15);
    assert.equal(x, colliders[before+i].x);
    assert.equal(z, colliders[before+i].z);
    assert.ok(y > .24 && Math.abs(y-terrain.heightAt(x,z))<1e-5);
    assert.equal(terrain.pathAt(x,z),0);
    assert.ok(Math.hypot(x-202,z-59)>22,"lagoon is clear");
    assert.ok(x>205 || Math.abs(z-59)>8,"clear arrival view");
  }
  for(const {x,z,radius} of colliders){
    assert.ok(Math.hypot(x-178,z-158)>32+radius,"no old trunks in the clearing");
  }
});

test("palms are instanced and the ring joints have no open seams", () => {
  assert.ok(palms.isInstancedMesh);
  const {position,pigment} = palms.geometry.attributes;
  assert.ok(position.count/3<500);
  const edges=new Map();
  for(let i=0;i<position.count;i+=3){
    if(pigment.getY(i)>pigment.getX(i)) continue; // skip leaves
    const points=[i,i+1,i+2].map(k=>[position.getX(k),position.getY(k),position.getZ(k)]);
    for(let j=0;j<3;j++){
      const a=points[j], b=points[(j+1)%3];
      if(a[1]<0 && b[1]<0) continue; // buried base
      const key=[a.join(","),b.join(",")].sort().join("|");
      edges.set(key,(edges.get(key)??0)+1);
    }
  }
  assert.ok(edges.size>0);
  for(const [edge,count] of edges) assert.equal(count,2,edge);
});
