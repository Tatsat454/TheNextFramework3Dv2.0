import * as T from "three";
import { halo } from "../observatory/surfaces.js";
import { beamAngle, OPEN, RANGE } from "./patterns.js";
import { ROAR } from "./battle.js";
import { BODIES } from "./bodies.js";
import { carvedMaterial, sculpt, GLOW } from "./sculpt.js";

const smooth=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
const CHEST=7.35, SHOULDER=[4.8,4.46,0];

export function makeTitan(parent,definition,index) {
  const {color,size,x,y,z}=definition,body=BODIES[index];
  const mat=carvedMaterial(), root=new T.Group();
  root.position.set(x,y,z);
  root.scale.setScalar(size);
  root.rotation.y=Math.atan2(8-x,21-z);
  parent.add(root);
  mat.uniforms.element.value.set(color);
  mat.uniforms.menace.value=1;
  // Every joint is one merged mesh: one draw call each.
  function part(at,name,origin,draw,side=1) {
    const s=sculpt(at,mat,name,origin);
    draw(s,side,(...q)=>[side*q[0],q[1],q[2]]);
    return s.finish();
  }
  const base=part(root,"Legs",[0,0,0],body.legs);
  const torso=part(root,definition.name,[0,CHEST,0],s=>{
    body.trunk(s);
    for(let j=0;j<4;j++) {
      const r=1.68-j*.34;
      s.gem([0,3.71,2.98+j*.235],[r,r*1.21,.71],j%2?color:"#1d1730",j%2?GLOW:0,0,0);
    }
  });
  const core=new T.Object3D();
  core.position.set(0,3.7,3.98);
  torso.add(core);
  const head=part(torso,"Head",body.neck,body.skull);
  head.scale.setScalar(body.scale);
  const jaw=part(head,"Jaw",body.jaw,body.mandible);
  const trail=body.trail && part(torso,"Trail",body.extra,body.trail);
  const elbows=[];
  const arms=[-1,1].map(side=>{
    const [sx,sy,sz]=SHOULDER,[ex,ey,ez]=body.elbow;
    const arm=part(torso,"Arm",[side*sx,sy,sz],body.upper,side);
    elbows.push(part(arm,"Fist",[side*ex,ey,ez],body.fore,side));
    return arm;
  });
  const fist=new T.Object3D();
  fist.position.set(...body.fist);
  elbows[1].add(fist);
  // Two sliding breastplates make vulnerability readable without the prompt.
  const plates=[-1,1].map(side=>part(torso,"Core armor",[0,0,0],body.plate,side));
  const glow=halo(torso,0,3.72,4.65,9,color,.9);
  const breath=halo(head,0,-.35,2.3,4,body.mouth,0);
  const eyes=[-1,1].map(side=>halo(head,side*.78,index===2?.92:1,2.1,1.6,color,.6));

  const atlas=index===1,rime=index===2,cinder=index===0;
  // Attacks overlap, so the next wind-up can start part-way through the last
  // follow-through. Ease the joints between them instead of cutting.
  const joints=[torso,head,jaw,...arms,...elbows].map(node=>({node,from:new T.Quaternion()}));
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
    const roar=alive?smooth(actor.roar||0,0,.35)*(1-smooth(actor.roar||0,ROAR-.28,ROAR)):0;
    const shake=roar*Math.sin(t*43);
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
    base.scale.y=1-crouch/CHEST;
    torso.position.y=CHEST+.2*breathe-crouch+rupture*8;
    const pitch=path?.36*wind+.37*rush:slam?-.35*wind+.73*cast:
      .46*scoop-.32*wind+.23*cast+.11*follow;
    const lean=body.hunch*(1-dazed)-.34*roar;
    const twist=boulder?.47*wind-.42*cast:sweep?-.53*wind+.43*cast:path?-.51*wind+.44*rush:0;
    torso.rotation.set(.04*breathe-recoil+pitch+lean-.25*entrance-.2*dazed+
      .32*kneel+.78*crash-.21*rebound-.42*lock+.56*pressure-1.17*rupture,
      .054*breathe+.03*shake+twist-.35*recoil+(cinder?-.51:rime?.24:0)*entrance+.91*shatter,
      (boulder?-.22*scoop+.17*wind-.17*cast:0)+.06*crash-.27*pressure+.62*shatter);
    mat.uniforms.flare.value=Math.pow(actor.hit*4,2)*(.05+.4*(actor.force??1))+.05*wind+.36*pressure+.17*breakaway+.1*roar;
    // Persistent fissures make a wounded Titan readable without a meter.
    const wounds=alive?(1-actor.hp/actor.max)*.3+(actor.rage?.12:0):0;
    mat.uniforms.pulse.value=alive?Math.max(.5+.5*Math.sin(t*(actor.rage?5.2:2.1)),wind,roar):0;
    // The head follows Zeus while the body works, and the jaw works with it.
    const gaze=player?clamp(Math.atan2(y+size*(CHEST+body.neck[1]+1)-player.y-3,RANGE),-.5,.5):0;
    const scream=Math.max(roar,.75*wind,cast,.85*entrance,alive?0:1-smooth(f,.5,.8));
    head.rotation.set((gaze-.75*(pitch+lean))*(1-dazed)-.62*dazed-.38*roar-.22*entrance+.06*breathe-.9*recoil+.5*kneel-.6*lock+2.6*breakaway,
      -.6*twist+.09*Math.sin(t*.83+index)*(1-wind)+.05*shake+1.9*shatter,.06*Math.sin(t*1.1)+dazed*(.3+.1*Math.sin(t*2.6)));
    head.position.set(body.neck[0],body.neck[1]+9*breakaway+.5*dazed,body.neck[2]+3*breakaway-1.5*dazed);
    jaw.rotation.x=.13+.05*breathe+.62*scream+.3*dazed;
    breath.material.opacity=f<.6?.12+.7*scream+.05*shake:0;
    breath.scale.setScalar(2.2+3.4*scream);
    for(const eye of eyes) {
      eye.visible=alive && !dazed;
      eye.scale.setScalar(1.5+(actor.rage?.7:0)+1.1*Math.max(wind,roar));
      eye.material.opacity=.5+.3*Math.max(wind,roar)+(actor.rage?.15:0);
    }
    if(trail) trail.rotation.set(.07*Math.sin(t*1.25)+.22*wind-.3*cast-.25*roar+2*breakaway,
      .16*Math.sin(t*.92)-.5*twist+.05*shake,.05*Math.sin(t*1.6));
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
      const sweepUp=atlas?.35:rime?.62:.5;
      arm.rotation.set(-.15-.06*breathe-.3*roar-lift-.62*dazed-.77*lock-.85*kneel-.55*crash-
        salute*entrance-.93*pressure+side*breakaway*3.7,
        -side*(.17*wind+.32*cast)+side*(.25*dazed-.44*pressure),
        side*(.11+.95*roar+.04*shake+fan+.69*dazed+lock*.84+1.58*rupture+.25*crash+(rime?1.18:.33)*entrance));
      arm.position.set(side*(SHOULDER[0]+rupture*16+shatter*20),SHOULDER[1]+rupture*9-shatter*6,rupture*7+shatter*4);
      // Cocked on the wind-up, straight at the moment of release.
      elbows[i].rotation.set(-(sweepUp+.05*breathe+.75*wind+.9*roar)*(1-.9*cast)*(1-.9*scoop)*(1-.7*dazed)-.5*kneel,
        0,-side*(.12+.35*roar)*(1-cast));
    });
  }};
}
