import * as T from "three";
import { lit, shine, texture, dice, noise3, GLOW } from "./air.js";
import { main, branches, LENGTH, CHASM, PASSAGE_ROOF, TUBE } from "./track.js";
import { M, B, m, clamp } from "./land.js";
import { frame, makeFrame, onRoad, sweep } from "./road.js";
import { Kit, hot } from "./kit.js";
import { EYE } from "./sky.js";

const STONE="#e9dfe2", PALE="#fbf3ea", DARK="#a99cb0", WHITE="#ffffff", NAVY="#46506e", GOLD="#d9a14a";
const cyan=hot(GLOW.cyan,2.1), violet=hot(GLOW.violet,2.4), gold=hot(GLOW.gold,2.2), mint=hot(GLOW.mint,1.9), red=hot(GLOW.red,2.2);
const f=makeFrame(), v=new T.Vector3();
const xyz=(road,s,x=0,h=0)=>{frame(road,s,f);onRoad(f,x,h,v);return [v.x,v.y,v.z];};

// What holds the road up: stone piers where there is ground below, and
// levitation keels with a lit crystal where there is only sky.
function props(kit,w,road,a,b,{every=17,lands=[],keel=true,tall=70}={}){
  for(let s=a;s<=b;s+=every){
    frame(road,s,f);const wide=(road.wl[Math.round(s)%road.n]+road.wr[Math.round(s)%road.n])*.36,x=f.p.x,z=f.p.z,y=f.p.y-2.3-Math.abs(f.r.y)*wide*1.1;
    const land=lands.map(id=>w.lands[id]).find(l=>l.inside(x,z,.97));
    if(land){
      const g=land.height(x,z),h=y-g; if(h<2.5||h>tall) continue;
      if(w.blocked(x,z,wide,g-1,y-3)) continue;
      kit.beside(road,s,0,0);kit.m.setPosition(x,0,z);
      for(const k of [-1,1]){kit.box("stone",2.3,h+3,3.1,STONE,k*wide*.72,g+h/2-1.5,0);kit.box("stone",3.1,1.2,3.9,DARK,k*wide*.72,y-.7,0);kit.box("stone",3.3,1.6,4.1,DARK,k*wide*.72,g+.6,0);if(h>26) kit.box("stone",2.9,1.1,3.7,PALE,k*wide*.72,g+h*.5,0);}
      if(h>9) kit.arch(wide*.72-1.1,2.3,1.5,STONE,0,y-wide*.72-1.4,0,{n:9});
      if(h>9) kit.box("glow",.22,Math.min(7,h*.4),.3,cyan,wide*.72,y-Math.min(7,h*.4)/2-3,1.6);
    }else if(keel){
      kit.beside(road,s,0,-2.5,{tilt:true});
      kit.box("stone",wide*1.9,2,3.2,STONE,0,-.6,0);kit.tube("stone",wide*.72,wide*.22,7.5,DARK,0,-5,0,6);
      kit.box("hull",wide*1.2,1.1,3.6,WHITE,0,-2.2,0);kit.add("glow",new T.OctahedronGeometry(1.5),cyan,0,-10.6,0,0,0,0,.8,2,.8);
      kit.ring("hull",3.1,.28,GOLD,0,-9.2,0,{rx:Math.PI/2,seg:14,sides:5});
    }
  }
}

// A portal across the road, one design in six dresses, carrying the section's name.
function gateway(kit,w,s,word,color,style,tilt=false){
  const lit_=hot(color,2.2),wide=Math.max(main.wl[Math.round(s)],main.wr[Math.round(s)])+3.6;
  kit.beside(main,s,0,0,{tilt});
  const sign=kit.m.clone();
  if(style==="stone"){
    for(const k of [-1,1]){kit.box("stone",4.6,17,4.6,STONE,k*(wide+1.4),6,0);kit.box("stone",5.6,1.5,5.6,DARK,k*(wide+1.4),14.4,0);kit.box("stone",5.6,2.4,5.6,DARK,k*(wide+1.4),-.6,0);kit.box("glow",.3,9,.4,lit_,k*(wide-.95),7,2.2);kit.tube("stone",.2,2.6,3.6,PALE,k*(wide+1.4),17,0,4,Math.PI/4);}
    kit.arch(wide-1,3.6,2.4,STONE,0,8.2,0,{n:15});
    sign.multiply(new T.Matrix4().makeTranslation(0,12.6,2.6));w.signs.add(word,sign,Math.min(24,wide*1.7),2.6,color);
  }else{
    for(const k of [-1,1]){kit.box("hull",2.6,20,3.4,WHITE,k*(wide+1),7,0,0,0,k*.06);kit.box("plain",3.4,1.1,4.2,GOLD,k*(wide+.6),16.6,0);kit.box("glow",.24,13,.5,lit_,k*(wide-.4),7.4,1.75,0,0,k*.06);kit.tube("plain",.05,.9,6,NAVY,k*(wide+.3),20,0,6);}
    kit.box("hull",wide*2+3,2.7,3,WHITE,0,14.6,0);kit.box("plain",wide*2+4,.5,3.6,GOLD,0,16.1,0);kit.box("glow",wide*2,.22,.4,lit_,0,13.1,1.4);
    sign.multiply(new T.Matrix4().makeTranslation(0,14.6,1.75));w.signs.add(word,sign,Math.min(26,wide*1.8),2.4,color);
  }
}
const lampPost=(kit,w,road,s,x,color,ground=0)=>{kit.beside(road,s,x,0);kit.box("stone",1.1,1.2,1.1,DARK,0,.4+ground,0);kit.box("stone",.55,2.6,.55,STONE,0,2.1+ground,0);kit.box("stone",1.05,.24,1.05,DARK,0,3.5+ground,0);kit.box("glow",.55,.72,.55,color,0,4+ground,0);kit.tube("stone",.08,.92,.62,DARK,0,4.7+ground,0,4,Math.PI/4);};

