import { porch } from "./village/porches.js";
import * as T from "three";
import { createStylizedMaterial,createTintedInstanceMaterial,setInstanceTints,flatten } from "./shading.js";
import { assembly, TAU } from "./observatory/surfaces.js";
import { currentGLSL } from "./current.js";
import { mulberry32 } from "./noise.js";

const wood="#784433", cream="#fff0bd", tile="#bb4745", blue="#295179", gold="#fbbf51";
const vec=(...p)=>new T.Vector3(...p);

// The same centerline samples drive channel carving, foam, the current and the minimap.
function stream(group,run,lake=null){
  // Cover the rounded recess at each headwater. The fast stretch over
  // the ledge starts exactly at the end of the horizontal water mesh.
  const path=run.slice();
  const mouth=path.at(-1).y<.01;
  // Let the lake and river share their outlet row. Follow the bank with
  // short strips so the corners cannot protrude through a downhill slope.
  const rows=lake ? 16 : 0;
  const widths=[];
  if(lake){
    const {radiusX:rx,radiusZ:rz}=lake;
    for(let i=1;i<=rows;i++){
      const t=i/rows;
      path.unshift(lake.point((rx+2)*(2*t-1),0));
      widths.unshift((rz+3.65)*Math.sqrt(4*t*(1-t))+.9);
    }
  }
  const points=[],uv=[],triangles=[];
  let length=-path[0].distanceTo(run[0]);
  for(let i=0;i<path.length;i++){
    const p=path[i],prev=path[i-1]??p;
    // Span several samples so the inside of tight bends never doubles back.
    const ahead=path[Math.min(path.length-1,i+3)], behind=path[Math.max(0,i-3)];
    const next=i===0 ? path[1] : ahead;
    const lateral=vec(next.z-behind.z,0,behind.x-next.x).normalize();
    if(lake && i<=rows) lateral.set(-lake.dz,0,lake.dx);
    const halfWidth=widths[i] ?? 5.75;
    if(i===path.length-1 && !mouth) lateral.set(1,0,0);
    length+=p.distanceTo(prev);
    const steps=8;
    for(let k=0;k<=steps;k++){
      const s=2*k/steps-1;
      const q=p.clone().addScaledVector(lateral,s*halfWidth);
      points.push(q.x,q.y+.06,q.z);
      uv.push(s*halfWidth/5.75,length);
      const j=i*(steps+1)+k;
      if(i && k) triangles.push(j-steps-2,j-steps-1,j-1,j-1,j-steps-1,j);
    }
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
    fragmentPars:currentGLSL+"varying vec2 flow;",
    // Fade the end and outer edges into the sea on the last few metres.
    fragmentAlpha:mouth ? `
      smoothstep(.065,.83,vWorldPosition.y) *
      mix(1.-smoothstep(.72,1.,abs(flow.x)),1.,smoothstep(.06,.49,vWorldPosition.y))
    ` : "1.0",
    fragmentMain:`
      // Along-channel coordinates carry glints around bends. The terrain
      // texture supplies actual bank depth, including the spring caps.
      float depth=max(0.,vWorldPosition.y-terrainData(vWorldPosition.xz).r);
      vec2 course=vec2(flow.x*5.75,flow.y);
      vec2 advected=course-vec2(0.,uTime*1.72);
      // Negative distances are upstream of the outlet. Slow the glints
      // there without stretching the texture as time accumulates.
      float still=1.-smoothstep(-9.,0.,flow.y);
      float warp=snoise(advected*.32);
      float cell=waterCells(advected*vec2(.38,.22)+.14*warp);
      float shore=1.-smoothstep(.08,1.6,depth+.12*warp);
      vec3 bed=mix(vec3(.021,.36,.58),vec3(.135,.76,.71),shore);
      bed*=.98+.046*warp;
      vec3 water=waterRamp(cell,bed,vec3(.29,.82,.9));
      float foam=1.-smoothstep(.045,.24,depth+.12*warp-.08*cell);
      float flecks=smoothstep(.05,.73,snoise(advected*.63));
      vec3 body=mix(bed,water,.08+.24*flecks+.16*shore);
      if(still>0.){
        vec2 drift=course*vec2(.37,.72)-uTime*vec2(.08,.18);
        float wave=snoise(drift+.25*snoise(drift*.47));
        float deep=smoothstep(.28,2.75,depth+.11*wave);
        vec3 pool=mix(vec3(.17,.81,.72),vec3(.014,.29,.55),deep);
        pool+=.028*wave+.28*smoothstep(.69,.82,wave);
        body=mix(body,pool,still);
      }
      outColor=mix(body,vec3(.77,.97,1.),foam)*currentLight(shadowMask);
    `,
  });
  mat.transparent=mouth;
  mat.forceSinglePass=true;
  const mesh=new T.Mesh(geo,mat);
  mesh.receiveShadow=true;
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
  const blades=[], homes=[];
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
    a.box(1.92,5.45,-1,.91,2.55,.91,"#9b5140");
    a.box(1.92,6.69,-1,1.12,.32,1.12,wood);
    const mesh=a.finish(group,"Cottage");
    mesh.position.set(x,height(x,z),z);mesh.rotation.y=angle;mesh.scale.setScalar(scale);
    mesh.castShadow=mesh.receiveShadow=true;
    const radius=3.35*scale;
    homes.push(porch(mesh,mat,terrain,{id:"cottage-"+homes.length,depth:2.5,radius,color:blue}));
    colliders.push({x,z,radius});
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
    const mill=tower.finish(group,"Windmill");
    mill.position.set(x,height(x,z),z);mill.scale.setScalar(size);mill.castShadow=true;
    // Clover Mill overlooks a steep drop to the southeast. Face the level meadow.
    if(blades.length===0) mill.rotation.y=-3*Math.PI/8;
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
    hub.position.set(0,8.96,3.71);
    hub.scale.setScalar(.78); // Leave the front door clear as sails turn.
    hub.castShadow=true;
    const home=porch(mill,mat,terrain,{id:"mill-"+blades.length,depth:3.56,radius:size*3.54,color:tile});
    homes.push(home);
    blades.push(hub);
    colliders.push({x,z,radius:size*3.54});
  }
  const beacon=new T.Group();
  const {x,z}=terrain.features.lighthouse;
  beacon.position.set(x,height(x,z),z);
  group.add(beacon);
  homes.push(porch(beacon,mat,terrain,{id:"beacon",depth:1.94,radius:3.4,yaw:Math.PI/2,rise:1,color:blue}));
  return {blades,homes};
}

