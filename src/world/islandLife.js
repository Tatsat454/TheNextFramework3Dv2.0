import * as T from "three";
import { createStylizedMaterial,createTintedInstanceMaterial,setInstanceTints,flatten } from "./shading.js";
import { assembly, TAU } from "./observatory/surfaces.js";
import { mulberry32 } from "./noise.js";

const wood="#784433", cream="#fff0bd", tile="#bb4745", blue="#295179", gold="#fbbf51";
const vec=(...p)=>new T.Vector3(...p);

// The same centerline samples drive channel carving, foam, the current and the minimap.
function stream(group,path){
  const points=[],uv=[],triangles=[];
  let length=0;
  for(let i=0;i<path.length;i++){
    const p=path[i],prev=path[i-1]??p,next=path[i+1]??p;
    const lateral=vec(next.z-prev.z,0,prev.x-next.x).normalize();
    length+=p.distanceTo(prev);
    for(const s of [-1,1]){
      const q=p.clone().addScaledVector(lateral,s*5.75);
      points.push(q.x,q.y+.06,q.z);
      uv.push(s,length);
    }
    const j=2*i;
    if(i) triangles.push(j-2,j-1,j,j,j-1,j+1);
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(triangles);
  geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const mat=createStylizedMaterial({
    side:T.DoubleSide,
    vertexPars:"varying vec2 flow;",
    vertexMain:"flow=uv;",
    fragmentPars:"varying vec2 flow;",
    fragmentMain:`
      float steep=1.-abs(normal.y);
      vec2 current=vec2(flow.x*8.,flow.y*.38-uTime*(.98+steep*1.8));
      float glint=snoise(current)+.38*snoise(current*2.3);
      float edge=smoothstep(.72,.87,abs(flow.x)+.12*glint);
      float foam=smoothstep(.64,.86,glint+.44*steep);
      vec3 water=mix(vec3(.016,.37,.61),vec3(.12,.81,.78),.46+.19*glint+.42*steep);
      outColor=mix(water,vec3(.85,1.,1.),max(foam,edge))*(1.-.63*uNight);
    `,
  });
  const mesh=new T.Mesh(geo,mat);
  mesh.name="Spring run";
  group.add(mesh);
}

function buildings(group,terrain,colliders){
  const mat=createStylizedMaterial({
    vertexPars:"attribute vec4 pigment; varying vec4 c;",
    vertexMain:"c=pigment;",
    fragmentPars:"varying vec4 c;",
    fragmentMain:"outColor=stylize(c.rgb,normal,vWorldPosition,0.,shadowMask)+c.rgb*c.a*uNight*.42;",
  });
  const blades=[];
  const height=terrain.heightAt;
  function cottage(x,z,angle,roof,scale){
    const a=assembly(mat);
    a.box(0,1.64,0,5.6,5.15,4.9,cream);
    for(const s of [-1,1]){
      for(const r of [-1,1]) a.box(2.76*s,1.73,r*2.41,.22,5.25,.22,wood);
      a.box(1.65*s,5.12,0,4.34,.34,6.24,roof,0,0,-s*.59);
      for(let i=0;i<8;i++) a.box(1.65*s,5.31,-2.96+i*.84,4.27,.082,.105,roof,0,0,-s*.59);
      a.box(1.74*s,2.26,2.486,1.25,1.48,.14,wood);
      a.box(1.74*s,2.26,2.57,1.06,1.27,.05,"#ffb43c",2);
      a.box(1.74*s,2.26,2.636,.076,1.32,.058,wood);
      a.box(1.74*s,2.26,2.636,1.1,.082,.058,wood);
      a.box(1.74*s,1.52,2.72,1.47,.17,.44,wood);
      for(let i=0;i<5;i++)a.add(new T.IcosahedronGeometry(.19,0),i%2?gold:"#e6576d",0,1.74*s-.48+i*.24,1.74,2.76);
    }
    for(let i=0;i<8;i++)a.box(0,4.27+i*.23,0,5.4-i*.67,.24,4.9,wood);
    for(const y of [.28,3.84])a.box(0,y,0,5.9,.2,5.06,wood);
    a.box(0,1.48,2.52,1.27,3.03,.24,blue);
    a.box(0,1.99,2.65,.74,.88,.06,"#ffd86d",1);
    a.box(1.92,5.45,-1,.91,2.55,.91,"#9b5140");
    a.box(1.92,6.69,-1,1.12,.32,1.12,wood);
    const mesh=a.finish(group,"Cottage");
    mesh.position.set(x,height(x,z),z);mesh.rotation.y=angle;mesh.scale.setScalar(scale);
    mesh.castShadow=mesh.receiveShadow=true;
    colliders.push({x,z,radius:3.35*scale});
  }
  for(const s of [-1,1]){
    cottage(s*22,-5,-s*.85,s>0?tile:blue,1.25);
    cottage(s*25,9,-s*1.35,s>0?blue:tile,1.02);
  }
  cottage(-143,170,1.21,tile,1.15);
  cottage(-155,163,.36,blue,.87);
  cottage(-153,187,2.42,tile,.96);
  for(const [x,z,size] of [[169,-124,1.18],[201,-167,.87],[-76,146,.88]]){
    const tower=assembly(mat);
    tower.drum(4,3.54,11.5,cream,0,2.27,12);
    tower.drum(11.46,3.04,4.02,tile,0,.08,12);
    for(const y of [1,6,9.5]) tower.drum(y,3.6-y*.11,.35,wood,0,3.6-y*.11,12);
    tower.box(0,1.46,3.24,1.43,3,.28,wood);
    const mill=tower.finish(group,"Windmill");
    mill.position.set(x,height(x,z),z);mill.scale.setScalar(size);mill.castShadow=true;
    const rotor=assembly(mat);
    for(let i=0;i<4;i++){
      const theta=i*Math.PI/2;
      rotor.box(-3.51*Math.sin(theta),3.51*Math.cos(theta),0,.21,7.36,.25,wood,0,0,theta);
      for(let k=0;k<7;k++){
        const d=2.4+.73*k;
        rotor.box(-d*Math.sin(theta)+.73*Math.cos(theta),d*Math.cos(theta)+.73*Math.sin(theta),0,1.34,.683,.14,cream,0,0,theta);
      }
    }
    rotor.add(new T.DodecahedronGeometry(.66),gold,0,0,0,.1);
    const hub=rotor.finish(mill,"Sails");
    hub.position.set(0,8.96,3.71);hub.castShadow=true;
    blades.push(hub);
    colliders.push({x,z,radius:size*3.54});
  }
  return blades;
}

export function createIslandLife(terrain,colliders,avoid){
  const group=new T.Group();
  const rng=mulberry32(703);
  const {features:f,heightAt:h}=terrain;
  for(const channel of [f.river,f.cascade]) stream(group,channel);
  const rotors=buildings(group,terrain,colliders);
  const batches=new Map();
  function put(shape,position,scale,color,rotation=[0,0,0]){
    if(!batches.has(shape))batches.set(shape,[]);
    const matrix=new T.Matrix4().compose(vec(...position),new T.Quaternion().setFromEuler(new T.Euler(...rotation,"YXZ")),vec(...scale));
    batches.get(shape).push({matrix,color:new T.Color(color)});
  }
  function branch(a,b,r,color){
    const from=vec(...a), to=vec(...b), d=to.clone().sub(from);
    const e=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),d.clone().normalize()),"YXZ");
    put("log",from.lerp(to,.5).toArray(),[r,d.length(),r],color,[e.x,e.y,e.z]);
  }
  function cherry(x,z,size){
    const y=h(x,z),t=size;
    branch([x,y-.64,z],[x+.18*t,y+3.44*t,z],.38*t,"#683a44");
    for(let i=0;i<5;i++){
      const a=i*2.4,r=i===4?0:1.75*t;
      const cx=x+Math.cos(a)*r,cz=z+Math.sin(a)*r,cy=y+(i===4?5.63:3.42+i*.35)*t;
      branch([x,y+1.64*t,z],[cx,cy,cz],.179*t,"#683a44");
      put("bloom",[cx,cy,cz],[2.16*t,1.44*t,1.97*t],["#ee7096","#ffaec3","#f288aa","#ffa8be","#ffd2da"][i],[0,a,.16]);
    }
    colliders.push({x,z,radius:.46*t});
  }
  for(const [x,z,s] of [[-13,8,1.3],[13,8,1.34],[-19,18,1.1],[19,19,1.2],[-12,28,.92],[13,30,1.06],
    [48,45,1.13],[90,64,1.21],[53,64,1],[-63,-108,1.24],[-65,-139,1.42],
    [177,44,1.33],[174,78,1.12],[220,74,1.2],[-125,143,1.08]]){
    cherry(x,z,s);
  }
  for(const [cx,cz] of [[-138,-185],[-93,-206],[-123,14],[75,-60],[19,95],[-63,119],[225,27],[-197,-123]]){
    for(let i=0;i<15;i++){
      const x=cx+rng()*36-18,z=cz+rng()*32-16;
      if(h(x,z)>2 && terrain.slopeAt(x,z)<.15 && terrain.pathAt(x,z)<.01 && !terrain.streamAt(x,z)
        && !avoid.some(a=>Math.hypot(x-a.x,z-a.z)<a.radius)) cherry(x,z,.72+rng()*.78);
    }
  }
  for(let i=0;i<1550;i++){
    const x=rng()*560-270,z=106+rng()*173,y=h(x,z);
    if(y<.32||y>2.18||terrain.pathAt(x,z)>.01||terrain.slopeAt(x,z)>.17||avoid.some(a=>Math.hypot(x-a.x,z-a.z)<a.radius))continue;
    const t=.65+rng()*.68, top=[x+t,y+5*t,z];
    branch([x,y-.5,z],top,.257*t,wood);
    for(let j=0;j<7;j++){
      const a=j*TAU/7;
      put("leaf",[x+t+Math.sin(a)*1.44*t,top[1]+.27*t,z+Math.cos(a)*1.44*t],[.74*t,.23*t,2.14*t],j%2?"#278859":"#67b849",[rng()*.62-.44,a,0]);
    }
    colliders.push({x,z,radius:.32});
  }
  // Low clusters of cornflowers, daisies and poppies in the open fields.
  for(let i=0;i<650;i++){
    const x=97+rng()*154,z=-201+rng()*131;
    if(h(x,z)<4||terrain.slopeAt(x,z)>.12||terrain.pathAt(x,z)>.01) continue;
    const color=["#ffd866","#fff7df","#f66752","#9093ff"][i%4];
    for(let j=0;j<8;j++){
      const a=x+3*rng(),b=z+3*rng();
      put("leaf",[a,h(a,b)+.53,b],[.235,.19,.22],color);
    }
  }
  // Foam over the two drop pools.
  for(const [z,y] of [[-16,11],[-4,.12]]) for(let i=0;i<32;i++){
    const t=.4+1.1*rng();
    put("foam",[-207+rng()*9-4.5,y+rng()*.6,z+2*rng()],[t,t*.72,t],"#ddf8ff");
  }
  const shapes={log:new T.CylinderGeometry(.72,1,1,6),bloom:new T.DodecahedronGeometry(1),leaf:new T.OctahedronGeometry(1),foam:new T.IcosahedronGeometry(1)};
  let spray;
  for(const [key,list] of batches){
    const geo=flatten(shapes[key]);
    const mesh=new T.InstancedMesh(geo,createTintedInstanceMaterial(),list.length);
    list.forEach(({matrix},i)=>mesh.setMatrixAt(i,matrix));
    setInstanceTints(geo,list.map(item=>item.color));
    mesh.castShadow=key!=="leaf"&&key!=="foam";
    mesh.receiveShadow=true;
    if(key==="foam")spray=mesh;
    group.add(mesh);
  }
  return {group,update(t){
    rotors.forEach((hub,i)=>{hub.rotation.z=.5*i+t*(.49+i*.054);});
    spray.position.y=.23*Math.sin(t*4);
  }};
}
