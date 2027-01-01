import * as T from "three";
import { CROSSING, DASH, CONTACT, DIVE, REVEAL, SMITE, WIND } from "./battle.js";
import { canReturn, path } from "./patterns.js";

const {smoothstep:smooth,clamp,lerp}=T.MathUtils;
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);

// What a bolt thrown at the reticle would meet. Small, fast things come first
// and have a forgiving margin, wider on touch where a finger covers the target.
export function pickThrow(camera,actors,titans,x,y,shots=[],margin=.1) {
  const spot=v();
  let near=null,gap=margin;
  for(const s of shots) {
    if(s.shape!=="orb" && !canReturn(s)) continue;
    spot.copy(s.shape==="orb"?s:path(s));
    const place=spot.clone();
    spot.project(camera);
    if(spot.z>1) continue;
    const d=Math.hypot((spot.x-x)*camera.aspect,spot.y-y)*(s.shape==="orb"?1:.75);
    if(d<gap) { gap=d;near={target:null,shot:s,point:place,core:false}; }
  }
  if(near) return near;
  const ray=new T.Raycaster();
  ray.setFromCamera({x,y},camera);
  let target=null,point=ray.ray.at(145,v()),core=false,best=Infinity;
  actors.forEach((actor,i)=>{
    if(!titans[i].hp || !actor.root.visible) return;
    actor.root.updateWorldMatrix(true,true);
    const hit=ray.intersectObject(actor.root,true).find(h=>h.object.isMesh);
    if(!hit || hit.distance>=best) return;
    best=hit.distance;
    target=titans[i];
    point=hit.point;
    core=point.distanceTo(actor.core.getWorldPosition(v()))<2.3*target.size;
  });
  // A near miss still counts when the reticle is right beside the chest.
  actors.forEach((actor,i)=>{
    if(core || !titans[i].hp || !actor.root.visible) return;
    const heart=actor.core.getWorldPosition(v());
    spot.copy(heart).project(camera);
    if(spot.z<1 && Math.hypot((spot.x-x)*camera.aspect,spot.y-y)<margin*1.3) { target=titans[i];point=heart;core=true; }
  });
  return {target,point,core};
}

export function performancePose(b,m) {
  const a=b.attack;
  const t=b.finish,final=b.phase==="finale"||b.phase==="victory";
  const p=b.player,enemy=b.titans[b.selected];
  m.fly=0;
  m.bank=clamp(p.side/29,-1,1);
  m.pitch=clamp(Math.atan2(enemy.y+enemy.size*11-p.y-5,Math.hypot(enemy.x-p.x,enemy.z-p.z)),-.51,.51);
  m.dive=m.throwing=0;
  m.climb=clamp(p.vy/22,-1,1);
  if(b.dash) {
    // A vertical evade lifts the shoulders without rolling to either side.
    const lean=Math.sin(Math.PI*Math.min(1,b.dash.age/DASH));
    const {side,rise}=b.dash,span=Math.hypot(side,rise)||1;
    m.bank=side/span*lean*1.6;
    m.climb=rise/span*lean*1.35;
  }
  m.hurt=b.flash*3;
  m.grip=1;
  m.wind=0;
  m.charge=b.overcharge>0?1.1:.2;
  m.lift=b.phase==="reveal"?smooth(b.reveal,0,1.48)*(1-smooth(b.reveal,2.1,3.4)):0;
  if(final) {
    m.wind=smooth(t,0,1)*(1-smooth(t,1.27,1.6));
    m.charge=smooth(t,.12,1.22);
    m.throwing=smooth(t,1.27,1.75)*(1-smooth(t,1.99,2.83));
    m.grip=t<1.57?1:smooth(t,3.32,3.98);
    m.lift=smooth(t,2.87,4.2);
    m.fly=m.bank=m.pitch=m.climb=0;
  } else if(a?.kind==="ultimate") {
    m.wind=m.lift=smooth(a.age,0,.45)*(1-smooth(a.age,.65,1.12));
    m.charge=m.wind*1.5;
    m.throwing=smooth(a.age,.55,.84)*(1-smooth(a.age,.88,1.2));
  } else if(b.throwing) {
    // A quick flick. The next bolt forms in the hand as the arm comes back.
    const t=b.throwing.age;
    m.wind=.8*smooth(t,0,WIND*.8)*(1-smooth(t,WIND*.8,WIND+.03));
    m.throwing=smooth(t,WIND*.6,WIND+.05)*(1-smooth(t,WIND+.08,.3));
    m.grip=t<WIND?1:smooth(t,WIND+.05,WIND+.16);
  } else if(a) {
    m.dive=smooth(a.age,.06,.46)*(1-smooth(a.age,CONTACT,CONTACT+.32));
    m.throwing=smooth(a.age,.54,CONTACT)*(1-smooth(a.age,CONTACT,1));
    m.lift=Math.sin(Math.PI*a.age/DIVE);
    m.grip=1-smooth(a.age,.52,CONTACT)+smooth(a.age,.98,DIVE);
  }
  return m;
}

