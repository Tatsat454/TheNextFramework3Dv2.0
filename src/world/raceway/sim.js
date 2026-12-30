import {
  COURSE, LAPS, LENGTH, ROADS, main, branches, GATES, PADS, CRYSTALS, CHASM, FISTS, COLLAPSE,
  WINDS, STRIKES, PASSAGE_WALL, LANE, inside, wrap
} from "./track.js";

// One kart is a road, a distance along it, an offset across it and a heading.
// Runs advance in fixed ticks from recorded inputs alone, which is what makes
// ghosts, challenge links, server checks and (later) online racers all speak
// the same small language. Only + - * / and square roots happen in a tick, so
// every browser and the server agree on the result to the last bit.
export const TICK=1/60;
export const COUNTDOWN=180;
export const MAX_TICKS=12*60*60;
export const GAS=16, BRAKE=32, HOP=64, BOOST=128;
export const TOP=41, KART=1.15, GRAVITY=27;
export const TIERS=[34,78,136]; // ticks of drift for each spark colour
export const packInput=(steer,{gas,brake,hop,boost}={})=>
  Math.max(-7,Math.min(7,Math.round(steer*7)))+7 | (gas?GAS:0) | (brake?BRAKE:0) | (hop?HOP:0) | (boost?BOOST:0);

const PI=3.141592653589793;
export function sin(a){
  while(a>PI) a-=2*PI;
  while(a<-PI) a+=2*PI;
  if(a>PI/2) a=PI-a; else if(a<-PI/2) a=-PI-a;
  const q=a*a;
  return a*(1-q/6*(1-q/20*(1-q/42*(1-q/72))));
}
export const cos=a=>sin(a+PI/2);
const hash=n=>{ n=Math.imul(n^(n>>>15),0x2c1b3c6d); n=Math.imul(n^(n>>>12),0x297a2d39); return ((n^(n>>>15))>>>0)/4294967296; };
const at=(road,key,s)=>{
  const v=road[key], i=s<0?0:s|0, k=s-i;
  if(road.closed) return v[i%road.n]*(1-k)+v[(i+1)%road.n]*k;
  const a=i<road.n?i:road.n-1, b=a+1<road.n?a+1:a;
  return v[a]*(1-k)+v[b]*k;
};

// Look-ups by metre, so a tick never searches a list.
const perMetre=list=>ROADS.map((road,k)=>{
  const row=new Int16Array(road.n).fill(-1);
  list.forEach((item,i)=>{ if(item.road===k) for(const o of [0,1]) if(row[item.s+o]===-1){ row[item.s+o]=i; break; } });
  return row;
});
const crystalAt=perMetre(CRYSTALS);
const padAt=ROADS.map((road,k)=>PADS.map((p,i)=>({...p,i})).filter(p=>p.road===k));

// The player lines up eighth of twelve.
export const GRID=slot=>[Math.floor(slot/2)*7+(slot%2)*3.5,slot%2?-4.2:4.2];
export function racer(slot=7){
  const [start,lane]=GRID(slot);
  return {tick:-COUNTDOWN,lap:1,road:0,s:wrap(LENGTH-9-start),x:lane,th:0,v:0,steer:0,h:0,vh:0,air:0,
    drift:0,slide:0,trick:0,boost:0,force:0,tank:.35,stun:0,fall:0,shield:0,revs:0,spin:0,held:0,
    gate:GATES.length,splits:[],time:0,done:false,crossed:0,scrape:0,bump:0,wall:0,wind:0,
    safeRoad:0,safeS:wrap(LENGTH-9-start),got:new Int32Array(CRYSTALS.length).fill(-9999),
    crumble:new Int32Array(COLLAPSE.length),bolt:{hit:-1,road:0,s:0,x:0},events:[]};
}
// How far round the lap a kart is, whichever way it went.
export const progress=r=>{
  const road=ROADS[r.road];
  return r.road?road.from+Math.min(1,r.s/(road.n-1))*(road.to-road.from):r.s;
};
// The grid sits behind the line, so distance before the first crossing is negative.
export const distance=r=>(r.lap-1)*LENGTH+progress(r)-(!r.crossed && progress(r)>LENGTH/2 ? LENGTH : 0);

