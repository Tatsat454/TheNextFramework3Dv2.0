import { danger, OPEN, telegraph, vault } from "./patterns.js";
import { STORM_GATE as GATE } from "../layout.js";
export const TITANS = [
  { name:"Cinder", realm:"The Ember Caldera", x:0, z:-23, size:2.06, color:"#ff8951", max:10 },
  { name:"Atlas", realm:"The Gilded Heights", x:0, z:-23, size:2.18, color:"#ffcb59", max:11 },
  { name:"Rime", realm:"The Aurora Shelf", x:0, z:-23, size:2.04, color:"#66f2ff", max:9 },
];
export const ORDER=[1,2,0], CROSSING=2.6, DASH=.31, PERFECT=.22, ULT_HIT=.84;
export { GATE };
export const REVEAL=5.6, FINALE=5.15, SMITE=2.08, FALL=1.95;
export const CHARGE=.96, WIND=.24, DIVE=1.26, CONTACT=.69, REST=3.8;
export const inCloud = p => Math.hypot((p.x-GATE.x)/13,(p.y-GATE.y)/8.5,(p.z-GATE.z)/11.5) <= 1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>u*u*(3-2*u);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function createBattle(heightAt,event=()=>{}) {
  const titans=TITANS.map(d=>({...d,y:heightAt(d.x,d.z)}));
  const player={};
  const b={player,titans};
  function reset(reveal=true) {
    Object.assign(player,{x:0,y:23,z:22,hp:3,charged:false,vx:0,vy:0,vz:0});
    for(const t of titans) Object.assign(t,{hp:t.max,hit:0,fall:0,turn:0,open:0,rebound:null});
    Object.assign(b,{phase:reveal?"reveal":"fight",elapsed:0,reveal:reveal?0:REVEAL,started:false,selected:ORDER[0],
      round:0,crossing:0,dash:null,dashWait:0,slow:0,perfects:0,ultReady:false,
      incoming:null,followUp:false,nextShot:1.1,falling:null,flash:0,finish:0,combo:0,charge:0,attack:null,diveWait:0,last:null});
  }
  function arrive() {
    b.round++;
    b.selected=ORDER[b.round];
    Object.assign(player,{x:0,y:23,z:22,vx:0,vy:0,vz:0,charged:false});
    Object.assign(b,{dash:null,dashWait:0,slow:0,diveWait:0,charge:0,attack:null,
      falling:null,crossing:CROSSING,ultReady:true,nextShot:b.elapsed+1.12});
    event("arrive",titans[b.selected]);
  }
  function dash(input) {
    const t=titans[b.selected],s=b.incoming;
    const angle=Math.atan2(t.x-player.x,t.z-player.z);
    let side=+!!input.right-+!!input.left,front=+!!input.forward-+!!input.backward;
    // One dodge control. The storm carries Zeus over a shock front or
    // under a high volley, even if the player is strafing at the same time.
    let rise=0;
    if(vault(s)) {
      rise=s.y>31?-1:1;
      if(side || front) rise*=1.45*Math.hypot(side,front);
      s.vaulted=true;
    } else if(!side && !front) side=input.dash<0?-1:1;
    const scale=17/Math.hypot(side,front,rise);
    const perfect=!!s && s.duration-s.age<=PERFECT && danger(s,player);
    b.dash={age:0,side,perfect,dx:(front*Math.sin(angle)-side*Math.cos(angle))*scale,
      dz:(front*Math.cos(angle)+side*Math.sin(angle))*scale,dy:rise*scale};
    b.dashWait=1.08;
    if(perfect) {
      b.slow=.29;
      b.perfects++;
    }
    event(perfect?"perfect":"dash",player);
  }
  function moveDash(dt) {
    const d=b.dash,prev=d.age;
    d.age=Math.min(DASH,d.age+dt);
    const step=ease(d.age/DASH)-ease(prev/DASH);
    player.x+=d.dx*step;
    player.z+=d.dz*step;
    player.y+=d.dy*step;
    player.vx=player.vy=player.vz=0;
    constrain();
    if(d.age>=DASH) b.dash=null;
  }
  function ultimate() {
    b.ultReady=false;
    b.charge=0;
    b.attack={kind:"ultimate",target:titans[b.selected],age:0,exposed:true};
    event("ultimate",b.attack.target);
  }
  function hit(target,damage,point) {
    if(!target || target!==titans[b.selected]) {event("miss",point);return;}
    const a=b.attack;
    if(!a.exposed) {event("guard",target,0,point);return;}
    if(a.kind==="bolt" && !a.core) {event("armor",target,0,point);return;}
    target.open=0;
    player.charged=false;
    b.nextShot=b.elapsed+1.02;
    target.hp=Math.max(0,target.hp-damage);
    target.hit=.25;
    event("strike",target,damage,point);
    if(target.hp) return;
    b.incoming=null;
    b.followUp=false;
    b.charge=0;
    b.dash=null;
    b.slow=0;
    if(titans.every(t=>!t.hp)) {
      Object.assign(b,{phase:"finale",last:target,attack:null,incoming:null,finish:0});
      event("finale",target);
    } else {
      b.falling=target;
      b.selected=titans.indexOf(target);
      event("break",target);
    }
  }
  function launch(aim) {
    if(b.phase!=="fight" || b.attack || !aim) return;
    const power=aim.power??b.charge;
    b.attack={kind:"bolt",age:0,...aim,power,exposed:aim.exposed??(aim.target?.open>0),damage:(power>=1?3:1)+(aim.core?1:0)+(player.charged?1:0),
      travel:clamp(distance(player,aim.point)/125,.24,.61)};
    b.charge=0;
  }
  function dive() {
    const target=titans[b.selected];
    const dx=player.x-target.x,dz=player.z-target.z;
    const ratio=(target.size*4.7+4)/Math.hypot(dx,dz);
    b.attack={kind:"dive",age:0,target,exposed:target.open>0,origin:{...player},
      end:{x:target.x+dx*ratio,y:target.y+target.size*11-3,z:target.z+dz*ratio}};
    b.diveWait=REST;
    b.charge=0;
    player.vx=player.vy=player.vz=0;
    event("dive");
  }
  function advanceAttack(dt) {
    const a=b.attack;
    const prev=a.age;
    a.age+=dt;
    if(a.kind==="ultimate") {
      if(prev<ULT_HIT && a.age>=ULT_HIT) {
        if(b.round>=2) player.hp=Math.min(3,player.hp+1);
        hit(a.target,6);
      }
      if(a.age>=1.23) b.attack=null;
      return;
    }
    if(a.kind==="bolt") {
      if(prev<WIND && a.age>=WIND) event("release",a);
      if(!a.landed && a.age>=WIND+a.travel) {
        a.landed=true;
        hit(a.target,a.damage,a.point);
      }
      if(a.age>=WIND+a.travel+.23) {
        b.attack=null;
        if(a.follow && !b.falling) launch(a.follow);
      }
      return;
    }
    const down=a.age<CONTACT;
    const u=down?clamp(a.age/CONTACT,0,1):clamp((a.age-CONTACT)/(DIVE-CONTACT),0,1);
    const approach=down?u*u:1-.77*ease(u);
    for(const k of ["x","y","z"]) player[k]=mix(a.origin[k],a.end[k],approach);
    player.y+=Math.sin(Math.PI*u)*(down?9:4);
    if(prev<CONTACT && !down) {
      hit(a.target,3);
    }
    if(a.age>=DIVE) b.attack=null;
  }
  function followHeight(target,dt) {
    const s=b.incoming;
    const range=Math.hypot(player.x-target.x,player.z-target.z);
    const chest=target.y+target.size*11;
    // Skim low for a sense of scale, rise beside the Titan on approach,
    // then level out across its exposed core. Only a dash dodges a wave.
    let goal=chest-(target.open?4:clamp((range-18)*.34,3,13));
    if(s) {
      const wind=clamp(s.age/s.tell,0,1);
      const travel=clamp((s.age-s.tell)/(s.duration-s.tell),0,1);
      if(s.vaulted) goal=player.y;
      else if(s.shape==="column") goal=chest-3;
      else {
        // Stay inside the marked altitude band. Flying on autopilot must
        // never earn a dodge or undo a successful one.
        const lift=s.kind==="boulder"?3.6:s.shape==="lane"?-2.6:1.6;
        goal=s.y+lift*ease(wind)*(1-ease(travel));
      }
    }
    // Critically damped follow. Cap the speed when recovering from a dash.
    const stiffness=target.open?7:5;
    const error=clamp(goal,13,49)-player.y;
    const k=Math.exp(-stiffness*dt);
    player.vy=clamp((player.vy+(stiffness*error-player.vy)*stiffness*dt)*k,-20,20);
    player.y+=player.vy*dt;
  }
  function fly(dt,input) {
    const target=titans[b.selected];
    const angle=Math.atan2(target.x-player.x,target.z-player.z);
    const x=Math.sin(angle),z=Math.cos(angle);
    const forward=+!!input.forward-+!!input.backward, side=+!!input.right-+!!input.left;
    const blend=1-Math.exp(-10*dt),speed=25/Math.max(1,Math.hypot(forward,side));
    player.vx=mix(player.vx,(x*forward-z*side)*speed,blend);
    player.vz=mix(player.vz,(z*forward+x*side)*speed,blend);
    followHeight(target,dt);
    player.x+=player.vx*dt;
    player.z+=player.vz*dt;
    constrain();
  }
  function constrain() {
    player.x=clamp(player.x,-58,68);
    player.z=clamp(player.z,-76,41);
    const t=titans[b.selected];
    if(t.hp) {
      const dx=player.x-t.x,dz=player.z-t.z,r=Math.hypot(dx,dz),min=t.size*7+7;
      if(r<min) { player.x=t.x+(r?dx/r:1)*min;player.z=t.z+(r?dz/r:0)*min; }
    }
    const floor=Math.max(13,heightAt(player.x,player.z)+5);
    player.y=clamp(player.y,floor,49);
    if((player.y===floor && player.vy<0) || (player.y===49 && player.vy>0)) player.vy=0;
  }
  function tick(dt,input={}) {
    if(b.phase==="reveal") {
      b.reveal+=dt;
      if(b.reveal>=REVEAL || input.skip) { b.reveal=REVEAL;b.phase="fight";event("fight"); }
      return;
    }
    if(b.crossing>0) {
      b.crossing=input.skip?0:Math.max(0,b.crossing-dt);
      if(!b.crossing) event("fight");
      return;
    }
    b.flash=Math.max(0,b.flash-dt);
    b.slow=Math.max(0,b.slow-dt);
    if(b.phase==="finale") {
      const prev=b.finish;
      b.finish=input.skip?FINALE:b.finish+dt;
      if(prev<SMITE && b.finish>=SMITE) { b.last.hit=.25;event("break",b.last); }
      if(b.finish>=FINALE) { b.phase="victory";event("victory"); }
    }
    for(const t of titans) {
      t.hit=Math.max(0,t.hit-dt);
      if(!t.hp && (t!==b.last || b.finish>=SMITE)) {
        const prev=t.fall;
        t.fall=input.skip?1:Math.min(1,t.fall+dt/FALL);
        const burst=t.name==="Atlas"?.59:t.name==="Rime"?.45:.39;
        if(prev<burst && t.fall>=burst && !input.skip) event("rupture",t);
      }
    }
    for(const t of titans) if(t.rebound) {
      t.rebound.age+=dt;
      if(t.rebound.age>=.47) t.rebound=null;
    }
    if(b.phase!=="fight") { if(b.phase==="defeat") b.finish+=dt;return; }
    if(!b.started) {
      if(!Object.values(input).some(Boolean)) return;
      b.started=true;
    }
    b.elapsed+=dt;
    b.diveWait=Math.max(0,b.diveWait-dt);
    if(b.falling) {
      // Finish a dive's rebound before handing control back. Hold the lock on
      // the falling Titan so the player sees the entire collapse.
      if(b.attack) advanceAttack(dt);
      if(b.falling.fall>=1) arrive();
      return;
    }
    for(const t of titans) if(t.open>0) {
      t.open=Math.max(0,t.open-dt);
      if(!t.open) player.charged=false;
    }
    b.dashWait=Math.max(0,b.dashWait-dt);
    if(input.dash && !b.dashWait && (!b.attack || b.attack.kind==="bolt")) dash(input);
    if(b.dash) moveDash(dt);
    else if(!b.attack || b.attack.kind==="bolt") fly(dt,input);
    // Store one manual release during the .23 s recovery. Its ray was
    // picked at release, so further camera movement can't redirect it.
    if(b.attack?.kind==="bolt" && b.attack.landed && input.aim) {
      b.attack.follow=input.aim;
    }
    if(!b.attack) {
      if(input.ultimate && b.ultReady && !b.dash && titans[b.selected].open>0) ultimate();
      else if(input.dive && !b.diveWait && !b.dash) dive();
      else if(input.aim) launch(input.aim);
      else if(input.fire) {
        const prev=b.charge;
        b.charge=Math.min(1,b.charge+dt/CHARGE);
        if(prev<1 && b.charge===1) event("charged");
      } else b.charge=0;
    }
    if(b.attack) advanceAttack(dt);
    if(b.phase!=="fight" || b.falling) return;
    if(!b.incoming && b.elapsed>=b.nextShot && !b.attack?.exposed) {
      b.incoming=telegraph(titans[b.selected],player,b.followUp);
      b.followUp=false;
      event("warn",b.incoming);
    }
    const shot=b.incoming;
    if(!shot) return;
    const prev=shot.age;
    shot.age+=dt;
    if(prev<shot.tell && shot.age>=shot.tell) event("cast",shot);
    if(shot.age<shot.duration) return;
    b.incoming=null;
    b.nextShot=b.elapsed+1;
    if(shot.kind==="rush") shot.from.rebound={shot,age:0};
    if(!(b.dash?.perfect) && danger(shot,player)) {
      player.hp--;
      b.flash=.34;
      event("hit",shot);
      if(!player.hp) { b.phase="defeat"; b.attack=null;b.charge=0;event("defeat"); }
    } else if(shot.from.hp<=shot.from.max/2 && !shot.chain) {
      // Let the dodge finish before marking the second target. Otherwise a
      // perfect dash can already be clear of the follow-up when its tell starts.
      b.followUp=true;
      b.nextShot=b.elapsed+.4;
    } else {
      shot.from.open=OPEN;
      player.charged=true;
      b.combo++;
      b.nextShot=b.elapsed+OPEN+.22;
      event("dodge",shot);
    }
  }
  reset();
  return Object.assign(b,{reset,tick});
}
