import * as T from "three";
import { assembly, halo } from "../observatory/surfaces.js";
import { createStylizedMaterial, createTintedInstanceMaterial, setInstanceTints, shared } from "../shading.js";
import { RACE_GATE, RACE_GROUND } from "../layout.js";
import { asset, dice } from "./air.js";
import { islandBots, fillSeats } from "./bots.js";

// The arena around the race gate. Everything is laid out in the gate's own
// frame: +Z runs from the opening towards the arrivals, X runs across, and the
// round floor is centred MIDDLE metres in front of the gate.
export const MIDDLE=Math.hypot(RACE_GROUND.x-RACE_GATE.x,RACE_GROUND.z-RACE_GATE.z);
export const STRIP=6.2;
const cos=Math.cos(RACE_GATE.facing), sin=Math.sin(RACE_GATE.facing);
export const toGate=(x,z)=>{const dx=x-RACE_GATE.x,dz=z-RACE_GATE.z;return {x:dx*cos-dz*sin,z:dx*sin+dz*cos};};
export const toWorld=(x,z)=>({x:RACE_GATE.x+x*cos+z*sin,z:RACE_GATE.z-x*sin+z*cos});

export const STONE="#a99bbb", STONE_LIGHT="#b9acc9", SHADE="#7f6d98", GOLD="#eda63a", VOLT="#ffd52e", SKY="#5fe6ff", VIOLET="#a86bff", INK="#2c1766", PALE="#ece6f8", BANNER="#4a2a9c";
export const LIT=2, CLOTH=3, EMBLEM=4;

// One material for all masonry: 0 plain, LIT glows, CLOTH moves in the wind and
// an EMBLEM does both, so that it stays on its cloth.
let shade;
export const masonry=()=>shade??=createStylizedMaterial({
  vertexPars:"attribute vec4 pigment; varying vec4 vInk;",
  vertexMain:`vInk=pigment;
    if(pigment.a>2.5) transformed+=vec3(.10,.03,.16)*sin(uTime*2.6+position.x*.7+position.z*.9-position.y*1.6);`,
  fragmentPars:"varying vec4 vInk;",
  fragmentMain:"outColor=(vInk.a>1.5&&vInk.a<2.5)||vInk.a>3.5 ? vInk.rgb*(.82+.42*uNight) : stylize(vInk.rgb,normal,vWorldPosition,0.,shadowMask);"
});

const BOLT=new T.Shape([[.30,1],[-.52,-.14],[-.06,-.14],[-.30,-1],[.52,.22],[.08,.22]].map(q=>new T.Vector2(...q)));
function bolt(a,x,y,z,size,yaw=0,tint=VOLT,kind=LIT,depth=.10){
  a.add(new T.ExtrudeGeometry(BOLT,{depth,bevelEnabled:false}).translate(0,0,-depth/2).scale(size,size,1),tint,kind,x,y,z,yaw);
}