// ---- 1. Skyport Station ----------------------------------------------------
function skyport(w){
  const {scene}=w,kit=new Kit(scene),land=w.lands.skyport,r=dice(4);
  // The start gantry.
  kit.beside(main,5,0,0);
  for(const k of [-1,1]){
    kit.box("stone",7.6,4,8,STONE,k*17.4,0,0);kit.box("stone",6.4,2.4,6.8,PALE,k*17.4,3,0);
    kit.box("hull",4.2,24,4.6,WHITE,k*17.4,15,0,0,0,k*.05);kit.box("plain",5,1,5.4,GOLD,k*17.1,8,0);kit.box("plain",5,1,5.4,GOLD,k*16.7,20.5,0);
    kit.box("glow",.35,17,.5,cyan,k*15,14.5,2.2,0,0,k*.05);kit.box("glow",.35,17,.5,cyan,k*15,14.5,-2.2,0,0,k*.05);
    kit.tube("hull",1.2,2.4,9,WHITE,k*16.6,31,0,8);kit.tube("plain",.08,.6,9,GOLD,k*16.6,39.5,0,6);kit.ring("glow",3.2,.2,cyan,k*16.6,33,0,{rx:Math.PI/2,seg:22,sides:4});
  }
  kit.box("hull",36,3.2,4.4,WHITE,0,14.4,0);kit.box("plain",37,.6,5,GOLD,0,16.2,0);kit.box("plain",37,.5,5,GOLD,0,12.6,0);
  kit.box("plain",30,13.2,1.3,"#131731",0,23.4,0);kit.box("plain",31,.6,1.9,GOLD,0,30.3,0);kit.box("plain",31,.6,1.9,GOLD,0,16.7,0);
  for(const k of [-1,1]) kit.box("glow",.3,13,.6,gold,k*15.2,23.4,.6);
  for(let i=0;i<20;i++) kit.box("plain",1.5,.75,.2,i%2?"#f7f7fb":"#10121f",(i-9.5)*1.5,14,2.3).box("plain",1.5,.75,.2,i%2?"#10121f":"#f7f7fb",(i-9.5)*1.5,14.75,2.3);
  const logo=new T.Mesh(new T.PlaneGeometry(26,12.74),shine({haze:.3,uniforms:{map:{value:texture("logo.jpg",{repeat:false})}},pars:"uniform sampler2D map;",surface:"vec3 x=texture2D(map,vUv).rgb;float s=(1.-smoothstep(.0,.07,abs(vUv.x-fract(uT*.16)*1.8+.4+vUv.y*.2)));c=x*x*(1.9+s*3.);"}));
  logo.applyMatrix4(kit.m.clone().multiply(new T.Matrix4().makeTranslation(0,23.4,.8)));logo.renderOrder=3;scene.add(logo);
  w.lamps=[];
  for(let i=0;i<5;i++){kit.box("plain",1.9,1.9,1,"#10121f",(i-2)*2.5,11.3,1.4);const lamp=new T.Mesh(new T.SphereGeometry(.68,12,8),new T.MeshBasicMaterial({color:"#200808"}));lamp.applyMatrix4(kit.m.clone().multiply(new T.Matrix4().makeTranslation((i-2)*2.5,11.3,1.8)));scene.add(lamp);w.lamps.push(lamp);}

  // Grandstands on both sides, terraced and full.
  const seats=[];
  for(const [s,side] of [[-58,1],[-58,-1],[56,1],[56,-1]]){
    kit.beside(main,s,side*18.5,0);kit.move(0,0,0,side>0?-Math.PI/2:Math.PI/2); // local +z faces the road
    const L=56,rows=8;
    for(let i=0;i<rows;i++){kit.box("stone",L,1.5+i*1.5+7,2.3,i%2?PALE:STONE,0,(1.5+i*1.5-7)/2+.2,-2-i*2.3);kit.box("glow",L,.09,.1,i%3?hot("#2b6f9c",1):cyan,0,1.0+i*1.5,-.84-i*2.3);
      for(let j=0;j<40;j++) if(r()<.86){const p=new T.Vector3((j-19.5)*1.36+r.between(-.25,.25),.96+i*1.5,-2.1-i*2.3).applyMatrix4(kit.m);seats.push([p,Math.atan2(kit.m.elements[8],kit.m.elements[10]),r()]);}}
    kit.box("hull",L+2,1.1,17,WHITE,0,20.5,-11,0,.10);kit.box("plain",L+3,.5,.8,GOLD,0,19.9,-2.5);kit.box("glow",L,.16,.3,cyan,0,19.2,-2.6);
    for(const k of [-1,-.34,.34,1]){kit.box("hull",1.3,24,1.3,WHITE,k*(L/2-1),8,-19.4);kit.beam("plain",[k*(L/2-1),14,-19],[k*(L/2-1),19.6,-7],.5,.5,GOLD);}
    for(const k of [-1,1]){kit.box("hull",2.4,22,3,WHITE,k*(L/2+1.6),7,-1.5);kit.tube("plain",.1,1.3,4,GOLD,k*(L/2+1.6),20,-1.5,4,Math.PI/4);kit.box("glow",.3,14,.3,violet,k*(L/2+1.6)-k*1.3,8,.1);}
  }
  crowd(w,seats);
  // Banners snap in the wind the length of the runway.
  const flags=[];
  for(let s=-190;s<=112;s+=15) for(const side of [-1,1]){
    if(Math.abs(s-5)<12) continue; const d=side*(Math.max(main.wl[(s+LENGTH)%LENGTH],main.wr[(s+LENGTH)%LENGTH])+3.1);kit.beside(main,(s+LENGTH)%LENGTH,d,0);
    kit.tube("plain",.10,.16,9.5,GOLD,0,3.7,0,6);kit.add("glow",new T.OctahedronGeometry(.34),cyan,0,8.8,0);
    flags.push([kit.m.clone().multiply(new T.Matrix4().makeTranslation(-side*.1,6,0)),side,(s/15&1)]);
  }
  banners(w,flags);
  // Control tower, with its slow gold rings.
  const tower=(x,z,h,k)=>{const y=land.height(x,z);kit.at(x,y,z);kit.tube("stone",7*k,9*k,6*k,STONE,0,1,0,10);kit.tube("hull",3.1*k,5*k,h,WHITE,0,h/2+2,0,10);for(let i=1;i<5;i++) kit.ring("plain",(5.1-i*.4)*k,.35*k,GOLD,0,h*i/5+2,0,{rx:Math.PI/2,seg:20,sides:5});
    kit.tube("hull",9*k,4*k,5*k,WHITE,0,h+3,0,12);kit.tube("glow",9.1*k,9.1*k,1.3*k,cyan,0,h+6*k,0,12);kit.tube("hull",6*k,9.4*k,2.6*k,WHITE,0,h+8*k,0,12);kit.tube("plain",.2,2*k,13*k,GOLD,0,h+15*k,0,8);
    return [x,y+h+5*k,z];};
  const deck=tower(8,268,58,1.2);tower(150,402,40,.9);tower(-88,392,34,.75);
  for(const [rad,tilt,speed] of [[17,.35,.35],[21,-.3,-.22]]){const ring=new T.Mesh(new T.TorusGeometry(rad,.42,6,60),w.glowMat("#ffc25a",1.7));ring.position.set(...deck);ring.rotation.x=Math.PI/2+tilt;w.spin.push([ring,speed]);scene.add(ring);}
  // Docks reach out over the drop, and the fleet waits at them.
  for(const [x,z,len] of [[-6,424,46],[64,434,56],[196,424,40]]){const y=6;kit.at(x,y,z);kit.box("hull",9,1.4,len,WHITE,0,0,len/2-8);kit.box("glow",.3,.12,len,cyan,-4.2,.8,len/2-8);kit.box("glow",.3,.12,len,cyan,4.2,.8,len/2-8);for(let i=0;i<4;i++){kit.beam("stone",[-3.4,-.6,i*len/5],[-1,-14,-10+i*3],1.1,1.1,DARK);kit.beam("stone",[3.4,-.6,i*len/5],[1,-14,-10+i*3],1.1,1.1,DARK);}for(let i=0;i<3;i++) kit.box("plain",3,2.4,3,["#7b4f3a","#8d5f41","#5d4a6b"][i],-2+i*1.7,1.9,4+i*7,i*.4);}
  w.ships=[ship(w,[64,16,480],.0,1),ship(w,[-40,64,416],.5,1.25),ship(w,[230,92,300],2.2,1.5),ship(w,[560,120,430],3.6,2.1)];
  // The long ramp from the final jump.
  props(kit,w,main,m("landing",4),m("landing",120),{lands:["skyport"],every:20,keel:false});
  for(let s=m("landing",80);s<LENGTH-70;s+=34){kit.beside(main,s,0,0,{tilt:true});const wd=main.wl[s]+1.8;kit.ring("hull",wd,.75,WHITE,0,0,0,{arc:Math.PI,seg:20,sides:5});kit.ring("glow",wd-.75,.16,cyan,0,0,.35,{arc:Math.PI,seg:24,sides:4});}
  gateway(kit,w,m("landing",74),0,GLOW.cyan,"hull");
  props(kit,w,main,130,m("cliffs",-40),{lands:["skyport","cliffs"],every:19});
  kit.finish("skyport");
}

