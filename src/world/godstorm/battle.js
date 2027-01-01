import { danger, touching, impact, canReturn, nextTurn, path, telegraph, track, OPEN, RANGE, FLOOR, CEILING } from "./patterns.js";
import { STORM_GATE as GATE } from "../layout.js";
export const TITANS = [
  { name:"Cinder", realm:"The Ember Caldera", x:0, z:-23, size:2.06, color:"#ff8951", max:560 },
  { name:"Atlas", realm:"The Gilded Heights", x:0, z:-23, size:2.18, color:"#ffcb59", max:340 },
  { name:"Rime", realm:"The Aurora Shelf", x:0, z:-23, size:2.04, color:"#66f2ff", max:440 },
];
export const ORDER=[1,2,0], CROSSING=3, HEARTS=5, AID=3;
export { GATE };
export const REVEAL=5.6, FINALE=5.15, SMITE=2.08, FALL=1.95;
// Dash: the first IFRAME seconds pass through anything. Started within
// PERFECT seconds of an impact, it slows time, overcharges the bolts and is
// ready again almost at once. Mashing it leaves long gaps with no cover.
export const DASH=.26, IFRAME=.34, PERFECT=.3, DASH_WAIT=1.05, REFUND=.45;
export const WIND=.07, CADENCE=.27, OVERCHARGE=3.4;
export const DIVE=1.26, CONTACT=.69, REST=6, ULT_HIT=.84, ROAR=1.9;
const DAMAGE={armor:1,chest:1.5,body:2.5,core:5}, MERCY=1.3, SPEED=31, CLIMB=27;
export const inCloud = p => Math.hypot((p.x-GATE.x)/13,(p.y-GATE.y)/8.5,(p.z-GATE.z)/11.5) <= 1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>u*u*(3-2*u);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const chest=t=>({x:t.x,y:t.y+t.size*11,z:t.z});

// Hits taken and defeats cost points, skill earns some back.
export function rank(b) {
  const score=100-4*b.hurts-9*b.falls+Math.min(12,b.perfects)+Math.min(8,2*b.reflects);
  return score>=95?"S":score>=78?"A":score>=50?"B":"C";
}