// ---- Floor ------------------------------------------------------------------
function floor(){
  const material=createStylizedMaterial({
    uniforms:{uGate:{value:new T.Vector4(RACE_GATE.x,RACE_GATE.z,cos,sin)}},
    fragmentPars:`uniform vec4 uGate;
      float hash21(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
      float inside(float v,float a,float b){float w=fwidth(v)+.004;return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}
      // The same for a repeating pattern, whose own derivative jumps at every repeat.
      float repeats(float v,float a,float b){float w=min(.2,fwidth(v)+.002),q=fract(v);return smoothstep(a-w,a+w,q)*(1.-smoothstep(b-w,b+w,q));}`,
    fragmentMain:`
      const vec3 lilac=vec3(.50,.43,.60),dusk=vec3(.40,.33,.52),tar=vec3(.052,.045,.098),gold=vec3(.84,.38,.045),violet=vec3(.17,.06,.62),white=vec3(.84,.79,.94),cyan=vec3(.10,.72,1.);
      vec2 d=vWorldPosition.xz-uGate.xy,p=vec2(d.x*uGate.z-d.y*uGate.w,d.x*uGate.w+d.y*uGate.z),c=p-vec2(0.,${MIDDLE.toFixed(2)});
      float r=length(c),a=atan(c.x,c.y),side=abs(p.x);
      // Flagstones laid in rings around the middle.
      float ring=floor(r/1.9),n=floor(ring*5.+6.),u=(a/6.28318+.5)*n+ring*.37,id=hash21(vec2(ring,floor(u)));
      float joint=max(1.-repeats(r/1.9,.03,.97),1.-repeats(u,.035,.965));
      vec3 base=mix(lilac,dusk,id)*(.95+.1*id)*(1.-.26*joint);
      vec3 glow=vec3(0.);
      // Three storm arms are inlaid in brass around the track.
      float arm=abs(fract((a*3.+log(max(r,.5))*7.)/6.28318)-.5)*r*2.1;
      float inlay=(1.-smoothstep(.20,.26+fwidth(arm),arm))*inside(r,4.,14.4);
      float trim=max(inside(r,14.55,14.95),inside(r,21.1,21.6));
      base=mix(base,gold,max(inlay,trim));
      glow+=cyan*inlay*(.10+.90*uNight)*pow(.5+.5*sin(r*.9-uTime*2.4),6.)+gold*trim*uNight*.55;
      // The track itself: kerbs, tarmac, a grid for twelve and arrows into the gate.
      float kerb=inside(side,${STRIP.toFixed(2)},7.05),lane=1.-smoothstep(${STRIP.toFixed(2)}-.02,${STRIP.toFixed(2)}+.02,side);
      base=mix(base,mix(violet,white,step(.5,fract(p.y/2.8))),kerb);
      vec3 road=tar*(.86+.3*hash21(floor(vWorldPosition.xz*5.)))+.012*snoise(p*.35);
      road=mix(road,white,inside(side,5.62,5.80));
      float zz=(p.y-7.-(p.x>0.?2.1:0.))/4.2,slot=floor(zz),f=fract(zz)*4.2,X=abs(side-2.75);
      float mark=max(repeats(zz-.02,.005,.048)*(1.-step(1.36,X)),inside(X,1.20,1.36)*(1.-step(1.35,f)))*step(0.,slot)*step(slot,4.5);
      road=mix(road,white,mark*.92);
      float line=inside(p.y,3.,5.),check=mod(floor(p.x/1.)+floor(p.y/1.),2.);
      road=mix(road,mix(white,tar*.5,check),line);
      float v=(p.y-side*.85)/2.4,run=pow(.5+.5*cos(6.28318*(v*.25+uTime*.55)),5.);
      float arrow=repeats(v,.18,.56)*(1.-smoothstep(4.3,4.35,side))*inside(p.y,33.2,60.);
      road=mix(road,gold,arrow);
      base=mix(base,road,lane);
      glow+=lane*arrow*vec3(1.,.62,.12)*run*(.35+.65*uNight)+kerb*violet*uNight*.35;
      outColor=stylize(base,normal,vWorldPosition,0.,shadowMask)+glow;`
  });
  material.polygonOffset=true;material.polygonOffsetFactor=material.polygonOffsetUnits=-2;
  const mesh=new T.Mesh(new T.CircleGeometry(RACE_GROUND.radius,96).rotateX(-Math.PI/2),material);
  mesh.position.set(0,.14,MIDDLE);mesh.renderOrder=1;mesh.receiveShadow=true;
  return mesh;
}

// ---- Stands -----------------------------------------------------------------
const TIERS=5, FROM=-25, TO=52, SEGMENT=(TO-FROM)/10;
export const STAND={inner:15.6,outer:22.2,from:FROM*Math.PI/180,to:TO*Math.PI/180};
export const BOARD={x:13.3,z:3.3,w:7.4,h:4.6,y:4.2,yaw:.60};
const seat=(s,r,angle)=>({x:s*r*Math.cos(angle),z:MIDDLE+r*Math.sin(angle)});
const tier=j=>({r:STAND.inner+.62+j*1.24,top:.62+j*.74});