// Reuse the island's foliage, stone and stem batches. Keep the outlet clear.
function lakeShore(terrain,put,colliders,lake,seed){
  const {y}=lake;
  const random=mulberry32(seed);
  for(const [dx,dz,r] of [[-9,-7,1.32],[-7.6,-6.6,.64],[-10.4,-6.8,.55],
      [4,-9,.75],[5.2,-9.3,1.24],[12.8,-6,.84],[14,-4.7,1.65],[13,-3.4,.66],
      [11.7,4.6,.83],[-9,5,.94],[-8.4,6,.47]]){
    const {x,z}=lake.point(dx,dz);
    const base=terrain.heightAt(x,z);
    put("bloom",[x,base+.13*r,z],[1.16*r,.79*r,r],
      r>1 ? "#848397" : "#a8a5ac",[.13,random()*TAU,.18]);
    colliders.push({x,z,radius:r,height:base+r});
  }
  for(const [dx,dz] of [[-6,-8],[2,-9],[7,-8],[12,-7],[12,2],[11,5],[2,10],[-9,4]]){
    for(let i=0;i<9;i++){
      const a=random()*TAU;
      const {x:px,z:pz}=lake.point(dx+.83*Math.sin(a),dz+.48*Math.cos(a));
      const base=terrain.heightAt(px,pz), top=Math.max(y,base)+.45+random()*.6;
      if(i%3===0){
        put("log",[px,(top+base)/2,pz],[.032,top-base,.032],"#648737");
        put("log",[px,top,pz],[.085,.35,.085],"#ac6333");
      }else{
        put("leaf",[px,(top+base)/2,pz],[.1,(top-base)*.75,.08],
          i%2 ? "#6cab40" : "#b0cd4c",[.44,a,0]);
      }
    }
  }
  for(const [dx,dz] of [[-4,-6],[8,-5],[8,4],[-5,6]]){
    for(let i=0;i<6;i++){
      const a=i*2.4;
      const {x:px,z:pz}=lake.point(dx+Math.sin(a)*Math.sqrt(i)*.82,dz+Math.cos(a)*Math.sqrt(i)*.82);
      const r=.38+random()*.21;
      put("bloom",[px,y+.095,pz],[r,.047,r*.85],i%2 ? "#67ae53" : "#36965f",[0,a,0]);
      if(i===0){
        for(let j=0;j<6;j++){
          const b=j*TAU/6;
          put("leaf",[px+.14*Math.sin(b),y+.21,pz+.14*Math.cos(b)],[.11,.09,.19],"#ffbacc",[-.48,b,0]);
        }
        put("bloom",[px,y+.26,pz],[.12,.1,.12],"#ffd459");
      }
    }
  }
}

