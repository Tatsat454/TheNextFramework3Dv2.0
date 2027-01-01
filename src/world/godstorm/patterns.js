// Every attack, as data. Zeus flies on a wall around the Titan, so a danger
// zone is a shape on that wall: `lat` to the side, `y` up and down.
//
// A mark follows Zeus until `lock`, leaves the Titan at `tell` and lands at
// `duration`. The pose, the painted zone and the damage all read this clock.
export const OPEN=4.8, RANGE=45, FLOOR=13, CEILING=48;
const TAU=Math.PI*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const turn=a=>a-TAU*Math.round(a/TAU);

const moves={
  boulder:{label:"Boulder",tell:1.05,flight:1.3,radius:5.2,shape:"sphere",arc:9,hp:2},
  quake:{label:"Shockwave",tell:.9,flight:.9,radius:4.6,shape:"plane"},
  fist:{label:"Stone fist",tell:.95,flight:.62,radius:5.4,shape:"column"},
  ice:{label:"Ice spears",tell:.9,flight:.78,radius:4,shape:"fan",gap:8.6,arc:0},
  blizzard:{label:"Frost prison",tell:.95,flight:.85,radius:6.2,shape:"column"},
  salvo:{label:"Lava volley",tell:.9,flight:1,radius:4.2,shape:"fan",gap:9,arc:13},
  eruption:{label:"Eruption",tell:.85,flight:.6,radius:5.6,shape:"column"},
  rush:{label:"Flame rush",tell:1.15,flight:.85,radius:6.6,shape:"lane"},
  ray:{label:"Aurora ray",tell:1.1,flight:1.9,radius:4.2,shape:"beam"},
  breath:{label:"Dragon breath",tell:1,flight:1.7,radius:4.4,shape:"beam"},
  wisps:{label:"Frost wisps",tell:.85,flight:.1,radius:2.7,shape:"swarm",count:5},
  embers:{label:"Living embers",tell:.8,flight:.1,radius:2.7,shape:"swarm",count:6},
  zero:{label:"Absolute zero",tell:2,flight:.75,radius:6.8,shape:"refuge"},
  nova:{label:"Supernova",tell:1.85,flight:.7,radius:6.6,shape:"refuge"},
};
export const SWEEP=1.05;

// Each row is one turn: [attack, seconds after the turn starts, options].
// `lead` marks where Zeus is heading, so turning back is the way out.
const lead=1,flat=0,upright=Math.PI/2,slant=Math.PI/4;
const scripts={
  Atlas:[[
    [["boulder",0]],
    [["quake",0]],
    [["fist",0],["fist",.85]],
    [["boulder",0],["quake",1]],
    [["fist",0],["fist",.7,{lead}],["boulder",1.4]],
  ],[
    [["quake",0],["quake",.8],["quake",1.6]],
    [["boulder",0],["boulder",.65,{lead}],["boulder",1.3]],
    [["fist",0],["fist",.55,{lead}],["fist",1.1],["quake",1.7]],
    [["boulder",0],["fist",.6,{lead}],["quake",1.2]],
  ]],
  Rime:[[
    [["ice",0,{tilt:flat}]],
    [["wisps",0]],
    [["ice",0,{tilt:flat}],["ice",.8,{tilt:upright,lead}]],
    [["ray",0]],
    [["blizzard",0],["blizzard",.9,{lead}]],
  ],[
    [["zero",0]],
    [["ice",0,{tilt:flat}],["ice",.6,{tilt:upright,lead}],["ice",1.2,{tilt:slant}]],
    [["wisps",0],["blizzard",1]],
    [["ray",0],["ray",1.5]],
    [["blizzard",0],["blizzard",.6,{lead}],["ice",1.2,{tilt:flat}]],
  ]],
  Cinder:[[
    [["salvo",0,{tilt:flat}]],
    [["eruption",0],["eruption",.55,{lead}],["eruption",1.1]],
    [["rush",0]],
    [["embers",0],["salvo",1,{tilt:upright,lead}]],
    [["breath",0]],
  ],[
    [["nova",0]],
    [["eruption",0],["eruption",.4,{lead}],["eruption",.8],["eruption",1.2,{lead}],["salvo",1.7,{tilt:flat}]],
    [["breath",0],["breath",1.3]],
    [["rush",0],["eruption",1.6],["rush",2.4,{lead}]],
    [["embers",0],["salvo",.8,{tilt:slant}],["salvo",1.5,{tilt:-slant}]],
  ]],
};
export function nextTurn(from) {
  const list=scripts[from.name][from.rage?1:0];
  return list[from.turn++%list.length].map(([kind,at,options={}])=>({kind,at,options}));
}

