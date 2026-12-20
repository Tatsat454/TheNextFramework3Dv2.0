// Times are simulation seconds. The snapshot at the beginning of a tell is
// shared by the animation, warning and collision code. No tracking after that.
export const OPEN=3.7;
const moves={
  boulder:{label:"Boulder",tell:1.55,flight:1.12,radius:6.3,shape:"sphere",arc:10},
  fist:{label:"Stone fist",tell:1.23,flight:1.04,radius:7,shape:"column"},
  rush:{label:"Flame rush",tell:1.18,flight:1.12,radius:6.3,shape:"lane"},
  quake:{label:"Shockwave",tell:1.18,flight:1.25,radius:5.6,shape:"plane"},
  salvo:{label:"Lava volley",tell:1.12,flight:1.28,radius:5.6,shape:"fan",arc:13},
  eruption:{label:"Eruption",tell:1.38,flight:.94,radius:8,shape:"column"},
  ice:{label:"Ice spears",tell:1.33,flight:1.08,radius:5,shape:"fan",arc:0},
  blizzard:{label:"Frost prison",tell:1.2,flight:1.26,radius:8.4,shape:"column"},
};
const patterns={Atlas:["boulder","quake"],Cinder:["salvo","eruption"],Rime:["ice","blizzard"]};
export function telegraph(from,player,chain=false) {
  let kind=patterns[from.name][from.turn++%2];
  if(chain && from.name==="Atlas") kind="fist";
  if(chain && from.name==="Cinder") kind="rush";
  const move=moves[kind];
  const dx=player.x-from.x,dz=player.z-from.z,len=Math.hypot(dx,dz)||1;
  const tempo=from.hp<=from.max/2?.89:1;
  return {...move,kind,from,age:0,x:player.x,y:player.y,z:player.z,
    dx:dx/len,dz:dz/len,range:len,chain,
    tell:move.tell*tempo,duration:(move.tell+move.flight)*tempo};
}
export function danger(s,p) {
  const x=p.x-s.x,y=p.y-s.y,z=p.z-s.z;
  if(s.shape==="lane") return Math.abs(x*s.dz-z*s.dx)<s.radius && Math.abs(y)<s.radius;
  if(s.shape==="plane") return Math.abs(y)<s.radius;
  if(s.shape==="column") return Math.hypot(x,z)<s.radius;
  if(s.shape==="fan") {
    // The same three impact centres as the visible targeting circles.
    for(const offset of [-10,0,10])
      if(Math.hypot(x-s.dz*offset,y,z+s.dx*offset)<s.radius) return true;
    return false;
  }
  return Math.hypot(x,y,z)<s.radius;
}
export function vault(s) {
  return s?.shape==="plane" || s?.shape==="fan";
}
export function warning(s,p) {
  if(!danger(s,p)) return s.label+" · Clear";
  if(vault(s)) return s.label+" · Dash!";
  return s.label+(s.shape==="column" || s.shape==="lane"?" · Fly sideways!":" · Dodge!");
}