function crowd(w,seats){
  const parts=[],add=(g,y,c)=>{const q=g.toNonIndexed(),n=q.attributes.position.count;q.translate(0,y,0);q.setAttribute("color",new T.Float32BufferAttribute(new Float32Array(n*3).map((_,i)=>c[i%3]),3));parts.push(q);};
  add(new T.CylinderGeometry(.24,.32,.8,6,1,true),.4,[1,1,1]);add(new T.IcosahedronGeometry(.25,0),1.04,[-1,-1,-1]);
  for(const k of [-1,1]){const g=new T.CylinderGeometry(.05,.08,.62,3,1,true);g.translate(0,.3,0);g.rotateZ(-k*.4);g.translate(k*.27,0,0);add(g,.62,[1.01,1,1]);}
  const g=new T.BufferGeometry();for(const [k,n] of [["position",3],["normal",3],["color",3]]) g.setAttribute(k,new T.Float32BufferAttribute(parts.flatMap(p=>[...p.attributes[k].array]),n));
  g.setAttribute("seed",new T.InstancedBufferAttribute(new Float32Array(seats.map(s=>s[2])),1));
  w.cheer={value:.4};
  const mat=lit({rim:.35,uniforms:{cheer:w.cheer},vertexPars:"attribute float seed;attribute vec3 color;varying vec3 vC;uniform float cheer;",pars:"varying vec3 vC;",
    vertexMain:`float t=uT*(5.+seed*3.)+seed*40.,hop=max(0.,sin(t))*(.12+.55*cheer)*step(.25,fract(seed*7.));
      vec3 skin=mix(vec3(.95,.70,.55),vec3(.36,.21,.15),fract(seed*13.));
      vec3 shirt=.5+.5*cos(6.283*(vec3(0.,.33,.67)+fract(seed*5.)));shirt=mix(shirt,vec3(1.),.12);
      vC=color.x<0.?skin:shirt;
      if(color.x>1.005){moved.x+=sin(t*.5)*.1*(moved.y-.62);moved.y+=hop*.35*step(.8,moved.y);}
      moved.y+=hop;moved.x+=sin(uT*1.2+seed*20.)*.05*moved.y;`,surface:"diffuseColor.rgb=vC*vC;"});
  const mesh=new T.InstancedMesh(g,mat,seats.length),q=new T.Matrix4();
  seats.forEach(([p,yaw],i)=>{q.makeRotationY(yaw).setPosition(p);mesh.setMatrixAt(i,q);});mesh.computeBoundingSphere();mesh.name="crowd";w.scene.add(mesh);
}
function banners(w,flags){
  const g=new T.PlaneGeometry(1.9,4.6,5,8).translate(.95,0,0);
  const mesh=new T.InstancedMesh(g,lit({side:T.DoubleSide,rim:.2,pars:"varying vec2 q;varying float tone;",vertexPars:"varying vec2 q;varying float tone;",vertexMain:`q=uv;tone=instanceMatrix[3].x;float w=uv.x*(.25+.2*uStorm);moved.z+=sin(uv.x*4.-uT*(5.+4.*uStorm)+uv.y*2.+tone)*w;moved.x*=1.-.06*uv.x;`,
    surface:`float odd=step(.5,fract(floor(tone/15.+.5)*.5));vec3 base=mix(vec3(.17,.05,.42),vec3(.04,.12,.38),odd);float e=min(min(q.x,1.-q.x)*1.9,min(q.y,1.-q.y)*4.6);
      vec2 p=(q-vec2(.5,.56))*vec2(1.9,4.6);float bolt=step(abs(p.x+p.y*.28-sign(p.y)*.22),.30-abs(p.y)*.20)*step(abs(p.y),1.35);
      diffuseColor.rgb=mix(base,vec3(.85,.50,.12),max((1.-smoothstep(.12,.17,abs(e-.16))),bolt));glow+=vec3(1.,.55,.1)*bolt*.35;if(q.y<.10+.10*abs(q.x*2.-1.))discard;`}),flags.length);
  flags.forEach(([q,side],i)=>mesh.setMatrixAt(i,side>0?q:q.clone().multiply(new T.Matrix4().makeRotationY(Math.PI))));mesh.castShadow=true;mesh.computeBoundingSphere();mesh.name="banners";w.scene.add(mesh);
}
function ship(w,[x,y,z],yaw,k){
  const g=new T.Group(),kit=new Kit(g);kit.m.identity();
  const hull=new T.SphereGeometry(1,20,14);
  kit.add("plain",hull,"#f1e7dc",0,0,0,0,0,0,4.6,4.4,13);kit.add("plain",hull,"#5b3fae",0,.1,0,0,0,0,4.68,1.3,13.05);
  for(const z of [-7.5,-2.6,2.6,7.5]) kit.ring("plain",Math.sqrt(1-(z/13)**2)*4.5,.17,GOLD,0,0,z,{seg:26,sides:5});
  kit.box("plain",2.7,1.7,8.4,"#7a4b34",0,-6,.6);kit.box("plain",3.2,.3,9,GOLD,0,-5.1,.6);kit.box("glow",2.74,.5,6,gold,0,-5.7,.6);kit.tube("plain",.2,1.35,3,"#7a4b34",0,-6,6.2,8,0,Math.PI/2);
  for(const [a,b] of [[-1,-3],[1,-3],[-1,4],[1,4]]) kit.beam("plain",[a*1.2,-5,b],[a*2.4,-2.6,b],.12,.12,GOLD);
  for(const a of [0,Math.PI/2,-Math.PI/2]) kit.box("plain",.24,4.2,4.4,"#5b3fae",Math.sin(a)*-3.4,Math.cos(a)*3.4,-10.6,0,0,a);
  for(const s of [-1,1]){kit.tube("hull",.7,.8,3.2,WHITE,s*3.6,-4.4,-3.5,10,0,Math.PI/2);kit.tube("glow",.5,.2,.5,cyan,s*3.6,-4.4,-5.3,10,0,Math.PI/2);}
  kit.finish("airship");g.position.set(x,y,z);g.rotation.y=yaw;g.scale.setScalar(k);w.scene.add(g);
  return {g,x,y,z,yaw,k};
}

