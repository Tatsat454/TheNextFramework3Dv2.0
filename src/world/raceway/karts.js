import * as T from "three";
import { lit, shine, air, GLOW } from "./air.js";
import { ROADS } from "./track.js";
import { sin as wave } from "./sim.js";
import { makeFrame, frame, onRoad } from "./road.js";

// Twelve karts, one set of parts. Chassis, drivers and wheels are each drawn in
// a single call; paint, trim and headgear come from per-kart attributes.
// In a kart's own space x is right, y up and -z forward.
export const FIXED=0,PAINT=1,TRIM=2,LAMP=3,CLOTH=4;

// `fine` below 1 gives the same shapes with fewer sides, for bots seen from afar.
// `wear` keeps a single set of headgear; without it all of them are built.
export function parts(fine=1,wear=null){
  const some=(n,least)=>Math.max(least,Math.round(n*fine));
  const P=[],N=[],C=[],G=[],I=[];
  const api={
    fine,
    // Skin a list of closed loops into one smooth surface.
    skin(rings,color,kind=FIXED,{caps=true,gear=0}={}){
      const n=rings[0].length,g=new T.BufferGeometry(),p=rings.flat().flat(),ix=[];
      for(let i=0;i<rings.length-1;i++) for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;ix.push(a,c,b,b,c,d);}
      g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
      api.geo(g,color,kind,{gear});
      if(caps) for(const [r,flip] of [[rings[0],false],[rings.at(-1),true]]){
        const q=new T.BufferGeometry(),mid=r.reduce((m,v)=>m.map((k,i)=>k+v[i]/n),[0,0,0]),c=[...mid,...r.flat()],f=[];
        for(let j=0;j<n;j++){const a=1+j,b=1+(j+1)%n;flip?f.push(0,b,a):f.push(0,a,b);}
        q.setAttribute("position",new T.Float32BufferAttribute(c,3));q.setIndex(f);q.computeVertexNormals();api.geo(q,color,kind,{gear});
      }
      return api;
    },
    // Rounded body running nose to tail: rows of [z, y, half width, half height].
    body(rows,color,kind,{x=0,e=2.7,n=12,gear=0}={}){
      const s=(v,k)=>Math.sign(v)*Math.abs(v)**k;
      return api.skin(rows.map(([z,y,w,h])=>Array.from({length:n},(_,i)=>{const a=-i/n*6.2832;return [x+s(Math.cos(a),2/e)*w,y+s(Math.sin(a),2/e)*h,z];})),color,kind,{gear});
    },
    tube(points,r,color,kind=FIXED,{gear=0,sides=6,seg=8}={}){
      sides=some(sides,3);seg=some(seg,2);
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),g=new T.TubeGeometry(curve,seg,1,sides),p=g.attributes.position,c=new T.Vector3();
      const at=typeof r==="function"?r:()=>r;
      for(let i=0;i<p.count;i++){const t=Math.floor(i/(sides+1))/seg;curve.getPointAt(t,c);const k=at(t);p.setXYZ(i,c.x+(p.getX(i)-c.x)*k,c.y+(p.getY(i)-c.y)*k,c.z+(p.getZ(i)-c.z)*k);}
      return api.geo(g,color,kind,{gear});
    },
    ball(x,y,z,r,color,kind=FIXED,{sx=1,sy=1,sz=1,gear=0,cut=null,rx=0,rz=0}={}){
      const g=cut?new T.SphereGeometry(r,some(14,5),some(8,4),...cut):new T.SphereGeometry(r,some(12,5),some(8,4));
      return api.geo(g.scale(sx,sy,sz).rotateX(rx).rotateZ(rz).translate(x,y,z),color,kind,{gear});
    },
    box(x,y,z,w,h,d,color,kind=FIXED,{rx=0,ry=0,rz=0,gear=0}={}){return api.geo(new T.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z),color,kind,{gear});},
    geo(g,color,kind=FIXED,{gear=0}={}){
      if(wear!==null&&gear>0&&gear!==wear) return api;
      const base=P.length/3,p=g.attributes.position,n=g.attributes.normal,c=new T.Color(color);
      for(let i=0;i<p.count;i++){P.push(p.getX(i),p.getY(i),p.getZ(i));N.push(n.getX(i),n.getY(i),n.getZ(i));C.push(c.r,c.g,c.b,kind);G.push(gear);}
      for(const k of g.index?g.index.array:Array.from({length:p.count},(_,i)=>i)) I.push(base+k);
      return api;
    },
    done(){
      const g=new T.BufferGeometry();
      for(const [k,a,s] of [["position",P,3],["normal",N,3],["ink",C,4],["gear",G,1]]) g.setAttribute(k,new T.Float32BufferAttribute(a,s));
      g.setIndex(I);return g;
    }
  };
  return api;
}

