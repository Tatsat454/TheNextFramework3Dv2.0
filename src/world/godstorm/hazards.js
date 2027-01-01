import * as T from "three";
import { assembly, halo, TAU } from "../observatory/surfaces.js";
import { carvedMaterial } from "./sculpt.js";
import { beamAngle, danger, heading, flight, path, spread, CEILING, FLOOR } from "./patterns.js";

const {clamp,lerp,smoothstep}=T.MathUtils;
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);
// Edge and fill. Red disappears into the caldera, so Cinder's zones are
// drawn as a bright line around a dark hole instead.
const PAINT={hot:["#ff4a3a","#ff4a3a",1],calm:["#ffcf8a","#ffcf8a",.5],safe:["#5dffc0","#5dffc0",1.5],
  burn:["#fff6d8","#2b0030",2.1],faint:["#ffe6b8","#2b0030",1]},LOCKED="#ffffff";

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

// Streaks behind everything in flight. One instanced mesh for the whole volley.
function trails(parent,limit=180) {
  const plumes=new T.InstancedMesh(new T.CylinderGeometry(.84,1,1,5,1,true),
    new T.MeshBasicMaterial({transparent:true,opacity:.34,depthWrite:false}),limit);
  plumes.frustumCulled=false;
  parent.add(plumes);
  const axis=v(),scratch=new T.Object3D(),tint=new T.Color();
  let n=0;
  plumes.setColorAt(0,tint);
  return {
    add(head,tail,width,color) {
      if(n>=limit) return;
      const length=axis.subVectors(tail,head).length();
      if(length<.001) return;
      scratch.position.lerpVectors(head,tail,.5);
      scratch.scale.set(width,length,width);
      scratch.quaternion.setFromUnitVectors(up,axis.divideScalar(length));
      scratch.updateMatrix();
      plumes.setMatrixAt(n,scratch.matrix);
      plumes.setColorAt(n++,tint.set(color));
    },
    begin(){ n=0; },
    finish() {
      plumes.count=n;
      plumes.visible=n>0;
      if(n) plumes.instanceMatrix.needsUpdate=plumes.instanceColor.needsUpdate=true;
    }
  };
}

const disc=new T.CircleGeometry(1,56),rim=new T.RingGeometry(.93,1,72),sheet=new T.PlaneGeometry(1,1);
const arc=2.1;
const band=new T.CylinderGeometry(1,1,1,56,1,true,-arc/2,arc);
const lip=new T.TorusGeometry(1,.0062,4,64,arc).rotateX(Math.PI/2).rotateY(-Math.PI/2+arc/2);