// ---- The storm, as functions of time ---------------------------------------
export const RIDER=4, PASSAGE=2;
export const forkOpen=(r,k)=>k!==RIDER || r.lap>1;
export function gust(tick,lap){
  if(lap<2 || tick<0) return 0;
  const t=tick%480, dir=hash((tick/480|0)+17)>.5?1:-1;
  if(t<150) return 0;
  const swell=t<200?(t-150)/50:t>400?(480-t)/80:1;
  return dir*swell*(lap>2?7.4:5);
}
export const gustComing=(tick,lap)=>lap>1 && tick>0 && tick%480>60 && tick%480<150 ? (hash((tick/480|0)+17)>.5?1:-1) : 0;
export function slabX(slab,tick,lap){
  // They drift on lap two and really slide on lap three, but the middle of the road always has stone under it.
  if(lap<2) return slab.x-1.6;
  const t=((tick/200+slab.phase)%4+4)%4, k=t<2?t-1:3-t; // there and back again
  return slab.x-1.5+k*(1.5-.5*k*k)*slab.swing*(lap>2?.8:.42);
}
const FIST=250;
// 0 raised, up to 1 on the floor. `shake` is the warning before it drops.
export function fist(f,tick,lap){
  if(lap<2) return {down:0,shake:0,t:0};
  const t=((tick+f.phase)%FIST+FIST)%FIST;
  return {t,shake:t>110&&t<165?1:0,down:t<165?0:t<172?(t-165)/7:t<214?1:(FIST-t)/36};
}
export const COLLAPSE_WARNING=80;
export const collapsed=(r,i)=>r.crumble[i]>0 && r.tick-r.crumble[i]>COLLAPSE_WARNING;

// Two wheels on the stone are enough to stay up, and a kart is long enough to bridge the cracks between slabs.
const GRIP=.8, SPAN=2.1;
export function ground(r){
  const road=ROADS[r.road], s=r.s;
  for(const [a,b] of road.gaps) if(s>a && s<b) return false;
  if(r.road) return true;
  if(s>CHASM.from && s<CHASM.to){
    if(r.x<CHASM.ledge+GRIP) return true;
    for(const slab of CHASM.slabs){
      const dx=r.x-slabX(slab,r.tick,r.lap);
      if(s>slab.s-slab.half-SPAN && s<slab.s+slab.half+SPAN && dx<slab.wide+GRIP && dx>-slab.wide-GRIP) return true;
    }
    return false;
  }
  if(r.lap===LAPS) for(let i=0;i<COLLAPSE.length;i++){
    const c=COLLAPSE[i];
    if(s>c.from && s<c.to && r.x>c.x0+GRIP && r.x<c.x1-GRIP && collapsed(r,i)) return false;
  }
  return true;
}
// Half the drivable width on one side. A closed fork closes up.
export function edge(r,road,side,s=r.s){
  const w=at(road,side<0?"wl":"wr",s);
  if(road!==main || r.lap>1) return w;
  const b=branches[RIDER-1];
  if(side===b.side && s>b.from-60 && s<=b.from+1) return Math.min(w,8.5);
  return w;
}
// Where a road narrows, the nose meets the wall before the middle does. A sudden step is a fork, with a divider of its own.
const clearWidth=(r,road,side,s=r.s)=>{
  const here=edge(r,road,side,s), soon=edge(r,road,side,s+2.2);
  return soon<here && here-soon<1.6 ? soon : here;
};
const openEdge=(road,side,s)=>{
  for(const [a,b,k] of road.open) if(k===side && s>a && s<b) return true;
  return false;
};
const overGap=(road,s)=>{
  for(const [a,b] of road.gaps) if(s>a-1 && s<b+1) return true;
  return false;
};
const magnetic=(road,s)=>{
  for(const [a,b] of road.magnet) if(s>a && s<b) return true;
  return false;
};
// Where the road splits, a wedge parts the traffic: [its middle, half its width with room for a kart].
const NOSE=ROADS.map((b,k)=>{
  if(!k) return null;
  const w=(b.side<0?main.wl:main.wr)[b.from+2], far=b.out*b.side-LANE;
  return [(w+far)/2,(far-w)/2+KART];
});
// How far the bodywork reaches sideways from its middle: little when it runs straight, a lot when it points at the
// wall or hangs its tail out in a drift.
function girth(r){
  const a=r.th+r.drift*.44, c=cos(a), n=sin(a), cc=c<0?-c:c, nn=n<0?-n:n;
  return Math.max(1.36*cc+1.7*nn, .6*cc+2.59*nn);
}
const KERB=.95; // a kerb this wide lies between the edge of the road and the wall
// Where two roads run side by side they share one wall, and there is less room for the kerb.
const BESIDE=32;
const beside=(road,side,s)=>{
  if(road!==main) return s<BESIDE && side===-road.side || s>road.n-1-BESIDE && side===-road.joinSide;
  for(const b of branches) if(s>b.from && s<b.from+BESIDE && side===b.side || s>b.to-BESIDE && s<b.to && side===b.joinSide) return true;
  return false;
};
// How close to the edge the middle of the kart can come before some part of it meets the wall.
const berth=(r,road,side)=>beside(road,side,r.s)?Math.max(KART+.6,girth(r)+.2):Math.max(KART,girth(r)-KERB);
export const WEDGE=10; // metres of it before the split
const PART=5; // and the kart starts moving over this far ahead of its tip, so its flank clears the point
const HOLES=COLLAPSE.map(c=>[c.from-60,c.to]);
const UNSAFE=[...main.gaps.map(([a,b])=>[a-150,b+10]),[CHASM.from-16,CHASM.to+8],...COLLAPSE.map(c=>[c.from-12,c.to+8])];

