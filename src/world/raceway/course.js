// The Thousand Gates course, shared by the browser and the leaderboard function.
// Metres, +Y up. No three.js here: the server replays runs on the same numbers.
export const COURSE = "gates-1";
export const HALF_WIDTH = 8;
export const STEP = 2;

const flat=(...points)=>points.map(p=>({p,up:[0,1,0]}));

// A full vertical loop entered heading east. It drifts south as it turns so
// the exit clears the entrance.
function loop(x,y,z,r,shift){
  const out=[];
  for(let i=0;i<=16;i++){
    const a=i/16*Math.PI*2, s=Math.sin(a), c=Math.cos(a);
    out.push({p:[x+s*r,y+r-c*r,z+shift*i/16],up:[-s,c,0]});
  }
  return out;
}

const KNOTS=[
  ...flat([0,34,150],[0,34,70],[0,34,-20],[4,35,-110],[34,39,-196],[104,47,-252],[190,57,-258],[264,68,-214],
    [294,82,-130],[276,96,-44],[262,108,40],[296,119,118],[372,127,158],[452,130,166],[520,130,166]),
  ...loop(580,130,166,30,24),
  ...flat([640,130,190],[716,130,198],[790,125,236],[822,114,316],[790,98,398],[708,82,436],[626,70,420],[548,60,436],[494,54,500],
    [420,52,548],[352,55,552],[300,58,551],[236,46,548],[170,36,536],[96,34,494],[52,34,424],[-6,34,372],[-34,34,304],[-14,34,226])
];

const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const d=Math.sqrt(dot(a,a));return [a[0]/d,a[1]/d,a[2]/d];};

function dense(){
  const out=[], n=KNOTS.length;
  const at=i=>KNOTS[(i+n)%n];
  const gap=(a,b)=>Math.sqrt(Math.sqrt(dot(add(b,a,-1),add(b,a,-1))));
  for(let i=0;i<n;i++){
    // Centripetal spacing keeps the tight loop from pulling on its long neighbours.
    const k=[at(i-1),at(i),at(i+1),at(i+2)];
    const t=[0]; for(let j=1;j<4;j++) t[j]=t[j-1]+gap(k[j-1].p,k[j].p);
    const mix=(a,b,ta,tb,u)=>a.map((v,j)=>((tb-u)*v+(u-ta)*b[j])/(tb-ta));
    const curve=(key,u)=>{
      const [a,b,c,d]=k.map(v=>v[key]);
      const ab=mix(a,b,t[0],t[1],u),bc=mix(b,c,t[1],t[2],u),cd=mix(c,d,t[2],t[3],u);
      return mix(mix(ab,bc,t[0],t[2],u),mix(bc,cd,t[1],t[3],u),t[1],t[2],u);
    };
    for(let j=0;j<64;j++){
      const u=t[1]+(t[2]-t[1])*j/64;
      out.push({p:curve("p",u),up:curve("up",u)});
    }
  }
  return out;
}

function smooth(values,radius,passes=3){
  const n=values.length;
  let v=values;
  for(let p=0;p<passes;p++){
    let sum=0;
    for(let i=-radius;i<=radius;i++) sum+=v[(i+n)%n];
    const next=[];
    for(let i=0;i<n;i++){
      next.push(sum/(2*radius+1));
      sum+=v[(i+radius+1)%n]-v[(i-radius+n)%n];
    }
    v=next;
  }
  return v;
}
// Rounding hides last-digit differences between JavaScript engines, so a run
// replays identically in every browser and on the leaderboard server.
const round=v=>Math.round(v*1e5)/1e5;

