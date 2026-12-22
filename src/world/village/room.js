import { buildHouse } from "./interior.js";
import * as T from "three";
import { kit, group, gold, navy, cream, wood, paint, v } from "../post/art.js";
import { makeRobot } from "./robot.js";
import { makeToy } from "./toys.js";
import { residents } from "./story.js";

const oak="#bc7042", dark="#482e36", paper="#ffce84", leaf="#599758";
const tau=Math.PI*2;

function workCorner(a,info,timber) {
  const c=info.color, x=-3.46;
  switch(info.toy) {
    case "rotor":
    case "gear":
    case "coil":
      // A mill shaft, belt wheels, spare teeth and the day's sacks.
      a.box(x,2.664,-1.91,.414,5.32,.449,timber);
      for(const [y,r] of [[1.74,1.041],[3.54,.686]]){
        a.circle(x,y,-1.527,r,.132,oak,0);
        for(let j=0;j<4;j++) a.box(x,y,-1.527,r*2,.112,.21,gold,1,0,j*Math.PI/4);
        for(let j=0;j<12;j++){
          const ang=j*tau/12;
          a.box(x-r*Math.sin(ang),y+r*Math.cos(ang),-1.527,.239,.389,.199,timber,0,0,ang);
        }
        a.oval(x,y,-1.358,.252,.252,.183,c);
      }
      for(let j=0;j<2;j++){
        a.oval(x-.408+j*.871,.653,.186,.51,.703,.494,j?paper:cream);
        a.oval(x-.408+j*.871,1.289,.186,.239,.142,.235,timber);
      }
      break;
    case "lens":
    case "orbit":
      // Tripod and angled brass telescope pointing at the moon.
      for(let j=0;j<3;j++){
        const ang=j*tau/3;
        a.rod(v(x+.919*Math.sin(ang),.088,-.949+Math.cos(ang)),v(x,2.17,-.949),.095,timber,0);
      }
      a.oval(x,2.17,-.949,.269,.258,.253,oak);
      const at=t=>v(x+.62*t,2.464+.47*t,-.949-.729*t);
      a.rod(at(-1.164),at(1.152),.277,c,0,16);
      for(const k of [-1,.3,1.142])a.rod(at(k-.13),at(k+.042),.335,gold,1,16);
      a.rod(at(-1.426),at(-1.134),.141,navy);
      break;
    case "flower":
      for(let j=0;j<3;j++){
        const z=.364-j*1.072;
        a.box(x,.319+j*.337,z,1.75,.656+j*.68,.999,timber);
        for(const s of [-1,1]){
          const y=.871+j*.68;
          a.add(new T.CylinderGeometry(.342,.256,.469,10),s>0?c:oak,0,x+s*.42,y,z);
          for(let k=-1;k<=1;k++) a.oval(x+s*.42+k*.171,y+.511,z,.142,.452,.188,leaf,0,-k*.52);
          a.add(new T.DodecahedronGeometry(.237),j%2?gold:"#ec6e7c",0,x+s*.42,y+.945,z);
        }
      }
      break;
    case "clock":
    case "cake":
      a.round(x,1.211,-1.942,2.15,2.456,1.72,.161,c);
      a.round(x,1.176,-1.071,1.786,1.299,.177,.055,navy);
      a.round(x,1.161,-.966,1.51,.981,.057,.02,"#ff8c39",2);
      a.box(x,1.941,-.863,1.813,.107,.126,gold,1);
      a.box(x,2.464,-1.937,2.293,.128,1.842,cream);
      a.box(x,3.818,-2.29,.784,2.932,.951,timber);
      a.oval(x,2.885,-1.426,.486,.404,.402,navy);
      a.rod(v(x+.366,2.89,-1.46),v(x+.779,3.218,-1.463),.118);
      a.circle(x,3.192,-1.48,.33,.063);
      break;
    default:
      a.round(x,.39,-1.033,2.015,.72,3.704,.152,timber);
      a.round(x,.831,-1.033,1.948,.37,3.608,.171,cream);
      a.round(x,1.047,-.618,1.993,.259,2.667,.124,c);
      a.round(x,1.191,-2.349,1.488,.385,.731,.174,paper);
      for(const z of [.18,.374]) a.box(x,1.182,z,1.97,.041,.081,paper);
      a.box(x,1.086,-2.997,2.107,2.12,.19,timber);
  }
}