// ---- 2. Cloudbreaker Cliffs ------------------------------------------------
function cliffs(w){
  const {scene}=w,kit=new Kit(scene),land=w.lands.cliffs,r=dice(9);
  gateway(kit,w,m("skyport-end",64),1,GLOW.gold,"stone");
  props(kit,w,main,m("t4",20),m("temple",-30),{lands:["cliffs","temple"],every:18});
  props(kit,w,main,m("cliffs"),m("t4"),{lands:["cliffs"],every:20,keel:false,tall:30});
  props(kit,w,B.leap,16,30,{lands:["cliffs"],every:14});props(kit,w,B.leap,B.leap.marks.far+4,B.leap.n-24,{lands:["leap"],every:18});
  for(let s=m("cliffs",20);s<m("cliffs-end");s+=26) for(const side of [-1,1]){
    if(main.open.some(([a,b,k])=>k===side&&s>a-3&&s<b+3)||s>m("leap-fork",-90)&&s<m("leap-fork",46)&&side<0) continue;
    lampPost(kit,w,main,s,side*((side<0?main.wl:main.wr)[s]+2.1),gold,-.6);
  }
  // Arches left from an older road, some still whole.
  for(const [s,skip] of [[m("h1",52),[]],[m("t1",-52),[9,10]],[m("h3",16),[]],[m("t3",-44),[3]],[m("h4",44),[]]]){
    const wd=Math.max(main.wl[s],main.wr[s])+3;kit.beside(main,s,0,0);
    for(const k of [-1,1]){kit.box("stone",3.4,15,3.4,STONE,k*(wd+.8),3.4,0);kit.box("stone",4.2,1,4.2,DARK,k*(wd+.8),10.8,0);}
    kit.arch(wd-.9,3,2,STONE,0,11,0,{n:15,skip});
    w.vines.push(kit.m.clone().multiply(new T.Matrix4().makeTranslation(wd*.4,11+wd*.85,1.7)),kit.m.clone().multiply(new T.Matrix4().makeTranslation(-wd*.7,11+wd*.55,1.7)));
  }
  // A ruined watch on the summit, seen from every hairpin.
  const peak=land.height(-262,190);kit.at(-262,peak-2,190,.3);
  kit.tube("stone",8.4,10,5,DARK,0,1,0,14);kit.tube("stone",5.6,7,34,STONE,0,17,0,12);kit.tube("stone",7.6,6,3,DARK,0,35,0,12);
  for(let i=0;i<12;i++) if(i!==4&&i!==5) kit.box("stone",2.2,2.6,1.4,STONE,Math.cos(i/12*6.283)*7,37.6,Math.sin(i/12*6.283)*7,-i/12*6.283+Math.PI/2);
  kit.tube("glow",3.4,3.4,3.2,gold,0,38.4,0,8);kit.tube("hull",.4,5.4,8,WHITE,0,44,0,8);for(let i=0;i<4;i++) kit.box("glow",.5,8,.4,gold,Math.cos(i*1.57)*6.2,14,Math.sin(i*1.57)*6.2,-i*1.57);
  for(let i=0;i<16;i++){const a=r()*6.283,d=r.between(18,46),x=-262+Math.cos(a)*d,z=190+Math.sin(a)*d,y=land.height(x,z);if(w.blocked(x,z,5,y-4,y+14)) continue;kit.at(x,y-.4,z,r()*3);kit.column(.9,r.between(6,10),STONE,0,0,0,r()<.6?r.between(.3,.8):0);}
  for(const [x,z] of [[-212,300],[-388,250],[-196,150]]){const y=land.height(x,z);if(!w.blocked(x,z,8,y-4,y+18)) w.crystals.cluster(x,y,z,3.4,"#b06bff",7,r);}
  kit.finish("cliffs");
}

