import * as T from "three";
import { assembly, halo, TAU } from "../observatory/surfaces.js";
import { carvedMaterial } from "./sculpt.js";
import { danger } from "./patterns.js";

const {clamp,smoothstep}=T.MathUtils;
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);
function ring(parent,color,width=.043,marked=false) {
  const shape=new T.RingGeometry(1-width,1,72);
  // Inward notches break up the projected ellipse and give the near edge
  // height, so it still reads when the chase camera grazes the attack plane.
  if(marked) {
    const points=shape.attributes.position;
    for(let i=0;i<72;i+=6) {
      points.setXYZ(i,points.getX(i)*.9,points.getY(i)*.9,.074);
    }
    points.setXYZ(72,points.getX(0),points.getY(0),points.getZ(0));
  }
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({
    color,side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.88
  }));
  mesh.rotation.x=-Math.PI/2;
  parent.add(mesh);
  return mesh;
}

// A single merged mesh per missile. The shell consists of individually
// raised plates, with the incandescent inner stone visible in the gaps.
function stone(parent,material,lava) {
  const body=assembly(material),core=new T.IcosahedronGeometry(1,0);
  const points=core.attributes.position;
  const tint=lava?["#752134","#a53623","#4a2335"]:["#54476d","#75608b","#473d64"];
  const crust=tint.map(()=>[]),edges=[],center=v();
  const face=[v(),v(),v()];
  for(let i=0;i<points.count;i+=3) {
    center.set(0,0,0);
    face.forEach((p,j)=>center.add(p.fromBufferAttribute(points,i+j)));
    center.multiplyScalar(1/3);
    const lift=1.09+.055*Math.sin(i*5);
    const top=face.map((p,j)=>p.clone().lerp(center,(lava?.22:.11)+.07*Math.sin(i+j)).multiplyScalar(lift));
    const inner=top.map(p=>p.clone().multiplyScalar(.85));
    top.forEach((p,j)=>{
      const k=(j+1)%3;
      crust[(i/3)%crust.length].push(p.x,p.y,p.z);
      for(const vertex of [p,top[k],inner[j],inner[j],top[k],inner[k]]) {
        edges.push(vertex.x,vertex.y,vertex.z);
      }
    });
  }
  body.add(core,lava?"#ff8325":"#ffce4e",2,0,0,0);
  function layer(vertices,color) {
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    g.computeVertexNormals();
    body.add(g,color,0,0,0,0);
  }
  layer(edges,lava?"#ed4a17":"#998260");
  crust.forEach((layerPoints,i)=>layer(layerPoints,tint[i]));
  return body.finish(parent,lava?"Magma bomb":"Faultstone");
}

function spear(parent,material) {
  const crystal=assembly(material);
  crystal.add(new T.OctahedronGeometry(1).scale(.67,3.24,.67),"#69dfff",1,0,0,0);
  for(let i=0;i<3;i++) {
    const a=i*TAU/3;
    crystal.add(new T.OctahedronGeometry(1).scale(.32,1.73,.32),
      i?"#87faff":"#e9ffff",i?1:2,.44*Math.sin(a),-1,.44*Math.cos(a),a,-.21);
  }
  return crystal.finish(parent,"Glacier lance");
}

function stoneFist(parent,material) {
  const b=assembly(material);
  b.drum(-9,2.75,16,"#473d65",0,3.35,7);
  b.drum(-2,3.4,1.16,"#bf7928",1,3.8,8);
  b.drum(-2.1,3.76,.26,"#ffce4e",2,3.86,8);
  b.add(new T.DodecahedronGeometry(1).scale(4,2.85,3.1),"#584569",0,0,-.4,0);
  for(let i=0;i<4;i++) {
    b.add(new T.DodecahedronGeometry(1.58).scale(.96,1.42,1.37),
      i%2?"#8b80a4":"#786e92",0,(i-1.5)*2,.6-Math.abs(i-1.5)*.44,1.2,0,.17);
  }
  return b.finish(parent,"Atlas's gauntlet");
}