function furnishings(scene, mat, info, hood, seed) {
  const a=kit(mat), c=info.color;
  const harbor=hood==="harbor", fields=hood==="fields";
  const timber=harbor?"#275268":fields?"#7e4333":wood;
  const plaster=harbor?"#488598":fields?"#f5ac60":"#ffdaa0";
  const entry=buildHouse(scene,mat,info,hood,timber,plaster);
  a.box(0,2.65,-3.62,10.36,5.33,.23,plaster);
  for(let j=0;j<22;j++) a.box((j-10.5)*.466,.683,-3.46,.452,1.4,.174,timber);
  for(const y of [.134,1.386,5.32])a.box(0,y,-3.389,10.4,.18,.34,timber);
  // Big window with a neighborhood-specific view.
  a.box(0,3.22,-3.397,3.58,3.306,.221,dark);
  a.box(0,3.221,-3.265,3.284,3.066,.08,harbor?"#485592":"#7fced4",2);
  a.oval(.715,3.987,-3.19,.393,.393,.044,"#fff0a4",2);
  for(let i=0;i<13;i++){
    const x=(i-6)*.251;
    a.box(x,2.147,-3.156,.262,.911,.062,harbor?"#1b627b":"#76a755",2);
    if(harbor) a.box(x,2.293+.093*Math.sin(i),-3.102,.151,.027,.051,"#81c3eb",2);
    else a.add(new T.ConeGeometry(.199,.664+.252*Math.sin(i*2),6),i%2?"#336864":"#4c8365",0,x,2.81,-3.138);
  }
  if(harbor){
    for(let i=0;i<6;i++) a.star(-1.23+.33*i,3.23+.816*Math.abs(Math.cos(i*1.71)),-3.13,.078);
    a.box(-.768,2.796,-3.038,.441,.152,.063,cream);
    a.rod(v(-.75,2.8,-3),v(-.75,3.261,-3),.026);
  }
  a.box(0,3.228,-3, .106,3.18,.1,timber);
  a.box(0,3.35,-3,3.451,.107,.103,timber);
  a.box(0,1.657,-3.079,3.989,.147,.761,oak);
  for(const s of [-1,1]){
    for(let j=0;j<3;j++) a.round(s*(1.54+j*.164),3.39,-2.967,.19,3.143,.223,.083,c);
    a.box(s*1.719,2.52,-2.823,.565,.123,.114,gold);
  }
  // Woven carpet, stitched edging and woven stars.
  for(const [i,r] of [2.97,2.877,2.74,2.65].entries()){
    a.add(new T.CylinderGeometry(r,r,.018,32).scale(1,1,.796),[dark,paper,c,harbor?navy:"#733245"][i],0,0,.016+i*.014,.65);
  }
  for(let i=0;i<24;i++)a.box(2.487*Math.sin(i*tau/24),.069,.653+1.925*Math.cos(i*tau/24),.106,.016,.106,paper,0,.785);
  workCorner(a,info,timber);
  // Shelves, books and workbench.
  for(let shelf=0;shelf<3;shelf++){
    const y=1.11+shelf*1.38;
    a.box(3.38,y,-3,2.622,.14,.74,oak);
    for(let i=0;i<8;i++){
      const x=2.373+i*.283, h=.47+.41*Math.abs(Math.sin(i+seed+shelf));
      a.box(x,y+.072+h*.5,-3,.242,h,.471,[c,cream,navy,oak,"#587d6b"][(i+seed+shelf)%5]);
      a.box(x,y+.251,-2.75,.193,.049,.034,gold);
    }
  }
  for(const s of [-1,1]) for(const k of [-1,1])
    a.box(1.399+s*1.01,.51,-1.099+k*.552,.168,.972,.179,timber);
  a.round(1.399,.9,-1.099,2.568,.221,1.691,.074,oak);
  a.box(1.399,.737,-.398,2.206,.253,.148,timber);
  a.box(1.399,.727,-.302,.524,.076,.073,gold);
  for(const x of [-4.031,4.163]){
    const z=x>0?1.851:2.343;
    a.add(new T.CylinderGeometry(.436,.315,.641,10),c,0,x,.346,z);
    for(let j=-2;j<=2;j++) a.oval(x+j*.164,1.06+Math.cos(j)*.13,z+.143*Math.sin(j),.15,.554,.193,j%2?leaf:"#85be59",0,-j*.345);
  }
  // A different wall emblem for each district.
  a.circle(-3.44,3.616,-3.22,.831,.095);
  if(harbor){
    a.circle(-3.44,3.616,-3.18,.672,.171,cream,0);
    for(const s of [-1,1])a.box(-3.44+s*.662,3.616,-3.004,.297,.37,.08,c);
  } else if(fields){
    for(let i=0;i<4;i++)a.box(-3.44,3.616,-3.16,.122,1.738,.122,timber,0,0,i*.785);
    a.star(-3.44,3.616,-3.041,.342);
  } else a.star(-3.44,3.616,-3.146,.595,c,0);

  for(let i=0;i<11;i++){
    const point=n=>v(-4.86+n*.967,5.189-.626*Math.sin(Math.PI*n/10),-2.547);
    const p=point(i);
    if(i) a.rod(point(i-1),p,.022,dark,0);
    a.oval(p.x,p.y-.137,p.z,.085,.137,.085,i%3?paper:cream,2);
  }
  a.finish(scene,"Home");
  return entry;
}
// The reveal stays in the room after the animation, including with reduced motion.
function surprise(scene,mat,info){
  const a=kit(mat), root=group(scene);
  const {toy,color}=info;
  if(toy==="spool"){
    a.box(0,0,0,.815,.815,.06,color,0,0,.785);
    a.box(0,0,.04,.055,1.12,.03,cream);
    a.box(0,0,.04,1.12,.051,.03,cream);
    for(let i=0;i<4;i++)a.box(.106*Math.sin(i),-.7-i*.188,0,.159,.157,.084,gold,0,0,.78);
  }else if(toy==="rotor"){
    a.box(0,0,0,.38,.747,.31,cream);
    a.round(.166,-.31,0,.712,.34,.31,.108,color);
    a.box(0,.354,0,.46,.14,.34,color);
  }else if(toy==="radio"){
    for(let j=-1;j<=1;j++){
      a.oval(.6*j,j*.264,0,.123,.099,.084,gold,2);
      a.box(.6*j+.112,j*.264+.25,0,.044,.5,.045,gold,2);
      a.box(.6*j+.201,j*.264+.47,0,.218,.07,.061,gold,2);
    }
  }else if(toy==="coil"){
    for(let k=-1;k<=1;k++)a.add(new T.DodecahedronGeometry(.406),cream,0,k*.375,-Math.abs(k)*.155,0);
    for(let k=0;k<3;k++)a.box(.051*k,-.431-.186*k,.101,.127,.345,.131,gold,2,0,k===1?-1:.452);
  }else if(toy==="clock"){
    a.drum(0,.284,.362,cream,0,.39,16);
    a.drum(.19,.341,.021,wood);
    a.circle(.388,0,0,.13,.053,cream,0);
    a.star(0,.519,0,.166,gold);
  }else{
    for(let i=0;i<7;i++)a.star((i-3)*.462,.381*Math.sin(i*.974),0,i===3?.35:.134,i%2?cream:gold);
  }
  a.finish(root,"Little secret");
  return root;
}