const DARK="#1d2036", STEEL="#8d96b4", WHITE="#f6f3f7", GOLD="#e2a23c";
function chassis(){
  const k=parts();
  // Floor and nose.
  k.body([[-1.78,.36,.30,.07],[-1.5,.36,.62,.09],[-.7,.36,.64,.09],[.2,.36,.80,.09],[1.2,.38,.78,.10],[1.5,.42,.62,.08]],DARK,FIXED,{e:4});
  k.body([[-2.16,.43,.10,.05],[-2.08,.45,.27,.11],[-1.82,.50,.42,.17],[-1.4,.60,.52,.23],[-.95,.72,.55,.27],[-.55,.83,.53,.22],[-.36,.90,.46,.12]],"#ffffff",PAINT,{n:16});
  k.body([[-2.18,.46,.05,.04],[-2.08,.475,.12,.105],[-1.82,.525,.15,.165],[-1.4,.625,.17,.225],[-.95,.745,.18,.265],[-.55,.852,.18,.215],[-.40,.905,.17,.13]],WHITE,TRIM,{e:4,n:12});
  // Front bumper wraps the nose.
  k.tube([[-1.02,.40,-1.02],[-1.03,.36,-1.62],[-.74,.33,-2.12],[0,.33,-2.34],[.74,.33,-2.12],[1.03,.36,-1.62],[1.02,.40,-1.02]],.105,WHITE,TRIM,{seg:20});
  k.tube([[-.62,.34,-2.0],[-.3,.36,-2.2],[0,.36,-2.26],[.3,.36,-2.2],[.62,.34,-2.0]],.05,GOLD,FIXED);
  for(const s of [-1,1]){
    k.ball(s*.33,.60,-1.86,.115,"#ffe7b0",LAMP,{sy:.75,sz:.6});k.ball(s*.33,.60,-1.83,.15,DARK,FIXED,{sy:.8,sz:.5});
    // Side pods with a dark mouth and a running light.
    k.body([[-.74,.52,.10,.10],[-.66,.54,.21,.19],[-.25,.56,.27,.25],[.3,.58,.28,.27],[.66,.62,.21,.22],[.86,.66,.10,.12]],"#ffffff",PAINT,{x:s*.84,e:3});
    k.body([[-.755,.53,.07,.07],[-.70,.54,.15,.13]],"#0b0c18",FIXED,{x:s*.84,e:3});
    k.box(s*1.115,.60,.02,.03,.055,1.0,"#46e8ff",LAMP);
    k.body([[-.42,.80,.03,.02],[-.1,.835,.14,.03],[.35,.855,.14,.03],[.62,.83,.04,.02]],WHITE,TRIM,{x:s*.84,e:4});
    // Arches over the wheels.
    const arch=(z,y,r,w,a0,a1,color,kind)=>k.skin(Array.from({length:11},(_,i)=>{const a=a0+(a1-a0)*i/10,f=.75+.25*Math.sin(i/10*Math.PI);return [[-w*f,0],[-w*f*.7,.055],[w*f*.7,.055],[w*f,0],[w*f*.7,-.03],[-w*f*.7,-.03]].map(([x,h])=>[s*1.03+x,y+Math.sin(a)*(r+h),z-Math.cos(a)*(r+h)]);}),color,kind);
    arch(1.06,.52,.62,.25,.35,2.75,"#ffffff",PAINT);arch(-1.24,.45,.545,.20,.5,2.5,WHITE,TRIM);
    k.tube([[s*.5,.5,-1.24],[s*.95,.46,-1.24]],.05,STEEL,FIXED,{seg:2});k.tube([[s*.5,.56,1.06],[s*.98,.52,1.06]],.07,STEEL,FIXED,{seg:2});
    // Thrusters.
    const nozzle=[[.0,.16],[.12,.235],[.34,.25],[.5,.29],[.62,.335],[.66,.30]];
    k.skin(nozzle.map(([z,r])=>Array.from({length:14},(_,i)=>{const a=-i/14*6.2832;return [s*.40+Math.cos(a)*r,.80+Math.sin(a)*r,1.12+z];})),STEEL,FIXED,{caps:false});
    k.geo(new T.TorusGeometry(.325,.035,4,16).translate(s*.40,.80,1.76),GOLD);
    k.geo(new T.CircleGeometry(.27,16).translate(s*.40,.80,1.66),"#46e8ff",LAMP);
    // Spoiler struts and end plates.
    k.tube([[s*.52,.86,1.05],[s*.56,1.10,1.34],[s*.60,1.32,1.46]],.045,DARK,FIXED,{seg:6,sides:6});
    k.body([[1.18,1.38,.025,.10],[1.3,1.38,.035,.17],[1.6,1.42,.035,.20],[1.84,1.47,.025,.13]],WHITE,TRIM,{x:s*1.05,e:4,n:10});
  }
  k.skin([-1.04,-.6,0,.6,1.04].map(x=>{const y=1.36+.05*(1-x*x);return [[x,y-.01,1.24],[x,y+.045,1.34],[x,y+.075,1.56],[x,y+.11,1.80],[x,y+.075,1.80],[x,y+.02,1.54],[x,y-.02,1.32]];}),"#ffffff",PAINT);
  // Engine and seat.
  k.body([[.52,.80,.40,.24],[.7,.84,.52,.30],[1.05,.84,.52,.28],[1.3,.80,.40,.20]],DARK,FIXED,{e:3.4});
  k.body([[.72,1.10,.10,.03],[.8,1.13,.24,.07],[1.1,1.11,.22,.06],[1.24,1.06,.10,.03]],GOLD,FIXED,{e:3});
  for(let i=0;i<3;i++) k.box(0,.98-i*.10,1.31+i*.012,.36,.035,.05,"#46e8ff",LAMP);
  k.skin([[.40,.62,.36],[.50,.72,.40],[.60,1.0,.42],[.64,1.26,.34],[.64,1.36,.20]].map(([z,y,w])=>[[-w,y,z-.10],[-w*.8,y,z+.07],[w*.8,y,z+.07],[w,y,z-.10],[w*.7,y,z-.02],[-w*.7,y,z-.02]]),"#2c3052");
  k.body([[-.42,.60,.40,.10],[0,.58,.46,.10],[.45,.60,.42,.12]],"#2c3052",FIXED,{e:4});
  // Steering wheel.
  k.geo(new T.TorusGeometry(.185,.036,5,14).rotateX(-.55).translate(0,1.09,-.32),"#12131f");k.box(0,1.085,-.33,.30,.04,.02,STEEL,FIXED,{rx:-.55});k.ball(0,1.085,-.32,.055,GOLD);k.tube([[0,1.08,-.34],[0,.86,-.62]],.04,STEEL,FIXED,{seg:2,sides:6});
  return k.done();
}
// The bots' head: helmet, dark visor and one set of headgear each. The racers and
// everyone who has come to watch them wear the same one.
function head(k,Y,Z){
  // Helmet: shell, visor, brow, crest stripe.
  const X=0,n=(sides,least)=>Math.max(least,Math.round(sides*k.fine));
  k.geo(new T.SphereGeometry(.385,n(20,5),n(13,6)).scale(1,.98,1.06).translate(X,Y,Z),"#ffffff",PAINT);
  k.geo(new T.SphereGeometry(.397,n(16,5),n(5,2),Math.PI*1.12,Math.PI*.76,1.12,.62).scale(1,.98,1.07).translate(X,Y,Z),"#0a0e24");
  k.geo(new T.SphereGeometry(.402,n(16,5),1,Math.PI*1.08,Math.PI*.84,1.03,.10).scale(1,.98,1.07).translate(X,Y,Z),WHITE,TRIM);
  k.geo(new T.SphereGeometry(.398,n(14,5),n(3,1),Math.PI*1.10,Math.PI*.80,1.76,.42).scale(1,.98,1.07).translate(X,Y,Z),WHITE,TRIM);
  k.geo(new T.SphereGeometry(.399,2,n(12,4),Math.PI/2-.17,.34,0,2.2).scale(1,.98,1.07).translate(X,Y,Z),WHITE,TRIM);
  k.geo(new T.SphereGeometry(.399,2,n(6,2),Math.PI*1.5-.17,.34,0,1.02).scale(1,.98,1.07).translate(X,Y,Z),WHITE,TRIM);
  for(const s of [-1,1]){if(k.fine>=.45) k.ball(s*.385,Y-.03,Z+.05,.10,GOLD,FIXED,{sx:.45});k.ball(s*.41,Y-.03,Z+.05,.055,"#46e8ff",LAMP,{sx:.45});}
  // Headgear, one set each.
  const top=Y+.33;
  for(const s of [-1,1]){
    k.skin([[0,.15],[.16,.10],[.33,.012]].map(([h,w])=>[[s*.21-w,top-.06+h*.96,Z],[s*.21,top-.06+h,Z+.07*(1-h*2.6)],[s*.21+w,top-.06+h*.96,Z],[s*.21,top-.06+h,Z-.07*(1-h*2.6)]]),"#ffffff",PAINT,{gear:1});
    k.tube([[s*.30,top-.10,Z],[s*.52,top+.02,Z],[s*.56,top+.24,Z-.04],[s*.46,top+.38,Z-.08]],t=>.085*(1-t*.86),"#fff1d6",FIXED,{gear:3});
    k.ball(s*.27,top-.01,Z,.135,"#ffffff",PAINT,{gear:5,sz:.6});k.ball(s*.27,top-.01,Z-.055,.08,WHITE,TRIM,{gear:5,sz:.6});
    k.ball(s*.15,top+.26,Z+.05,.095,"#ffffff",PAINT,{gear:6,sy:3.1,sz:.7,rz:-s*.16});k.ball(s*.15,top+.26,Z+.005,.055,"#ffc4da",FIXED,{gear:6,sy:3.4,sz:.6,rz:-s*.16});
    k.skin([[0,.16,.0],[.10,.13,.10],[.2,.06,.22],[.26,.01,.32]].map(([h,w,z])=>[[s*.36,Y+.10+h-w,Z+z],[s*(.36+h*1.3),Y+.10+h,Z+z+.06],[s*.36,Y+.10+h+w,Z+z],[s*(.36+h*1.3),Y+.10+h,Z+z-.06]]),WHITE,TRIM,{gear:7});
  }
  k.tube([[0,top-.03,Z+.08],[.02,top+.26,Z+.16]],.018,STEEL,FIXED,{gear:2,seg:3,sides:5});k.geo(new T.OctahedronGeometry(.10).scale(.8,1.4,.8).translate(.02,top+.38,Z+.18),"#ffd84a",LAMP,{gear:2});
  k.skin(Array.from({length:9},(_,i)=>{const a=-.9+i*.30,h=.10+.19*Math.sin(Math.min(1,i/6)*2.2);const c=Math.cos(a),q=Math.sin(a);const at=r=>[Y+c*r,Z+q*r*1.06];const [y0,z0]=at(.34),[y1,z1]=at(.36+h);return [[-.055,y0,z0],[0,y1,z1],[.055,y0,z0]];}),WHITE,TRIM,{gear:4});
}
function driver(){
  const k=parts(),S="#343a60";
  const ring=(y,w,d,z)=>Array.from({length:10},(_,i)=>{const a=i/10*6.2832;return [Math.cos(a)*w,y,z+Math.sin(a)*d];});
  k.skin([ring(.66,.25,.20,.20),ring(.82,.30,.21,.20),ring(1.02,.31,.21,.18),ring(1.18,.33,.20,.17),ring(1.27,.27,.17,.17),ring(1.33,.13,.12,.17)],S);
  k.skin([ring(1.00,.318,.218,.18),ring(1.04,.322,.22,.18),ring(1.12,.338,.212,.175),ring(1.16,.338,.206,.172)],"#ffffff",PAINT,{caps:false});
  k.geo(new T.TorusGeometry(.17,.075,6,12).rotateX(Math.PI/2).translate(0,1.345,.17),WHITE,TRIM);
  for(const s of [-1,1]){
    k.ball(s*.33,1.20,.17,.135,"#ffffff",PAINT,{sy:.85});
    k.tube([[s*.34,1.19,.15],[s*.47,1.02,-.02],[s*.37,1.03,-.20],[s*.19,1.12,-.31]],t=>.105-.03*t,S,FIXED,{seg:10});
    k.ball(s*.185,1.125,-.32,.092,WHITE,TRIM,{sy:.9});
    k.tube([[s*.17,.70,.15],[s*.22,.74,-.25],[s*.17,.60,-.62]],.115,S,FIXED,{seg:6});
  }
  head(k,1.68,.12);
  // Scarf tails; the shader makes them stream.
  for(const s of [-1,1]){
    const p=[],ix=[];for(let i=0;i<=9;i++){const t=i/9,w=.085+.05*t;for(const e of [-1,1]) p.push(s*.10+e*w+s*t*.10,1.36-.10*t+(e>0?.03:0),.30+t*1.15);if(i<9){const b=i*2;ix.push(b,b+1,b+2,b+1,b+3,b+2,b,b+2,b+1,b+1,b+2,b+3);}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));g.setIndex(ix);k.geo(g,"#ffffff",CLOTH);
  }
  return k.done();
}
// A bot on its feet, for the stands. It faces -z like the racers. Its arms are
// marked -1 (right) and -2 (left) so that the shader can raise them.
export function standing(fine,wear){
  const k=parts(fine,wear),near=fine>=.45,S="#343a60",sides=Math.max(6,Math.round(12*fine));
  const ring=(y,w,d)=>Array.from({length:sides},(_,i)=>{const a=i/sides*6.2832;return [Math.cos(a)*w,y,Math.sin(a)*d];});
  k.skin([ring(.34,.17,.15),ring(.46,.25,.21),ring(.60,.27,.22)],S);
  k.skin([ring(.60,.275,.225),ring(.74,.25,.20),ring(.84,.15,.14)],"#ffffff",PAINT,{caps:false});
  k.geo(new T.CylinderGeometry(.19,.21,.10,sides,1,true).translate(0,.85,0),WHITE,TRIM);
  for(const s of [-1,1]){
    k.geo(new T.CylinderGeometry(.095,.085,.34,Math.max(4,Math.round(8*fine)),1,true).translate(s*.13,.27,0),S);
    if(near) k.ball(s*.14,.10,-.05,.14,WHITE,TRIM,{sy:.75,sz:1.35});else k.box(s*.14,.09,-.05,.21,.18,.34,WHITE,TRIM);
    const arm=s>0?-1:-2;
    k.tube([[s*SHOULDER[0],SHOULDER[1],0],[s*SHOULDER[0],SHOULDER[1]-.24,0],[s*SHOULDER[0],SHOULDER[1]-.46,0]],t=>.088-.018*t,S,FIXED,{seg:3,gear:arm});
    if(near) k.ball(s*SHOULDER[0],SHOULDER[1]-.52,0,.10,WHITE,TRIM,{gear:arm});else k.geo(new T.OctahedronGeometry(.13).translate(s*SHOULDER[0],SHOULDER[1]-.52,0),WHITE,TRIM,{gear:arm});
  }
  head(k,1.17,0);
  return k.done();
}
export const SHOULDER=[.25,.74];
const RIM=.5;
function wheel(){
  const k=parts();
  // Tyre with shoulders and a slightly crowned tread, axle along x.
  const line=[[.13,.27],[.19,.33],[.235,.42],[.225,.485],[.15,.50],[0,.505],[-.15,.50],[-.225,.485],[-.235,.42],[-.19,.33],[-.13,.27]];
  const n=20,p=[],ix=[];for(const [x,r] of line) for(let i=0;i<=n;i++){const a=i/n*6.2832,t=r+(r>.49&&i%2?-.012:0);p.push(x,Math.cos(a)*t,Math.sin(a)*t);}
  for(let j=0;j<line.length-1;j++) for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=a+n+1,d=c+1;ix.push(a,c,b,b,c,d);}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setIndex(ix.flatMap((_,i)=>i%3?[]:[ix[i],ix[i+2],ix[i+1]]));g.computeVertexNormals();
  // Make sure the tyre faces outwards whichever way it was wound.
  if(g.attributes.normal.getY(5*(n+1))<0){g.setIndex(ix);g.computeVertexNormals();}
  k.geo(g,"#1a1b28");
  for(const s of [-1,1]){
    k.geo(new T.CylinderGeometry(.29,.29,.02,14).rotateZ(Math.PI/2).translate(s*.12,0,0),"#262a42");
    k.geo(new T.TorusGeometry(.29,.028,4,18).rotateY(Math.PI/2).translate(s*.165,0,0),"#46e8ff",LAMP);
    k.geo(new T.TorusGeometry(.335,.018,3,18).rotateY(Math.PI/2).translate(s*.205,0,0),WHITE,TRIM);
    for(let i=0;i<5;i++) k.geo(new T.BoxGeometry(.05,.22,.085).translate(s*.15,.155,0).rotateX(i*1.2566),GOLD);
    k.geo(new T.SphereGeometry(.075,8,5).scale(.6,1,1).translate(s*.16,0,0),WHITE,TRIM);
  }
  return k.done();
}