export function createBattle(heightAt,event=()=>{}) {
  const titans=TITANS.map(d=>({...d,y:heightAt(d.x,d.z)}));
  const player={};
  const b={player,titans,aid:0};
  // `round` keeps the place in the run, so a defeat retries the same Titan
  // with the clock still running.
  function reset(reveal=true,round=0,again=false) {
    if(!again) b.aid=0;
    Object.assign(player,{x:0,y:25,z:RANGE-23,hp:HEARTS+b.aid,vx:0,vy:0,vz:0,side:0});
    for(const [i,t] of titans.entries()) {
      const past=ORDER.indexOf(i)<round;
      Object.assign(t,{hp:past?0:t.max,hit:0,force:0,fall:past?1:0,turn:0,open:0,stagger:0,rage:false,roar:0,rebound:null});
    }
    if(!again) Object.assign(b,{elapsed:0,perfects:0,reflects:0,hurts:0,falls:0,best:0});
    Object.assign(b,{phase:reveal?"reveal":"fight",reveal:reveal?0:REVEAL,started:false,round,selected:ORDER[round],
      crossing:0,dash:null,dashWait:0,slow:0,safe:0,ghost:0,overcharge:0,storm:round?100:0,ultReady:round>0,
      shots:[],queue:[],returns:[],bolts:[],throwing:null,throwWait:0,nextTurn:1,falling:null,flash:0,finish:0,
      combo:0,comboTime:0,attack:null,diveWait:0,last:null});
  }
  const enemy=()=>titans[b.selected];
  function charge(n) {
    if(!b.round) return;
    b.storm=Math.min(100,b.storm+n);
    if(b.storm===100 && !b.ultReady) { b.ultReady=true;event("ready",player); }
  }
  function arrive() {
    b.round++;
    b.aid=0;
    b.selected=ORDER[b.round];
    Object.assign(player,{x:0,y:25,z:RANGE-23,vx:0,vy:0,vz:0,side:0,hp:Math.min(HEARTS,player.hp+2)});
    Object.assign(b,{dash:null,dashWait:0,slow:0,safe:0,overcharge:0,diveWait:0,attack:null,throwing:null,throwWait:0,
      shots:[],queue:[],returns:[],bolts:[],falling:null,crossing:CROSSING,storm:100,ultReady:true,nextTurn:.9});
    event("arrive",enemy());
  }

  // --- The Titan's side ---
  function clearShots() {
    for(const s of b.shots) event("clear",s);
    b.shots=[];
    b.queue=[];
    enemy().rebound=null;
  }
  function pressure(n) {
    const t=enemy();
    if(t.open>0 || t.roar>0 || !t.hp) return;
    t.stagger=Math.min(100,t.stagger+n);
    if(t.stagger<100) return;
    t.open=OPEN;
    b.slow=Math.max(b.slow,.3);
    clearShots();
    event("stagger",t);
  }
  function enrage(t) {
    Object.assign(t,{rage:true,roar:ROAR,turn:0,stagger:0,open:0});
    clearShots();
    event("enrage",t);
  }
  function harm(t,damage,point,core=false) {
    if(!t.hp || t!==enemy() || b.falling) return;
    if(t.roar>0) { event("guard",t,0,point);return; }
    t.hp=Math.max(0,t.hp-damage*(1+.35*b.aid));
    t.hit=.25;
    t.force=Math.min(1,damage/16);
    b.combo++;
    b.comboTime=2.6;
    b.best=Math.max(b.best,b.combo);
    event("strike",t,damage,point,core);
    // Let an opening play out before the second phase takes over.
    if(t.hp) { if(!t.rage && t.hp<=t.max/2 && !t.open) enrage(t);return; }
    clearShots();
    Object.assign(t,{open:0,roar:0});
    Object.assign(b,{dash:null,slow:0,throwing:null,bolts:[],returns:[]});
    if(titans.every(a=>!a.hp)) {
      Object.assign(b,{phase:"finale",last:t,attack:null,finish:0});
      event("finale",t);
    } else {
      b.falling=t;
      event("break",t);
    }
  }
  const untouchable=()=>(b.dash && b.dash.age<IFRAME) || b.ghost>0 || b.attack?.kind==="ultimate" ||
    (b.attack?.kind==="dive" && b.attack.age<CONTACT+.2);
  function hurt(s) {
    if(b.safe>0) return;
    player.hp--;
    b.hurts++;
    b.combo=0;
    b.flash=.34;
    b.safe=MERCY+.35*b.aid;
    charge(10);
    event("hit",s);
    if(player.hp) return;
    b.phase="defeat";
    b.falls++;
    Object.assign(b,{attack:null,throwing:null,shots:[],queue:[]});
    event("defeat",enemy());
  }
  function launchSwarm(s) {
    const t=s.from;
    for(let i=0;i<s.count;i++) {
      const a=i/(s.count-1)-.5,out=7;
      b.shots.push({kind:s.kind,shape:"orb",label:s.label,from:t,radius:s.radius,hp:1,age:0,life:7.5,speed:21+2*(i%3),
        x:t.x+s.dx*out+s.dz*a*26,y:t.y+t.size*11+9-Math.abs(a)*12,z:t.z+s.dz*out-s.dx*a*26,
        vx:s.dx*9+s.dz*a*46,vy:13-Math.abs(a)*9,vz:s.dz*9-s.dx*a*46,wait:i*.16});
    }
  }
  function moveOrb(s,dt) {
    s.age+=dt;
    if(s.age<s.wait) return;
    const dx=player.x-s.x,dy=player.y-s.y,dz=player.z-s.z,len=Math.hypot(dx,dy,dz)||1;
    // They turn slowly, so a hard change of direction throws them off.
    const k=1-Math.exp(-(s.age<1?1.6:2.3)*dt);
    s.vx=mix(s.vx,dx/len*s.speed,k);
    s.vy=mix(s.vy,dy/len*s.speed,k);
    s.vz=mix(s.vz,dz/len*s.speed,k);
    s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;
  }
  function advanceShots(dt) {
    const t=enemy(),done=new Set();
    for(const item of [...b.queue]) {
      item.at-=dt;
      if(item.at>0) continue;
      b.queue.splice(b.queue.indexOf(item),1);
      const s=telegraph(t,player,item.kind,item.options);
      b.shots.push(s);
      event("warn",s);
    }
    for(const s of [...b.shots]) {
      if(s.shape==="orb") {
        moveOrb(s,dt);
        if(s.age>s.life) { done.add(s);event("clear",s); }
        else if(danger(s,player) && !untouchable()) { done.add(s);hurt(s); }
        if(b.phase!=="fight") return;
        continue;
      }
      const prev=s.age;
      s.age+=dt;
      if(s.age<s.lock) track(s,player,dt);
      if(prev<s.lock && s.age>=s.lock) event("lock",s);
      if(prev<s.tell && s.age>=s.tell) {
        event("cast",s);
        if(s.shape==="swarm") { done.add(s);launchSwarm(s);continue; }
      }
      if(s.age>=s.lock && danger(s,player)) s.threat=true;
      const landing=s.age>=s.duration;
      if(s.shape==="beam" ? touching(s,player) && !s.struck : landing && danger(s,player)) {
        // A dash that started early still has to last until the hit.
        if(!untouchable()) { s.struck=s.missed=true;hurt(s); }
        else if(s.shape==="beam") s.struck=true;
      }
      if(b.phase!=="fight") return;
      if(!landing) continue;
      done.add(s);
      if(s.kind==="rush") t.rebound={shot:s,age:0};
      event("land",s);
      if(s.threat && !s.missed) { event("dodge",s);charge(5);pressure(7); }
    }
    if(done.size) b.shots=b.shots.filter(s=>!done.has(s));
    if(t.open>0 || t.roar>0 || t.stagger===100) return;
    // Loose orbs keep chasing while the next turn starts.
    if(b.queue.length || b.shots.some(s=>s.shape!=="orb")) { b.nextTurn=Math.max(b.nextTurn,t.rage?.35:.75);return; }
    b.nextTurn-=dt;
    if(b.nextTurn>0) return;
    b.queue=nextTurn(t).map(s=>({...s}));
  }

  // --- Zeus's side ---
  function dash(input) {
    let side=+!!input.right-+!!input.left,rise=+!!input.up-+!!input.down;
    const near=b.shots.filter(s=>s.shape!=="swarm" && (danger(s,player) || s.shape==="orb"))
      .sort((p,q)=>impact(p,player)-impact(q,player))[0];
    if(!side && !rise) {
      // With no direction held, take the way out of the nearest attack.
      if(near?.shape==="plane" || near?.shape==="beam") rise=player.y>30?-1:1;
      else side=input.dash<0?-1:1;
    }
    const perfect=!!near && impact(near,player)<=PERFECT;
    const size=16/Math.hypot(side,rise);
    b.dash={age:0,side:side*size,rise:rise*size,perfect};
    b.dashWait=perfect?REFUND:DASH_WAIT;
    if(perfect) {
      b.slow=.5;
      b.overcharge=OVERCHARGE;
      b.perfects++;
      charge(12);
      pressure(18);
    }
    event(perfect?"perfect":"dash",player);
  }
  function aside(lat,rise) {
    const t=enemy(),angle=Math.atan2(player.x-t.x,player.z-t.z);
    player.x+=Math.cos(angle)*lat;
    player.z-=Math.sin(angle)*lat;
    player.y+=rise;
  }
  // Keep Zeus on the wall around the Titan. A dive leaves it for a moment.
  function settle(dt) {
    const t=enemy(),dx=player.x-t.x,dz=player.z-t.z,r=Math.hypot(dx,dz)||1;
    const next=mix(r,RANGE,dt?1-Math.exp(-5*dt):0);
    player.x=t.x+dx/r*next;
    player.z=t.z+dz/r*next;
    if(player.y<FLOOR || player.y>CEILING) { player.y=clamp(player.y,FLOOR,CEILING);player.vy=0; }
  }
  function moveDash(dt) {
    const d=b.dash,prev=Math.min(1,d.age/DASH);
    d.age+=dt;
    const step=ease(Math.min(1,d.age/DASH))-ease(prev);
    aside(d.side*step,d.rise*step);
    // Come out flying, with no hitch for a leading mark to misread.
    player.side=d.side/16*SPEED;
    player.vy=d.rise/16*CLIMB;
    settle(dt);
    if(d.age>=IFRAME) b.dash=null;
  }
  function fly(dt,input) {
    const side=+!!input.right-+!!input.left,rise=+!!input.up-+!!input.down;
    const scale=side&&rise?.78:1,k=1-Math.exp(-11*dt);
    player.side=mix(player.side,side*SPEED*scale,k);
    player.vy=mix(player.vy,rise*CLIMB*scale,k);
    aside(player.side*dt,player.vy*dt);
    settle(dt);
    const t=enemy(),angle=Math.atan2(player.x-t.x,player.z-t.z);
    player.vx=Math.cos(angle)*player.side;
    player.vz=-Math.sin(angle)*player.side;
  }
  function ultimate() {
    const t=enemy();
    b.ultReady=false;
    b.storm=0;
    b.throwing=null;
    b.attack={kind:"ultimate",target:t,age:0};
    clearShots();
    event("ultimate",t);
  }
  function dive() {
    const t=enemy(),dx=player.x-t.x,dz=player.z-t.z;
    const ratio=(t.size*4.7+4)/Math.hypot(dx,dz);
    b.throwing=null;
    b.attack={kind:"dive",age:0,target:t,origin:{...player},
      end:{x:t.x+dx*ratio,y:t.y+t.size*11-3,z:t.z+dz*ratio}};
    b.diveWait=REST;
    player.vx=player.vy=player.vz=player.side=0;
    event("dive");
  }
  function advanceAttack(dt) {
    const a=b.attack,prev=a.age;
    a.age+=dt;
    if(a.kind==="ultimate") {
      if(prev<ULT_HIT && a.age>=ULT_HIT) {
        if(b.round>=2) player.hp=Math.min(HEARTS+b.aid,player.hp+1);
        harm(a.target,a.target.open>0?60:42,null,true);
        pressure(45);
      }
      if(b.attack && a.age>=1.23) b.attack=null;
      return;
    }
    const down=a.age<CONTACT;
    const u=down?clamp(a.age/CONTACT,0,1):clamp((a.age-CONTACT)/(DIVE-CONTACT),0,1);
    const approach=down?u*u:1-.77*ease(u);
    for(const k of ["x","y","z"]) player[k]=mix(a.origin[k],a.end[k],approach);
    player.y+=Math.sin(Math.PI*u)*(down?9:4);
    if(prev<CONTACT && !down) {
      const open=a.target.open>0;
      harm(a.target,open?34:9,null,open);
      pressure(16);
    }
    if(b.attack && a.age>=DIVE) { b.attack=null;b.ghost=.35; }
  }
  function release(aim) {
    const strong=b.overcharge>0;
    const far=distance(player,aim.point);
    const bolt={age:0,strong,...aim,point:{...aim.point},travel:clamp(far/210,.1,.34)};
    b.bolts.push(bolt);
    event("release",bolt);
  }
  function land(bolt) {
    const {target,shot,point}=bolt;
    if(shot) {
      if(!b.shots.includes(shot) || !(shot.shape==="orb" || canReturn(shot))) return;
      shot.hp-=bolt.strong?2:1;
      if(shot.hp>0) { event("crack",shot,0,point);return; }
      b.shots.splice(b.shots.indexOf(shot),1);
      if(shot.shape==="orb") { event("pop",shot,0,point);charge(4);pressure(4);return; }
      b.reflects++;
      charge(10);
      b.returns.push({age:0,travel:.5,from:path(shot),to:chest(shot.from),shot});
      event("reflect",shot,0,point);
      return;
    }
    if(!target || target!==enemy()) { event("miss",null,0,point);return; }
    const open=target.open>0;
    const damage=DAMAGE[open?bolt.core?"core":"body":bolt.core?"chest":"armor"]*(bolt.strong?2:1);
    harm(target,damage,point,open && bolt.core);
    charge(open?1:.6);
    pressure((bolt.core?2:1.5)*(bolt.strong?1.7:1));
  }
  function advanceBolts(dt) {
    for(const bolt of [...b.bolts]) {
      bolt.age+=dt;
      if(bolt.age<bolt.travel) continue;
      b.bolts=b.bolts.filter(a=>a!==bolt);
      land(bolt);
      if(b.phase!=="fight" || b.falling) return;
    }
    for(const r of [...b.returns]) {
      r.age+=dt;
      if(r.age<r.travel) continue;
      b.returns=b.returns.filter(a=>a!==r);
      event("returned",r.shot);
      harm(r.shot.from,22,r.to,true);
      pressure(32);
      if(b.phase!=="fight" || b.falling) return;
    }
  }
  function throwBolts(dt,input) {
    b.throwWait=Math.max(0,b.throwWait-dt);
    const a=b.throwing;
    if(a) {
      const prev=a.age;
      a.age+=dt;
      if(prev<WIND && a.age>=WIND) release(input.aim||a.aim);
      if(a.age>=.32) b.throwing=null;
    }
    if(!input.fire || !input.aim || b.throwWait || b.attack) return;
    b.throwing={age:0,aim:input.aim};
    b.throwWait=b.overcharge>0?CADENCE*.72:CADENCE;
  }

  function tick(dt,input={}) {
    if(b.phase==="reveal") {
      b.reveal+=dt;
      if(b.reveal>=REVEAL || input.skip) { b.reveal=REVEAL;b.phase="fight";event("fight",enemy()); }
      return;
    }
    if(b.crossing>0) {
      b.crossing=input.skip?0:Math.max(0,b.crossing-dt);
      if(!b.crossing) event("fight",enemy());
      return;
    }
    b.flash=Math.max(0,b.flash-dt);
    b.slow=Math.max(0,b.slow-dt);
    if(b.phase==="finale") {
      const prev=b.finish;
      b.finish=input.skip?FINALE:b.finish+dt;
      if(prev<SMITE && b.finish>=SMITE) { b.last.hit=.25;b.last.force=1;event("break",b.last); }
      if(b.finish>=FINALE) { b.phase="victory";event("victory"); }
    }
    for(const t of titans) {
      t.hit=Math.max(0,t.hit-dt);
      if(!t.hp && t.fall<1 && (t!==b.last || b.finish>=SMITE)) {
        const prev=t.fall;
        t.fall=input.skip?1:Math.min(1,t.fall+dt/FALL);
        const burst=t.name==="Atlas"?.59:t.name==="Rime"?.45:.39;
        if(prev<burst && t.fall>=burst && !input.skip) event("rupture",t);
      }
      if(t.rebound) {
        t.rebound.age+=dt;
        if(t.rebound.age>=.47) t.rebound=null;
      }
    }
    if(b.phase!=="fight") { if(b.phase==="defeat") b.finish+=dt;return; }
    if(!b.started) {
      if(!["fire","dash","dive","up","down","left","right"].some(k=>input[k])) return;
      b.started=true;
    }
    b.elapsed+=dt;
    if(b.falling) {
      // Finish a dive's rebound before handing control back. Hold the lock on
      // the falling Titan so the player sees the entire collapse.
      if(b.attack) advanceAttack(dt);
      if(b.falling.fall>=1) arrive();
      return;
    }
    for(const k of ["diveWait","dashWait","safe","ghost","overcharge","comboTime"]) b[k]=Math.max(0,b[k]-dt);
    if(!b.comboTime) b.combo=0;
    const t=enemy();
    t.roar=Math.max(0,t.roar-dt);
    if(t.open>0) {
      t.open=Math.max(0,t.open-dt);
      if(!t.open) {
        t.stagger=0;
        b.nextTurn=.5;
        event("recover",t);
        if(!t.rage && t.hp<=t.max/2) enrage(t);
      }
    }
    if(input.dash && !b.dashWait && !b.attack) dash(input);
    if(b.dash) moveDash(dt);
    else if(!b.attack) fly(dt,input);
    if(!b.attack && !b.dash) {
      if(input.ultimate && b.ultReady && !t.roar) ultimate();
      else if(input.dive && !b.diveWait && !t.roar) dive();
    }
    if(b.attack) advanceAttack(dt);
    if(b.phase!=="fight" || b.falling) return;
    throwBolts(dt,input);
    advanceBolts(dt);
    if(b.phase!=="fight" || b.falling) return;
    advanceShots(dt);
  }
  reset();
  return Object.assign(b,{reset,tick,retry() {
    // Olympus lends a hand after a defeat: another heart, harder bolts and
    // more time to recover from a hit.
    b.aid=Math.min(AID,b.aid+1);
    reset(false,b.round,true);
  }});
}