const TOWERS=[-1,1].flatMap(s=>[STAND.from-.16,STAND.to+.15].map(angle=>seat(s,20.9,angle)));
const MASTS=[-1,1].map(s=>({s,x:s*9.4,z:MIDDLE+20.6}));
export const PILLAR=7.1;
// Everything a vehicle cannot pass, as circles in the gate's frame.
export function solids(){
  const list=[],add=(x,z,radius)=>list.push({x,z,radius});
  for(const s of [-1,1]){
    for(const z of [-.7,.7]) add(s*PILLAR,z,1.35);
    for(let u=-3.6;u<=3.61;u+=.9) add(s*BOARD.x+u*Math.cos(BOARD.yaw),BOARD.z+u*s*Math.sin(BOARD.yaw),.62);
    for(let i=0,n=11;i<=n;i++) for(const r of [17.3,20.6]){const p=seat(s,r,STAND.from+(STAND.to-STAND.from)*i/n);add(p.x,p.z,1.75);}
  }
  for(const {x,z} of TOWERS) add(x,z,.95);
  for(const {x,z} of MASTS) add(x,z,1.35);
  return list;
}

function stands(a){
  const rad=Math.PI/180;
  for(const s of [-1,1]){
    for(let k=0;k<10;k++){
      const angle=(FROM+(k+.5)*SEGMENT)*rad, yaw=Math.atan2(s*Math.cos(angle),Math.sin(angle)), half=Math.tan(SEGMENT*rad/2);
      for(let j=0;j<TIERS;j++){
        const {r,top}=tier(j),p=seat(s,r,angle),w=2*(r+.62)*half+.03;
        a.box(p.x,top/2-.2,p.z,w,top+.4,1.26,(k+j)%2?STONE:STONE_LIGHT,0,yaw);
        const e=seat(s,r-.60,angle);a.box(e.x,top+.03,e.z,2*r*half,.16,.16,j%2?GOLD:VIOLET,j%2?0:LIT,yaw);
      }
      const w=2*22.3*half+.04,b=seat(s,22.0,angle),y=tier(TIERS-1).top;
      a.box(b.x,(y+1.5)/2-.4,b.z,w,y+2.3,.7,SHADE,0,yaw);a.box(b.x,y+1.22,b.z,w,.26,.96,GOLD,0,yaw);
      const q=seat(s,22.4,angle-SEGMENT*rad/2);a.box(q.x,(y+1)/2-.4,q.z,.9,y+1.9,.5,STONE,0,yaw);a.box(q.x,y+.75,q.z,1.1,.3,.62,VIOLET,LIT,yaw);
      if(k%2){const m=seat(s,22.0,angle);flag(a,m.x,y+1.3,m.z,yaw,(k>>1)%2?BANNER:"#e8a12e");}
    }
    // End walls close the terraces.
    for(const end of [STAND.from-.028,STAND.to+.028]){
      const yaw=Math.atan2(s*Math.cos(end),Math.sin(end));
      for(let j=0;j<TIERS;j++){const {r,top}=tier(j),p=seat(s,r,end);a.box(p.x,top/2+.1,p.z,.55,top+1,1.3,SHADE,0,yaw);a.box(p.x,top+.66,p.z,.72,.18,1.32,GOLD,0,yaw);}
    }
  }
  for(const p of TOWERS) tower(a,p);
}
function flag(a,x,y,z,yaw,tint){
  a.box(x,y+1.5,z,.12,3,.12,GOLD,0);
  const dx=Math.cos(yaw),dz=-Math.sin(yaw);
  for(let i=0;i<4;i++) a.box(x+dx*(.32+i*.44),y+2.5-i*.06,z+dz*(.32+i*.44),.46,.92-i*.17,.05,tint,CLOTH,yaw);
}
const lamps=[];
function tower(a,{x,z}){
  const yaw=Math.atan2(-x,MIDDLE-z);
  a.box(x,.5,z,1.5,1.4,1.5,SHADE,0,yaw);a.box(x,1.28,z,1.7,.2,1.7,GOLD,0,yaw);
  a.add(new T.CylinderGeometry(.2,.42,10,6),PALE,0,x,6,z);
  for(const y of [3.8,7]) a.add(new T.CylinderGeometry(.46,.46,.22,6),GOLD,0,x,y,z);
  a.box(x,11.1,z,3.3,1.9,.34,INK,0,yaw);
  for(const u of [-1.05,0,1.05]) for(const v of [-.42,.42]) a.box(x+u*Math.cos(yaw)+.2*Math.sin(yaw),11.1+v,z-u*Math.sin(yaw)+.2*Math.cos(yaw),.78,.62,.12,"#fff0cf",LIT,yaw);
  lamps.push([x+.6*Math.sin(yaw),11.1,z+.6*Math.cos(yaw)]);
}

