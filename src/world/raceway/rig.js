import * as T from "three";
import { ROADS, main, LENGTH, SECTIONS } from "./track.js";
import { makeFrame, frame, onRoad } from "./road.js";
import { distance, progress } from "./sim.js";

// The race camera: a chase view that follows the road's slope and bank, and a
// set of trackside shots for the menu and the flag.
export function createRig(camera,calm){
  const dir=new T.Vector3(0,0,-1),up=new T.Vector3(0,1,0),eye=new T.Vector3(),aim=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3(),sky=new T.Vector3(0,1,0),bend=new T.Vector3(),turn=new T.Quaternion(),f=makeFrame();
  const was=new T.Vector3(),pace3=new T.Vector3(),sag=new T.Vector3(),give=new T.Vector3(); // last place and speed of the kart; how far the camera is still catching up
  let shake=0,side=0,roll=0,rise=0,pull=0,shot=-1,clock=0,first=true;
  const zoom=(fov,k)=>{camera.fov+=(fov-camera.fov)*Math.min(1,k);camera.updateProjectionMatrix();};
  const tall=()=>camera.aspect<1?(1-camera.aspect)*26:0;
  return {
    kick(a){shake=Math.max(shake,a);},
    chase(dt,k,r,{drop=0,snap=false}={}){
      const ease=n=>snap?1:1-Math.exp(-dt*n),pace=T.MathUtils.clamp((r.v-22)/26,0,1),still=calm();
      if(r.fall){aim.lerp(k.at,ease(6));camera.up.lerp(sky,ease(3));camera.lookAt(aim);zoom(72,dt*3);return;}
      dir.lerp(k.ahead,ease(7.5)).normalize();
      // Through the corkscrew the world turns with you; elsewhere the horizon mostly holds.
      const hold=T.MathUtils.smoothstep(k.up.y,.45,.92)*.55;
      up.lerp(v.copy(k.up).lerp(sky,hold).normalize(),ease(7)).normalize();
      side+=((r.drift?-r.drift*1.15:0)-side)*ease(4);rise+=((r.h>.3?Math.min(2.2,r.h*.22):0)-rise)*ease(4);roll+=((still?0:-r.steer*.03-(r.drift||0)*.035)-roll)*ease(6);
      pull+=((r.boost>0&&!still?.7:0)-pull)*ease(5);
      // A landing or a crash stops the kart dead. The camera is on a spring, so it dips and settles instead.
      v.copy(k.at).sub(was).divideScalar(dt);
      if(snap||first){sag.set(0,0,0);give.set(0,0,0);first=false;}
      else if(v.distanceTo(pace3)>6) give.add(w.copy(pace3).sub(v)).clampLength(0,42);
      pace3.copy(v);was.copy(k.at);
      for(let t=dt;t>0;t-=.008){const h=Math.min(t,.008);give.multiplyScalar(1-24*h).addScaledVector(sag,-144*h);sag.addScaledVector(give,h);}
      const back=6.5+pace*.9+pull+tall()*.10+drop*26,high=2.75+rise+drop*10;
      w.crossVectors(dir,up).normalize();
      eye.copy(k.at).add(sag).addScaledVector(dir,-back).addScaledVector(up,high).addScaledVector(w,side+drop*9);
      // Look a little into the bend.
      let road=ROADS[r.road],s=r.s+17;if(r.road&&s>road.n-1){s+=road.to-road.n+1;road=main;}frame(road,s,f);
      // Eased, because a split changes which centre line is being followed.
      bend.lerp(v.copy(f.p).sub(k.at),ease(9));
      aim.copy(k.at).addScaledVector(dir,9).lerp(v.copy(k.at).add(bend),.34).addScaledVector(up,1.55-rise*.35);
      camera.position.copy(eye);
      clock+=dt;if(!still&&shake>.01) camera.position.addScaledVector(w,(Math.sin(clock*71)+Math.sin(clock*113))*shake*.12).addScaledVector(up,(Math.sin(clock*83+1)+Math.sin(clock*127))*shake*.10);
      shake*=Math.exp(-dt*6);
      camera.up.copy(up);camera.lookAt(aim);if(roll) camera.rotateZ(roll);
      zoom(64+tall()+(still?3:pace*9)+(r.boost>0&&!still?9:0),snap?1:dt*5);
    },
    // Fixed cameras round the course, each following whoever leads the demo race.
    show(dt,karts,racers){
      let lead=0;racers.forEach((r,i)=>{if(distance(r)>distance(racers[lead])) lead=i;});
      const r=racers[lead],s=progress(r),k=karts.state[lead];clock+=dt;
      let i=SHOTS.length-1;while(i>0&&s<SHOTS[i][0]) i--;
      const [,at,x,h,wide,drift]=SHOTS[i],cut=i!==shot;if(cut){shot=i;clock=0;}
      frame(main,at,f);onRoad(f,x+drift*clock,h,eye);
      aim.copy(k.at).addScaledVector(sky,1);
      camera.position.copy(eye);camera.up.set(0,1,0);camera.lookAt(aim);
      const far=eye.distanceTo(aim);zoom(T.MathUtils.clamp(2*Math.atan(wide/far)*57.3,18,70)+tall()*.4,cut?1:dt*3);
    },
    // Slow swing round the winner.
    orbit(dt,k){
      clock+=dt;const a=2.2+clock*(calm()?0:.22);
      eye.copy(k.at).addScaledVector(k.ahead,Math.cos(a)*7.5).addScaledVector(k.right,Math.sin(a)*7).addScaledVector(k.up,2.5);
      aim.copy(k.at).addScaledVector(k.up,1.1);camera.position.lerp(eye,1-Math.exp(-dt*3.2));camera.up.lerp(k.up,1-Math.exp(-dt*4)).normalize();turn.copy(camera.quaternion);camera.lookAt(aim);camera.quaternion.slerp(turn,Math.exp(-dt*7));zoom(50+tall(),dt*2);
    },
    begin(){clock=0;shot=-1;first=true;}
  };
}
const M=main.marks,at=(k,o=0)=>Math.round(M[k]+o);
// [from this distance, camera stands at, to the side, height, framing, drift]
const SHOTS=[
  [0,at("skyport-end",-20),13,5,9,-.6],[at("skyport-end",10),at("cliffs",-60),-16,16,14,.4],[at("cliffs",10),at("h1",40),19,13,12,.5],[at("t1",10),at("t2"),-22,20,14,.4],[at("h3"),at("t3",30),15,9,12,-.5],
  [at("cliffs-end"),at("temple",-10),6,4.6,9,0],[at("court",6),at("chasm",-6),7.5,5,9,-.3],[at("spiral"),at("spiral",120),-30,20,18,.6],[at("peak",-20),at("bridge",40),8,9,12,.3],[at("break",-30),at("break",24),24,12,16,.5],
  [at("bridge-end",-10),at("falls",70),-20,16,16,.5],[at("falls",120),at("falls",240),-34,10,20,.4],[at("inner-join"),at("helix-end",-40),-26,14,16,.4],[at("rider-lead"),at("rider-fork",60),19,11,13,-.4],[at("tunnel-lead"),at("tunnel",30),6,6,10,0],
  [at("tunnel",60),at("screw",40),0,5.4,10,0],[at("screw",60),at("launch",20),24,7,15,.5],[at("landing",-6),at("landing",50),10,6,10,-.4],[at("grid",-70),LENGTH-14,-11,4.4,9,.4]
];