// ---- 3. Forgotten Temple ---------------------------------------------------
function temple(w){
  const {scene}=w,kit=new Kit(scene),land=w.lands.temple,r=dice(15);
  gateway(kit,w,m("temple",-14),2,GLOW.mint,"stone");
  // Two great pylon towers and the face of the temple.
  kit.beside(main,m("temple",-14),0,0);
  for(const k of [-1,1]){kit.box("stone",13,30,11,STONE,k*20,9,-8);kit.box("stone",11,3,9.4,DARK,k*20,25,-8);kit.box("stone",9,7,8,STONE,k*20,29,-8);kit.tube("stone",.3,6.6,8,PALE,k*20,36.6,-8,4,Math.PI/4);
    for(let i=0;i<3;i++) kit.box("glow",.5,7,.5,mint,k*20+(i-1)*3.2,12,-2.4);kit.box("glow",5,.4,.4,mint,k*20,18,-2.4);w.vines.push(kit.m.clone().multiply(new T.Matrix4().makeTranslation(k*23,23,-2.2)),kit.m.clone().multiply(new T.Matrix4().makeTranslation(k*17,20,-2.2)));}
  w.guards.push([kit.m.clone().multiply(new T.Matrix4().makeTranslation(-19,-1,9)),1],[kit.m.clone().multiply(new T.Matrix4().makeTranslation(19,-1,9)),1]);
  props(kit,w,main,m("temple",-40),m("spiral",16),{lands:["temple"],every:19,keel:false});
  // The hall: a processional way, open to the storm.
  for(let s=m("court",8);s<m("spiral");s+=8.5) for(const side of [-1,1]){
    const wd=(side<0?main.wl:main.wr)[Math.round(s)]+3.4;const [x,y,z]=xyz(main,s,side*wd,0);
    if(w.blocked(x,z,2.4,y-3,y+28)) continue;
    const g=s>CHASM.from-8&&s<CHASM.to+8?y-26:Math.min(y-1,land.height(x,z)-1),broken=r()<.24?r.between(.35,.8):0;
    kit.at(x,g,z,Math.atan2(-f.t.x,-f.t.z));kit.column(1.25,17+y-g,STONE,0,0,0,broken);
    if(!broken){kit.box("glow",.22,5,.22,mint,-side*1.32,(y-g)+6,0);if(r()<.5) w.vines.push(new T.Matrix4().makeTranslation(x,y+17,z).multiply(new T.Matrix4().makeRotationY(r()*6.283)).multiply(new T.Matrix4().makeTranslation(0,0,1.4)));}
  }
  for(const s of [m("hall",30),m("chasm",25),m("chasm-end",6)]){const wd=main.wr[s]+3.4;
    // The spiral passes overhead, so the whole length of the beam has to be clear of it.
    if([-1,-.5,0,.5,1].some(k=>{const [bx,by,bz]=xyz(main,s,k*(wd+3));return w.blocked(bx,bz,2.5,by+12,by+30);})) continue;
    kit.beside(main,s,0,0);kit.box("stone",wd*2+5,2,3.2,STONE,0,20.6,0);kit.box("stone",wd*2+7,1,4,DARK,0,22.1,0);kit.box("glow",wd*1.5,.3,.3,mint,0,20.6,1.7);}
  // Light rises from the chasm floor.
  { const [x,y,z]=xyz(main,(CHASM.from+CHASM.to)/2,2,-24);const pool=new T.Mesh(new T.PlaneGeometry(30,64).rotateX(-Math.PI/2),shine({haze:.2,surface:"float n=fbm(vW.xz*.16+vec2(uT*.2,0.)),e=(1.-smoothstep(.15,.5,length((vUv-.5)*vec2(1.,1.))));c=vec3(.12,1.5,.95)*(n*n*3.4)*e;"}));pool.position.set(x,y,z);scene.add(pool);
    for(let i=0;i<9;i++) w.crystals.cluster(x+r.between(-13,13),y+r.between(-3,5),z+r.between(-26,26),r.between(2.4,5.2),i%3?"#4dffb8":"#9a5cff",5,r); }
  for(const [mk,o,x] of [["temple",16,-14],["court",16,-13],["hall",6,-15],["chasm-end",10,13],["spiral",8,-13]]){const [a,b,c]=xyz(main,m(mk,o),x,0);if(!w.blocked(a,c,3,b-3,b+9)) w.crystals.cluster(a,Math.min(b-1,land.height(a,c)),c,3.8,x>0?"#9a5cff":"#4dffb8",7,r);}

  // The storm spire. The road climbs round it, and the vortex drinks from it.
  const X=-273,Z=-200,g0=land.height(X,Z);kit.at(X,g0-3,Z);
  kit.tube("stone",15,18,9,DARK,0,3,0,16);kit.tube("stone",10.5,13.5,48,STONE,0,30,0,14);kit.tube("stone",12.8,11,3,DARK,0,55,0,14);kit.tube("stone",8.2,10,24,PALE,0,68,0,12);kit.tube("stone",10.4,8.4,2.6,DARK,0,81,0,12);kit.tube("hull",5,8,13,WHITE,0,89,0,8);
  for(let i=0;i<7;i++){const a=i/7*6.283;kit.box("glow",.7,34,.7,i%2?violet:mint,Math.cos(a)*11.9,30,Math.sin(a)*11.9,-a);kit.box("stone",2.2,52,2.8,STONE,Math.cos(a+.45)*12.4,28,Math.sin(a+.45)*12.4,-a-.45);kit.beam("hull",[Math.cos(a)*7,88,Math.sin(a)*7],[Math.cos(a)*3.4,106,Math.sin(a)*3.4],1,1,WHITE);}
  const heart=new T.Vector3(X,g0+104,Z);w.crystals.cluster(X,g0+92,Z,8.5,"#a45cff",1,r);w.heart=heart;
  for(const [rad,tilt,speed] of [[12,.5,.8],[15.5,-.45,-.55],[19,.18,.35]]){const ring=new T.Mesh(new T.TorusGeometry(rad,.5,6,56),w.glowMat("#b57bff",2));ring.position.copy(heart);ring.rotation.x=Math.PI/2+tilt;w.spin.push([ring,speed]);scene.add(ring);}
  for(let i=0;i<6;i++){const a=i*1.047;w.arcs.link([X+Math.cos(a)*18,heart.y-8,Z+Math.sin(a)*18],[X,heart.y+4,Z],7,.25);}
  const beam=new T.Mesh(new T.CylinderGeometry(46,5,EYE.y-heart.y-20,28,14,true).translate(0,(EYE.y-heart.y-20)/2,0),shine({haze:.3,vertexMain:"float k=uv.y*uv.y;world.x+=k*(-150.-wm[3].x)+sin(uT*.8+uv.y*7.)*7.*uv.y;world.z+=k*(-190.-wm[3].z)+cos(uT*.7+uv.y*6.)*7.*uv.y;",
    surface:"float n=fbm(vec2(vUv.x*9.+vUv.y*5.+uT*.35,vUv.y*7.-uT*.8)),e=smoothstep(.0,.12,vUv.y)*(1.-smoothstep(.75,1.,vUv.y));vec3 v=normalize(cameraPosition-vW);float rim_=1.-abs(dot(v,normalize(vN)));c=mix(vec3(.42,.16,.95),vec3(1.3,.8,2.4),n)*smoothstep(.32,.75,n)*e*(.30+1.3*uStorm)*(.4+.6*rim_)+vec3(1.,.8,2.)*uFlash*e*.5;"}));
  beam.position.copy(heart);beam.renderOrder=6;beam.frustumCulled=false;scene.add(beam);
  // Brackets and outer columns carry the spiral.
  for(let s=m("spiral",4);s<m("spiral-end",4);s+=17){const [x,y,z]=xyz(main,s,0,-2.4);const d=Math.hypot(x-X,z-Z);kit.m.identity();kit.beam("stone",[X+(x-X)/d*11,y-6.5,Z+(z-Z)/d*11],[x,y,z],2,2.2,STONE);
    const [ox,oy,oz]=xyz(main,s,-(main.wl[s]-1),-2.2),g=land.height(ox,oz);if(land.inside(ox,oz,.97)&&!w.blocked(ox,oz,2.6,g-2,oy-4)){kit.at(ox,g-2,oz);kit.tube("stone",1.4,1.7,oy-g+2,STONE,0,(oy-g+2)/2,0,10);kit.tube("stone",2.4,1.4,1.6,DARK,0,oy-g+1.2,0,10);kit.tube("stone",2.1,2.6,2,DARK,0,1.6,0,10);}}
  props(kit,w,main,m("spiral-end",10),m("bridge",-4),{lands:["temple"],every:17});
  props(kit,w,B.passage,4,60,{lands:["temple"],every:16});props(kit,w,B.passage,235,B.passage.n-20,{lands:["temple"],every:16});
  // Scattered court of ruins.
  for(let i=0;i<70;i++){const a=r()*6.283,d=Math.sqrt(r())*118,x=-282+Math.cos(a)*d,z=-116+Math.sin(a)*d,y=land.height(x,z);if(!land.inside(x,z,.86)||w.blocked(x,z,7.5,y-6,y+13)) continue;kit.at(x,y-.5,z,Math.round(r()*8)*.785);
    const k=r();if(k<.5) kit.column(r.between(.7,1.1),r.between(5,9),STONE,0,0,0,r()<.65?r.between(.25,.8):0);else if(k<.68){for(const e of [-1,1]) kit.box("stone",1.8,7,1.8,STONE,e*3.6,3,0);kit.arch(2.7,1.7,1.3,STONE,0,6.5,0,{n:9,skip:r()<.5?[2,3]:[]});}else if(k<.86) kit.box("stone",r.between(5,11)|0,3,1.4,STONE,0,1,0);else kit.tube("stone",.5,1.5,8,PALE,0,3.6,0,4).box("glow",.3,3,.3,mint,0,4,.82);}
  kit.finish("temple");
  cave(w,r);
}
// Temple Passage: a rough tunnel through the hill, lit by what grows in it.
function cave(w,r){
  const P=B.passage,[from,to]=PASSAGE_ROOF,rock=w.ground;
  const ring=(s,out)=>{const list=[],n=13;for(let i=0;i<=n;i++){const a=Math.PI*(1.09-1.18*i/n),k=(out?10.8:8.3)+(out?2.6:1.5)*noise3(Math.cos(a)*1.8+s*.045,Math.sin(a)*1.8,s*.05+(out?9:0))+(out?1.2:0)*Math.sin(a);// The main road still runs close by the mouth, so the rock keeps in on that side.
    const near=(out?9.4:8.6)+Math.max(0,s-from)*.3;list.push([P.side>0?Math.max(-near,Math.cos(a)*k):Math.min(near,Math.cos(a)*k),Math.max(-2.6,Math.sin(a)*k*.92)]);}return list;};
  for(const out of [false,true]){
    const g=sweep(P,from,to,4,s=>{const c=ring(s,out),q=[];for(let i=0;i<c.length-1;i++) q.push(out?[...c[i],...c[i+1],2]:[...c[i+1],...c[i],2]);return q;});
    g.setAttribute("top",new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(out?.95:0),1));
    // Weld the facets so the rock reads as one surface.
    const N=g.attributes.normal,Q=g.attributes.position,sum=new Map(),key=i=>Q.getX(i).toFixed(1)+Q.getY(i).toFixed(1)+Q.getZ(i).toFixed(1);
    for(let i=0;i<Q.count;i++){const k=key(i),e=sum.get(k)??[0,0,0];e[0]+=N.getX(i);e[1]+=N.getY(i);e[2]+=N.getZ(i);sum.set(k,e);}
    for(let i=0;i<Q.count;i++){const [a,b,c]=sum.get(key(i)),L=Math.hypot(a,b,c)||1;N.setXYZ(i,a/L,b/L,c/L);}
    const mesh=new T.Mesh(g,rock);mesh.castShadow=mesh.receiveShadow=true;mesh.name="cave";w.scene.add(mesh);
  }
  for(let s=from+10;s<to-6;s+=7){const k=(s/7|0)%2?1:-1,[x,y,z]=xyz(P,s,k*r.between(7.2,7.8),-.2);w.crystals.cluster(x,y,z,r.between(1,1.7),["#4dffb8","#a45cff","#46e8ff"][(s/7|0)%3],5,r);}
}