// Bots on every terrace, all of them watching the strip.
export function places(){
  const rand=dice(77),spots=[];
  for(const s of [-1,1]) for(let j=0;j<TIERS;j++){
    const {r,top}=tier(j),step=1.22/r;
    for(let angle=STAND.from+.05;angle<STAND.to-.04;angle+=step) if(rand()<.74){
      const p=seat(s,r+.02+rand()*.12,angle+(rand()-.5)*.02),look=Math.atan2(p.x,p.z-MIDDLE)+(rand()-.5)*.5;
      spots.push(new T.Matrix4().makeRotationY(look).scale(new T.Vector3().setScalar(.92+rand()*.16)).setPosition(p.x,top,p.z));
    }
  }
  return spots;
}

// ---- The storm overhead -------------------------------------------------------
const EYE=new T.Vector3(0,32,-4);
function crown(){
  const rand=dice(41),group=new T.Group(),list=[],tints=[],m=new T.Matrix4(),low=new T.Color("#3b2a72"),high=new T.Color("#a99be0");
  for(let arm=0;arm<3;arm++) for(let i=0;i<30;i++){
    const t=i/29,r=3.2+14.6*t,a=arm*2.0944+t*3.5+(rand()-.5)*.2,size=(3.5-1.95*t)*(.82+rand()*.36);
    const y=2.6*(1-t)*(1-t)+(rand()-.35)*1.3;
    m.makeRotationY(rand()*6).scale(new T.Vector3(size,size*.66,size)).setPosition(Math.cos(a)*r,y,Math.sin(a)*r);
    list.push(m.clone());tints.push(low.clone().lerp(high,Math.min(1,.12+t*.72+rand()*.22)));
  }
  const flash={value:0},geometry=new T.IcosahedronGeometry(1,1);
  setInstanceTints(geometry,tints);
  const material=createStylizedMaterial({
    uniforms:{uFlash:flash},vertexPars:"attribute vec3 aTint;varying vec3 vTint;varying float vIn;",
    vertexMain:"vTint=aTint;vIn=length(instanceMatrix[3].xz);",
    fragmentPars:"uniform float uFlash;varying vec3 vTint;varying float vIn;",
    fragmentMain:`outColor=stylize(vTint,normal,vWorldPosition,0.,1.);
      float heart=1.-smoothstep(1.,13.,vIn),under=.5-.5*normal.y;
      outColor+=heart*under*(vec3(.16,.30,.95)*(.55+.2*sin(uTime*1.7))+vec3(.7,.85,1.5)*uFlash);`
  });
  const mesh=new T.InstancedMesh(geometry,material,list.length);
  list.forEach((q,i)=>mesh.setMatrixAt(i,q));group.add(mesh);group.position.copy(EYE);mesh.name="Raceway storm";
  return {group,flash};
}