export function createIslandLife(terrain,colliders,avoid){
  const group=new T.Group();
  const rng=mulberry32(703);
  const {features:f,heightAt:h}=terrain;
  stream(group,f.river,f.northLake);
  stream(group,f.westRuns[0],f.lake);
  stream(group,f.westRuns[1]);
  const {blades:rotors,homes}=buildings(group,terrain,colliders);
  for(const home of homes) avoid.push({...home.at(home.threshold+2),radius:4});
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
  const reserved=[];
  for(let i=0;i<1550;i++){
    const x=rng()*560-270,z=106+rng()*173,y=h(x,z);
    if(y<.32||y>2.18||terrain.pathAt(x,z)>.01||terrain.slopeAt(x,z)>.17||avoid.some(a=>Math.hypot(x-a.x,z-a.z)<a.radius))continue;
    const t=.65+rng()*.68, top=[x+t,y+5*t,z];
    // Retain the original random sequence and rock exclusion zones so
    // changing the eastern palms leaves scenery elsewhere undisturbed.
    if(x>65 && (z>133 || x>135)){
      for(let j=0;j<7;j++) rng();
      reserved.push({x,z,radius:2.82});
      continue;
    }
    branch([x,y-.5,z],top,.257*t,wood);
    for(let j=0;j<7;j++){
      const a=j*TAU/7;
      put("leaf",[x+t+Math.sin(a)*1.44*t,top[1]+.27*t,z+Math.cos(a)*1.44*t],[.74*t,.23*t,2.14*t],j%2?"#278859":"#67b849",[rng()*.62-.44,a,0]);
    }
    colliders.push({x,z,radius:.32});
  }
  avoid.push(...reserved);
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
  lakeShore(terrain,put,colliders,f.lake,8602);
  lakeShore(terrain,put,colliders,f.northLake,1721);
  const shapes={log:new T.CylinderGeometry(.72,1,1,6),bloom:new T.DodecahedronGeometry(1),leaf:new T.OctahedronGeometry(1)};
  for(const [key,list] of batches){
    const geo=flatten(shapes[key]);
    const mesh=new T.InstancedMesh(geo,createTintedInstanceMaterial(),list.length);
    list.forEach(({matrix},i)=>mesh.setMatrixAt(i,matrix));
    setInstanceTints(geo,list.map(item=>item.color));
    mesh.castShadow=key!=="leaf";
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  return {group,homes,update(t){
    rotors.forEach((hub,i)=>{hub.rotation.z=.5*i+t*(.49+i*.054);});
  }};
}
