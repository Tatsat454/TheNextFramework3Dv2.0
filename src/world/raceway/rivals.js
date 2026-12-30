import { ROADS, main, branches, LENGTH, LAPS, CHASM, COLLAPSE, FISTS, CRYSTALS, wrap } from "./track.js";
import { racer, edge, advance, packInput, progress, distance, forkOpen, slabX, sin, TOP, TIERS, PASSAGE } from "./sim.js";

// Eleven rivals. Each drives the same kart as the player with the same eight
// buttons, and reads the road ahead to decide what to press.
export const RIVALS=[
  {name:"Sam",color:"#38b6ff",skill:.97,lane:.1,bold:.9},
  {name:"Pip",color:"#ffc23d",skill:.94,lane:-.3,bold:.7},
  {name:"Juno",color:"#a45cff",skill:1,lane:.25,bold:1},
  {name:"Bolt",color:"#f4ff52",skill:.98,lane:-.15,bold:.95},
  {name:"Moss",color:"#3fd07a",skill:.9,lane:.4,bold:.3},
  {name:"Kiki",color:"#ff6fb5",skill:.95,lane:-.45,bold:.6},
  {name:"Rook",color:"#8f9bb3",skill:.92,lane:.55,bold:.4},
  {name:"Ember",color:"#ff7a30",skill:.96,lane:0,bold:.8},
  {name:"Fern",color:"#9bdc5a",skill:.88,lane:-.55,bold:.2},
  {name:"Nova",color:"#f3f6ff",skill:.93,lane:.3,bold:.5},
  {name:"Otto",color:"#c98a5a",skill:.86,lane:-.2,bold:.1}
];
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

// A smooth racing line, worked out once: out wide, in at the apex.
const LINES=ROADS.map(road=>{
  const n=road.n, soft=(v,w)=>v.map((_,i)=>{
    let sum=0; for(let j=-w;j<=w;j+=4) sum+=v[road.closed?((i+j)%n+n)%n:clamp(i+j,0,n-1)];
    return sum/(Math.floor(w/2)+1);
  });
  const bend=soft(Array.from(road.turn),24), wide=soft(bend,80);
  return Float32Array.from(bend,(k,i)=>clamp((k*1.6-wide[i])*190,-1,1));
});
const read=(row,road,s)=>row[road.closed?((Math.round(s)%road.n)+road.n)%road.n:clamp(Math.round(s),0,road.n-1)];

// `only` sends the driver down one shortcut at every chance and past the others.
export function pilot(index=0,only=0){
  const who=RIVALS[index%RIVALS.length];
  let hop=0, plan={};
  const chance=(k,lap)=>{ const n=sin(index*12.9898+k*78.233+lap*37.719)*43758.5; return n-Math.floor(n); };
  return r=>{
    if(r.tick<0) return packInput(0,{gas:r.tick>-20-index*3});
    const road=ROADS[r.road], line=LINES[r.road], v=Math.max(8,r.v), s=r.s;
    const reach=7+v*.42;
    // Pick a lane: the racing line, plus this driver's own habits.
    let target=0;
    {
      const w=at=>Math.min(read(road.wl,road,at),read(road.wr,road,at),12)-2.2;
      target=read(line,road,s+reach)*w(s+reach)*.72+who.lane*2.4;
      const lim=w(s+reach); target=clamp(target,-lim,lim);
    }
    let turnOff=0; // where the chosen shortcut leaves
    if(!r.road){
      // Shortcuts, when the nerve and the tank allow.
      for(let k=1;k<ROADS.length;k++){
        const b=ROADS[k], gap=b.from-s;
        if(gap>-2 && gap<135){
          const key=k+":"+r.lap;
          plan[key]??=only?k===only&&forkOpen(r,k):forkOpen(r,k) && chance(k,r.lap)<who.bold*(k===PASSAGE?(r.lap===LAPS?.8:.4):.55) && (k!==1 || r.tank>.3);
          target=plan[key]?b.out:clamp(target,b.side<0?-4:-9,b.side>0?4:9);
          if(plan[key]) turnOff=b.from-1;
        }
        if(s>b.to-30 && s<b.to+20) target=clamp(target,-7,7);
      }
      if(s>CHASM.from-62 && s<CHASM.to){
        const next=CHASM.slabs.find(q=>s+v*.3<q.s+q.half-1);
        target=who.bold>.75 && next && !r.wind ? slabX(next,r.tick+Math.max(0,(next.s-next.half-s)/v*60),r.lap) : -8.2;
      }
      if(r.lap===LAPS) for(const c of COLLAPSE) if(s>c.from-120 && s<c.to+2)
        target=c.x0>-50 ? (c.x0-read(main.wl,main,c.from+10))/2 : (c.x1+read(main.wr,main,c.from+10))/2;
      if(r.lap>1){
        // Keep to the clear side of every ram, and let the nearest one decide.
        for(let i=FISTS.length-1;i>=0;i--){
          const f=FISTS[i], d=f.s-s, clear=f.half+2.2;
          if(d>-4 && d<64) target=f.x>0?Math.min(target,f.x-clear):Math.max(target,f.x+clear);
        }
        const b=r.bolt;
        if(b.hit>r.tick && Math.abs(target-b.x)<4.6 && b.s>s) target=b.x>0?b.x-5.4:b.x+5.4;
      }
      const room=side=>Math.min(read(side,main,s),read(side,main,turnOff>s?Math.min(turnOff,s+v*.35):s+v*.35))-2.1;
      target=clamp(target,-room(main.wl),room(main.wr));
    }else target=clamp(target,-3.4,3.4);
    // Aim, then add what the corner itself needs.
    const near=read(road.turn,road,s+v*.1), far=read(road.turn,road,s+v*.45);
    const hold=near*v*(1-read(road.carry,road,s));
    const aim=clamp((target-r.x)/reach,-.62,.62)-r.wind/v;
    const need=hold+(aim-r.th)*(r.drift?3.4:4.2);
    const cap=1.36-.44*Math.min(1,v/52);
    // Long bends are worth a drift. Hold it until the sparks turn, or the road straightens.
    const long=Math.abs(near)>.013 && Math.abs(far)>.013 && near*far>0 && Math.abs(near)*v*(1-read(road.carry,road,s))>.6;
    if(!r.drift && !hop && long && v>24 && r.h===0) hop=near>0?1:-1;
    if(hop && r.drift && (Math.abs(far)<.006 || far*hop<0 || r.slide>TIERS[2]+20)) hop=0;
    if(hop && !r.drift && (Math.abs(near)<.008 || near*hop<0)) hop=0;
    let steer;
    if(r.drift){
      const lean=need*r.drift-1;
      if(lean<-.9) hop=0; // the drift is carrying us too far in: let go
      steer=r.drift*clamp(lean>0?lean/.62:lean/.52,-1,1);
    }else steer=hop && r.h===0 && !r.drift ? hop : clamp(need/cap,-1,1);
    // Ease off when the corner asks for more than the tyres have.
    let sharp=0;
    for(let d=6;d<v*1.15;d+=6) sharp=Math.max(sharp,Math.abs(read(road.turn,road,s+d))*(1-read(road.carry,road,s+d))/(1+d*.012));
    const limit=(1.3/Math.max(.012,sharp))*.97*who.skill+5;
    const leaving=turnOff>s && turnOff-s<80; // no boosting into a turn-off
    const brake=v>limit+7 && !r.boost, gas=v<limit+3 && !(leaving && v>47);
    const gapSoon=ROADS[r.road].gaps.some(([a,b])=>s>a-70 && s<b);
    const clear=sharp*v<.6;
    const boost=gas && !leaving && (gapSoon && r.road===1 || r.road===PASSAGE && s<60 || clear && r.tank>(gapSoon?.05:.5) || r.burning && r.tank>.08 && clear);
    const trick=r.air===14 && r.h>1 && who.bold>.45;
    return packInput(steer,{gas,brake,hop:!!hop||trick,boost});
  };
}