// Lightning from the eye to the gate's crystals: one ribbon, redrawn at each strike.
function lightning(targets){
  const N=13,geometry=new T.BufferGeometry(),p=new Float32Array(N*4*3),index=[];
  for(let q=0;q<2;q++) for(let i=0;i<N-1;i++){const o=(q*N+i)*2;index.push(o,o+1,o+2,o+2,o+1,o+3);}
  geometry.setAttribute("position",new T.BufferAttribute(p,3));geometry.setIndex(index);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:"#cfe6ff",transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));
  mesh.frustumCulled=false;mesh.visible=false;mesh.name="Raceway lightning";
  let wait=1.5,life=0;const a=new T.Vector3(),b=new T.Vector3();
  function strike(){
    const to=targets[Math.floor(Math.random()*targets.length)];
    a.set(EYE.x+(Math.random()-.5)*5,EYE.y-1.5,EYE.z+(Math.random()-.5)*5);
    for(let i=0;i<N;i++){
      const t=i/(N-1),j=Math.sin(t*Math.PI)*1.5;b.copy(a).lerp(to,t);b.x+=(Math.random()-.5)*j*1.7;b.y+=(Math.random()-.5)*j*.6;b.z+=(Math.random()-.5)*j*1.7;
      const w=.20*(1-t*.55);
      p.set([b.x-w,b.y,b.z,b.x+w,b.y,b.z],i*6);p.set([b.x,b.y,b.z-w,b.x,b.y,b.z+w],(N+i)*6);
    }
    geometry.attributes.position.needsUpdate=true;life=.26;wait=1.8+Math.random()*4.2;
  }
  return {mesh,update(dt){
    life=Math.max(0,life-dt);if((wait-=dt)<0) strike();
    const on=life>0?(.55+.45*Math.sin(life*95))*Math.min(1,life*9):0;
    mesh.visible=on>.04;mesh.material.opacity=on;return on;
  }};
}

// Broken pieces of the course climb out over the sea and into the storm. The
// first ones hang high enough to drive beneath.
export function flight(){
  const curve=new T.CatmullRomCurve3([[1,5.6,-20],[4,7.8,-32],[13,11.6,-43],[27,16.4,-44],[37,22,-31],[35,27.4,-13],[23,31,-1],[9,32.5,-1]].map(q=>new T.Vector3(...q)));
  const L=curve.getLength(),list=[];
  for(let s=0;s<L-2;){list.push(s/L);s+=5.1+1.5*(s/L);}
  return {curve,list};
}
function remnants(){
  const {curve,list}=flight(),a=assembly(masonry()),shell=new T.Group();
  a.box(0,0,0,7.2,.5,4.4,"#3a3553",0);
  for(const s of [-1,1]){for(let i=0;i<4;i++) a.box(s*3.3,.3,-1.65+i*1.1,.72,.18,1.08,i%2?PALE:"#6a43cf",0);a.box(s*3.72,-.06,0,.1,.26,4.3,SKY,LIT);}
  a.box(0,.27,0,.24,.04,2.2,GOLD,0);
  a.box(0,-.72,0,6,1,3.7,STONE,0);
  a.add(new T.ConeGeometry(2.7,3.2,6),SHADE,0,.3,-2.7,0,.4,Math.PI);a.add(new T.ConeGeometry(1.3,2,5),STONE,0,-1.9,-2,.5,1.1,Math.PI);
  const {geometry}=a.finish(shell,"slab"),mesh=new T.InstancedMesh(geometry,createStylizedMaterial({
    vertexPars:"attribute vec4 pigment; varying vec4 vInk;",
    vertexMain:"vInk=pigment;transformed.y+=.34*sin(uTime*.8+instanceMatrix[3].x*.35+instanceMatrix[3].y*.6);",
    fragmentPars:"varying vec4 vInk;",
    fragmentMain:"outColor=vInk.a>1.5 ? vInk.rgb*(.82+.42*uNight) : stylize(vInk.rgb,normal,vWorldPosition,0.,shadowMask);"
  }),list.length);
  const up=new T.Vector3(),x=new T.Vector3(),z=new T.Vector3(),m=new T.Matrix4(),rand=dice(9);
  list.forEach((t,i)=>{
    const p=curve.getPoint(t);z.copy(curve.getTangent(t));up.set(0,1,0);x.crossVectors(up,z).normalize();up.crossVectors(z,x);
    m.makeBasis(x,up,z).multiply(new T.Matrix4().makeRotationZ(-.30*Math.sin(t*Math.PI)+(rand()-.5)*.14)).scale(new T.Vector3().setScalar(1-.28*t)).setPosition(p);
    mesh.setMatrixAt(i,m);
  });
  mesh.name="Raceway remnants";return mesh;
}