// Orbit in the horizontal plane only. Altitude never changes the yaw axis.
export function createDirector(camera,heightAt) {
  const forward=v(),side=v(),eye=v(),focus=v(),subject=v(),boss=v(),shot=v(),look=v();
  let yaw=0,kick=0,punch=0,lag=0,height=null;
  function impact(force,heavy=false) {
    kick=Math.max(kick,force);
    if(heavy) punch=.19;
  }
  function frame(b,dt,time,reduced) {
    const p=b.player,enemy=b.last||b.titans[b.selected];
    const final=!!b.last;
    // Trail a little behind, so Zeus visibly moves within the frame.
    const goal=Math.atan2(enemy.x-p.x,enemy.z-p.z);
    const settled=!dt || reduced || final || b.crossing || b.attack?.kind==="dive";
    lag+=((settled?0:clamp(p.side/29+(b.dash?b.dash.side/13:0),-1.3,1.3)*3.4)-lag)*(settled&&!dt?1:1-Math.exp(-7*dt));
    height=settled || height===null?p.y:height+(p.y-height)*(1-Math.exp(-9*dt));
    const difference=goal-yaw;
    if(!dt || reduced || final || b.crossing) yaw=goal;
    else yaw+=Math.atan2(Math.sin(difference),Math.cos(difference))*(1-Math.exp(-16*dt));
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    side.crossVectors(forward,up);
    subject.set(p.x,height+3.5,p.z).addScaledVector(side,-lag);
    boss.set(enemy.x,enemy.y+enemy.size*11.1,enemy.z);
    const distance=Math.hypot(enemy.x-p.x,enemy.z-p.z);
    const dive=b.attack?.kind==="dive"?Math.sin(Math.PI*b.attack.age/DIVE):0;
    const narrow=clamp(1/camera.aspect-1,0,1.5);
    const close=1-smooth(distance,18,50);
    // Far enough back to see a whole danger zone around Zeus, and still keep
    // the chest in frame during a dash or a close-range dive.
    const back=31+9*narrow+4*dive;
    const lateral=lerp(Math.min(11,13*camera.aspect+1.5),17.5,close);
    const pitch=clamp(Math.atan2(boss.y-subject.y,distance),-.8,.52);
    eye.copy(subject).addScaledVector(forward,-back).addScaledVector(side,lateral);
    eye.y+=6.6+6.5*narrow+3*close-back*Math.tan(pitch);
    eye.y=Math.max(eye.y,heightAt(eye.x,eye.z)+4);
    focus.copy(boss).addScaledVector(side,-distance*.055*Math.min(camera.aspect,1)-close*2);
    focus.y+=1.1-2.9*narrow;
    eye.y=Math.min(eye.y,focus.y+(distance+back)*1.31);
    let fov=52+9*narrow+dive*10+close*5;
    if(b.falling) {
      const f=b.falling.fall;
      // Cut off the player's shoulder to the falling silhouette. Keep a
      // clear sightline along one flank as the altar starts to sink.
      const arc=lerp(.53,.19,smooth(f,0,1)),range=48+21*narrow+17*smooth(f,.24,1);
      shot.copy(boss).addScaledVector(forward,-Math.cos(arc)*range).addScaledVector(side,Math.sin(arc)*range);
      shot.y=lerp(16,35,smooth(f,.1,.93));
      look.copy(boss);look.y-=enemy.size*6*smooth(f,.14,.78);
      const mix=reduced?0:smooth(f,0,.22);
      eye.lerp(shot,mix);focus.lerp(look,mix);
      fov=lerp(fov,52+narrow*10,mix);
    }
    if(b.phase==="reveal") {
      const t=b.reveal;
      if(t<2.72) {
        // Low push through the cloud bank, then arc around Zeus's raised hand.
        const arc=lerp(-.66,.53,smooth(t,0,2.72));
        const range=lerp(21,14,smooth(t,0,2.72))+narrow*6;
        eye.set(p.x+Math.sin(arc)*range,p.y+1.4+t*1.33,p.z+Math.cos(arc)*range);
        focus.set(p.x-.6,p.y+2.9,p.z);
        fov=46+narrow*13;
      } else {
        // Reverse to the sentinel, then descend to the playable composition.
        const wide=1-smooth(t,3.21,REVEAL);
        shot.set(-18,9,17+narrow*30);
        look.copy(boss);
        eye.lerp(shot,wide);
        focus.lerp(look,wide);
      }
    }
    if(b.crossing && !reduced) {
      const u=1-smooth(CROSSING-b.crossing,.54,CROSSING);
      eye.lerp(shot.set(b.round===1?20:-20,10,18+24*narrow),u);
      focus.lerp(boss,u);
    }
    if(!reduced && b.dash) fov+=5*Math.sin(Math.PI*Math.min(1,b.dash.age/DASH));
    if(final) {
      const t=b.finish;
      if(t<1.57 || t>=3.67) {
        const triumph=t>=3.67;
        const arc=triumph?lerp(.69,-.18,smooth(t,3.67,5.01)):lerp(-.91,.19,smooth(t,0,1.57));
        const back=(triumph?17:14)+narrow*7;
        eye.copy(subject).addScaledVector(forward,Math.cos(arc)*back).addScaledVector(side,Math.sin(arc)*back);
        eye.y+=triumph?-3.4:-1.6;
        focus.copy(subject);
        focus.y+=triumph?0:1.9;
        // Keep the camera on Zeus's side of the Titan when finishing at point-blank range.
        if(!triumph && distance<back+10) {
          eye.addScaledVector(side,-(back+9-distance));
          eye.addScaledVector(forward,-(back+9-distance)*.84);
        }
        fov=48+narrow*11;
      } else {
        // Follow the straight throw into a low-angle impact. Pull away
        // through the expanding lightning and hold the silhouette at dawn.
        const pull=smooth(t,SMITE,3.62);
        const radius=36+34*pull+18*narrow;
        const arc=lerp(.51,.17,pull);
        eye.copy(boss).addScaledVector(forward,-Math.cos(arc)*radius).addScaledVector(side,Math.sin(arc)*radius);
        eye.y+=lerp(-12,11,pull);
        focus.copy(boss);
        focus.y-=pull*8;
        fov=52+narrow*12+6*pull;
      }
    }
    kick*=Math.exp(-12*dt);
    punch=Math.max(0,punch-dt);
    if(!reduced) {
      eye.addScaledVector(side,Math.sin(time*93)*kick);
      eye.y+=Math.cos(time*77)*kick*.69;
      fov-=3.6*Math.sin(punch*Math.PI/.19);
    }
    const span=Math.hypot(focus.x-eye.x,focus.z-eye.z);
    focus.y=eye.y+clamp(focus.y-eye.y,-span*1.34,span*.87);
    camera.position.copy(eye);
    camera.lookAt(focus);
    camera.fov=fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  return {frame,impact,reset(){kick=punch=lag=0;height=null;}};
}