function drop(r){
  r.fall=1; r.drift=0; r.slide=0; r.boost=0; r.trick=0;
  r.events.push("fall");
}
function rescue(r){
  r.road=r.safeRoad; r.s=r.safeS;
  // Come back in line with whatever holds: the ledge along the chasm, the sound half of a broken road.
  r.x=0;
  if(!r.road){
    if(r.s>CHASM.from-70 && r.s<CHASM.to) r.x=-7;
    if(r.lap===LAPS) for(const c of COLLAPSE) if(r.s>c.from-70 && r.s<c.to) r.x=c.x0>-50?-3.5:3.5;
  }
  r.th=0; r.v=18; r.h=2.6; r.vh=0; r.air=1; r.fall=0; r.stun=0;
  r.boost=40; r.force=10; r.shield=130; r.steer=0;
  r.events.push("rescue");
}
const kick=(r,ticks,force=14)=>{ r.boost=Math.max(r.boost,ticks); r.force=Math.max(r.force,force); };

export function advance(r,input){
  if(r.done) return r;
  const dt=TICK;
  r.events.length=0;
  r.tick++;
  const wanted=((input&15)-7)/7, gas=!!(input&GAS), brake=!!(input&BRAKE), hop=!!(input&HOP), hopped=hop && !(r.held&HOP);
  r.held=input;
  if(r.tick<=0){
    // Rev in the last second for a flying start. Too early and the tyres spin.
    r.revs=gas?r.revs+1:0;
    if(r.tick===0){
      if(r.revs>6 && r.revs<58){ kick(r,60,13); r.events.push("start"); }
      else if(r.revs>100) r.spin=26;
    }
    return r;
  }
  if(r.shield) r.shield--;
  if(r.scrape) r.scrape--;
  if(r.bump) r.bump--;
  if(r.fall){
    r.h+=r.vh*dt; r.vh-=30*dt; r.fall++;
    if(r.fall>52) rescue(r);
    return r;
  }
  let road=ROADS[r.road];
  const before=progress(r), s=r.s;
  const turn=at(road,"turn",s), slope=at(road,"ty",s), up=at(road,"uy",s), crest=at(road,"crest",s), carry=at(road,"carry",s);
  const mag=magnetic(road,s), flying=r.h>0, riding=flying && r.road===RIDER && s>road.gaps[0][0]; // carried by the updraft

  // ---- Steering and drifting
  if(r.stun) r.stun--;
  const steer=r.stun?0:wanted;
  r.steer+=(steer-r.steer)*(flying?.1:.2);
  if(hopped && !r.stun){
    if(!flying && !r.drift){ r.vh=3.4; r.h=.02; r.air=0; r.events.push("hop"); }
    else if(flying && r.air>12 && !r.trick){ r.trick=1; r.events.push("trick"); }
  }
  if(!hop || r.v<15 || brake || r.stun){
    if(r.drift){
      const tier=TIERS.filter(t=>r.slide>=t).length;
      if(tier && !r.stun){ kick(r,[0,34,58,92][tier],[0,12,14,16][tier]); r.events.push("turbo"+tier); }
      r.drift=0; r.slide=0;
    }
  }else if(!r.drift && !flying && (wanted>.3||wanted<-.3)) r.drift=wanted>0?1:-1;
  const v=r.v, pace=v>52?1:v/52;
  let yaw;
  if(r.drift){
    const lean=r.steer*r.drift;
    yaw=r.drift*(lean>0?1+lean*.62:1+lean*.52);
    if(!flying) r.slide+=lean>.2?1.25:lean>-.4?1:.55;
  }else yaw=r.steer*(1.36-.44*pace)*(v<9?v/9:1);
  if(flying) yaw*=.45;
  const c=cos(r.th), n=sin(r.th), squeeze=1-turn*r.x;
  const ds=v*c/(squeeze<.35?.35:squeeze)*dt;
  r.th+=yaw*dt-(riding?r.th*2.2*dt:turn*ds*(flying?1:1-carry)); // the updraft turns with the rings
  if(!r.drift && steer<.1 && steer>-.1) r.th-=r.th*1.5*dt; // let go and the kart straightens up
  if(r.th>PI) r.th-=2*PI; else if(r.th<-PI) r.th+=2*PI;

  // ---- Speed
  if(input&BOOST && r.tank>0 && !r.stun && gas){
    r.tank=Math.max(0,r.tank-dt/2.1);
    kick(r,3,15);
    if(!(r.burning)) r.events.push("burn");
    r.burning=1;
  }else r.burning=0;
  let target=gas&&!r.stun?TOP-(r.drift?1.6:0):0;
  if(r.spin){ r.spin--; target=6; }
  if(r.boost){ r.boost--; target=TOP+r.force; if(!r.boost) r.force=0; }
  if(brake && !flying && !r.boost) r.v-=(r.v>0?36:12)*dt;
  else if(target>v) r.v+=(r.boost?52:21*(1-v/(target*1.12)))*dt;
  else r.v-=(gas||flying?(v-target)*.85:6+v*.35)*dt;
  if(r.v<-9) r.v=-9;
  if(!gas && !brake && r.v<.4 && r.v>-.4) r.v=0;
  r.v-=8.5*slope*(c<0?-1:1)*dt*(r.v>4?1:0);

  // ---- Moving along and across the road
  r.s+=ds;
  r.x+=v*n*dt;
  if(riding) r.x-=r.x*.9*dt;
  r.wind=0;
  if(!r.road && !mag && inside(WINDS,r.s) && !(r.lap===LAPS && inside(HOLES,r.s))){
    r.wind=gust(r.tick,r.lap);
    r.x+=r.wind*(flying?1.35:1)*dt;
  }

  // ---- Leaving and joining roads
  if(!r.road){
    for(let k=1;k<ROADS.length;k++){
      const b=ROADS[k], [nose,half]=NOSE[k];
      if(r.s>b.from-WEDGE-PART && r.s<b.from+1.5 && s<b.from+1.5){
        const past=Math.min(WEDGE,r.s-b.from+WEDGE), body=Math.max(1.4,girth(r)), reach=past<0?body*(past+PART)/PART:body+(half-KART)*past/WEDGE, off=r.x*b.side-nose;
        if(off<reach && off>-reach) r.x=b.side*(nose+(off<0||!forkOpen(r,k)?-reach:reach)); // while the way is shut there is only one side to pass on
      }
      if(s<b.from && r.s>=b.from && r.s<b.from+6 && r.x*b.side>nose && forkOpen(r,k)){
        r.road=k; r.s-=b.from; r.x-=b.out; road=b;
        r.events.push("branch"); break;
      }
      if(s>b.to && r.s<=b.to && r.s>b.to-6 && r.x*b.joinSide>(b.back*b.joinSide-6)){ r.s=b.to; r.v=0; } // no driving back in
    }
  }else if(r.s>=road.n-1){
    r.s=road.to+(r.s-road.n+1); r.x+=road.back; r.road=0; road=main;
    r.events.push("merge");
  }else if(r.s<0){
    r.s=road.from+r.s; r.x+=road.out; r.road=0; road=main;
  }
  if(r.road===PASSAGE && r.lap<LAPS && !r.wall && s<PASSAGE_WALL && r.s>=PASSAGE_WALL){
    r.wall=r.tick;
    if(!r.boost) r.v*=.22; // it gives way in the end, but only speed breaks it cleanly
    r.events.push("smash");
  }

  // ---- Edges
  const side=r.x<0?-1:1, wide=clearWidth(r,road,side), over=r.x*side-wide, room=berth(r,road,side);
  if(over>-room){
    // An open edge lets you off, except while a kart is still shielded, in mid-jump, or with its flank about to meet the end of the next wall.
    if(!mag && !r.shield && openEdge(road,side,r.s) && !overGap(road,r.s) && (over>.5 || openEdge(road,side,r.s+9))){
      if(over>.5 && !flying || over>2.5){ r.h=Math.min(r.h,-.01); r.vh=0; drop(r); return r; }
    }else{
      // A wall holds at any height, so no jump can clear it. Where the road narrows it carries the kart in with it.
      const hit=v*n*side, was=clearWidth(r,road,side,s), closing=r.s>s&&r.s-s<4&&was>wide?was-wide:0;
      if(over-closing>1.6){ drop(r); return r; } // already out past an open edge where this wall begins: a fall, not a way back in
      r.x=side*Math.max(wide-room,r.x*side-.3-closing-(hit>0?hit*dt:0));
      if(hit>0){
        r.v-=hit*(hit>9?.62:.3);
        r.th*=-.22;
        if(hit>9){ r.bump=16; r.events.push("bump"); r.drift=0; r.slide=0; }
      }
      r.v-=(r.v>24?(r.v-24)*.7:0)*dt;
      r.scrape=8;
    }
  }

  // ---- Up and down
  const solid=ground(r), lift=mag?-60:-GRAVITY*up-v*v*crest;
  // The ramp throws everyone the same way, even a kart that has just skipped off the crest before it.
  if(solid && r.h<1.5 && r.v>12) for(const [a,,power] of road.gaps) if(s<a-1 && r.s>=a-1){ r.h=r.h>.01?r.h:.01; r.vh=power; r.air=0; r.events.push("jump"); }
  if(r.h>0 || !solid || (lift>7 && v>22 && !mag)){
    if(road===ROADS[RIDER] && !solid) r.vh+=((1.6-r.h)*16-r.vh*5)*dt; // carried by the updraft
    else r.vh+=(solid && r.h<=0 ? Math.max(0,lift) : lift)*dt;
    r.h+=r.vh*dt;
    r.air++;
    if(r.h<=0){
      if(solid && r.h>-1.2){
        if(r.air>14) r.events.push("land");
        if(r.trick){ kick(r,46,13); r.events.push("flair"); }
        r.h=r.h<-.15?r.h:0; r.vh=0; r.air=0; r.trick=0;
      }else if(r.h<-1.2){ drop(r); return r; }
    }
  }else{ r.h=r.h<-.15?r.h+.15:0; r.vh=0; r.air=0; } // clipped the lip: climb on to it, not a sudden pop

  // ---- Things on the road
  if(r.h<1.2) for(const p of padAt[r.road]) if(r.s>p.s-2.5 && r.s<p.s+3.5 && r.x>p.x-2.9 && r.x<p.x+2.9){
    if(r.boost<40){ kick(r,54,14); r.v=Math.max(r.v,46); r.events.push("pad"); }
  }
  for(let o=-1;o<2;o++){
    const cell=(r.s|0)+o, i=cell>=0&&cell<road.n?crystalAt[r.road][cell]:-1;
    if(i>=0 && r.h<3 && r.tick-r.got[i]>600 && r.x-CRYSTALS[i].x<2 && CRYSTALS[i].x-r.x<2){
      r.got[i]=r.tick; r.tank=Math.min(1,r.tank+.085); r.events.push("crystal");
    }
  }
  if(!r.road && !r.shield && r.lap>1){
    for(const f of FISTS){
      const d=r.s-f.s, q=r.x-f.x;
      if(d<f.half+1.2 && d>-f.half-1.2 && q<f.half+.9 && q>-f.half-.9){
        const {down,t}=fist(f,r.tick,r.lap);
        if(down>.6){
          if(t<176 && !r.stun){ r.stun=44; r.v*=.25; r.events.push("crush"); }
          else if(r.v>10){ r.v=8; r.bump=16; r.events.push("bump"); }
          r.x+=(q<0?-1:1)*16*dt;
          if(d<0 && r.s-ds<f.s) r.s=Math.min(r.s,f.s-f.half-1.1);
        }
      }
    }
    const beat=r.lap>2?150:230, b=r.bolt;
    if(r.tick%beat===0){
      const ahead=r.s+Math.max(16,r.v*1.5);
      // Never on the approach to a falling stretch: the lane that holds has to stay open.
      if(ahead<LENGTH && inside(STRIKES,ahead) && !(r.lap===LAPS && COLLAPSE.some(c=>ahead>c.from-60 && ahead<c.to+6))){
        const lane=hash(r.tick)*1.5-.75, w=lane<0?at(main,"wl",ahead):at(main,"wr",ahead);
        b.hit=r.tick+84; b.s=ahead; b.x=lane*Math.min(w,9); b.road=0;
      }
    }
    if(b.hit===r.tick){
      const d=r.s-b.s, q=r.x-b.x;
      if(d*d+q*q<13 && !r.stun){ r.stun=46; r.v*=.4; r.tank*=.6; r.events.push("zap"); }
      r.events.push("strike");
    }
  }

  // ---- Gates and laps
  if(!r.road && r.s>=LENGTH){
    r.s-=LENGTH;
    if(r.gate===GATES.length){
      r.gate=0;
      if(!r.crossed) r.crossed=1; // rolling off the grid opens lap one
      else{
        const overrun=ds>0?r.s/ds:0, total=Math.round((r.tick-overrun)*TICK*1000);
        r.splits.push(total-r.splits.reduce((a,b)=>a+b,0));
        r.lap++; r.events.push("lap");
        if(r.lap>LAPS){ r.done=true; r.lap=LAPS; r.time=total; return r; }
      }
    }else r.events.push("missed");
  }else if(r.s<0) r.s+=LENGTH;
  const now=progress(r);
  if(r.gate<GATES.length && before<GATES[r.gate]+60 && now>=GATES[r.gate] && now<GATES[r.gate]+90){ r.gate++; r.events.push("gate"); }
  if(r.lap===LAPS && r.crossed) for(let i=0;i<COLLAPSE.length;i++)
    if(!r.crumble[i] && now>COLLAPSE[i].from-190 && now<COLLAPSE[i].to){ r.crumble[i]=r.tick; r.events.push("crumble"); }

  if(r.h===0 && solid && r.v>8){
    const gaps=road.gaps;
    if(r.road?!gaps.length || r.s>gaps[0][1]+6:!inside(UNSAFE,r.s)){ r.safeRoad=r.road; r.safeS=r.s; }
  }
  return r;
}