// A zone is painted on the wall Zeus flies along, over the top of everything.
// The dark part grows from the middle. When it fills the outline, it hits.
function makeZone(parent) {
  const root=new T.Group();
  parent.add(root);
  const paint=(shape,opacity,order)=>{
    const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,
      opacity,depthWrite:false,depthTest:false}));
    mesh.renderOrder=order;
    mesh.userData.base=opacity;
    root.add(mesh);
    return mesh;
  };
  const circles=[0,1,2].map(()=>({back:paint(disc,.12,5),fill:paint(disc,.2,6),edge:paint(rim,.95,7)}));
  const column={back:paint(sheet,.12,5),fill:paint(sheet,.2,6),edges:[paint(sheet,.95,7),paint(sheet,.95,7)]};
  const wall={back:paint(band,.12,5),fill:paint(band,.2,6),edges:[paint(lip,.95,7),paint(lip,.95,7)]};
  const every=[...circles.flatMap(Object.values),column.back,column.fill,...column.edges,wall.back,wall.fill,...wall.edges];
  return {root,update(s,p,time,reduced) {
    root.visible=!!s && s.shape!=="swarm" && s.shape!=="orb";
    if(!root.visible) return;
    const u=clamp(s.age/s.duration,0,1),inside=danger(s,p) || heading(s,p),refuge=s.shape==="refuge";
    const round=["sphere","lane","fan","refuge"].includes(s.shape);
    const wide=s.shape==="plane" || s.shape==="beam";
    const snapped=s.lock>0 && s.age>=s.lock && s.age<s.lock+.13;
    const dark=s.from.name==="Cinder";
    const [line,tint,weight]=PAINT[refuge?"safe":inside?dark?"burn":"hot":dark?"faint":"calm"];
    const beat=reduced || s.age<s.lock?1:.82+.18*Math.sin(time*26);
    // A beam has to come round first, so its band stays faint until then.
    const strength=weight*smoothstep(s.age,0,.12)*beat;
    for(const mesh of every) {
      mesh.visible=false;
      const edge=mesh.userData.base>.5;
      mesh.material.color.set(snapped?LOCKED:edge?line:tint);
      mesh.material.opacity=Math.min(1,mesh.userData.base*(edge?Math.min(1,strength):strength));
    }
    root.rotation.y=s.angle;
    if(round) {
      root.position.set(s.x,s.y,s.z);
      circles.forEach((c,i)=>{
        if(s.shape!=="fan" && i!==1) return;
        const [x,y]=spread(s,i);
        const fill=refuge?1-u:u;
        for(const mesh of [c.back,c.fill,c.edge]) { mesh.visible=true;mesh.position.set(x,y,0); }
        c.back.scale.setScalar(s.radius);
        c.edge.scale.setScalar(s.radius);
        c.fill.scale.setScalar(Math.max(.001,s.radius*fill));
      });
    } else if(wide) {
      root.position.set(s.from.x,s.y,s.from.z);
      for(const mesh of [wall.back,wall.fill,...wall.edges]) mesh.visible=true;
      wall.back.scale.set(s.range,s.radius*2,s.range);
      wall.fill.scale.set(s.range,Math.max(.001,s.radius*2*Math.min(1,s.shape==="beam"?s.age/s.tell:u)),s.range);
      wall.edges.forEach((edge,i)=>{ edge.scale.setScalar(s.range);edge.position.y=(i?1:-1)*s.radius; });
    } else {
      const height=CEILING-FLOOR+44;
      root.position.set(s.x,(CEILING+FLOOR)/2,s.z);
      for(const mesh of [column.back,column.fill,...column.edges]) mesh.visible=true;
      column.back.scale.set(s.radius*2,height,1);
      column.fill.scale.set(Math.max(.001,s.radius*2*u),height,1);
      column.edges.forEach((edge,i)=>{ edge.scale.set(.24,height,1);edge.position.x=(i?1:-1)*s.radius; });
    }
  }};
}