// Put a mark on the wall, `side` metres to the right of an angle.
function pin(s,angle,y) {
  s.angle=angle;
  s.y=clamp(y,FLOOR,CEILING);
  s.dx=Math.sin(angle);s.dz=Math.cos(angle);
  s.x=s.from.x+s.dx*s.range;
  s.z=s.from.z+s.dz*s.range;
  return s;
}
export function telegraph(from,player,kind,options={}) {
  const move=moves[kind],tempo=from.rage?.9:1;
  const s={...move,tilt:0,...options,kind,from,age:0,threat:false,range:RANGE,
    tell:move.tell*tempo,duration:(move.tell+move.flight)*tempo};
  // A leading mark aims far ahead, so it keeps reading Zeus until it is thrown.
  s.lock=s.shape==="refuge"?0:s.lead?s.tell:s.tell*.78;
  s.sweep=from.turn%2?1:-1;
  const angle=Math.atan2(player.x-from.x,player.z-from.z);
  if(s.shape!=="refuge") return pin(s,angle,player.y);
  // Far enough that standing still loses, near enough to reach at a steady pace.
  return pin(s,angle+s.sweep*14/RANGE,player.y>30?player.y-14:player.y+14);
}
export function track(s,p,dt) {
  const rest=s.duration-s.age,k=1-Math.exp(-16*dt);
  // All the way to where Zeus will be. Any less, and holding one direction
  // would outrun everything.
  const angle=Math.atan2(p.x-s.from.x,p.z-s.from.z)+(p.side||0)*rest*(s.lead||0)/s.range;
  const y=p.y+clamp((p.vy||0)*rest*(s.lead||0),-9,9);
  pin(s,s.angle+turn(angle-s.angle)*k,s.y+(y-s.y)*k);
}

export const flight=s=>clamp((s.age-s.tell)/(s.duration-s.tell),0,1);
export const beamAngle=s=>s.angle+s.sweep*SWEEP*(2*flight(s)-1);
export const lateral=(s,p)=>(p.x-s.x)*s.dz-(p.z-s.z)*s.dx;
// Fan centres, shared by the collision, the painted zone and the projectiles.
export const spread=(s,i)=>[(i-1)*(s.gap||0)*Math.cos(s.tilt),(i-1)*(s.gap||0)*Math.sin(s.tilt)];