function build(){
  const path=dense(), sums=[0];
  for(let i=1;i<=path.length;i++){
    const d=add(path[i%path.length].p,path[i-1].p,-1);
    sums.push(sums[i-1]+Math.sqrt(dot(d,d)));
  }
  const count=Math.floor(sums.at(-1)/STEP), pitch=sums.at(-1)/count;
  const pos=[],lift=[];
  for(let i=0,j=0;i<count;i++){
    const s=i*pitch;
    while(sums[j+1]<=s) j++;
    const k=(s-sums[j])/(sums[j+1]-sums[j]), a=path[j], b=path[(j+1)%path.length];
    pos.push(a.p.map((v,c)=>v+(b.p[c]-v)*k));
    lift.push(a.up.map((v,c)=>v+(b.up[c]-v)*k));
  }
  const at=i=>(i+count)%count;
  const tangent=pos.map((_,i)=>unit(add(pos[at(i+1)],pos[at(i-1)],-1)));
  const flatRight=tangent.map((t,i)=>unit(cross(t,lift[i])));
  const bend=smooth(tangent.map((_,i)=>dot(add(tangent[at(i+1)],tangent[at(i-1)],-1),flatRight[i])/(2*pitch)),5);
  const up=[],right=[];
  for(let i=0;i<count;i++){
    const bank=Math.max(-.62,Math.min(.62,bend[i]*46));
    const u=unit(add(unit(cross(flatRight[i],tangent[i])),flatRight[i],bank));
    right.push(unit(cross(tangent[i],u)));
    up.push(u);
  }
  // Gates mark five splits. The last is the finish.
  const length=count*STEP;
  const near=(x,y,z)=>{
    let best=0,d=Infinity;
    pos.forEach((p,i)=>{const q=add(p,[x,y,z],-1),e=dot(q,q);if(e<d){d=e;best=i;}});
    return best*STEP;
  };
  const jump=near(300,58,551);
  const marks={
    torii:[near(290,80,-140),near(372,127,158)], loop:[near(520,130,166),near(640,130,190)],
    rings:[near(808,120,270),near(560,60,432)], gap:[jump+4,jump+42], city:[near(200,40,542),length]
  };
  const pads=[near(0,34,-60),near(330,122,140),marks.loop[0]-34,near(716,84,434),jump-46,near(20,34,398)];
  // The ribbon of light leans into each corner, then wanders on the straights.
  const weave=[0,0,-3.4,3.6,-1.5,4.6,-4.2,2.2,-4.8,3.8,0,-3.6,4.4,-2,4.8,-4.4,1.5,-3.9,4.2,-1,3.3,-4.5,2.6,0];
  const span=count/weave.length;
  const lane=Array.from({length:count},(_,i)=>weave[Math.floor(i/span)]+Math.max(-4.6,Math.min(4.6,bend[i]*430)));
  const line=smooth(lane.map((v,i)=>{
    const s=i*STEP;
    // Straight and central through the loop and over the jump.
    const quiet=(s>marks.loop[0]-60 && s<marks.loop[1]+20) || (s>jump-90 && s<jump+80) || s<70 || s>length-50;
    return quiet?0:Math.max(-5.7,Math.min(5.7,v));
  }),13);
  return {
    count,length,pos,tangent,up,right,marks,pads,jump,
    gates:[marks.torii[0]-20,marks.loop[0]-70,marks.rings[0]-20,jump-120,length].map(v=>Math.round(v/STEP)*STEP),
    line:line.map(round), bend:bend.map(round), grade:tangent.map(t=>round(t[1]))
  };
}

export const course=build();

export function sample(table,s){
  const n=table.length, f=s/STEP, i=Math.floor(f), k=f-i;
  const a=table[((i%n)+n)%n], b=table[(((i+1)%n)+n)%n];
  return a+(b-a)*k;
}

// Writes the track frame at a distance into plain {x,y,z} targets.
export function frame(s,out){
  const n=course.count, f=s/STEP, i=Math.floor(f), k=f-i;
  const a=((i%n)+n)%n, b=(a+1)%n;
  for(const [key,table] of [["pos",course.pos],["tangent",course.tangent],["up",course.up],["right",course.right]]){
    const v=out[key], p=table[a], q=table[b];
    v.x=p[0]+(q[0]-p[0])*k; v.y=p[1]+(q[1]-p[1])*k; v.z=p[2]+(q[2]-p[2])*k;
  }
  return out;
}
