import * as T from "three";
import { assembly, halo } from "../observatory/surfaces.js";
import { mulberry32 } from "../noise.js";
import { beamAngle, OPEN } from "./patterns.js";

const v=(...p)=>new T.Vector3(...p);
const ivory="#fffaf1", white="#f4f1ed", shade="#b3b3cd", gold="#f5b438", amber="#a96723";
const skin="#d5976b", sun="#f1b887", bronze="#b67250", ink="#241f38";

// Flat normals preserve the angular cut of cloth, stone and hair across merged parts.
export function carvedMaterial() {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{flare:{value:0},fracture:{value:0},element:{value:new T.Color()}},
    vertexShader:`
      attribute vec4 pigment;
      varying vec4 p;
      varying vec3 pos;
      void main(){
        p=pigment;
        vec4 world=modelMatrix*vec4(position,1.);
        pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec4 p;
      varying vec3 pos;
      uniform float flare,fracture;
      uniform vec3 element;
      void main(){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 eye=normalize(cameraPosition-pos);
        float edge=pow(1.-clamp(dot(n,eye),0.,1.),3.);
        vec3 sun=normalize(vec3(-.46,.8,.48));
        float key=max(0.,dot(n,sun));
        float fill=max(0.,dot(n,normalize(vec3(.67,.24,-.69))));
        vec3 light=vec3(.39,.38,.54)+key*vec3(.87,.77,.65)+fill*vec3(.33,.5,.96);
        vec3 rgb=p.rgb*light+vec3(.18,.23,.39)*edge*.5;
        if(p.a>.5) rgb+=.65*pow(max(0.,dot(reflect(-eye,n),sun)),9.)*vec3(1.,.8,.47);
        if(p.a>1.5) rgb=p.rgb*1.65;
        if(fracture>0.){
          float seam=abs(sin(pos.y*1.43+pos.x*.76+sin(pos.z*1.9)+.67*sin(pos.x*3.)));
          rgb=mix(rgb,element,fracture*.68)+element*fracture*3.*(1.-smoothstep(.01,.13,seam));
        }
        gl_FragColor=vec4(rgb+flare*vec3(.8,.56,.26),1.);
        #include <colorspace_fragment>
      }`,
  });
}