const VERTEX="attribute vec4 ink;attribute float gear;attribute vec4 paint;attribute vec4 trim;attribute float gone;varying vec4 vInk;varying float vHot,vGone;";
const MOVE=`vec3 tone=ink.w<.5?ink.rgb:ink.w<1.5?paint.rgb:ink.w<2.5?trim.rgb:ink.w<3.5?ink.rgb:mix(trim.rgb,paint.rgb,.25);vInk=vec4(tone,ink.w);vHot=trim.w;vGone=gone;
  if(gear>.5&&abs(gear-paint.w)>.5) moved*=0.;
  if(ink.w>3.5){float k=max(0.,position.z-.30);moved.y+=(sin(uT*15.-position.z*6.+paint.w*2.)*.15+.05)*k;moved.x+=sin(uT*11.-position.z*5.+position.x*3.+paint.w)*.16*k;}`;
let geometry=null;
const shapes=()=>geometry??={chassis:chassis(),driver:driver(),wheel:wheel()};
function skinMaterial(){
  return lit({rim:.7,vertexPars:VERTEX,vertexMain:MOVE,pars:"varying vec4 vInk;varying float vHot,vGone;",surface:`
    if(vGone>.0){ivec2 g_=ivec2(gl_FragCoord.xy)&3;int o_=((g_.x^g_.y)&1)*8+(g_.y&1)*4+(((g_.x^g_.y)>>1)&1)*2+((g_.y>>1)&1);if(vGone>(float(o_)+.5)/16.) discard;}
    diffuseColor.rgb=vInk.rgb;float gloss=vInk.w<.5?.35:vInk.w<2.5?.75:.05;
    if(vInk.w>2.5&&vInk.w<3.5){glow+=pow(vInk.rgb,vec3(1.4))*mix(1.5,4.5,vHot);diffuseColor.rgb*=.2;}
    wet=gloss*.42;vec3 e_=normalize(cameraPosition-vW),n_=inverseTransformDirection(normal,viewMatrix);
    glow+=vec3(1.9,1.45,1.)*pow(max(dot(reflect(-e_,n_),uSun),0.),70.)*gloss*(1.-.85*uStorm);
    glow+=vInk.rgb*vec3(.42,.36,.62)*.16;`});
}
const ghostly=color=>shine({haze:.2,side:T.FrontSide,uniforms:{tone:{value:new T.Color(color)},shown:{value:1}},vertexPars:VERTEX+"varying vec3 vO;",vertexMain:`${MOVE}world=wm*vec4(moved,1.);vO=position;`,
  pars:"uniform vec3 tone;uniform float shown;varying vec3 vO;",surface:`vec3 e=normalize(cameraPosition-vW),n=normalize(cross(dFdx(vW),dFdy(vW))+1e-12);float f=pow(clamp(1.-abs(dot(e,n)),0.,1.),1.5);
    c=tone*(f*1.1+.10+.35*smoothstep(.9,1.,fract(vO.y*2.4-uT*.7)))*shown;`});