export function makeRoom(id) {
  const info=residents[id], seed=Object.keys(residents).indexOf(id);
  const hood=id.startsWith("mill")?"fields":seed<4?"village":"harbor";
  const scene=new T.Scene(), mat=paint();
  scene.background=new T.Color(hood==="harbor"?"#101e39":hood==="fields"?"#292036":"#1b203b");
  const entry=furnishings(scene,mat,info,hood,seed);
  const robot=makeRobot(scene,mat,info.color,seed,hood);
  robot.root.position.set(-1.014,.084,1.117);
  robot.root.scale.setScalar(1.123);
  const toy=makeToy(scene,mat,info);
  const secret=surprise(scene,mat,info);
  const shadow=new T.Mesh(new T.CircleGeometry(.81,24),new T.MeshBasicMaterial({color:"#230f27",transparent:true,opacity:.46}));
  shadow.rotation.x=-Math.PI*.5;
  shadow.position.set(-1.014,.088,1.117);
  scene.add(shadow);
  let age=0,found=false,chat=false;
  robot.wave();
  // Fill gaps between thin spokes for touch and pointer picking.
  const hit=new T.Mesh(new T.BoxGeometry(1.72,1.9,1.32),new T.MeshBasicMaterial({visible:false}));
  hit.position.y=.83;
  toy.root.add(hit);
  const targets=[robot.root,toy.root,entry];
  return {
    scene,info,targets,
    interact(i) {
      robot.wave();
      if(i===1) {
        found=true;
        age=0;
        toy.play();
        chat=false;
        return info.found;
      }
      chat=!chat;
      if(found) return chat ? info.after : info.found;
      return chat ? info.hint : info.hello;
    },
    update(t,dt,hover,reduced,visitor){
      age+=dt;
      const time=reduced?0:t;
      const pos=robot.root.position;
      const look=visitor ? Math.atan2(visitor.x-pos.x,visitor.z-pos.z) : .166;
      if(visitor){
        const delta=look-robot.root.rotation.y;
        robot.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(reduced?1:1-Math.exp(-3*dt));
      }
      robot.update(time,dt,hover===1?.68:look-robot.root.rotation.y,reduced);
      toy.update(time,dt,found,reduced);
      secret.visible=found;
      if(found){
        const k=reduced?1:T.MathUtils.smoothstep(age,0,.67);
        secret.position.set(1.39-k*1.38+.157*Math.sin(time*2),1.99+1.553*k+.096*Math.sin(time*3),-.89+k);
        secret.scale.setScalar(k);
        secret.rotation.z=.11*Math.sin(time*2);
      }
    },
    dispose(){
      scene.traverse(n=>{
        if(n.isMesh)n.geometry.dispose();
        if(n.isSprite)n.material.dispose();
      });
      mat.dispose();
      hit.material.dispose();
      shadow.material.dispose();
    }
  };
}