// A local batch for each rigid joint. Shapes are faceted in model space, then merged.
function sculpt(parent,mat,name,origin=[0,0,0]) {
  const batch=assembly(mat);
  const root=new T.Group();
  root.position.set(...origin);
  parent.add(root);
  const gem=(pos,radii,c,k=0,roll=0,detail=1)=>{
    const g=new T.IcosahedronGeometry(1,detail).scale(...radii);
    batch.add(g,c,k,...pos,0,0,roll);
  };
  const limb=(a,b,r,top,c,k=0,sides=8)=>{
    const start=v(...a), end=v(...b), axis=end.clone().sub(start);
    const g=new T.CylinderGeometry(top,r,axis.length(),sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
    batch.add(g,c,k,...start.lerp(end,.5).toArray());
  };
  function sheet(rows,c,k=0) {
    const coords=[];
    for(let i=1;i<rows.length;i++) {
      const [a,b]=rows[i-1], [d,e]=rows[i];
      coords.push(...a,...b,...d,...b,...e,...d);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(coords,3));
    g.computeVertexNormals();
    batch.add(g,c,k,0,0,0);
  }
  function finish(){
    const mesh=batch.finish(root,name);
    mesh.frustumCulled=true;
    return root;
  }
  return {gem,limb,sheet,box:batch.box,finish,root};
}

function thunderbolt(s,center,scale) {
  const profile=[[-1.64,-1.72],[-.34,-.09],[-.83,-.05],[.49,1.19],[.26,.61],[1.55,1.89],[.54,.29],[.9,.34],[-.16,-.57],[-.05,-.23]];
  const shape=new T.Shape(profile.map(([x,y])=>new T.Vector2(x*scale,y*scale)));
  const g=new T.ExtrudeGeometry(shape,{depth:.085,bevelThickness:.05,bevelSize:.033,bevelSegments:1});
  // Extrusions enter the batch as triangles, preserving the sharp tips.
  const geo=assembly(s.material);
  geo.add(g,"#ffe163",2,...center);
  geo.finish(s.root,"Thunderbolt");
}

export function makeZeus(parent,mat) {
  const hero=new T.Group();
  hero.name="Zeus";
  parent.add(hero);
  // The body pivots at the belt independently of the rolling cloud underneath.
  const waist=new T.Group(), body=new T.Group(), neck=new T.Group();
  hero.add(waist);
  waist.add(body);
  body.position.y=-2.28;
  body.add(neck);
  neck.position.y=4.9;
  const s=sculpt(body,mat,"Chest and drapery");
  const {gem,limb,sheet}=s;
  // Torso tapers into the belt. The chest, deltoids and flank overlap at the arm pivots.
  gem([0,3.12,0],[1.06,1.47,.713],skin);
  for(const side of [-1,1]) {
    gem([side*.82,3.18,-.12],[.41,.97,.633],skin,0,-side*.28);
  }
  gem([0,3.86,0],[1.67,.84,.83],skin);
  for(const side of [-1,1]) {
    gem([side*.66,3.95,.54],[.86,.46,.47],sun,0,side*.12);
    for(let i=0;i<3;i++) gem([side*.325,3.41-i*.37,.68-i*.05],[.39,.28,.205],i%2?skin:"#e2a376");
  }
  limb([0,4.08,0],[0,5.27,0],.72,.49,skin);
  // Skirt folds and slanting sash, with gold woven along one edge.
  limb([0,.05,0],[0,2.31,0],1.65,.94,white,0,13);
  for(let i=0;i<11;i++) {
    const a=2*Math.PI*i/11;
    limb([1.5*Math.sin(a),.27+.2*Math.cos(a*3),1.46*Math.cos(a)],
      [.68*Math.sin(a+.38),2.31,.68*Math.cos(a+.38)],.53,.19,i%3===0?"#d6d5e1":ivory);
  }
  const folds=[
    [[.91,4.78,-.11],[1.58,4.57,-.09]],
    [[.78,4.25,1.12],[1.34,4.19,1.02]],
    [[.42,3.51,1.11],[1,3.53,1.09]],
    [[-.16,2.95,.946],[.63,2.94,.93]],
    [[-.92,2.42,.71],[-.18,2.28,1.04]],
    [[-1.52,1.52,.87],[-.45,1.38,1.72]],
    [[-1.97,.91,.62],[-.99,.68,1.68]],
  ];
  sheet(folds,ivory);
  sheet(folds.map(([a,b])=>[.2,.32].map((t,i)=>v(...a).lerp(v(...b),t).add(v(0,.012,.043-.017*i)).toArray())),"#ddd7db");
  sheet(folds.map(([a,b])=>[v(...a).lerp(v(...b),.84).add(v(0,0,.016)).toArray(),[b[0],b[1],b[2]+.02]]),gold,1);
  sheet(folds.slice(0,5).map(([a,b])=>[a,b].map(q=>[q[0],q[1],-Math.abs(q[2])-.07])),"#eae7ea");
  limb([0,2.13,0],[0,2.48,0],1.13,1.12,gold,1,16);
  limb([0,2.14,-1],[0,2.48,-1],.15,.15,amber,1);
  limb([0,2.32,1],[0,2.32,1.22],.43,.37,amber,1,12);
  limb([0,2.32,1.23],[0,2.32,1.27],.32,.32,gold,1,12);
  limb([-.13,2.12,1.32],[.10,2.51,1.32],.064,.064,ivory,2);
  s.finish();
  const head=sculpt(neck,mat,"Laurel and beard",[0,-4.9,0]);
  // Face, swept hair, cheeks, brows, beard and a two-sided laurel.
  head.gem([0,5.44,-.16],[1.04,1.19,1.05],shade);
  head.gem([0,5.48,.23],[.82,.97,.76],sun);
  for(const side of [-1,1]) {
    head.gem([side*.73,5.25,.24],[.19,.29,.19],skin);
    for(let i=0;i<5;i++) {
      const x=side*(.66+i*.13),y=5.92-i*.38;
      head.gem([x,y,-.33-i*.15],[.48,.61,.76],i%2?"#c1c4d3":white,0,side*.36);
      head.limb([x,y,-.38-i*.15],[x+side*(.5+i*.1),y-.49,-1.39-i*.11],.42,.03,i%2?white:shade);
    }
    head.gem([side*.53,6.16,.48],[.28,.64,.38],white,0,side*.96);
    head.gem([side*.30,5.54,.91],[.206,.079,.077],ink,0,side*.13);
    head.gem([side*.285,5.55,.974],[.098,.045,.038],"#abf6ff",2);
    head.gem([side*.32,5.726,.95],[.345,.092,.107],ivory,0,side*.23);
    head.gem([side*.45,4.94,.69],[.35,.46,.28],white,0,-side*.24);
    head.limb([side*.09,5.11,1.058],[side*.645,4.82,.91],.16,.049,ivory);
    for(let j=0;j<4;j++) {
      const x=side*(.86-.175*j), y=5.76+j*.185;
      head.limb([x,y,.31+j*.124],[x+side*(.275-j*.024),y+.54,.38+j*.14],.167,.012,gold,1,5);
    }
  }
  head.gem([0,5.329,.955],[.144,.231,.212],skin,0,0,0);
  head.gem([0,4.724,.84],[.665,.485,.41],white);
  for(let i=-2;i<=2;i++) head.limb([.23*i,4.817,.96],[.19*i,4.021+Math.abs(i)*.172,1.12],.253,.024,i%2?"#e7e6ef":ivory);
  head.finish();
  // Raised throwing arm. Local +Z is the front of the character.
  const arm=sculpt(body,mat,"Throwing arm",[-1.35,4.04,0]);
  arm.gem([-.23,0,0],[.61,.6,.6],sun);
  arm.limb([-.17,0,0],[-1.34,.27,.19],.54,.35,skin);
  arm.gem([-.89,.22,.12],[.756,.425,.45],sun,0,-.21);
  arm.finish();
  const elbow=new T.Group();
  arm.root.add(elbow);
  elbow.position.set(-1.34,.22,.19);
  const fore=sculpt(elbow,mat,"Golden bracer",[1.34,-.22,-.19]);
  fore.limb([-1.34,.22,.19],[-1.84,1.55,.54],.38,.245,sun);
  fore.limb([-1.5,.705,.32],[-1.76,1.37,.47],.451,.344,gold,1);
  fore.gem([-1.86,1.62,.52],[.352,.38,.354],skin);
  for(let j=0;j<4;j++) fore.gem([-2.08+j*.141,1.67,.805],[.109,.212,.111],sun,0,-.22,0);
  fore.finish();
  const hand=new T.Object3D(), weapon=new T.Group();
  hand.position.set(-1.81,1.77,.46);
  fore.root.add(hand);
  hand.add(weapon);
  thunderbolt({root:weapon,material:mat},[0,0,0],1.04);
  const aura=halo(weapon,.06,.17,.07,4.5,"#ffb422",.76);
  const off=sculpt(body,mat,"Balancing arm",[1.4,4.04,0]);
  off.gem([.18,0,0],[.57,.61,.59],sun);
  off.limb([.22,0,0],[1.05,-.96,.14],.55,.36,skin);
  off.limb([1.05,-.96,.14],[2.24,-1.32,.6],.368,.226,sun);
  off.limb([1.31,-1.03,.22],[2.02,-1.27,.52],.43,.317,gold,1);
  off.gem([2.38,-1.34,.67],[.394,.21,.323],skin);
  for(let j=0;j<4;j++) off.limb([2.35,-1.32,.45+j*.136],[2.86-j*.045,-1.2,.54+j*.162],.112,.075,sun);
  off.finish();
  const cloud=sculpt(hero,mat,"Nimbus");
  const rng=mulberry32(91);
  for(let i=0;i<24;i++) {
    const a=i*2.4, r=1.2+rng()*1.58, size=.51+rng()*.86;
    cloud.gem([Math.sin(a)*r,.84-r*.38+rng()*.65,Math.cos(a)*r*.71],
      [size*1.27,size*.93,size],i%3?"#dcdfef":"#fdf9f1");
  }
  cloud.gem([0,-.56,0],[2.47,1.04,1.7],"#a4accf");
  for(const side of [-1,1]) cloud.gem([3.93*side,.18,0],[.51,.34,.48],"#eeeefa");
  cloud.finish();
  return {root:hero,hand,weapon,pose(time,motion={}) {
    const {wind=0,throwing=0,fly=0,bank=0,dive=0,lift=0,hurt=0,grip=1,charge=0,pitch=0}=motion;
    const breath=Math.sin(time*2.32), sway=Math.sin(time*1.65);
    // Lead upward with the chest and fist, tuck on descent. Ease out
    // the flight pose during a cast to preserve the hand release point.
    const rise=(motion.climb||0)*(1-Math.min(1,wind+throwing+dive));
    const thrust=throwing+.77*dive;
    waist.position.set(.14*sway-.38*wind+.32*thrust,2.28+.14*breath-.43*wind+.42*lift-.34*thrust+.38*rise,
      -.42*wind+.67*thrust+.24*fly);
    waist.rotation.set(.07*breath-.21*wind+.33*throwing+.24*fly+.61*dive-.29*hurt-.16*lift-.31*rise,
      -.48*wind+.59*throwing+.1*sway,.11*sway+.19*wind-.22*thrust+.29*bank);
    neck.rotation.set(-.04*breath+.19*wind-.3*throwing-.29*dive-.22*fly-pitch+.19*rise,
      .32*wind-.44*throwing-.08*sway,-.1*sway-.14*bank);
    arm.root.rotation.set(-.22+.13*breath-.28*wind+.89*throwing-.64*dive-.22*lift+.24*rise,
      -.42*wind+.77*throwing+.12*sway,-.09+.12*sway-.41*wind+.4*throwing-.52*lift-.46*rise);
    elbow.rotation.set(-.19*wind+.24*throwing+.12*sway,.09*breath,-.2*wind+.28*throwing);
    off.root.rotation.set(-.86*wind+.68*thrust+.18*breath+.38*fly+.25*rise,-.38*wind+.35*thrust,
      .14*breath+.44*wind+.28*dive+.65*lift-.2*throwing-.47*rise);
    cloud.root.rotation.set(.08*breath+.11*fly-.14*rise,time*.115,-.12*bank+.06*sway);
    cloud.root.scale.set(1+.13*wind+.11*bank*bank,1-.16*wind+.12*thrust+.12*rise,1+.24*dive);
    hero.rotation.z=bank*.15;
    weapon.visible=grip>0;
    weapon.scale.setScalar(grip*(1+.46*charge));
    weapon.rotation.y=.17*sway+.41*wind;
    aura.material.opacity=.67+.21*charge+.09*breath;
  }};
}

export function makeTitan(parent,definition,index) {
  const {color,size,x,y,z}=definition;
  const mat=carvedMaterial(), root=new T.Group();
  root.position.set(x,y,z);
  root.scale.setScalar(size);
  root.rotation.y=Math.atan2(8-x,21-z);
  parent.add(root);
  const stone=["#503b4e","#403f67","#274667"][index];
  const rock=["#925349","#737594","#567e99"][index];
  const dark=["#2d2339","#292442","#162d4a"][index];
  const base=sculpt(root,mat,"Anchored stone legs");
  const torso=sculpt(root,mat,definition.name,[0,7.35,0]);
  const {gem,limb}=torso;
  gem([0,.5,0],[3.59,3.81,2.64],stone);
  gem([0,3.89,0],[5.31,3.41,3.23],dark);
  gem([0,7.72,.22],[2.43,2.55,2.08],rock);
  gem([0,7.16,1.17],[2.04,1.83,1.55],dark);
  gem([0,6.18,1.91],[1.52,.74,.96],stone,0,0,0);
  const arms=[];
  for (const side of [-1,1]) {
    const sx=side*2.4;
    base.limb([sx,-1,0],[sx*.81,7.15,0],1.73,2.02,dark);
    base.gem([sx,.72,1.08],[2.28,1.71,3.36],stone);
    base.gem([sx,3.95,1.08],[1.74,1.95,1.34],rock,0,0,0);
    base.gem([sx,5.93,.05],[2.12,2.45,2.18],stone);
    for (let j=0;j<3;j++) {
      gem([side*(2.36-j*.36),4.23-j*1.67,1.87],[2.37-j*.32,1.15,1.48-j*.22],j%2?stone:rock,0,side*.42,0);
      limb([side*1.26,3.69-j*1.43,2.67],[side*(3.77-j*.51),4.91-j*1.51,2.29],.15,.06,color,2,5);
    }
    gem([side*.86,7.65,2.59],[.67,.19,.24],color,2,side*.21);
    gem([side*1.01,8.17,2.4],[1.23,.47,.52],stone,0,side*.25,0);
    const horns = [
      [[1.42,8.25,.31],[3.17,9.17,.19],[4.03,11.69,-.44]],
      [[1.37,8.54,.42],[2.05,10.16,.62],[2.41,12.72,.2]],
      [[1.62,8.42,.02],[3.33,8.85,.15],[5.36,9.15,-1.2]],
    ][index].map(([x,y,z])=>[x*side,y,z]);
    limb(horns[0],horns[1],1.19,.78,index===1?amber:stone);
    limb(horns[1],horns[2],.84,.031,index===1?gold:rock);
    const arm=sculpt(torso.root,mat,"Basalt fist",[side*4.8,4.46,0]);
    arm.gem([side*.2,.16,0],[2.79,2.51,2.68],rock,0,0,0);
    arm.limb([side*.6,.2,0],[side*1.84,-4.6,1.37],1.69,1.26,dark);
    arm.gem([side*1.98,-4.22,1.7],[1.9,2.72,2.01],stone,0,side*.24);
    arm.limb([side*1.94,-4.9,1.97],[side*1.82,-5.37,2.12],1.96,1.99,color,2);
    arm.gem([side*1.84,-6.38,2.53],[2.19,2.25,2.19],rock,0,0,0);
    for(let j=0;j<3;j++) {
      arm.gem([side*(1.24+j*.67),-6.8,4.01],[.57,.85,.71],stone,0,0,0);
      arm.limb([side*(j*.87-.24),1.05,0],[side*(1.08+j*1.03),3.17+j*.47,-.85],.86,.035,index===2?"#8eb3cc":dark);
    }
    arms.push(arm.finish());
  }
  if(index===1) limb([0,9,.21],[0,12.13,.75],.83,.03,gold,1);
  for(let j=0;j<4;j++) {
    const r=1.68-j*.34;
    gem([0,3.71,2.98+j*.235],[r,r*1.21,.71],j%2?color:dark,j%2?2:0,0,0);
  }
  const core=new T.Object3D();
  core.position.set(0,3.7,3.98);
  torso.root.add(core);
  // Two sliding breastplates make vulnerability readable without the prompt.
  const plates=[-1,1].map(side=>{
    const plate=sculpt(torso.root,mat,"Core armor");
    plate.gem([0,0,0],[1.38,2.42,.64],rock,0,side*.09,0);
    plate.gem([0,0,.24],[1.09,1.92,.57],stone,1,side*.09,0);
    plate.limb([side*.11,-1.21,.74],[side*.3,.1,.76],.09,.13,color,2,5);
    plate.limb([side*.3,.1,.76],[side*.04,1.17,.7],.13,.055,color,2,5);
    return plate.finish();
  });
  const glow=halo(torso.root,0,3.72,4.65,9,color,.9);
  torso.finish();
  base.finish();
  const fist=new T.Object3D();
  fist.position.set(1.84,-7.55,3.63);
  arms[1].add(fist);
  mat.uniforms.element.value.set(color);
  const smooth=T.MathUtils.smoothstep;
  const atlas=index===1,rime=index===2,cinder=index===0;
  // Attacks overlap, so the next wind-up can start part-way through the last
  // follow-through. Ease the joints between them instead of cutting.
  const joints=[torso.root,...arms].map(node=>({node,from:new T.Quaternion()}));
  let posed=false,yaw=0;
  function settle(dt) {
    const k=posed && dt>0?1-Math.exp(-17*dt):1,gap=root.rotation.y-yaw;
    yaw+=Math.atan2(Math.sin(gap),Math.cos(gap))*k;
    root.rotation.y=yaw;
    for(const {node,from} of joints) from.copy(node.quaternion.copy(from.slerp(node.quaternion,k)));
    posed=true;
  }
  return {root,core,fist,settle,pose(t,actor,shot,player,entrance=0) {
    const f=actor.fall,alive=actor.hp>0;
    root.visible=f<1;
    const attack=shot?.from===actor?shot:null;
    const beam=attack?.shape==="beam";
    const retreat=actor.rebound;
    const path=attack?.kind==="rush"?attack:retreat?.shot;
    const u=attack?attack.age/attack.tell:0;
    const flight=attack?(attack.age-attack.tell)/(attack.duration-attack.tell):0;
    const rush=retreat?1-smooth(retreat.age,0,.47):path?smooth(flight,0,1):0;
    // Keep Cinder's leading shoulder at the end of the marked lane. The
    // pivot stays behind the strike even at point-blank range.
    const reach=path?Math.max(0,path.range-size*5.2)*rush:0;
    root.position.x=x+(path?.dx||0)*reach;
    root.position.z=z+(path?.dz||0)*reach;
    if(player && alive) {
      const mark=attack||retreat?.shot||player;
      const locked=beam?beamAngle(attack):Math.atan2(mark.x-x,mark.z-z);
      const delta=Math.atan2(player.x-x,player.z-z)-locked;
      const turn=beam?0:path?retreat?1-rush:0:smooth(flight,.42,1);
      root.rotation.y=locked+turn*Math.atan2(Math.sin(delta),Math.cos(delta));
    }

    // The hand reaches the release pose at the tell, independent of tempo.
    // Use projectile travel for recovery so a fast second attack still
    // begins with the feet planted and the last follow-through finished.
    const kind=attack?.kind;
    const boulder=kind==="boulder",slam=kind==="quake"||kind==="fist"||kind==="eruption";
    const sweep=kind==="ice"||attack?.shape==="swarm",trap=kind==="blizzard"||beam||attack?.shape==="refuge";
    const scoop=boulder?smooth(u,0,.3)*(1-smooth(u,.32,.68)):0;
    const drive=smooth(u,slam?.73:.78,1);
    const wind=smooth(u,boulder?.28:0,.7)*(1-drive);
    const cast=drive*(1-smooth(flight,beam?.86:slam?.19:.09,beam?1:.79));
    const follow=Math.sin(Math.PI*smooth(flight,0,.48));
    const dazed=smooth(actor.open,0,.32)*(1-smooth(actor.open,OPEN-.28,OPEN));
    const recoil=.34*(actor.force??1)*smooth(actor.hit,0,.19)*(1-smooth(actor.hit,.19,.25));
    const breathe=alive?Math.sin(t*1.9+index):0;
    // Match the three rupture cues. Atlas buckles and strikes the floor,
    // Rime locks up and shears apart, Cinder implodes before venting.
    const kneel=atlas?smooth(f,.06,.35):0;
    const crash=atlas?smooth(f,.37,.59):0;
    const rebound=atlas?Math.sin(Math.PI*smooth(f,.59,.78)):0;
    const lock=rime?smooth(f,0,.26):0;
    const pressure=cinder?smooth(f,0,.35)*(1-smooth(f,.37,.52)):0;
    const rupture=cinder?smooth(f,.39,.74):0;
    const shatter=rime?smooth(f,.45,.74):0;
    const breakaway=rupture+shatter;
    const collapse=smooth(f,atlas?.77:rime?.53:.47,atlas?1:.9);
    root.scale.setScalar(size*(1-.99*collapse));
    root.position.y=y-size*collapse*2;
    if(path) root.position.y+=rush*(path.y-y-size*11)+Math.sin(rush*Math.PI)*6;
    const crouch=2.48*scoop+(slam?2.65*cast:0)+(path?1.42*wind:0)+1.18*dazed+
      (atlas?1.2:.35)*entrance+3.55*kneel+.26*crash-.46*rebound+1.46*pressure;
    base.root.scale.y=1-crouch/7.35;
    torso.root.position.y=7.35+.2*breathe-crouch+rupture*8;
    const pitch=path?.36*wind+.37*rush:slam?-.35*wind+.73*cast:
      .46*scoop-.32*wind+.23*cast+.11*follow;
    const twist=boulder?.47*wind-.42*cast:sweep?-.53*wind+.43*cast:path?-.51*wind+.44*rush:0;
    torso.root.rotation.set(.04*breathe-recoil+pitch-.25*entrance+.13*dazed+
      .32*kneel+.78*crash-.21*rebound-.42*lock+.56*pressure-1.17*rupture,
      .054*breathe+twist-.35*recoil+(cinder?-.51:rime?.24:0)*entrance+.91*shatter,
      (boulder?-.22*scoop+.17*wind-.17*cast:0)+.06*crash-.27*pressure+.62*shatter);
    mat.uniforms.flare.value=Math.pow(actor.hit*4,2)*(.05+.4*(actor.force??1))+.08*wind+.36*pressure+.17*breakaway;
    // Persistent fissures make a wounded Titan readable without a meter.
    const wounds=alive?(1-actor.hp/actor.max)*.2+(actor.rage?.1+.05*Math.sin(t*5):0):0;
    mat.uniforms.fracture.value=Math.min(1,wounds+(atlas?.55:1)*smooth(f,0,atlas?.59:.36)+wind*.14+cast*.1);
    const spread=alive?smooth(actor.open,0,.2)*(1-smooth(actor.open,OPEN-.24,OPEN)):1;
    plates.forEach((plate,i)=>{
      const side=i?1:-1,split=spread;
      plate.position.set(side*(.88+split*2.36+breakaway*12),3.72-.53*split+side*breakaway*6,4.08-.9*split+breakaway*8);
      plate.rotation.set(breakaway*4,side*split*.72,side*(-split*.57+breakaway*3));
    });
    glow.material.opacity=actor.open?.95:.09+.8*pressure+.39*lock;
    glow.scale.setScalar(actor.open?13+Math.sin(t*8):6+16*pressure+6*lock);
    glow.visible=f<(atlas?.59:rime?.45:.39);
    arms.forEach((arm,i)=>{
      const side=i?1:-1;
      // Boulders come out of the right hand. The other arm counters its
      // weight. The ice sweep and flame rush lead with opposite shoulders.
      let lift=1.28*wind+.93*cast,fan=1.05*wind+.26*cast;
      if(boulder) {
        lift=i?2.03*wind+1.45*cast-.15*scoop-.47*follow:.93*wind-.56*cast;
        fan=i?.18*wind:.59*cast;
      } else if(slam) {
        const raised=kind!=="fist" || !i;
        lift=raised?2.28*wind+.64*cast:.61*wind+.89*cast;
        fan=(cinder?.86:.27)*wind;
      } else if(trap) {
        lift=1.81*wind+1.05*cast;
        fan=1.09*wind-.24*cast;
      } else if(sweep) {
        lift=i?.45*wind+1.25*cast:1.39*wind+.49*cast;
        fan=i?1.14*wind-.35*cast:.82*cast;
      } else if(path) {
        lift=i?-.71*wind+1.29*rush:.75*wind-.54*rush;
        fan=.22*wind;
      }
      const salute=atlas?1.89:rime?.77:i?2.27:.43;
      arm.rotation.set(-.15-.06*breathe-lift-.62*dazed-.77*lock-.85*kneel-.55*crash-
        salute*entrance-.93*pressure+side*breakaway*3.7,
        -side*(.17*wind+.32*cast)+side*(.25*dazed-.44*pressure),
        side*(.11+fan+.69*dazed+lock*.84+1.58*rupture+.25*crash+(rime?1.18:.33)*entrance));
      arm.position.set(side*(4.8+rupture*16+shatter*20),4.46+rupture*9-shatter*6,rupture*7+shatter*4);
    });
  }};
}

export function cloudGate(parent,mat) {
  const cloud=sculpt(parent,mat,"Thunderhead");
  const rng=mulberry32(1118);
  for(let i=0;i<38;i++){
    const t=i*2.4,r=Math.sqrt(rng()),sz=2.73+rng()*2.8;
    cloud.gem([Math.cos(t)*r*11,(1-r)*6-2+rng()*2.7,Math.sin(t)*r*7.3],
      [sz*1.24,sz,sz],i%3===0?"#302d51":i%3===1?"#514975":"#23233c");
  }
  cloud.finish();
  for(let i=0;i<3;i++) {
    const glow=halo(cloud.root,0,0,0,14,"#9465ff",.7);
    const a=i*2.094;
    glow.position.set(Math.sin(a)*10,-2,Math.cos(a)*9.8);
  }
  const symbol=new T.Group();
  parent.add(symbol);
  thunderbolt({root:symbol,material:mat},[0,0,0],1.57);
  const ring=new T.Mesh(new T.TorusGeometry(3.69,.087,6,48),new T.MeshBasicMaterial({color:"#ffe188"}));
  symbol.add(ring);
  halo(symbol,0,0,.1,13,"#ffb038",.9);
  return {body:cloud.root,symbol};
}