// A translucent crest spans the actual vertical danger band. Keep the
// centre bright, fading out before the two thin rings marking safe height.
function wavefront(parent) {
  const points=[],colors=[],indices=[];
  for(let i=0;i<=72;i++) {
    const angle=i*TAU/72;
    for(let y=-1;y<=1;y++) {
      const r=y?.89:1;
      points.push(r*Math.sin(angle),y||.11*Math.sin(18*angle),r*Math.cos(angle));
      colors.push(1,.57,.12,y?0:.34);
      if(i && y!==-1) {
        const k=i*3+y+1;
        indices.push(k-4,k-1,k,k-4,k,k-3);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(points,3));
  g.setAttribute("color",new T.Float32BufferAttribute(colors,4));
  g.setIndex(indices);
  const crest=new T.Mesh(g,new T.MeshBasicMaterial({
    transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide
  }));
  parent.add(crest);
  return crest;
}

// Sample the same trajectory behind each projectile. Recomputing from shot
// time avoids stretched streaks across a pause, time dilation or a new cast.
function path(point,source,target,arc,u) {
  point.lerpVectors(source,target,u);
  point.y+=Math.sin(u*Math.PI)*arc;
  return point;
}

function trails(parent) {
  const count=6;
  const plumes=new T.InstancedMesh(
    new T.CylinderGeometry(.84,1,1,5,1,true),
    new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false}),
    count*3);
  plumes.frustumCulled=false;
  parent.add(plumes);
  const head=v(),tail=v(),axis=v(),scratch=new T.Object3D();
  let n=0;
  return {
    reset(color) {
      plumes.material.color.set(color);
      n=0;
    },
    trace(source,target,arc,u,size) {
      const length=Math.min(u,.31);
      path(head,source,target,arc,u);
      for(let i=0;i<count;i++) {
        path(tail,source,target,arc,u-length*(i+1)/count);
        axis.subVectors(tail,head);
        const width=size*(1-i/count)*.76;
        scratch.position.lerpVectors(head,tail,.5);
        scratch.scale.set(width,axis.length(),width);
        scratch.quaternion.setFromUnitVectors(up,axis.normalize());
        scratch.updateMatrix();
        plumes.setMatrixAt(n++,scratch.matrix);
        head.copy(tail);
      }
    },
    finish() {
      plumes.count=n;
      plumes.visible=n>0;
      if(n) plumes.instanceMatrix.needsUpdate=true;
    }
  };
}

// Reuse a single set of meshes for every tell, including the second cast in a chain.
export function createHazards(stage) {
  const group=new T.Group();
  stage.add(group);
  const rims=[-1,0,1].map(()=>ring(group,"#ff755b",.045,true));
  const timer=ring(group,"#fff5c8",.064);
  const surge=ring(group,"#ffb144",.065);
  const crest=wavefront(group);
  const waves=[-1,1].map(()=>ring(group,"#ffdea1",.018));
  const material=carvedMaterial(),wake=trails(group);
  const boulderMesh=stone(group,material,false);
  const magma=stone(group,material,true);
  const ice=spear(group,material);
  const rocks=rims.map((_,i)=>{
    const root=new T.Group();
    group.add(root);
    const salvo=i?magma.clone():magma,shard=i?ice.clone():ice;
    root.add(salvo,shard);
    if(i===1) root.add(boulderMesh);
    return {root,salvo,shard,light:halo(root,0,0,0,6,"#ff7841",.86)};
  });
  const columns=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),16);
  columns.frustumCulled=false;
  group.add(columns);
  const punch=stoneFist(group,material);
  const rails=[-1,1].map(()=>{
    const rail=new T.Mesh(new T.BoxGeometry(.21,.21,1),new T.MeshBasicMaterial({color:"#ff8141"}));
    group.add(rail);
    return rail;
  });
  const scratch=new T.Object3D(),source=v(),target=v(),dir=v(),grip=v();
  let current=null;
  return function update(s,p,actor,time,reduced=false) {
    group.visible=!!s;
    if(!s) {current=null;return;}
    const u=clamp((s.age-s.tell)/(s.duration-s.tell),0,1);
    const prep=Math.min(s.age/s.tell,1);
    const a=s.from,fan=s.shape==="fan",plane=s.shape==="plane";
    const risk=danger(s,p);
    const radius=plane?11:s.radius;
    const pulse=reduced?0:.5+.5*Math.cos(time*9);
    for(let i=0;i<3;i++) {
      const rim=rims[i],offset=(i-1)*10;
      rim.visible=fan||i===1;
      rim.position.set(plane?p.x:s.x+s.dz*offset,s.y-.65,plane?p.z:s.z-s.dx*offset);
      rim.material.color.set(risk?"#ff6853":"#52ffd2");
      rim.material.opacity=risk?.8+.18*pulse:.65;
      rim.scale.setScalar(radius);
    }
    timer.position.copy(rims[1].position);
    timer.scale.setScalar(radius*(1-s.age/s.duration));
    crest.visible=surge.visible=plane;
    if(plane) {
      surge.position.set(a.x,s.y,a.z);
      surge.scale.setScalar(2+(s.range-2)*u);
      surge.material.opacity=.4+.55*smoothstep(prep,.42,1);
      crest.position.copy(surge.position);
      crest.scale.set(surge.scale.x,s.radius,surge.scale.x);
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
    wake.reset(a.color);
    boulderMesh.visible=boulder;
    rocks.forEach(({root,salvo,shard,light},i)=>{
      root.visible=fan || (boulder && i===1);
      if(!root.visible) return;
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
      path(root.position,source,target,s.arc,u);
      const size=(boulder?3.6:1.85)*smoothstep(prep,0,.36);
      root.scale.setScalar(size);
      salvo.visible=s.kind==="salvo";
      shard.visible=s.kind==="ice";
      light.material.color.set(a.color);
      if(shard.visible) shard.quaternion.setFromUnitVectors(up,dir.subVectors(target,source).normalize());
      else (boulder?boulderMesh:salvo).rotation.set(time*1.6,time*2,side);
      if(!reduced && u>0) wake.trace(source,target,s.arc,u,shard.visible?size*.52:size);
    });
    wake.finish();
  };
}
