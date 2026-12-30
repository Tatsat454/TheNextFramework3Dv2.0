import * as T from "three";
import { lit, dice } from "./air.js";
import { createStylizedMaterial } from "../shading.js";
import { HERO, GEAR, SHOULDER, dress, standing } from "./karts.js";
import { RIVALS } from "./rivals.js";

// Everyone in the stands is a bot like the ones on the grid, wearing the colours
// and the headgear of a racer. Each set of headgear is one draw call.
const CAST=[HERO,...RIVALS.map(dress)];

// `up` is 0 with the arms down and 1 with both in the air. `P` is the point to move.
const POSE=(P,time)=>`
  vInk=ink.w<.5?vec4(ink.rgb,0.):ink.w<1.5?vec4(paint,0.):ink.w<2.5?vec4(trim,0.):vec4(ink.rgb,1.);
  if(gear<-.5){
    float s=gear<-1.5?-1.:1.,a=s*(mix(.30,2.42,up)+.24*sin(${time}*9.+own*40.)*up);mat2 swing=mat2(cos(a),sin(a),-sin(a),cos(a));vec2 joint=vec2(s*${SHOULDER[0]},${SHOULDER[1]});
    ${P}.xy=joint+swing*(${P}.xy-joint);objectNormal.xy=swing*objectNormal.xy;
  }
  ${P}.x+=.05*sin(${time}*1.3+own*20.)*${P}.y;${P}.y+=hop;`;
const PARS="attribute vec4 ink;attribute float gear;attribute vec3 paint,trim;varying vec4 vInk;";
const OWN="float own=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.23)))*4375.5);";

// On the island a wave runs along the terraces, with a few bots jumping out of turn.
export function islandBots(centre){
  const cheer={value:0};
  const material=createStylizedMaterial({
    uniforms:{uCheer:cheer},
    vertexPars:PARS+"uniform float uCheer;",
    vertexMain:`${OWN}vec3 seat=instanceMatrix[3].xyz;
      float wave=max(0.,sin(atan(seat.z-${centre.toFixed(1)},abs(seat.x))*3.-uTime*2.8)),keen=step(.62,own);
      float up=uCheer*max(wave*wave,keen*smoothstep(-.2,.5,sin(uTime*1.1+own*50.))),hop=uCheer*(.30*wave*wave+.20*keen*max(0.,sin(uTime*(5.+3.*own)+own*6.3)));${POSE("transformed","uTime")}`,
    fragmentPars:"varying vec4 vInk;",
    fragmentMain:"outColor=vInk.a>.5 ? vInk.rgb*(.85+.4*uNight) : stylize(vInk.rgb,normal,vWorldPosition,0.,shadowMask);"
  });
  return {material,cheer};
}

// At the course they jump higher the closer the finish.
export function courseBots(){
  const cheer={value:.4};
  const material=lit({rim:.5,uniforms:{cheer},vertexPars:PARS+"uniform float cheer;",pars:"varying vec4 vInk;",
    vertexMain:`${OWN}float beat=uT*(5.+own*3.)+own*40.,up=smoothstep(.25,.75,cheer+.45*sin(uT*.9+own*30.)-.1),hop=max(0.,sin(beat))*(.10+.50*cheer)*step(.25,fract(own*7.));${POSE("moved","uT")}`,
    surface:"diffuseColor.rgb=vInk.rgb;if(vInk.a>.5) glow+=vInk.rgb*1.6;"});
  return {material,cheer};
}

// `seats` are matrices that stand a bot on its spot, facing -z. Friends of the
// same racer tend to stand together.
export function fillSeats(seats,material,{fine=.5,seed=5}={}){
  const rand=dice(seed),group=new T.Group(),sets=new Map();let who=CAST[0];
  for(const seat of seats){
    if(rand()<.6) who=CAST[Math.floor(rand()*CAST.length)];
    if(!sets.has(who.gear)) sets.set(who.gear,[]);
    sets.get(who.gear).push([seat,who]);
  }
  const c=new T.Color(),row=(list,key)=>new T.InstancedBufferAttribute(new Float32Array(list.flatMap(([,q])=>c.set(q[key]||"#ffffff").toArray())),3);
  for(const [gear,list] of sets){
    const g=standing(fine,GEAR[gear]);g.setAttribute("paint",row(list,"color"));g.setAttribute("trim",row(list,"trim"));
    const mesh=new T.InstancedMesh(g,material,list.length);
    list.forEach(([seat],i)=>mesh.setMatrixAt(i,seat));mesh.computeBoundingSphere();mesh.boundingSphere.radius+=1.5;
    mesh.name=`Bots with ${gear}`;group.add(mesh);
  }
  return group;
}