// ---- Boards ------------------------------------------------------------------
function boards(a,group){
  const faces=[-1,1].map(s=>{
    const yaw=-s*BOARD.yaw,x=s*BOARD.x;
    a.box(x,BOARD.y,BOARD.z,BOARD.w+.5,BOARD.h+.5,.5,INK,0,yaw);a.box(x,BOARD.y+BOARD.h/2+.38,BOARD.z,BOARD.w+.9,.3,.8,GOLD,0,yaw);
    a.box(x,BOARD.y-BOARD.h/2-.32,BOARD.z,BOARD.w+.7,.2,.7,VIOLET,LIT,yaw);
    bolt(a,x-.3*Math.sin(yaw),BOARD.y,BOARD.z-.3*Math.cos(yaw),1.6,yaw);
    a.box(x,.75,BOARD.z,BOARD.w+.3,1.7,1.0,STONE,0,yaw);a.box(x,1.62,BOARD.z,BOARD.w+.6,.16,1.24,GOLD,0,yaw);
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=636;
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const face=new T.Mesh(new T.PlaneGeometry(BOARD.w,BOARD.h),picture(map,"outColor=texel.rgb*(.92+.25*uNight);"));
    face.position.set(x+.27*Math.sin(yaw),BOARD.y,BOARD.z+.27*Math.cos(yaw));face.rotation.y=yaw;group.add(face);
    return {canvas,map};
  });
  blank(faces);return faces;
}
const picture=(map,main,alpha="1.0",more={})=>Object.assign(createStylizedMaterial({
  uniforms:{map:{value:map}},vertexPars:"varying vec2 q;",vertexMain:"q=uv;",fragmentPars:"uniform sampler2D map;varying vec2 q;",
  fragmentMain:`vec4 texel=texture2D(map,q);${main}`,fragmentAlpha:alpha
}),more);
// Until the race has loaded, the boards show a plain bolt.
function blank(faces){
  for(const {canvas,map} of faces){
    const g=canvas.getContext("2d");g.fillStyle="#170b3a";g.fillRect(0,0,1024,636);
    g.fillStyle="#ffd52e";g.beginPath();[[560,90],[400,350],[500,350],[450,546],[640,270],[530,270]].forEach(q=>g.lineTo(...q));g.fill();map.needsUpdate=true;
  }
}

// The name stands on the arch and reads the same from the sea.
function title(group){
  const map=new T.Texture();let asked=false;
  const material=picture(map,"outColor=texel.rgb*(.94+.2*uNight);","texel.a",{transparent:true,depthWrite:false});
  for(const s of [1,-1]){const m=new T.Mesh(new T.PlaneGeometry(13,6.37),material);m.position.set(0,15,s*.55);m.rotation.y=s>0?0:Math.PI;m.visible=false;group.add(m);m.userData.title=true;}
  return ()=>{
    if(asked) return;asked=true;
    new T.TextureLoader().load(asset("logo.webp"),t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;material.uniforms.map.value=t;group.traverse(o=>{if(o.userData.title) o.visible=true;});});
  };
}

