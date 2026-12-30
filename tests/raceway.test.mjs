import test from "node:test";
import assert from "node:assert/strict";
import { course, HALF_WIDTH } from "../src/world/raceway/course.js";
import { racer, advance, packInput, encode, decode, replay, drive, PILOTS, clock, cleanName, challengeHash, readChallenge, MAX_TICKS } from "../src/world/raceway/sim.js";
import { onRequestGet, onRequestPost } from "../functions/api/race.js";
import { localD1 } from "../scripts/localD1.mjs";
import { createTerrain } from "../src/world/terrain.js";
import { AREAS, RACE_GATE } from "../src/world/layout.js";
import { createIslandLife } from "../src/world/islandLife.js";

const sam=drive(PILOTS.sam), pip=drive(PILOTS.pip);
const origin="https://example.test";
const post=(body,env,site=origin)=>onRequestPost({env,request:new Request(origin+"/api/race",{
  method:"POST",headers:{Origin:site},body:typeof body==="string"?body:JSON.stringify(body)})});

test("the course closes smoothly and never crosses itself at road height",()=>{
  const {pos,up,count,length}=course;
  assert.ok(length>2500 && length<3600);
  const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  for(let i=0;i<count;i++){
    assert.ok(gap(pos[i],pos[(i+1)%count])<2.2,"seam at "+i*2);
    assert.ok(gap(up[i],up[(i+1)%count])<.1,"the road twists too fast at "+i*2);
    for(let j=i+15;j<count;j+=2) if(count-j+i>15) assert.ok(gap(pos[i],pos[j])>HALF_WIDTH*2+2,`${i*2} meets ${j*2}`);
  }
  assert.ok(up.some(u=>u[1]<-.95),"the loop turns fully upside down");
});

test("the ribbon stays on the road and can be followed at speed",()=>{
  course.line.forEach((x,i)=>{
    assert.ok(Math.abs(x)<HALF_WIDTH-1.8);
    const slope=Math.abs(course.line[(i+1)%course.count]-x)/2;
    assert.ok(slope*70<13,"unreachable ribbon at "+i*2);
  });
});

test("every kart clears the gap, even on the brakes",()=>{
  for(const input of [packInput(0,false,false),packInput(0,true,false),packInput(1,true,false)]){
    const r=racer();
    while(!r.done && r.tick<MAX_TICKS){
      const {s,h}=r;
      advance(r,input);
      if(h>0 && r.h===0) assert.ok(r.s>course.marks.gap[1],"landed in the gap at "+s);
    }
    assert.ok(r.done);
  }
});

test("holding the light is faster than ignoring it",()=>{
  const lazy=racer();
  while(!lazy.done) advance(lazy,packInput(0,false,false));
  const [a,b]=[replay(sam),replay(pip)];
  assert.ok(a.time<b.time && b.time<lazy.time);
  assert.ok(a.time>45000 && b.time<70000);
  assert.equal(a.splits.length,course.gates.length);
});

test("runs survive recording exactly, and broken ones are refused",()=>{
  const inputs=decode(sam);
  assert.equal(encode(inputs),sam);
  assert.equal(replay(sam).time,replay(encode(inputs)).time);
  assert.ok(sam.length<2500,"short enough for a link");
  for(const bad of [null,"","A","!!","H".repeat(17000),sam.slice(0,sam.length>>1),"H/"+sam,"H"+"_".repeat(9)]) assert.equal(replay(bad),null);
});

test("challenge links carry a verified run and a safe name",()=>{
  const friend=readChallenge(challengeHash("Zoë <b>",sam));
  assert.equal(friend.name,"Zoë b");
  assert.equal(friend.time,replay(sam).time);
  assert.equal(readChallenge("#race=old&run="+sam),null);
  assert.equal(readChallenge(""),null);
  assert.equal(cleanName("  a\u0000\n  very long name indeed "),"a very long na");
  assert.equal(clock(51540),"0:51.54");
});

test("the board times runs itself, ranks them and refuses copies",async()=>{
  const env={RACE_DB:await localD1()};
  assert.deepEqual(await onRequestGet({env}).then(r=>r.json()),{ready:true,top:[],leader:null});
  const slow=await post({name:"Pip",run:pip},env).then(r=>r.json());
  assert.equal(slow.rank,1);
  const fast=await post({name:"Sam",run:sam,time:1},env).then(r=>r.json());
  assert.deepEqual([fast.saved,fast.rank,fast.time],[true,1,replay(sam).time]);
  assert.equal((await post({name:"Thief",run:sam},env)).status,409);
  const board=await onRequestGet({env}).then(r=>r.json());
  assert.deepEqual(board.top.map(r=>r.name),["Sam","Pip"]);
  assert.equal(board.leader.run,sam);
});

test("the board fails closed",async()=>{
  assert.deepEqual(await onRequestGet({env:{}}).then(r=>r.json()),{ready:false});
  assert.equal((await post({name:"Sam",run:sam},{})).status,503);
  const env={RACE_DB:await localD1()};
  assert.equal((await post({name:"Sam",run:sam},env,"https://elsewhere.test")).status,403);
  for(const bad of ["???","null",{name:"",run:sam},{name:"<>",run:sam},{name:"Sam"},{name:"Sam",run:"HA"}]) assert.equal((await post(bad,env)).status,400);
  assert.equal((await post("x".repeat(18000),env)).status,413);
});

test("the race gate stands on level, dry ground beside Market Row",()=>{
  const {heightAt,waterAt}=createTerrain(), {x,z,y,facing}=RACE_GATE;
  const market=AREAS.find(a=>a.id==="market");
  assert.ok(Math.hypot(x-market.x,z-market.z)<market.radius+12);
  for(const d of [0,5,11,15]) for(const side of [-3,0,3]){
    const px=x+Math.sin(facing)*d+Math.cos(facing)*side, pz=z+Math.cos(facing)*d-Math.sin(facing)*side;
    assert.ok(Math.abs(heightAt(px,pz)-y)<.45,`bump ${heightAt(px,pz)} at ${px}, ${pz}`);
    assert.ok(heightAt(px,pz)>waterAt(px,pz));
  }
});

test("no scenery stands in the race gate or its approach",()=>{
  const colliders=[], {x,z,facing}=RACE_GATE;
  createIslandLife(createTerrain(),colliders,[]);
  for(const c of colliders){
    const dx=c.x-x, dz=c.z-z;
    const across=dx*Math.cos(facing)-dz*Math.sin(facing), ahead=dx*Math.sin(facing)+dz*Math.cos(facing);
    assert.ok(Math.abs(across)>4.7+c.radius || ahead<-8 || ahead>16,`blocked at ${c.x}, ${c.z}`);
  }
});