// ---- 4. Lightning Bridge ---------------------------------------------------
function bridge(w){
  const {scene}=w,kit=new Kit(scene),r=dice(21);
  gateway(kit,w,m("bridge",4),3,GLOW.cyan,"hull");
  const towers=[m("bridge",-22),m("bridge",34),m("break-end",22),m("bridge-end",-16)],tops=[];
  towers.forEach((s,i)=>{
    const L=main.wl[s],R=main.wr[s],[x,y,z]=xyz(main,s,(R-L)/2),wd=(L+R)/2+5.2;w.islet(x,y-44,z,.34+.05*(i%2),i);kit.at(x,y,z,Math.atan2(-f.t.x,-f.t.z));
    for(const k of [-1,1]){
      kit.box("stone",5.4,42,7,STONE,k*(wd+1.6),-23,0);kit.box("stone",6.4,2,8,DARK,k*(wd+1.6),-3,0);kit.box("hull",3.6,46,4.6,WHITE,k*(wd+.4),20,0,0,0,k*.055);
      kit.box("plain",4.6,1.2,5.6,GOLD,k*(wd+.9),9,0);kit.box("plain",4.4,1.2,5.4,GOLD,k*(wd-.2),29,0);kit.box("glow",.4,34,.7,cyan,k*(wd-1.4),20,2.2,0,0,k*.055);kit.box("glow",.4,34,.7,cyan,k*(wd-1.4),20,-2.2,0,0,k*.055);
      kit.tube("plain",.1,1.8,8,GOLD,k*(wd-1),47,0,6);kit.ring("glow",2.4,.26,cyan,k*(wd-.9),45,0,{rx:Math.PI/2,seg:18,sides:4});
    }
    kit.box("hull",wd*2+2,3,3.4,WHITE,0,34,0);kit.box("hull",wd*2+3,2,3,WHITE,0,-4.4,0);kit.box("glow",wd*2-2,.3,.5,cyan,0,32.2,1.4);kit.arch(wd-1.6,2.2,1.4,WHITE,0,18,0,{n:13});
    tops.push([-1,1].map(k=>[x+f.r.x*k*(wd-.9),y+43,z+f.r.z*k*(wd-.9)]));
    w.arcs.link(tops[i][0],tops[i][1],10,.22);
  });
  // Main cables in long curves, with hangers down to the deck.
  const cable=(a,b,sag,s0,s1,k)=>{const n=16;let last=a;for(let i=1;i<=n;i++){const t=i/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t];kit.m.identity();kit.beam("plain",last,p,.55,.55,"#cfd6ea");
      const s=s0+(s1-s0)*t;if(i<n&&s0!==s1&&!main.gaps.some(([g,h])=>s>g-1&&s<h+1)){const out=(k<0?main.wl:main.wr)[Math.round(s)],d=xyz(main,s,k*(out+2.4),.4);if(p[1]>d[1]+1){kit.beam("plain",d,xyz(main,s,k*(out+.3),-.9),.3,.3,"#b9c3de");kit.beam("plain",p,d,.16,.16,"#b9c3de");if(i%3===0) kit.at(...d).box("glow",.4,.9,.4,cyan,0,.4,0);}}
      last=p;}};
  for(const j of [0,1]){const k=j?1:-1;cable(tops[0][j],tops[1][j],30,towers[0],towers[1],k);cable(tops[2][j],tops[3][j],32,towers[2],towers[3],k);
    const a=k<0?xyz(main,m("peak",-4),-13,-1):xyz(main,m("passage-join",-16),29,-3);cable(a,tops[0][j],3,0,0,k);
    // Snapped cables hang over the broken span.
    const q=tops[1][j],e=[q[0]+44,q[1]-58,q[2]+k*6];cable(q,e,9,0,0,k);const q2=tops[2][j],e2=[q2[0]-34,q2[1]-66,q2[2]-k*5];cable(q2,e2,9,0,0,k);w.arcs.link(e,e2,14,.12);const t3=tops[3][j];cable(t3,[t3[0]+26,t3[1]-60,t3[2]+k*8],7,0,0,k);}
  props(kit,w,main,m("bridge",8),m("break",-6),{every:21});props(kit,w,main,m("break-end",6),m("bridge-end",-6),{every:21});
  // Conductors along the deck, and lightning between them.
  for(let s=m("bridge",50);s<m("bridge-end",-26);s+=27){if(main.gaps.some(([a,b])=>s>a-9&&s<b+9)) continue;for(const k of [-1,1]){kit.beside(main,s,k*(main.wl[s]+2.9),0);kit.box("hull",1.5,3,1.5,WHITE,0,.6,0);kit.box("hull",2.6,.5,1.1,WHITE,-k*1.4,-.8,0);kit.tube("plain",.12,.55,4.4,GOLD,0,4,0,8);kit.ring("glow",.75,.14,cyan,0,4.4,0,{rx:Math.PI/2,seg:12,sides:4});kit.ring("glow",.55,.12,cyan,0,5.4,0,{rx:Math.PI/2,seg:12,sides:4});}
    const a=xyz(main,s,-(main.wl[s]+2.9),6.4),b=xyz(main,s,main.wl[s]+2.9,6.4);w.arcs.link(a,[(a[0]+b[0])/2,a[1]+9,(a[2]+b[2])/2],5,.1);w.arcs.link(b,[(a[0]+b[0])/2,b[1]+9,(a[2]+b[2])/2],5,.1);}
  for(const [name,off] of [["break",-1],["break-end",2],["bridge-end",-1],["falls",2]]){kit.beside(main,m(name,off),0,0,{tilt:true});for(let i=0;i<9;i++) kit.beam("plain",[(i-4)*2.3,-.8,0],[(i-4)*2.3+r.between(-.6,.6),-.8-r.between(0,1.6),(off<0?-1:1)*r.between(1.4,4)],.35,.35,"#5a647f");}
  kit.finish("bridge");
}