// One of everything a Titan can throw. A handful of these cover any overlap.
function makeSlot(stage,models,material,wake) {
  const group=new T.Group();
  stage.add(group);
  const zone=makeZone(stage);
  const rocks=[0,1,2].map(i=>{
    const root=new T.Group();
    group.add(root);
    const magma=models.magma.clone(),shard=models.shard.clone(),boulder=i===1?models.boulder.clone():null;
    root.add(magma,shard);
    if(boulder) root.add(boulder);
    return {root,magma,shard,boulder,light:halo(root,0,0,0,6,"#ff7841",.86)};
  });
  const pillars=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({transparent:true,opacity:.62,depthWrite:false}),16);
  pillars.frustumCulled=false;
  const fist=models.fist.clone();
  const glow=opacity=>new T.MeshBasicMaterial({transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const crest=new T.Mesh(new T.CylinderGeometry(1,1,1,72,1,true),glow(.5));
  const tube=new T.CylinderGeometry(1,1,1,10,1,true).translate(0,.5,0);
  const beam=[.95,.34,.12].map(opacity=>new T.Mesh(tube,glow(opacity)));
  beam[0].material.color.set("#ffffff");
  const shell=new T.Mesh(new T.IcosahedronGeometry(1,3),new T.MeshBasicMaterial({wireframe:true,transparent:true,opacity:.5,depthWrite:false}));
  group.add(pillars,fist,crest,...beam,shell);
  const scratch=new T.Object3D(),spot=v(),last=v(),grip=v(),target=v(),axis=v();
  let current=null;
  return function update(s,p,actor,time,reduced) {
    group.visible=!!s;
    zone.update(s,p,time,reduced);
    if(!s) { current=null;return; }
    const u=flight(s),prep=clamp(s.age/s.tell,0,1),color=s.from.color;
    const boulder=s.kind==="boulder",fan=s.shape==="fan";
    if(boulder && (s!==current || prep<1)) actor.fist.getWorldPosition(grip);
    current=s;
    rocks.forEach(({root,magma,shard,boulder:rock,light},i)=>{
      root.visible=fan || (boulder && i===1);
      if(!root.visible) return;
      const size=(boulder?3.9:2)*smoothstep(prep,0,.36);
      spot.copy(path(s,i,u));
      if(boulder) {
        // Surface through the plinth, travel with the fist, then let go.
        if(prep<1) { spot.copy(grip);spot.y=lerp(s.from.y-2,grip.y,smoothstep(prep,.12,.36)); }
        else spot.lerp(grip,1-smoothstep(u,0,.22));
      }
      root.position.copy(spot);
      // Cracked by one hit: it flares until the second sends it back.
      root.scale.setScalar(size*(boulder && s.hp===1?1+.07*Math.sin(time*40):1));
      magma.visible=s.kind==="salvo";
      shard.visible=s.kind==="ice";
      if(rock) rock.visible=boulder;
      light.material.color.set(boulder && s.hp===1?"#ffffff":color);
      last.copy(path(s,i,Math.max(0,u-.02)));
      if(shard.visible) {
        axis.subVectors(path(s,i,Math.min(1,u+.02),target),last);
        if(axis.lengthSq()>.0001) shard.quaternion.setFromUnitVectors(up,axis.normalize());
      } else (rock&&boulder?rock:magma).rotation.set(time*1.6,time*2,i);
      if(reduced || u<=0) return;
      last.copy(spot);
      for(let j=1;j<=6;j++) {
        target.copy(path(s,i,Math.max(0,u-.05*j)));
        wake.add(last,target,size*(1-j/6)*.7,color);
        last.copy(target);
      }
    });
    fist.visible=s.kind==="fist" && prep>.6;
    if(fist.visible) {
      fist.position.set(s.x,-22+smoothstep(u,0,1)*58,s.z);
      fist.rotation.y=s.angle;
      fist.scale.setScalar(.5+.75*u);
    }
    pillars.visible=s.kind==="eruption" || s.kind==="blizzard";
    if(pillars.visible) {
      const frost=s.kind==="blizzard";
      pillars.material.color.set(color);
      for(let i=0;i<pillars.count;i++) {
        const a=i*TAU/16+time*.68,r=s.radius*(frost?1.7-.8*u-.3*prep:.72+.16*(i%3));
        const rise=frost?Math.cos(i*3+time*4)*11:lerp(-34,12+(i%5)*5,u);
        scratch.position.set(s.x+Math.sin(a)*r,(frost?s.y:20)+rise,s.z+Math.cos(a)*r);
        scratch.scale.set(frost?.55:.8,frost?2+u*9:4+u*17,frost?.55:.8);
        scratch.rotation.z=frost?1.1+Math.sin(a)*.4:Math.sin(a)*.12;
        scratch.updateMatrix();
        pillars.setMatrixAt(i,scratch.matrix);
      }
      pillars.instanceMatrix.needsUpdate=true;
    }
    crest.visible=s.shape==="plane" && u>0;
    if(crest.visible) {
      crest.position.set(s.from.x,s.y,s.from.z);
      crest.scale.set(4+(s.range-4)*u,s.radius*1.7,4+(s.range-4)*u);
      crest.material.color.set(color);
      crest.material.opacity=.3+.3*u;
    }
    const firing=s.shape==="beam" && s.age<s.duration;
    beam.forEach(mesh=>mesh.visible=firing);
    if(firing) {
      // Aim along the line first, then open up and sweep.
      const angle=beamAngle(s),hot=smoothstep(s.age,s.tell-.06,s.tell+.1)*(1-smoothstep(u,.94,1));
      actor.core.getWorldPosition(spot);
      target.set(s.from.x+Math.sin(angle)*s.range,s.y,s.from.z+Math.cos(angle)*s.range);
      axis.subVectors(target,spot);
      const length=axis.length()*2.3;
      axis.normalize();
      const flicker=reduced?1:1+.1*Math.sin(time*57);
      beam.forEach((mesh,i)=>{
        const width=lerp(.1,[1.35,2.5,4.2][i],hot)*flicker;
        mesh.position.copy(spot);
        mesh.scale.set(width,length,width);
        mesh.quaternion.setFromUnitVectors(up,axis);
        if(i) mesh.material.color.set(color);
      });
    }
    shell.visible=s.shape==="refuge";
    if(shell.visible) {
      shell.position.set(s.from.x,s.from.y+s.from.size*11,s.from.z);
      shell.scale.setScalar(lerp(10-4*prep,s.range+4,u*u));
      shell.material.color.set(color);
      shell.rotation.y=time*.8;
    }
  };
}

// Draw the whole volley from a fixed pool, so overlaps never build new meshes.
export function createHazards(stage) {
  const root=new T.Group(),shelf=new T.Group();
  stage.add(root);
  const material=carvedMaterial(),wake=trails(root);
  const models={boulder:stone(shelf,material,false),magma:stone(shelf,material,true),shard:spear(shelf,material),fist:stoneFist(shelf,material)};
  const slots=Array.from({length:6},()=>makeSlot(root,models,material,wake));
  const owners=slots.map(()=>null);
  const layer=shape=>{
    const mesh=new T.InstancedMesh(shape,new T.MeshBasicMaterial(),16);
    mesh.frustumCulled=false;
    root.add(mesh);
    return mesh;
  };
  const orbs=layer(new T.OctahedronGeometry(1)),glows=Array.from({length:16},()=>halo(root,0,0,0,8,"#ffffff",.95));
  const returns=[0,1].map(()=>{
    const mesh=models.boulder.clone();
    root.add(mesh);
    halo(mesh,0,0,0,7,"#fff0a0",.95);
    return mesh;
  });
  const scratch=new T.Object3D(),spot=v(),tail=v();
  return function update(battle,actor,time,reduced=false) {
    const p=battle.player,timed=battle.shots.filter(s=>s.shape!=="orb");
    wake.begin();
    owners.forEach((s,i)=>{ if(s && !timed.includes(s)) owners[i]=null; });
    for(const s of timed) if(!owners.includes(s)) {
      const free=owners.indexOf(null);
      if(free>=0) owners[free]=s;
    }
    slots.forEach((slot,i)=>slot(owners[i],p,actor,time,reduced));
    let n=0;
    for(const s of battle.shots) {
      if(s.shape!=="orb" || n>=16) continue;
      const size=smoothstep(s.age,0,.3)*1.15;
      scratch.position.set(s.x,s.y,s.z);
      scratch.rotation.set(time*3+n,time*4,0);
      scratch.scale.setScalar(size);
      scratch.updateMatrix();
      orbs.setMatrixAt(n,scratch.matrix);
      const glow=glows[n++];
      glow.position.copy(scratch.position);
      glow.scale.setScalar(size*(7+Math.sin(time*14+n)));
      glow.material.color.set(s.from.color);
      if(reduced) continue;
      spot.copy(scratch.position);
      for(let j=1;j<=4;j++) {
        tail.set(s.x-s.vx*.06*j,s.y-s.vy*.06*j,s.z-s.vz*.06*j);
        wake.add(spot,tail,size*(.95-.22*j),s.from.color);
        spot.copy(tail);
      }
    }
    orbs.count=n;
    orbs.visible=n>0;
    orbs.instanceMatrix.needsUpdate=n>0;
    glows.forEach((glow,i)=>glow.visible=i<n);
    returns.forEach((mesh,i)=>{
      const r=battle.returns[i];
      mesh.visible=!!r;
      if(!r) return;
      const u=clamp(r.age/r.travel,0,1);
      const place=(out,k)=>{ out.lerpVectors(r.from,r.to,k);out.y+=Math.sin(k*Math.PI)*4;return out; };
      place(mesh.position,u);
      mesh.scale.setScalar(3.9);
      mesh.rotation.set(time*9,time*7,0);
      if(!reduced) wake.add(mesh.position,place(tail,Math.max(0,u-.35)),2.6,"#ffe07a");
    });
    wake.finish();
  };
}
