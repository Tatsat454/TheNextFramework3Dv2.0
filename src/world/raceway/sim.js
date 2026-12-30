import { course, sample, HALF_WIDTH, COURSE } from "./course.js";

// One racer is a distance, a lane and a few timers. Runs advance in fixed ticks
// from recorded inputs alone, which is what makes ghosts, share links, server
// checks and (later) online opponents all speak the same small language.
export const TICK=1/60;
export const MAX_TICKS=180*60;
const EDGE=HALF_WIDTH-1.35;
const BRAKE=16, BOOST=32;

export const packInput=(steer,brake,boost)=>
  Math.max(-7,Math.min(7,Math.round(steer*7)))+7 | (brake?BRAKE:0) | (boost?BOOST:0);

export function racer(){
  return {tick:0,s:0,x:0,v:0,vx:0,steer:0,h:0,vh:0,charge:.25,flow:0,surge:0,
    on:false,boosting:false,scrape:0,pad:0,gate:0,splits:[],time:0,done:false,lit:0};
}

const toward=(a,b,k)=>a+(b-a)*k;

export function advance(r,input){
  if(r.done) return r;
  const dt=TICK, wanted=(input&15)-7;
  const bend=sample(course.bend,r.s), grade=sample(course.grade,r.s);
  const airborne=r.h>0;
  r.tick++;
  r.steer=toward(r.steer,wanted/7,.17);

  r.on=!airborne && Math.abs(r.x-sample(course.line,r.s))<1.45;
  if(r.on) r.lit++;
  r.flow=Math.max(0,Math.min(1,r.flow+(r.on?dt/2.2:airborne?0:-dt/1.1)));
  r.boosting=!!(input&BOOST) && r.charge>0 && !(input&BRAKE);
  r.charge=Math.max(0,Math.min(1,r.charge+(r.boosting?-dt/2.3:r.on?dt/(4.6-1.4*r.flow):0)));

  // The kart drives itself. Light raises the pace, boosts and pads add more.
  r.surge=Math.max(0,r.surge-dt);
  let target=41+8*r.flow+(r.boosting?17:0)+(r.surge>0?11:0);
  const braking=!!(input&BRAKE) && !airborne; // brakes need road under them
  if(braking) target=24;
  const pull=target>r.v ? (r.boosting||r.surge>0?1.9:.95) : (braking?2.3:.75);
  r.v+=(target-r.v)*pull*dt;
  if(!airborne) r.v-=grade*9*dt;

  // Corners push outward with speed. Steering has less bite in the air.
  const lateral=r.steer*18.5-bend*r.v*r.v*.165;
  r.vx=toward(r.vx,lateral,airborne?.03:.14);
  r.x+=r.vx*dt;
  r.scrape=Math.max(0,r.scrape-dt);
  if(Math.abs(r.x)>EDGE){
    const side=r.x>0?1:-1;
    if(!r.scrape){ r.v*=.93; r.flow*=.35; }
    r.scrape=.2;
    r.x=side*EDGE;
    r.vx=-side*2.4;
    r.v-=(r.v-30)*.9*dt;
  }

  const before=r.s;
  r.s+=r.v*dt;
  if(r.pad<course.pads.length && r.s>=course.pads[r.pad]){
    const at=course.pads[r.pad++];
    // The pad before the gap spans the road so nobody falls short.
    const launch=at>course.jump-60 && at<course.jump;
    if(launch || Math.abs(r.x-sample(course.line,at))<3){
      r.surge=1.05;
      r.v=Math.max(r.v+7,launch?56:0);
    }
  }
  if(before<course.jump && r.s>=course.jump){ r.vh=15.5; r.h=.01; r.v=Math.max(r.v,50); }
  if(r.h>0){
    r.vh-=25*dt;
    r.h=Math.max(0,r.h+r.vh*dt);
  }
  while(r.gate<course.gates.length && r.s>=course.gates[r.gate]){
    const over=(r.s-course.gates[r.gate])/Math.max(1,r.s-before);
    r.splits.push(Math.round((r.tick-over)*TICK*1000));
    r.gate++;
  }
  if(r.gate===course.gates.length){ r.done=true; r.time=r.splits.at(-1); }
  return r;
}

const DIGITS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
// Each change of input is one character, followed by how long it was held.
export function encode(inputs){
  let out="";
  for(let i=0;i<inputs.length;){
    let j=i;
    while(j<inputs.length && inputs[j]===inputs[i]) j++;
    out+=DIGITS[inputs[i]];
    let n=j-i-1;
    while(n>31){ out+=DIGITS[32|n&31]; n>>=5; }
    out+=DIGITS[n];
    i=j;
  }
  return out;
}
export function decode(text){
  if(typeof text!=="string" || text.length>16000) return null;
  const out=[];
  for(let i=0;i<text.length;){
    const input=DIGITS.indexOf(text[i++]);
    if(input<0 || (input&15)>14) return null;
    let n=0,shift=0,d;
    do{
      d=i<text.length?DIGITS.indexOf(text[i++]):-1;
      if(d<0 || shift>10) return null;
      n|=(d&31)<<shift; shift+=5;
    }while(d&32);
    if(out.length+n+1>MAX_TICKS) return null;
    for(;n>=0;n--) out.push(input);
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
    if(r.done) return {time:r.time,splits:r.splits,ticks:r.tick,inputs};
  }
  return null;
}

// Sam and Pip drive with the same controls as everyone else.
export const PILOTS={
  sam:{name:"Sam",color:"#7fe3ff",look:.3,wander:1.5,save:.8,rate:.0063},
  pip:{name:"Pip",color:"#ffd98a",look:.24,wander:3.1,save:.95,rate:.0047}
};
export function drive({look,wander,save,rate}){
  const r=racer(), inputs=[];
  let burn=false;
  while(!r.done && inputs.length<MAX_TICKS){
    const phase=(r.s*rate)%1, drift=(phase<.5?phase*4-1:3-phase*4)*wander;
    const goal=sample(course.line,r.s+r.v*look)+drift;
    const push=sample(course.bend,r.s+r.v*.12)*r.v*r.v*.165/18.5;
    const steer=push+(goal-r.x-r.vx*.12)*.34;
    if(r.charge>save) burn=true;
    if(r.charge<.03) burn=false;
    const input=packInput(Math.round(Math.max(-1,Math.min(1,steer))*4)/4,false,burn);
    inputs.push(input);
    advance(r,input);
  }
  return encode(inputs);
}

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
