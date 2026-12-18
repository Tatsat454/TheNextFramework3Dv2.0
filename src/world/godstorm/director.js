import * as T from "three";
import { CROSSING, DASH, CONTACT, DIVE, REVEAL, SMITE, WIND } from "./battle.js";

const {smoothstep:smooth,clamp,lerp}=T.MathUtils;
const v=()=>new T.Vector3();
const up=new T.Vector3(0,1,0);

export function pickThrow(camera,actors,titans,x,y) {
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
    core=point.distanceTo(actor.core.getWorldPosition(v()))<2*target.size;
  });
  return {target,point,core};
}

export function performancePose(b,m) {
  const a=b.attack;
  const t=b.finish,final=b.phase==="finale"||b.phase==="victory";
  const p=b.player,enemy=b.titans[b.selected];
  const angle=Math.atan2(enemy.x-p.x,enemy.z-p.z);
  m.fly=(p.vx*Math.sin(angle)+p.vz*Math.cos(angle))/25;
  m.bank=(-p.vx*Math.cos(angle)+p.vz*Math.sin(angle))/25;
  m.pitch=clamp(Math.atan2(enemy.y+enemy.size*11-p.y-5,Math.hypot(enemy.x-p.x,enemy.z-p.z)),-.51,.51);
  m.dive=m.throwing=0;
  if(b.dash) {
    const lean=Math.sin(Math.PI*b.dash.age/DASH);
    m.bank=(b.dash.side||.5)*lean*1.6;
    m.fly=lean*1.4;
  }
  m.hurt=b.flash*3;
  m.grip=1;
  m.wind=m.charge=b.charge;
  m.lift=b.phase==="reveal"?smooth(b.reveal,0,1.48)*(1-smooth(b.reveal,2.1,3.4)):0;
  if(final) {
    m.wind=smooth(t,0,1)*(1-smooth(t,1.27,1.6));
    m.charge=smooth(t,.12,1.22);
    m.throwing=smooth(t,1.27,1.75)*(1-smooth(t,1.99,2.83));
    m.grip=t<1.57?1:smooth(t,3.32,3.98);
    m.lift=smooth(t,2.87,4.2);
    m.fly=m.bank=m.pitch=0;
  } else if(a?.kind==="ultimate") {
    m.wind=m.lift=smooth(a.age,0,.45)*(1-smooth(a.age,.65,1.12));
    m.charge=m.wind*1.5;
    m.throwing=smooth(a.age,.55,.84)*(1-smooth(a.age,.88,1.2));
  } else if(a?.kind==="bolt") {
    m.wind=lerp(a.power,1,smooth(a.age,0,.125))*(1-smooth(a.age,.13,WIND));
    m.throwing=smooth(a.age,.13,WIND+.095)*(1-smooth(a.age,WIND+.12,WIND+.49));
    m.charge=a.power;
    m.grip=a.age<WIND?1:smooth(a.age-WIND-a.travel,0,.22);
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
  let yaw=0,kick=0,punch=0;
  function impact(force,heavy=false) {
    kick=Math.max(kick,force);
    if(heavy) punch=.19;
  }
  function frame(b,dt,time,reduced) {
    const p=b.player,enemy=b.last||b.titans[b.selected];
    const final=!!b.last;
    const goal=Math.atan2(enemy.x-p.x,enemy.z-p.z);
    const difference=goal-yaw;
    if(!dt || reduced || final || b.crossing) yaw=goal;
    else yaw+=Math.atan2(Math.sin(difference),Math.cos(difference))*(1-Math.exp(-10*dt));
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    side.crossVectors(forward,up);
    subject.set(p.x,p.y+3.5,p.z);
    boss.set(enemy.x,enemy.y+enemy.size*11.1,enemy.z);
    const distance=Math.hypot(enemy.x-p.x,enemy.z-p.z);
    const dive=b.attack?.kind==="dive"?Math.sin(Math.PI*b.attack.age/DIVE):0;
    const narrow=clamp(1/camera.aspect-1,0,1.5);
    const back=21+9*narrow+8*dive;
    // Increase shoulder separation when the hero would cover the exposed
    // chest at close range. Ease back on long portrait sight lines.
    const close=1-smooth(distance,17,48);
    const lateral=lerp(Math.min(9.5,13*camera.aspect+1.5),16.4,close);
    // Clamp the elevation on both the chase boom and the optical axis.
    const pitch=clamp(Math.atan2(boss.y-subject.y,distance),-.8,.52);
    eye.copy(subject).addScaledVector(forward,-back).addScaledVector(side,lateral);
    eye.y+=5.6+8.7*narrow-back*Math.tan(pitch);
    eye.y=Math.max(eye.y,heightAt(eye.x,eye.z)+4);
    const tracking=Math.cos(difference);
    focus.copy(subject).addScaledVector(forward,distance).addScaledVector(side,-distance*.054*Math.min(camera.aspect,1));
    focus.y=boss.y+1.15-4.1*narrow;
    focus.addScaledVector(side,-close*2.6);
    if(b.falling) focus.y-=enemy.size*5*smooth(b.falling.fall,.14,.69);
    eye.y=Math.min(eye.y,focus.y+(distance+back)*1.31);
    if(tracking<0 && !final) focus.y=subject.y+1;
    let fov=52+narrow*9+dive*9;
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
        shot.set(-24,16,19+narrow*28);
        look.copy(boss);
        eye.lerp(shot,wide);
        focus.lerp(look,wide);
      }
    }
    if(b.crossing && !reduced) {
      const u=1-smooth(CROSSING-b.crossing,.54,CROSSING);
      eye.lerp(shot.set(-19,14,16+18*narrow),u);
      focus.lerp(boss,u);
    }
    if(!reduced && b.dash) fov+=5*Math.sin(Math.PI*b.dash.age/DASH);
    if(final) {
      const t=b.finish;
      if(t<1.57 || t>=3.31) {
        const triumph=t>=3.31;
        const arc=triumph?lerp(.71,-.38,smooth(t,3.31,5.15)):lerp(-.91,.19,smooth(t,0,1.57));
        const back=(triumph?19:14)+narrow*7;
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
        const pull=smooth(t,SMITE,3.31);
        eye.copy(boss).addScaledVector(forward,-(27+14*pull+narrow*16)).addScaledVector(side,14-10*pull);
        eye.y+=8+pull*10;
        focus.copy(boss);
        focus.y-=pull*7;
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
  return {frame,impact,reset(){kick=punch=0;}};
}