// ---- 5. Gravity Falls ------------------------------------------------------
function falls(w){
  const {scene}=w,kit=new Kit(scene),r=dice(33),CX=330,CZ=-152,crown=w.lands.crown;
  gateway(kit,w,m("falls",64),4,"#56f0e0","stone");
  // The spire of rock inside the water.
  const g=new T.CylinderGeometry(1,1,1,40,64,true),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const t=p.getY(i)+.5,a=Math.atan2(p.getZ(i),p.getX(i)),y=-122+t*250,k=(17+9*Math.abs(t-.42)**1.3*2.2+5*noise3(Math.cos(a)*2.2,y*.05,Math.sin(a)*2.2)+2.4*noise3(Math.cos(a)*6,y*.13,Math.sin(a)*6))*(1+.05*Math.sin(y*.42));p.setXYZ(i,Math.cos(a)*k,y,Math.sin(a)*k);}
  g.computeVertexNormals();g.setAttribute("top",new T.Float32BufferAttribute(new Float32Array(p.count).fill(.7),1));const spire=new T.Mesh(g,w.ground);spire.position.set(CX,0,CZ);spire.castShadow=spire.receiveShadow=true;scene.add(spire);
  // Curtains fall from the crown right down past the road. The inner line runs behind one.
  for(const [a0,a1] of [[-.22,.42],[.72,1.18],[2.42,3.84],[4.86,5.58]]){const lip=[],out=[],n=Math.round((a1-a0)*18);for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n,R=crown.edge(CX+Math.cos(a),CZ+Math.sin(a))*.99,x=CX+Math.cos(a)*R,z=CZ+Math.sin(a)*R;lip.push([x,crown.height(x,z)+.8,z]);out.push([Math.cos(a),Math.sin(a)]);}w.water.sheet(lip,out,264,{leap:2.5,seg:44,seed:a0+4});}
  // Rock pillars out of the clouds carry the helix.
  for(let s=m("falls",96),i=0;s<m("helix-end",-30);s+=27,i++){
    const [x,y,z]=xyz(main,s,0,-3.6),d=Math.hypot(x-CX,z-CZ),dx=(x-CX)/d,dz=(z-CZ)/d,q=d+main.wl[s]+11,px=CX+dx*q,pz=CZ+dz*q;
    if(w.blocked(px,pz,7.5,-60,y+16)) continue;
    w.pillar(px,y+r.between(5,17),pz,r.between(5.5,7.5),i+3);kit.m.identity();kit.beam("stone",[px,y-7,pz],[x,y,z],2.4,2.6,STONE);
  }
  props(kit,w,B.inner,14,B.inner.n-14,{every:19});
  for(let i=0;i<7;i++){const a=i*.9;w.crystals.cluster(CX+Math.cos(a)*23,30+i*9,CZ+Math.sin(a)*23,3.2,"#56f0e0",4,r);}
  props(kit,w,main,m("helix-end",-20),m("rider-lead",-30),{every:18,lands:["pool"]});props(kit,w,main,m("rider-lead"),m("tunnel-lead",10),{lands:["pool"],every:18,keel:false});
  // Storm Rider: rings of wind to surf through.
  for(let i=0;i<8;i++){const s=B.rider.gaps[0][0]+6+i*18;kit.beside(B.rider,s,0,1.5,{tilt:true});const ring=new T.Mesh(new T.TorusGeometry(8,.3,6,44),w.windMat);ring.applyMatrix4(kit.m);scene.add(ring);w.riderRings.push(ring);}
  // The lagoon.
  const lake=new T.Mesh(new T.CircleGeometry(1,64).rotateX(-Math.PI/2),shine({add:false,haze:.6,surface:`vec2 q=vW.xz;float n=noise2(q*.16+uT*.35)+noise2(q*.23-uT*.28+9.),e=smoothstep(.72,1.,length(vUv-.5)*2.);
    vec3 v=normalize(vW-cameraPosition),nn=normalize(vec3((n-1.)*.18,1.,(noise2(q*.2+uT*.3+4.)-.5)*.18));float fr=pow(clamp(1.-dot(-v,nn),0.,1.),3.);
    c=mix(vec3(.03,.30,.36),skyColor(reflect(v,nn)),.18+.7*fr)*mix(1.,.45,uStorm*.7)+vec3(.9,.95,1.)*smoothstep(1.32,1.46,n)*.5+vec3(.8,.85,.9)*e*smoothstep(.8,1.3,n)*.6;`}));
  lake.position.set(446,-36.6,-22);lake.scale.set(30,1,26);scene.add(lake);
  const pool=w.lands.pool;for(let i=0;i<14;i++){const a=r()*6.283,d=r.between(30,88),x=474+Math.cos(a)*d,z=-22+Math.sin(a)*d,y=pool.height(x,z);if(w.blocked(x,z,5,y-5,y+12)) continue;kit.at(x,y-.4,z,r()*3);if(i%3) kit.column(1,r.between(5,9),STONE,0,0,0,r()<.5?.5:0);else{for(const e of [-1,1]) kit.box("stone",1.8,8,1.8,STONE,e*4,3,0);kit.arch(3.1,1.7,1.4,STONE,0,7,0,{n:9});}}
  kit.finish("falls");
}

// ---- 6. Thunder Tunnel -----------------------------------------------------
function tunnel(w){
  const {scene}=w,kit=new Kit(scene),a=TUBE[0],b=TUBE[1]-2,r=dice(44);
  gateway(kit,w,a-14,5,GLOW.violet,"hull",true);
  const N=20,R=11.6,H=4.6,circle=k=>Array.from({length:N+1},(_,i)=>{const t=-Math.PI*.36+Math.PI*1.72*i/N;return [Math.cos(t)*R*k,H+Math.sin(t)*R*k];});
  const shell=sweep(main,a,b,3,()=>{const c=circle(1),q=[];for(let i=0;i<N;i++) q.push([...c[i],...c[i+1],0,i/N]);return q;});
  const tube=new T.Mesh(shell,shine({haze:.12,add:false,side:T.DoubleSide,vertexPars:"attribute vec4 way;varying vec4 vWay;",vertexMain:"vWay=way;",pars:"varying vec4 vWay;",surface:`
    float s=vWay.y,round_=atan(vWay.x,1.)*0.+vWay.z*20.,k=vWay.z;
    vec2 q=vec2(k*20.,s*.32);
    float bands=smoothstep(.90,1.,fract(s/22.-uT*1.5)),helix=smoothstep(.80,1.,fract(k*2.+s*.021-uT*.55)),thin=smoothstep(.95,1.,fract(k*6.-s*.034+uT*.3));
    vec2 g=fract(vec2(k*20.,s/4.))-.5;float grid=smoothstep(.455,.5,max(abs(g.x),abs(g.y)));
    vec2 h_=vec2(k*60.,s/1.3);float cell=hash1(floor(h_)+floor(uT*3.)*.37),panel_=step(.93,cell)*step(max(abs(fract(h_.x)-.5),abs(fract(h_.y)-.5)),.40);
    vec3 v1=vec3(.52,.12,1.5),v2=vec3(.10,.95,1.5),v3=vec3(1.5,.16,.95);
    float away=smoothstep(3.,14.,length(vW-cameraPosition));
    c=(mix(v1,v2,helix)*(helix*.9+.02)+v3*thin*.8+v1*grid*.30+v2*bands*1.1+mix(v2,v3,fract(cell*9.))*panel_*.45)*mix(.75,1.3,uStorm);
    float lit_=max(c.r,max(c.g,c.b));c+=vec3(.030,.016,.085)+v1*.12*uFlash;a=clamp(.70+lit_*.5,0.,1.)*mix(.25,1.,away);`}));
  tube.material.transparent=true;tube.material.depthWrite=false;tube.renderOrder=6;scene.add(tube);
  // Solid ribs give the light something to hold on to.
  const rib=new T.TorusGeometry(R+.5,.62,6,40,Math.PI*1.72).rotateZ(-Math.PI*.36),inner=new T.TorusGeometry(R-.1,.16,5,48,Math.PI*1.72).rotateZ(-Math.PI*.36);
  for(let s=a,i=0;s<=b;s+=15,i++){kit.beside(main,s,0,0,{tilt:true});kit.add("hull",rib,WHITE,0,H,0);kit.add("glow",inner,i%3===0?hot(GLOW.cyan,2.6):i%3===1?hot(GLOW.violet,3):hot(GLOW.rose,2.4),0,H,0);
    if(i%2===0) for(const t of [.35,.5,.65]){const e=Math.PI*(t*1.72-.36);kit.box("plain",1.6,1.3,1.8,GOLD,Math.cos(e)*(R+.6),H+Math.sin(e)*(R+.6),0,0,0,e);}}
  for(const [s,big] of [[a,1],[b,1]]){kit.beside(main,s,0,0,{tilt:true});kit.ring("hull",R+2,1.5,WHITE,0,H,0,{seg:44,sides:8});kit.ring("glow",R+.7,.34,hot(GLOW.violet,3.2),0,H,.9,{seg:52,sides:5});kit.ring("plain",R+3.4,.4,GOLD,0,H,0,{seg:44,sides:5});for(let i=0;i<6;i++){const t=i*1.047+.5;w.arcs.link(new T.Vector3(Math.cos(t)*(R+3),H+Math.sin(t)*(R+3),1).applyMatrix4(kit.m).toArray(),new T.Vector3(Math.cos(t+.9)*(R+3),H+Math.sin(t+.9)*(R+3),1).applyMatrix4(kit.m).toArray(),4,.3);}}
  // The coil in the middle of the ring feeds it.
  const land=w.lands.coil,y=land.height(466,104);kit.at(466,y-2,104);
  kit.tube("stone",9,12,6,DARK,0,2,0,12);kit.tube("hull",2.6,6,44,WHITE,0,26,0,10);for(let i=0;i<9;i++) kit.ring(i%2?"glow":"plain",6-i*.4,i%2?.3:.55,i%2?hot(GLOW.violet,2.4):GOLD,0,8+i*4.4,0,{rx:Math.PI/2,seg:26,sides:5});
  kit.add("glow",new T.SphereGeometry(4.6,20,14),hot("#c9a4ff",2.2),0,53,0);kit.ring("hull",7.4,.7,WHITE,0,53,0,{rx:Math.PI/2,seg:30});
  for(let i=0;i<8;i++){const p=xyz(main,a+20+i*44,0,16);w.arcs.link([466,y+51,104],p,16,.10);}
  // The last ramp: a cannon's mouth, aimed at the skyport.
  const L=m("launch",-3);kit.beside(main,L,0,0,{tilt:true});kit.ring("hull",15.5,1.8,WHITE,0,3,0,{seg:48,sides:8});kit.ring("glow",13.4,.5,hot(GLOW.gold,3),0,3,.8,{seg:52,sides:5});kit.ring("plain",17.4,.5,GOLD,0,3,0,{seg:48,sides:5});
  for(let i=0;i<8;i++){const t=i*.785;w.arcs.link(new T.Vector3(Math.cos(t)*15,3+Math.sin(t)*15,1).applyMatrix4(kit.m).toArray(),new T.Vector3(Math.cos(t+.8)*15,3+Math.sin(t+.8)*15,1).applyMatrix4(kit.m).toArray(),5,.4);}
  for(let i=1;i<5;i++){kit.beside(main,L-i*17,0,0,{tilt:true});kit.ring("hull",12.4,.7,WHITE,0,1,0,{arc:Math.PI,seg:26});kit.ring("glow",11.6,.2,hot(GLOW.gold,2.4),0,1,.4,{arc:Math.PI,seg:30,sides:4});}
  props(kit,w,main,TUBE[0]+10,m("launch",-6),{every:30});
  kit.finish("tunnel",{cast:true});
}