export function createRaceGrounds({group,terrain,colliders,crystals}){
  for(const {x,z,radius} of solids()) colliders.push({...toWorld(x,z),radius});
  const a=assembly(masonry());
  stands(a);
  const faces=boards(a,group);
  // Two masts frame the way in.
  for(const {s,x,z} of MASTS){
    a.box(x,.8,z,2.4,2,2.4,STONE,0);a.box(x,1.9,z,2.7,.24,2.7,GOLD,0);a.box(x,7.4,z,.9,11,.9,PALE,0);
    a.box(x,13,z,1.3,.3,1.3,GOLD,0);a.add(new T.OctahedronGeometry(.62),SKY,LIT,x,14.1,z);
    a.box(x+s*1.45,11.9,z,2.3,.18,.18,GOLD,0);
    for(let i=0;i<6;i++) a.box(x+s*1.5,11.3-i*1.05,z,1.9-(i===5?.7:0),1.06,.07,i%2?BANNER:"#54319f",CLOTH);
    bolt(a,x+s*1.5,8.75,z,1.5,0,VOLT,EMBLEM,.36);
  }
  const built=a.finish(group,"Raceway arena");built.castShadow=built.receiveShadow=true;

  // Pennants bring the road in from the fields.
  const road=terrain.features.roads.fields, lane=assembly(masonry()), away=new T.Group();
  let travelled=0;
  for(let i=road.length-2,n=0;i>0&&n<6;i--){
    const p=road[i],q=road[i-1];if(toGate(p.x,p.z).z<MIDDLE+RACE_GROUND.radius+4) continue;
    if((travelled+=Math.hypot(p.x-q.x,p.z-q.z))<9.2) continue;travelled=0;n++;
    const L=Math.hypot(p.x-q.x,p.z-q.z),nx=(p.z-q.z)/L,nz=-(p.x-q.x)/L,yaw=Math.atan2(-(p.x-q.x),-(p.z-q.z));
    for(const s of [-1,1]){
      const x=p.x+nx*s*6.1,z=p.z+nz*s*6.1,h=terrain.heightAt(x,z);if(h<2) continue;
      lane.box(x,h+.25,z,.8,.9,.8,STONE,0,yaw);lane.box(x,h+2.7,z,.17,5,.17,GOLD,0,yaw);lane.add(new T.OctahedronGeometry(.2),SKY,LIT,x,h+5.4,z);
      const ox=nx*s*.72,oz=nz*s*.72;for(let k=0;k<3;k++) lane.box(x+ox,h+4.6-k*.72,z+oz,1.2-(k===2?.45:0),.73,.05,n%2?BANNER:"#e8a12e",CLOTH,yaw);
      bolt(lane,x+ox,h+3.95,z+oz,.66,yaw,n%2?VOLT:PALE,EMBLEM,.18);colliders.push({x,z,radius:.45});
    }
  }
  const pennants=lane.finish(away,"Raceway pennants");pennants.castShadow=true;
  const deck=floor();group.add(deck);
  const bots=islandBots(MIDDLE),fans=fillSeats(places(),bots.material);group.add(fans);
  for(const mesh of fans.children) mesh.castShadow=mesh.receiveShadow=true;
  const storm=crown();group.add(storm.group);
  const strikes=lightning(crystals);group.add(strikes.mesh);
  group.add(remnants());
  const eye=halo(group,EYE.x,EYE.y-2,EYE.z,26,"#6a5cff",.5), glows=lamps.splice(0).map(p=>halo(group,...p,7,"#ffe2a6",0));
  const showTitle=title(group);
  return {
    away,
    // race.poster draws the course map and the times once the race has loaded.
    post(race){
      const draw=()=>{race.poster(...faces.map(f=>f.canvas));faces.forEach(f=>{f.map.needsUpdate=true;});};
      draw();document.fonts?.load("600 40px Kanit").then(draw,()=>{});
    },
    update(dt,distance){
      const close=distance<300;storm.group.rotation.y-=dt*.11;
      eye.visible=close&&shared.uRevealRadius.value>500;
      for(const g of glows){g.visible=eye.visible;g.material.opacity=shared.uNight.value*.62;}
      const on=close?strikes.update(dt):0;storm.flash.value=on;eye.material.opacity=.32+.25*shared.uNight.value+on*.5;
      bots.cheer.value+=((distance<62?1:.12)-bots.cheer.value)*Math.min(1,dt*1.5);
      if(close) showTitle();
    }
  };
}