const DIGITS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const MAX_RUN=60000;
// Each change of input is two characters, followed by how long it was held.
export function encode(inputs){
  let out="";
  for(let i=0;i<inputs.length;){
    let j=i;
    while(j<inputs.length && inputs[j]===inputs[i]) j++;
    out+=DIGITS[inputs[i]>>4]+DIGITS[inputs[i]&15];
    let n=j-i-1;
    while(n>31){ out+=DIGITS[32|n&31]; n>>=5; }
    out+=DIGITS[n];
    i=j;
  }
  return out;
}
export function decode(text){
  if(typeof text!=="string" || text.length>MAX_RUN) return null;
  const out=[];
  for(let i=0;i<text.length;){
    const high=DIGITS.indexOf(text[i++]), low=i<text.length?DIGITS.indexOf(text[i++]):-1;
    if(high<0 || high>15 || low<0 || low>14) return null;
    let n=0,shift=0,d;
    do{
      d=i<text.length?DIGITS.indexOf(text[i++]):-1;
      if(d<0 || shift>15) return null;
      n|=(d&31)<<shift; shift+=5;
    }while(d&32);
    if(out.length+n+1>MAX_TICKS) return null;
    for(;n>=0;n--) out.push(high<<4|low);
  }
  return out;
}

// The only source of truth for a time: run the inputs again.
export function replay(text){
  const inputs=decode(text);
  if(!inputs) return null;
  const r=racer();
  for(const input of inputs){
    advance(r,input);
    if(r.done) return {time:r.time,splits:r.splits,inputs};
  }
  return null;
}

export const ordinal=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
export const clock=ms=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,"0")}.${String(Math.floor(ms/10)%100).padStart(2,"0")}`;

// A challenge link carries the friend's name and their whole run.
export const cleanName=name=>String(name??"").normalize("NFC").replace(/[^\p{L}\p{N} ._'-]/gu,"").replace(/\s+/g," ").trim().slice(0,14);
export function challengeHash(name,run){
  return "#"+new URLSearchParams({race:COURSE,from:cleanName(name)||"A friend",run});
}
export function readChallenge(hash){
  const q=new URLSearchParams(String(hash).replace(/^#/,""));
  if(q.get("race")!==COURSE) return null;
  const result=replay(q.get("run"));
  return result && {name:cleanName(q.get("from"))||"A friend",run:q.get("run"),...result};
}
