import * as T from "three";
import { halo } from "../observatory/surfaces.js";
import { danger } from "./patterns.js";

const {clamp,smoothstep}=T.MathUtils;
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);
function ring(parent,color,width=.043) {
  const mesh=new T.Mesh(new T.RingGeometry(1-width,1,72),new T.MeshBasicMaterial({
    color,side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.88
  }));
  mesh.rotation.x=-Math.PI/2;
  parent.add(mesh);
  return mesh;
}

function projectile(parent) {
  const group=new T.Group();
  parent.add(group);
  const stone=new T.Mesh(new T.DodecahedronGeometry(1),new T.MeshBasicMaterial({color:"#644159"}));
  const seams=new T.Mesh(new T.DodecahedronGeometry(1.015),new T.MeshBasicMaterial({wireframe:true}));
  const ice=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:"#80f5ff"}));
  ice.scale.set(.59,3.1,.59);
  const light=halo(group,0,0,0,5,"#ff7841",1);
  group.add(stone,seams,ice);
  return {group,stone,seams,ice,light};
}

// Reuse a single set of meshes for every tell, including the second cast in a chain.
export function createHazards(stage) {
  const group=new T.Group();
  stage.add(group);
  const rims=[-1,0,1].map(()=>ring(group,"#ff755b"));
  const timer=ring(group,"#fff5c8",.064);
  const surge=ring(group,"#ffb144",.065);
  const waves=[-1,1].map(()=>ring(group,"#ffdea1",.018));
  const rocks=rims.map(()=>projectile(group));
  const columns=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),16);
  columns.frustumCulled=false;
  group.add(columns);
  const punch=new T.Group();
  group.add(punch);
  const knuckle=new T.DodecahedronGeometry(1.58);
  const rockMat=new T.MeshBasicMaterial({color:"#736591"});
  for(let i=0;i<4;i++) {
    const finger=new T.Mesh(knuckle,rockMat);
    finger.position.set((i-1.5)*2,0,0);
    finger.scale.set(1,1.42,1.37);
    punch.add(finger);
  }
  const cuff=new T.Mesh(new T.CylinderGeometry(3.8,3.4,1.16,8),new T.MeshBasicMaterial({color:"#ffbc3e"}));
  const forearm=new T.Mesh(new T.CylinderGeometry(3.35,2.75,16,7),rockMat);
  forearm.position.y=-9;
  cuff.position.y=-2;
  punch.add(cuff,forearm);
  const rails=[-1,1].map(()=>{
    const rail=new T.Mesh(new T.BoxGeometry(.21,.21,1),new T.MeshBasicMaterial({color:"#ff8141"}));
    group.add(rail);
    return rail;
  });
  const scratch=new T.Object3D(),source=v(),target=v(),dir=v(),grip=v();
  let current=null;
  return function update(s,p,actor,time) {
    group.visible=!!s;
    if(!s) {current=null;return;}
    const u=clamp((s.age-s.tell)/(s.duration-s.tell),0,1);
    const prep=Math.min(s.age/s.tell,1);
    const a=s.from,fan=s.shape==="fan",plane=s.shape==="plane";
    const risk=danger(s,p);
    const radius=plane?11:s.radius;
    for(let i=0;i<3;i++) {
      const rim=rims[i],offset=(i-1)*10;
      rim.visible=fan||i===1;
      rim.position.set(plane?p.x:s.x+s.dz*offset,s.y-.65,plane?p.z:s.z-s.dx*offset);
      rim.material.color.set(risk?"#ff6853":"#52ffd2");
      rim.scale.setScalar(radius);
    }
    timer.position.copy(rims[1].position);
    timer.scale.setScalar(radius*(1-s.age/s.duration));
    surge.visible=plane;
    if(plane) {
      surge.position.set(a.x,s.y,a.z);
      surge.scale.setScalar(2+(s.range-2)*u);
    }
    waves.forEach((w,i)=>{
      w.visible=plane||s.shape==="column";
      w.position.copy(plane?surge.position:rims[1].position);
      w.position.y+=(i?1:-1)*s.radius*(plane?1:2.6*(1-u));
      w.scale.setScalar(plane?surge.scale.x:radius);
      w.material.color.set(a.color);
    });
    punch.visible=s.kind==="fist";
    if(punch.visible) {
      punch.position.set(s.x,s.y-29+u*u*32,s.z);
      punch.rotation.y=Math.atan2(s.dx,s.dz);
      punch.scale.setScalar(.36+.92*u);
    }
    rails.forEach((rail,i)=>{
      rail.visible=s.kind==="rush";
      const side=i?radius:-radius;
      rail.scale.z=s.range+21;
      rail.position.set(s.x-s.dx*(s.range-21)*.5+s.dz*side,s.y,s.z-s.dz*(s.range-21)*.5-s.dx*side);
      rail.rotation.y=Math.atan2(s.dx,s.dz);
    });
    columns.visible=s.shape==="column" && !punch.visible;
    if(columns.visible) {
      columns.material.color.set(a.color);
      for(let i=0;i<columns.count;i++) {
        const ang=i*Math.PI/8+time*.68;
        const frost=s.kind==="blizzard";
        const r=frost?radius*(1.55-.55*prep):radius;
        scratch.position.set(s.x+Math.sin(ang)*r,s.y+(frost?Math.cos(i*3+time*4)*7:-(1-u)*11),s.z+Math.cos(ang)*r);
        scratch.scale.set(.5,1+u*16+Math.sin(ang*3)*.63,.5);
        scratch.rotation.z=frost?1.1+Math.sin(ang)*.4:Math.sin(ang)*.2;
        scratch.updateMatrix();
        columns.setMatrixAt(i,scratch.matrix);
      }
      columns.instanceMatrix.needsUpdate=true;
    }
    const boulder=s.kind==="boulder";
    if(s!==current || prep<1) {
      if(boulder) actor.fist.getWorldPosition(grip);
      else actor.core.getWorldPosition(grip);
      current=s;
    }
    rocks.forEach(({group,stone,seams,ice,light},i)=>{
      group.visible=fan || (boulder && i===1);
      if(!group.visible) return;
      const side=i-1;
      source.copy(grip);
      if(boulder) {
        // Surface through the plinth, travel with the fist, then let go.
        source.y=T.MathUtils.lerp(a.y-2,grip.y,smoothstep(prep,.12,.36));
      } else {
        source.x+=s.dz*side*8;
        source.z-=s.dx*side*8;
        source.y+=6+3*(1-Math.abs(side));
      }
      target.copy(rims[i].position);
      target.y=s.y+2;
      group.position.lerpVectors(source,target,u);
      group.position.y+=Math.sin(u*Math.PI)*s.arc;
      group.scale.setScalar((boulder?3.6:1.85)*smoothstep(prep,0,.36));
      stone.visible=seams.visible=s.kind!=="ice";
      ice.visible=!stone.visible;
      light.material.color.set(a.color);
      seams.material.color.set(a.color);
      stone.material.color.set(boulder?"#615278":"#eb481a");
      if(ice.visible) ice.quaternion.setFromUnitVectors(up,dir.subVectors(target,source).normalize());
      else {
        stone.rotation.set(time*1.6,time*2,side);
        seams.rotation.copy(stone.rotation);
      }
    });
  };
}