// Drives a whole race alone. Used by the tests and to check every road is open.
export function soloRun(index=0,only=0,limit=60*60*9){
  const r=racer(), think=pilot(index,only), inputs=[], log=[];
  while(!r.done && inputs.length<limit){
    const input=think(r);
    inputs.push(input);
    advance(r,input);
    for(const e of r.events) if(!["crystal","gate","hop"].includes(e)) log.push([e,r.tick,r.lap,Math.round(progress(r)),r.road]);
  }
  return {r,inputs,log};
}

// The pack: rivals keep out of each other's way, get shoved by the player,
// and quietly ease off or press on to keep the race close.
export function createPack(){
  const pack=RIVALS.map((who,i)=>{
    const r=racer(i<7?i:i+1);
    return {...who,r,think:pilot(i),shove:0};
  });
  function step(player){
    const mine=distance(player);
    for(const k of pack){
      const r=k.r;
      if(!r.done){
        advance(r,k.think(r));
        if(r.tick>0 && !r.fall){
          // Each rival likes to run a set way ahead of or behind the player,
          // by ability. The leaders come within reach towards the end.
          const spot=(k.skill-.925)*3600, close=clamp((LAPS*LENGTH-mine)/LENGTH,.55,1);
          const lead=distance(r)-mine-(spot>0?spot*close:spot);
          const ease=lead>0?-Math.min(.2,lead/900):Math.min(.012,-lead/9000);
          r.v+=r.v*ease*(k.skill)/60*1.6;
        }
      }
    }
    if(player.tick<=0) return;
    const all=[...pack.map(k=>k.r)];
    for(let i=0;i<all.length;i++){
      const a=all[i];
      if(a.done || a.fall) continue;
      const nudge=(b,strong)=>{
        if(a.road!==b.road || b.fall) return;
        const d=a.s-b.s, q=a.x-b.x;
        if(Math.abs(d)<4.4 && Math.abs(q)<2.6 && Math.abs(a.h-b.h)<2){
          // Shouldered aside at a pace you can see, and never through the wall on that side.
          const road=ROADS[a.road], side=q>=0?1:-1, push=Math.min(strong?.6:.3,(2.6-Math.abs(q))*(strong?.5:.22)), room=edge(a,road,side)-1.4;
          if(a.x*side<room) a.x=side*Math.min(room,a.x*side+push);
          // Nose to tail nobody drives through anybody: the one behind waits, the one in front is hurried along.
          if(Math.abs(q)<1.9){ if(d>0) a.v=Math.max(a.v,Math.min(b.v+(strong?3:1),a.v+(strong?4:.4))); else a.v=Math.min(a.v,Math.max(b.v-2,a.v-(strong?3:.8))); }
          if(strong) return true;
        }
      };
      if(nudge(player,true)) pack[i].shove=14;
      for(let j=0;j<all.length;j++) if(j!==i) nudge(all[j],false);
      if(pack[i].shove) pack[i].shove--;
    }
  }
  return {pack,step};
}