export const TIER=["#ffffff",GLOW.cyan,"#ff9a3d","#c26bff"];
export const GEAR={none:0,ears:1,antenna:2,horns:3,crest:4,bear:5,bunny:6,wings:7};
const DRESS=[["#ffffff","antenna"],["#ffffff","bear"],["#2a1650","wings"],["#25304f","crest"],["#fff3d0","horns"],["#ffffff","bunny"],["#2b3350","horns"],["#ffe08a","crest"],["#ffffff","ears"],["#5a3cff","wings"],["#fff0d8","bear"]];
export const HERO={name:"You",color:"#f02f3c",trim:"#fff4e2",gear:"crest"};
export const dress=(who,i)=>({...who,trim:DRESS[i%DRESS.length][0],gear:DRESS[i%DRESS.length][1]});

const AXLES=[[-1.0,-1.24,.86,1],[1.0,-1.24,.86,1],[-1.04,1.06,1.06,0],[1.04,1.06,1.06,0]];
const SIZE=1.06;

// `crew` is a list of {color,trim,gear}. update() takes one pose for each.
export function createKarts(scene,crew,{ghost=null}={}){
  const s=shapes(),n=crew.length,skin=ghost?ghostly(ghost):skinMaterial();
  const mesh=(g,count,per)=>{
    const q=g.clone(),paint=new Float32Array(count*4),trim=new Float32Array(count*4),c=new T.Color();
    for(let i=0;i<count;i++){const who=crew[Math.floor(i/per)];c.set(who.color);paint.set([c.r,c.g,c.b,GEAR[who.gear]??0],i*4);c.set(who.trim||"#ffffff");trim.set([c.r,c.g,c.b,0],i*4);}
    q.setAttribute("paint",new T.InstancedBufferAttribute(paint,4));q.setAttribute("trim",new T.InstancedBufferAttribute(trim,4));q.setAttribute("gone",new T.InstancedBufferAttribute(new Float32Array(count),1));
    const m=new T.InstancedMesh(q,skin,count);m.frustumCulled=false;m.castShadow=!ghost;m.receiveShadow=!ghost;m.renderOrder=ghost?4:0;scene.add(m);return m;
  };
  const hull=mesh(s.chassis,n,1),person=mesh(s.driver,n,1),wheels=mesh(s.wheel,n*4,4);wheels.castShadow=person.castShadow=false;
  // Exhaust flames, two to a kart, and a soft pool of shade under each.
  const cone=new T.CylinderGeometry(.02,.25,1,10,6,true).rotateX(Math.PI/2).translate(0,0,.5),push=new T.InstancedBufferAttribute(new Float32Array(n*2),1);
  cone.setAttribute("push",push);
  const flames=new T.InstancedMesh(cone,shine({haze:.2,pars:"varying float vPush;",vertexPars:"attribute float push;varying float vPush;",
    vertexMain:"vPush=push;vec3 m=position;float w=sin(uT*70.+wm[3].x*9.+m.z*9.)*.10;m.xy*=(1.+w)*(1.+.5*sin(uv.y*3.14));m.z*=push*(2.6+.7*sin(uT*47.+wm[3].z*5.));world=wm*vec4(m*step(.03,push),1.);",
    surface:"float k=vUv.y;c=mix(vec3(.25,1.1,3.2),vec3(1.7,2.6,3.4),k*k)*k*(1.1+vPush);"}),n*2);
  flames.frustumCulled=false;flames.renderOrder=5;scene.add(flames);
  const shade=ghost?null:new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),Object.assign(shine({add:false,haze:0,pars:"varying float dim;",vertexPars:"varying float dim;",vertexMain:"dim=length(wm[0].xyz);",surface:"float r=length((vUv-.5)*2.);a=(1.-smoothstep(.15,1.,r))*.62*clamp((5.6-dim)*.6,0.,1.);c=vec3(.02,.015,.06);if(a<.01)discard;",polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}),{transparent:true,depthWrite:false}),n);
  if(shade){shade.frustumCulled=false;shade.renderOrder=2;scene.add(shade);}

  const f=makeFrame(),near=makeFrame(),lean=new T.Vector3(),rear=new T.Vector3(),m=new T.Matrix4(),q=new T.Matrix4(),e=new T.Euler(),v=new T.Vector3(),one=new T.Vector3(),turn=new T.Quaternion(),hide=new T.Matrix4().makeScale(0,0,0),look=new T.Vector3();
  const away=i=>{hull.setMatrixAt(i,hide);person.setMatrixAt(i,hide);for(let j=0;j<4;j++) wheels.setMatrixAt(i*4+j,hide);flames.setMatrixAt(i*2,hide);flames.setMatrixAt(i*2+1,hide);shade?.setMatrixAt(i,hide);};
  const state=crew.map(()=>({at:new T.Vector3(),up:new T.Vector3(0,1,0),ahead:new T.Vector3(0,0,-1),right:new T.Vector3(1,0,0),matrix:new T.Matrix4(),yaw:0,roll:0,pitch:0,spin:0,squash:0,flip:0,steer:0,push:0,high:0}));
  return {
    state,skin,
    meshes:[hull,person,wheels,flames,shade].filter(Boolean),
    show(on){for(const o of [hull,person,wheels,flames,shade]) if(o) o.visible=on;},
    dispose(){for(const o of [hull,person,wheels,flames,shade]) if(o){scene.remove(o);o.geometry.dispose();o.dispose();}skin.dispose();},
    update(dt,poses,{snap=false,lens=null}={}){
      if(lens) lens.getWorldDirection(look);
      poses.forEach((r,i)=>{
        const o=state[i],ease=k=>snap?1:1-Math.exp(-dt*k);
        if(!r||r.hidden){away(i);return;}
        const road=ROADS[r.road],pace=Math.min(1,r.v/41),flying=r.h>.25;
        frame(road,r.s,f);onRoad(f,r.x,r.h,o.at);
        // It sits on the road under its own wheels, not on the slope of the centre line: where the road twists, the two part.
        onRoad(frame(road,r.s+1.6,near),r.x,0,lean);onRoad(frame(road,r.s-1.6,near),r.x,0,rear);
        lean.sub(rear).normalize().lerp(f.t,T.MathUtils.clamp(r.h/1.5,0,1)).normalize();o.up.crossVectors(f.r,lean).normalize();
        o.steer+=(r.steer-o.steer)*ease(14);
        const slip=r.drift?r.drift*(.34+.10*Math.sin(air.uT.value*9)):0;
        o.yaw+=(slip+o.steer*.10-o.yaw)*ease(9);
        o.roll+=((r.drift?-r.drift*.13:-o.steer*.075)*pace-o.roll)*ease(9);
        o.pitch+=((flying?T.MathUtils.clamp(r.vh*.022,-.32,.30):r.boost>0?.075:0)-o.pitch)*ease(flying?5:9);
        // Near the ground there is no room to tip: nose and tail stay out of the road.
        const tip=.09+Math.max(0,r.h)*.4;o.pitch=T.MathUtils.clamp(o.pitch,-tip,tip);
        // Land with a squash that springs back.
        if(o.high>1.1&&r.h<=.05) o.squash=Math.min(.32,.12+o.high*.05);o.high=r.h<=.05?0:Math.max(o.high,r.h);o.squash*=Math.exp(-dt*9);
        const spin=r.stun>0?(1-r.stun/46)*12.566:0;
        o.flip=r.trick&&flying?Math.min(6.2832,o.flip+dt*9.5):o.flip>.1&&o.flip<6.2?o.flip+dt*12:0;if(o.flip>=6.2832&&!(r.trick&&flying)) o.flip=0;
        o.ahead.copy(lean).applyAxisAngle(o.up,-r.th);o.right.crossVectors(o.ahead,o.up);
        m.makeBasis(o.right,o.up,v.copy(o.ahead).negate()).setPosition(o.at);o.matrix.copy(m);
        // A roll that finishes on the ground is lifted just enough to clear it.
        const c=Math.cos(o.flip),n=Math.abs(Math.sin(o.flip)),clear=o.flip?Math.max(0,SIZE*Math.max(.7*c+1.28*n-.6,1.2*n-.8*c-.6,.5*n-1.2*c-.6)-Math.max(0,r.h)):0;
        const bob=clear+Math.sin(air.uT.value*43+i*2)*.012*pace;
        m.multiply(q.compose(v.set(0,flying?clear:bob,0),turn.setFromEuler(e.set(o.pitch,-o.yaw-spin,o.roll,"YXZ")),one.set(SIZE*(1+o.squash*.5),SIZE*(1-o.squash),SIZE*(1+o.squash*.3))));
        if(o.flip) m.multiply(q.makeTranslation(0,.7,0)).multiply(q.makeRotationZ(i%2?o.flip:-o.flip)).multiply(q.makeTranslation(0,-.7,0));
        hull.setMatrixAt(i,m);
        person.setMatrixAt(i,q.compose(v.set(o.steer*.05,0,0),turn.setFromEuler(e.set(r.boost>0?.05:0,-o.steer*.10-o.yaw*.35,-o.steer*.11,"YXZ")),one.set(1,1,1)).premultiply(m));
        o.spin=(o.spin+r.v*dt/RIM)%6.2832;
        AXLES.forEach(([x,z,k,front],j)=>{q.compose(v.set(x,RIM*k-(j%2===(o.roll>0?0:1)?0:0),z),turn.setFromEuler(e.set(-o.spin/k,front?-o.steer*.42+(r.drift?r.drift*.5:0):0,0,"YXZ")),one.set(1,k,k)).premultiply(m);wheels.setMatrixAt(i*4+j,q);});
        const want=r.boost>0?1:r.v>4?.16+.1*pace:0;o.push+=(want-o.push)*ease(12);
        for(const j of [0,1]){flames.setMatrixAt(i*2+j,q.makeTranslation(j?.40:-.40,.80,1.72).premultiply(m));push.array[i*2+j]=o.push;}
        for(const w of [hull,person,wheels]){const a=w.geometry.attributes.trim,c=w===wheels?4:1;for(let j=0;j<c;j++) a.array[(i*c+j)*4+3]=o.push;}
        if(shade){if(r.fall||r.h<-.2||r.h>14) shade.setMatrixAt(i,hide);else{onRoad(f,r.x,.07,v);const k=3.5+r.h*.25;q.makeBasis(o.right,o.up,one.copy(o.ahead).negate()).scale(one.set(k,1,k*1.35)).setPosition(v);shade.setMatrixAt(i,q);}}
        // A rival right behind you would fill the lens, so it fades as it comes between you and the camera.
        const gone=lens&&i?1-T.MathUtils.smoothstep(v.copy(o.at).sub(lens.position).dot(look),5,6.1):0;
        for(const w of [hull,person,wheels]){const a=w.geometry.attributes.gone,c=w===wheels?4:1;for(let j=0;j<c;j++) a.array[i*c+j]=gone;}
        if(gone>=1) away(i);
      });
      for(const o of [hull,person,wheels,flames,shade]) if(o) o.instanceMatrix.needsUpdate=true;
      for(const w of [hull,person,wheels]) w.geometry.attributes.trim.needsUpdate=w.geometry.attributes.gone.needsUpdate=true;push.needsUpdate=true;
    }
  };
}

// Names that float over the rivals nearest to you.
export function createTags(scene,names){
  const tags=names.map(({name,color})=>{
    const c=document.createElement("canvas");c.width=256;c.height=64;const g=c.getContext("2d");
    g.font="italic 800 40px Kanit,sans-serif";g.textAlign="center";g.textBaseline="middle";g.lineWidth=10;g.lineJoin="round";g.strokeStyle="#120b2e";g.strokeText(name,128,34);g.fillStyle=color;g.fillText(name,128,34);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const o=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,opacity:0}));o.renderOrder=8;scene.add(o);return o;
  });
  return {
    update(points,camera,on){tags.forEach((o,i)=>{const p=points[i];if(!on||!p){o.visible=false;return;}const d=camera.position.distanceTo(p.at),a=T.MathUtils.smoothstep(d,7,12)*(1-T.MathUtils.smoothstep(d,46,64));o.visible=a>.02;if(!o.visible) return;o.material.opacity=a;o.position.copy(p.at).addScaledVector(p.up,3.1);const k=1.6+d*.052;o.scale.set(k*2,k*.5,1);});},
    dispose(){for(const o of tags){scene.remove(o);o.material.map.dispose();o.material.dispose();}}
  };
}