export function danger(s,p) {
  if(s.shape==="orb") return Math.hypot(p.x-s.x,p.y-s.y,p.z-s.z)<s.radius;
  if(s.shape==="swarm") return false;
  const lat=lateral(s,p),y=p.y-s.y;
  if(s.shape==="plane" || s.shape==="beam") return Math.abs(y)<s.radius;
  if(s.shape==="column") return Math.abs(lat)<s.radius;
  if(s.shape==="refuge") return Math.hypot(lat,y)>s.radius;
  if(s.shape==="fan") return [0,1,2].some(i=>{
    const [a,b]=spread(s,i);
    return Math.hypot(lat-a,y-b)<s.radius;
  });
  return Math.hypot(lat,y)<s.radius;
}
// A beam is only dangerous as it goes past. Everything else lands once.
export function touching(s,p) {
  if(s.shape!=="beam") return danger(s,p);
  if(s.age<s.tell || !danger(s,p)) return false;
  const angle=Math.atan2(p.x-s.from.x,p.z-s.from.z);
  return Math.abs(turn(beamAngle(s)-angle))*s.range<4;
}
// Seconds until this attack would connect with a player who stays put.
export function impact(s,p) {
  if(s.shape==="orb") return Math.max(0,Math.hypot(p.x-s.x,p.y-s.y,p.z-s.z)-s.radius)/s.speed;
  if(s.shape!=="beam") return s.duration-s.age;
  const angle=turn(Math.atan2(p.x-s.from.x,p.z-s.from.z)-s.angle);
  const u=.5+s.sweep*angle/(2*SWEEP)-4/(s.range*2*SWEEP);
  const at=s.tell+u*(s.duration-s.tell)-s.age;
  return at<-.15?Infinity:Math.max(0,at);
}

const sources={boulder:[9,8],ice:[0,6],salvo:[0,6]};
export function path(s,i=1,u=flight(s),out={}) {
  const [side,rise]=sources[s.kind]||[0,0],f=s.from,[a,b]=spread(s,i);
  const mix=(from,to)=>from+(to-from)*u;
  const start=side+(s.shape==="fan"?(i-1)*8:0);
  out.x=mix(f.x+s.dz*start+s.dx*7,s.x+s.dz*a);
  out.z=mix(f.z-s.dx*start+s.dz*7,s.z-s.dx*a);
  out.y=mix(f.y+f.size*11+rise,s.y+b)+Math.sin(u*Math.PI)*(s.arc||0);
  return out;
}
export const canReturn=s=>s.kind==="boulder" && s.age>s.tell*.7;

const hints={plane:"Fly up or down",column:"Fly sideways",sphere:"Shoot it back!",lane:"Get out of the way",
  beam:"Go over it, or dash through",swarm:"Shoot them down",orb:"Shoot them down",refuge:"Get inside the ring"};
export function hint(s) {
  if(s.shape!=="fan") return hints[s.shape];
  return Math.abs(s.tilt)<.1?"Fly up or down":s.tilt>1.5?"Fly sideways":"Slip past the corner";
}
// True while Zeus is flying into a mark that was aimed ahead of him.
export function heading(s,p) {
  if(!s.lead || Math.abs(p.side||0)<4) return false;
  const angle=Math.atan2(p.x-s.from.x,p.z-s.from.z)+p.side*(s.duration-s.age)/s.range;
  return danger(s,{x:s.from.x+Math.sin(angle)*s.range,y:p.y,z:s.from.z+Math.cos(angle)*s.range});
}
export function warning(shots,p) {
  const next=shots.filter(s=>s.shape!=="orb").sort((a,b)=>impact(a,p)-impact(b,p))[0];
  if(next?.shape==="refuge" && danger(next,p)) {
    const turnTo=Math.atan2(next.y-p.y,lateral(next,p)*-1);
    return {text:next.label+" · Get inside the ring "+"→↗↑↖←↙↓↘"[(Math.round(turnTo/(Math.PI/4))+8)%8],danger:true};
  }
  if(next && heading(next,p)) return {text:next.label+" · Turn back!",danger:true};
  if(next) return {text:next.label+" · "+hint(next),danger:danger(next,p) || next.shape==="swarm"};
  return shots.length?{text:hints.orb,danger:true}:null;
}
// The attack the Titan is acting out. Finish one throw before starting the next.
export function acting(shots) {
  const timed=shots.filter(s=>s.shape!=="orb");
  return timed.find(s=>s.age>=s.tell && (s.age-s.tell<.3 || s.shape==="beam" || s.kind==="rush")) ||
    timed.filter(s=>s.age<s.tell).sort((a,b)=>(a.tell-a.age)-(b.tell-b.age))[0] || timed.at(-1) || null;
}