// ---- The citadel in the middle of the loop ---------------------------------
function citadel(w){
  const kit=new Kit(w.scene),land=w.lands.citadel,X=46,Z=62,y=land.height(X,Z);
  w.keep={x:X,y,z:Z};
  kit.at(X,y-4,Z,.5);
  // The stepped mount it stands on. The keep itself arrives as a model, or as this simpler one.
  kit.tube("stone",38,46,10,STONE,0,1,0,8);kit.tube("stone",31,37,8,PALE,0,9,0,8);
  for(let i=0;i<8;i++){const a=i*.785+.39;kit.tube("stone",3.4,4.2,26,STONE,Math.cos(a)*37,10,Math.sin(a)*37,8);kit.tube("hull",.2,4.6,9,WHITE,Math.cos(a)*37,27,Math.sin(a)*37,8);kit.box("glow",.6,8,.6,cyan,Math.cos(a)*40.6,12,Math.sin(a)*40.6,-a);}
  kit.finish("citadel mount");
  const top=new Kit(w.scene);top.at(X,y+8,Z,.5);
  top.tube("stone",20,24,26,STONE,0,12,0,8);top.tube("stone",23,20,3,DARK,0,26,0,8);top.tube("stone",12,16,34,PALE,0,42,0,8);top.tube("stone",15,12,3,DARK,0,60,0,8);top.tube("stone",7,9,26,STONE,0,72,0,8);top.tube("hull",.3,10,24,WHITE,0,97,0,8);
  for(let i=0;i<4;i++){const a=i*1.571;top.tube("stone",4.6,5.4,48,STONE,Math.cos(a)*20,24,Math.sin(a)*20,8);top.tube("hull",.2,6,15,WHITE,Math.cos(a)*20,55,Math.sin(a)*20,8);top.box("glow",1.4,14,.8,cyan,Math.cos(a+.785)*21.6,12,Math.sin(a+.785)*21.6,-a-.785+1.57);top.box("glow",1,10,.8,gold,Math.cos(a+.785)*13.6,42,Math.sin(a+.785)*13.6,-a-.785+1.57);}
  w.keepStandIn=top.finish("citadel keep");
}

function waters(w){
  const L=w.lands,q=w.water;
  q.off(L.skyport,1.25,20,118,{leap:9}).off(L.skyport,2.05,12,118).off(L.skyport,4.3,16,120,{leap:8}).off(L.skyport,.35,14,130);
  q.off(L.cliffs,.05,22,150,{leap:10}).off(L.cliffs,2.55,14,140).off(L.cliffs,5.55,12,150).off(L.cliffs,3.7,10,150);
  q.off(L.temple,.55,24,205,{leap:11}).off(L.temple,-.42,16,205).off(L.temple,3.35,18,205,{leap:10}).off(L.temple,2.35,12,205).off(L.temple,4.35,14,205);
  q.off(L.leap,2.9,14,150).off(L.leap,.9,8,150).off(L.landing,1.9,10,200).off(L.landing,4.6,12,205,{leap:9});
  q.off(L.pool,2.9,24,74,{leap:8}).off(L.pool,.2,16,76).off(L.pool,1.5,12,76).off(L.pool,4.9,14,80);
  q.off(L.citadel,.5,22,165,{leap:11}).off(L.citadel,2.1,26,165,{leap:12}).off(L.citadel,3.7,20,165,{leap:10}).off(L.citadel,5.3,18,165);
  for(const o of L.spots.slice(0,30)){const k=o.k,a=o.x*.7,R=54*k;const lip=[],out=[];for(let i=0;i<=5;i++){const b=a+(i/5-.5)*.22;lip.push([o.x+Math.cos(b)*R*1.04,o.y-1.5*k,o.z+Math.sin(b)*R*1.04]);out.push([Math.cos(b),Math.sin(b)]);}q.sheet(lip,out,Math.max(40,o.y+112),{leap:5*k,seg:9,seed:o.x});}
}
export const PLACES=[["Raising the skyport",skyport],["Cutting the cliff road",cliffs],["Waking the temple",temple],["Hanging the bridge",bridge],["Turning on the falls",falls],["Charging the tunnel",tunnel],["Lighting the citadel",citadel],["Letting the rivers go",waters]];
