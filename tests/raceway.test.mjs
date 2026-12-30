import test from "node:test";
import assert from "node:assert/strict";
import { Color } from "three";
import { cover, ROADS, LENGTH, LAPS, main, branches, GATES, SECTIONS, COLLAPSE, CHASM, FISTS, PADS, CRYSTALS, sectionAt, laid } from "../src/world/raceway/track.js";
import { racer, advance, packInput, encode, decode, replay, clock, cleanName, challengeHash, readChallenge, distance, fist, gust, gustComing, collapsed, forkOpen, MAX_TICKS, MAX_RUN, COLLAPSE_WARNING, RIDER, KART, edge, ground, sin, cos } from "../src/world/raceway/sim.js";
import { RIVALS, soloRun, createPack, pilot } from "../src/world/raceway/rivals.js";
import { onRequestGet, onRequestPost } from "../functions/api/race.js";
import { localD1 } from "../scripts/localD1.mjs";
import { createTerrain } from "../src/world/terrain.js";
import { AREAS, RACE_GATE, RACE_GROUND, STORM_GATE } from "../src/world/layout.js";
import { solids, places, MIDDLE, STAND, BOARD, PILLAR } from "../src/world/raceway/grounds.js";
import { fillSeats } from "../src/world/raceway/bots.js";
import { HERO, dress } from "../src/world/raceway/karts.js";
import { createIslandLife } from "../src/world/islandLife.js";

const solo=RIVALS.map((_,i)=>soloRun(i));
const ranked=[...solo].sort((a,b)=>a.r.time-b.r.time), [quick,slow]=[ranked[0],ranked.at(-1)].map(({inputs})=>encode(inputs));
const origin="https://example.test";
const post=(body,env,site=origin)=>onRequestPost({env,request:new Request(origin+"/api/race",{
  method:"POST",headers:{Origin:site},body:typeof body==="string"?body:JSON.stringify(body)})});
const hop=(r,a,b)=>Math.hypot(r.px[a]-r.px[b],r.py[a]-r.py[b],r.pz[a]-r.pz[b]);

test("every road is one smooth ribbon and the lap closes",()=>{
  for(const r of ROADS){
    for(let i=0;i<r.n-(r.closed?0:1);i++){
      const j=(i+1)%r.n, facing=r.tx[i]*r.tx[j]+r.ty[i]*r.ty[j]+r.tz[i]*r.tz[j], level=r.ux[i]*r.ux[j]+r.uy[i]*r.uy[j]+r.uz[i]*r.uz[j];
      assert.ok(Math.abs(hop(r,i,j)-1)<.12,`${r.id} jumps ${hop(r,i,j)} m at ${i}`);
      assert.ok(facing>.99 && level>.985,`${r.id} kinks at ${i}`);
    }
  }
  assert.ok(LENGTH>4000);
});

test("the course climbs, crosses over itself, turns back and rolls upside down",()=>{
  const heights=[...main.py];
  assert.ok(Math.max(...heights)-Math.min(...heights)>80,"at least 80 m between top and bottom");
  assert.ok(Math.min(...main.uy)<-.9,"the corkscrew goes fully over");
  let over=0;
  for(let i=0;i<main.n;i+=4) for(let j=i+60;j<main.n;j+=4){
    if(main.n-j+i<60) continue;
    const flat=Math.hypot(main.px[i]-main.px[j],main.pz[i]-main.pz[j]), rise=Math.abs(main.py[i]-main.py[j]);
    if(flat<4) over++;
    if(flat<9) assert.ok(rise>7,`no headroom where ${i} meets ${j}: ${rise}`);
  }
  assert.ok(over>5);
  // Bends that swing the kart through 150 degrees or more within 110 m.
  let turned=0,hairpins=0,since=0;
  for(let i=0;i<main.n;i++){
    turned=0;for(let k=0;k<110;k++) turned+=main.turn[(i+k)%main.n];
    if(Math.abs(turned)>2.6 && i-since>110){hairpins++;since=i;}
  }
  assert.ok(hairpins>=6,hairpins+" hairpins");
});

test("six sections in order, four ways to cut a corner",()=>{
  assert.equal(SECTIONS.length,6);
  SECTIONS.forEach((q,i)=>assert.equal(sectionAt(q.from+5),i));
  assert.equal(branches.length,4);
  for(const b of branches){
    assert.ok(b.from<b.to && b.n<b.to-b.from,`${b.name} is not shorter`);
    assert.ok(hop({px:[b.px[0],main.px[b.from]],py:[b.py[0],main.py[b.from]],pz:[b.pz[0],main.pz[b.from]]},0,1)<20,`${b.name} starts away from the road`);
  }
  assert.equal(forkOpen({lap:1},RIDER),false);
  assert.equal(forkOpen({lap:2},RIDER),true);
});

test("there is always a way through, even with every weak road gone",()=>{
  const r=racer();r.lap=LAPS;r.tick=5000;r.crumble.fill(1);
  COLLAPSE.forEach((_,i)=>assert.ok(collapsed(r,i)));
  for(let s=0;s<LENGTH;s++){
    if(main.gaps.some(([a,b])=>s>a-2&&s<b+2)) continue; // jumps are checked by driving them
    let from=-main.wl[s],to=main.wr[s];
    for(const c of COLLAPSE) if(s>=c.from&&s<=c.to){ if(c.x0<-50) from=Math.max(from,c.x1); else to=Math.min(to,c.x0); }
    if(s>=CHASM.from&&s<=CHASM.to) to=CHASM.ledge;
    assert.ok(to-from>2.6,`only ${to-from} m of road at ${s}`);
  }
  const holes=COLLAPSE.map(c=>[c.from,c.to]);
  for(const f of FISTS) assert.ok(f.half*2<main.wl[f.s]+main.wr[f.s]-4 && !holes.some(([a,b])=>f.s>a&&f.s<b),"room beside the ram at "+f.s);
  for(const p of [...PADS,...CRYSTALS]) assert.ok(p.s>=0 && p.s<ROADS[p.road].n && Math.abs(p.x)<Math.max(ROADS[p.road].wl[p.s],ROADS[p.road].wr[p.s]));
});

test("all eleven rivals finish three laps",()=>{
  solo.forEach(({r,log},i)=>{
    assert.ok(r.done,RIVALS[i].name+" never finished");
    assert.ok(r.time>200000&&r.time<330000,clock(r.time));
    assert.ok(log.filter(([e])=>e==="fall").length<=2,RIVALS[i].name+" keeps falling");
  });
  assert.ok(new Set(solo.flatMap(({log})=>log.filter(([e])=>e==="branch").map(e=>e[4]))).size>=3,"rivals should vary their routes");
});

test("every shortcut can be driven from end to end, lap after lap",()=>{
  for(let k=1;k<ROADS.length;k++){
    const {r,log}=soloRun(0,k),laps=k===RIDER?LAPS-1:LAPS;
    assert.ok(r.done,ROADS[k].name+" strands the kart");
    assert.equal(log.filter(([e])=>e==="merge").length,laps,ROADS[k].name+" does not lead back");
    assert.ok(log.filter(([e,,,,road])=>e==="fall"&&road===k).length===0,ROADS[k].name+" drops the kart");
  }
});

// Karts thrown at both sides of every road, flat out, hopping, from the ground and from jumps.
test("no wall can be driven through, over or around",()=>{
  let worst=0,where="";
  for(const [id,road] of ROADS.entries()) for(const side of [-1,1]) for(let from=4;from<road.n-30;from+=19) for(const [lap,late] of [[1,0],[3,0],[2,1]]){
    if(road.gaps.some(([a,b])=>from>a-8&&from<b+4) || !id&&from>CHASM.from-20&&from<CHASM.to+4 || id===RIDER&&lap<2) continue;
    const r=Object.assign(racer(),{tick:600+from,lap,crossed:1,road:id,s:from,safeRoad:id,safeS:from,x:side*2,v:55,tank:1});
    for(let i=0;i<130;i++){
      // Some lean on the wall all the way; some save the swerve for mid-air.
      r.tank=1;const was=r.road;advance(r,packInput(late&&r.h<1.5?0:side,{gas:true,boost:true,hop:i%30<12}));
      if(r.fall||r.road!==was) break;
      const here=ROADS[r.road], right=r.x>0?1:-1, open=here.open.some(([a,b,k])=>k===right&&r.s>a-1&&r.s<b+9);
      const over=Math.abs(r.x)+KART-edge(r,here,right);
      if(!open&&over>worst){worst=over;where=`${here.id} ${r.s|0} lap ${lap}`;}
    }
  }
  assert.ok(worst<.45,`${worst.toFixed(2)} m into the wall at ${where}`);
});

test("the whole kart stops at a wall, nose, tail and flank",()=>{
  let worst=0,where="";
  for(const [id,road] of ROADS.entries()) for(const side of [-1,1]) for(let from=6;from<road.n-40;from+=37) for(const wild of [0,1]){
    if(road.gaps.some(([a,b])=>from>a-60&&from<b+4) || !id&&from>CHASM.from-60&&from<CHASM.to+4) continue;
    const r=Object.assign(racer(),{tick:600+from,lap:2,crossed:1,road:id,s:from,safeRoad:id,safeS:from,x:side*2,v:44,tank:1});
    for(let i=0;i<90;i++){
      const was=r.road;advance(r,packInput(wild&&i%40>24?-side:side,{gas:true,hop:!!wild&&i%40<30}));
      if(r.fall||r.road!==was) break;
      const here=ROADS[r.road], right=r.x>0?1:-1;if(here.open.some(([a,b,k])=>k===right&&r.s>a-1&&r.s<b+9)) continue;
      const a=r.th+r.drift*.44, out=Math.max(1.36*Math.abs(cos(a))+1.7*Math.abs(sin(a)),.6*Math.abs(cos(a))+2.59*Math.abs(sin(a)));
      const over=Math.abs(r.x)+out-edge(r,here,right)-.95; // the wall stands behind a kerb this wide
      if(over>worst){worst=over;where=`${here.id} ${r.s|0}`;}
    }
  }
  assert.ok(worst<.3,`${worst.toFixed(2)} m of kart in the wall at ${where}`);
});

test("the road you see is the road that holds, on every lap",()=>{
  const drawn=(k,s,x)=>laid(k).some(([a,b,keep])=>s>a&&s<b&&(!keep||x>(keep.l??-99)&&x<(keep.r??99)));
  for(const [k,road] of ROADS.entries()) for(const lap of [1,3]) for(let s=1.5;s<road.n-2;s+=k?3:1) for(let x=-road.wl[s|0]+.4;x<road.wr[s|0];x+=1.1){
    const r=Object.assign(racer(),{tick:4000,lap,road:k,s,x});if(lap===LAPS) r.crumble.fill(1);
    if(!ground(r)) assert.ok(!drawn(k,s,x),`${road.id} looks solid at ${s}, ${x.toFixed(1)} on lap ${lap}, but drops you`);
  }
  // Until it falls, each weak lane is there to drive on, and only the chasm is open.
  for(const c of COLLAPSE) assert.ok(ground(Object.assign(racer(),{tick:4000,lap:1,s:(c.from+c.to)/2,x:(Math.max(c.x0,-6)+Math.min(c.x1,6))/2})));
  assert.equal(laid(0).filter(([,,keep])=>keep).length,1+COLLAPSE.length);
});

test("the temple gap can be crossed down the middle or along the ledge, at any speed, on any lap",()=>{
  for(const lap of [1,2,3]) for(const v of [4,18,36,55]) for(const x of [-9,-7,-5,0,1.5,3]) for(let t=0;t<800;t+=50){
    const r=Object.assign(racer(),{tick:1000+t,lap,crossed:1,s:CHASM.from-3,x,safeS:CHASM.from-60});
    for(let i=0;i<1200&&r.s<CHASM.to+3;i++){r.th=0;r.x=x;r.v=v;advance(r,packInput(0,{gas:true}));assert.ok(!r.fall,`fell on lap ${lap} at ${r.s.toFixed(0)}, line ${x}, ${v} m/s`);}
    assert.ok(r.s>CHASM.to);
  }
});

test("shortcuts leave and rejoin without a step or a twist",()=>{
  for(const b of ROADS.slice(1)) for(const [i,j,x] of [[0,b.from,b.out],[b.n-1,b.to,b.back]]){
    const p=k=>b["p"+k][i]-(main["p"+k][j]+main["r"+k][j]*x);
    assert.ok(Math.hypot(p("x"),p("y"),p("z"))<.6,`${b.id} is ${Math.hypot(p("x"),p("y"),p("z")).toFixed(2)} m off`);
    assert.ok(b.tx[i]*main.tx[j]+b.ty[i]*main.ty[j]+b.tz[i]*main.tz[j]>.9995,b.id+" turns at the join");
    assert.ok(b.ux[i]*main.ux[j]+b.uy[i]*main.uy[j]+b.uz[i]*main.uz[j]>.9995,b.id+" tilts at the join");
  }
});

test("lightning never strikes the only lane left, and a rescue puts you where the road holds",()=>{
  for(const c of COLLAPSE){
    const r=Object.assign(racer(),{tick:900,lap:3,crossed:1,s:c.from-150,safeS:c.from-150,v:41});
    for(let i=0;i<400&&r.s<c.to;i++){ advance(r,packInput(0,{gas:true})); r.x=c.x0>-50?-3.5:3.5; r.th=0; assert.ok(!(r.bolt.hit>r.tick&&r.bolt.s>c.from-30&&r.bolt.s<c.to),"a strike on a falling stretch"); }
  }
  for(const [from,to,ok] of [[CHASM.from,CHASM.to,x=>x<CHASM.ledge],...COLLAPSE.map(c=>[c.from,c.to,x=>x<c.x0||x>c.x1])]){
    const r=Object.assign(racer(),{tick:900,lap:3,crossed:1,s:from-20,safeS:from-20,v:30,fall:1,h:-3,vh:-9});
    for(let i=0;i<200&&!r.events.includes("rescue");i++) advance(r,0);
    assert.ok(ok(r.x)&&r.s<to,`rescued at ${r.x} before ${from}`);
  }
});

test("a slow, clumsy driver still gets home",()=>{
  // Sees the road a fifth of a second late and only ever presses a key fully or not at all.
  const r=racer(),seen=[];let falls=0;
  while(!r.done && r.tick<MAX_TICKS){
    const road=ROADS[r.road],read=d=>road.turn[road.closed?(Math.floor(r.s+d)+road.n)%road.n:Math.min(road.n-1,Math.max(0,Math.floor(r.s+d)))];
    const look=8+r.v*.55;let bend=-r.th,to=0;
    for(let d=0;d<look;d+=4) bend+=read(d)*4;
    if(!r.road&&r.lap>1&&r.s>CHASM.from-60&&r.s<CHASM.to) to=-8;
    if(!r.road&&r.lap===LAPS) for(const c of COLLAPSE) if(r.s>c.from-90&&r.s<c.to) to=c.x0>-50?-5:5;
    seen.push(bend*.8+(to-r.x)/look);
    const late=seen[seen.length-13]??0;
    advance(r,packInput(late>.12?1:late<-.12?-1:0,{gas:true}));
    if(r.events.includes("fall")) falls++;
  }
  assert.ok(r.done);
  assert.ok(falls<=10,falls+" falls");
});

test("a lap only counts when every gate was passed in order",()=>{
  const think=pilot(0),r=racer();
  while(r.gate!==3) advance(r,think(r));
  assert.equal(r.lap,1);
  // Drop the kart just before the line, as if it had found a way round the rest.
  r.s=LENGTH-40;r.x=0;r.th=0;r.road=0;
  const before=r.splits.length;
  for(let i=0;i<150;i++) advance(r,think(r));
  assert.equal(r.lap,1,"the lap must not count");
  assert.equal(r.splits.length,before);
  assert.equal(r.done,false);
  // Driving backwards over the line does not count either.
  const back=racer();
  for(let i=0;i<900;i++) advance(back,packInput(0,{brake:true}));
  assert.equal(back.lap,1);
});

test("every hazard gives warning before it can hurt",()=>{
  for(const f of FISTS){
    assert.equal(fist(f,3000,1).down,0,"rams rest on lap one");
    for(let t=1;t<2000;t++) if(fist(f,t,2).down>0&&fist(f,t-1,2).down===0) for(let k=2;k<50;k++) assert.ok(fist(f,t-k,2).shake,"no shake before the ram falls");
  }
  assert.ok(COLLAPSE_WARNING>=60);
  for(let t=1;t<6000;t++) if(gust(t,2)&&!gust(t-1,2)) for(let k=2;k<60;k++) assert.equal(gustComing(t-k,2),Math.sign(gust(t,2)));
  assert.equal(gust(3000,1),0,"no wind on lap one");
  let strikes=0;
  for(const {inputs} of solo.slice(0,4)){
    const r=racer();
    for(const input of inputs){
      const was=r.bolt.hit;advance(r,input);
      if(r.bolt.hit!==was&&r.bolt.hit>r.tick){ strikes++;assert.ok(r.lap>1);assert.ok(r.bolt.hit-r.tick>=45,"lightning after "+(r.bolt.hit-r.tick)); }
    }
  }
  assert.ok(strikes>4);
});

test("distance raced only ever grows, so places never jump at the line",()=>{
  const r=racer(),think=pilot(2);let last=distance(r);
  assert.ok(last<0,"the grid sits behind the line");
  while(!r.done){
    advance(r,think(r));
    const now=distance(r);
    if(!r.done) assert.ok(now-last>-60&&now-last<30,`jumped ${now-last} m on lap ${r.lap} at ${r.s}`);
    last=now;
  }
});

test("the pack races the player without ever touching the player's run",()=>{
  const {pack,step}=createPack(),think=pilot(3),me=racer(),alone=racer(),again=pilot(3);
  for(let i=0;i<6000;i++){
    const input=think(me);advance(me,input);step(me);
    advance(alone,again(alone));
  }
  assert.deepEqual([me.s,me.x,me.v,me.lap],[alone.s,alone.x,alone.v,alone.lap]);
  assert.equal(new Set(pack.map(k=>k.name)).size,11);
  for(const k of pack) assert.ok(Math.abs(distance(k.r)-distance(me))<900,k.name+" lost touch");
});

test("rivals are shouldered aside, never thrown across the road",()=>{
  const me=racer(), pack=createPack(), think=pilot(3);let worst=0,where="";
  for(let n=0;n<60*170&&!me.done;n++){
    const was=pack.pack.map(({r})=>[r.road,r.x,r.fall]), near=pack.pack.map(k=>k.r).filter(r=>r.road===me.road&&!r.fall&&Math.abs(r.s-me.s)<14)[0];
    // Half the time, go straight for whoever is closest.
    advance(me,near&&n%600<300?packInput(Math.max(-1,Math.min(1,(near.x-me.x)*.4-me.th*2)),{gas:true,boost:true}):think(me));pack.step(me);
    pack.pack.forEach(({r,name},i)=>{const [road,x,fall]=was[i];if(r.road===road&&!r.fall&&!fall&&r.shield<60&&Math.abs(r.x-x)>worst){worst=Math.abs(r.x-x);where=`${name} at ${r.s|0}`;}});
  }
  assert.ok(worst<2,`${worst.toFixed(1)} m sideways in one step: ${where}`);
});

test("runs survive recording exactly, and broken ones are refused",()=>{
  for(const {r,inputs} of solo){
    const text=encode(inputs);
    assert.deepEqual(decode(text),inputs);
    assert.ok(text.length<MAX_RUN/2);
    assert.equal(replay(text).time,r.time);
  }
  for(const bad of [null,"","A","!!","H".repeat(MAX_RUN+1),quick.slice(0,quick.length>>1),"H/"+quick,"H"+"_".repeat(9)]) assert.equal(replay(bad),null);
});

test("challenge links carry a verified run and a safe name",()=>{
  const friend=readChallenge(challengeHash("Zoë <b>",quick));
  assert.equal(friend.name,"Zoë b");
  assert.equal(friend.time,replay(quick).time);
  assert.equal(readChallenge("#race=old&run="+quick),null);
  assert.equal(readChallenge(""),null);
  assert.equal(cleanName("  a\u0000\n  very long name indeed "),"a very long na");
  assert.equal(clock(51540),"0:51.54");
});

test("the board times runs itself, ranks them and refuses copies",async()=>{
  const env={RACE_DB:await localD1()};
  assert.deepEqual(await onRequestGet({env}).then(r=>r.json()),{ready:true,top:[],leader:null});
  const second=await post({name:"Kiki",run:slow},env).then(r=>r.json());
  assert.equal(second.rank,1);
  const first=await post({name:"Sam",run:quick,time:1},env).then(r=>r.json());
  assert.deepEqual([first.saved,first.rank,first.time],[true,1,replay(quick).time]);
  assert.equal((await post({name:"Thief",run:quick},env)).status,409);
  const board=await onRequestGet({env}).then(r=>r.json());
  assert.deepEqual(board.top.map(r=>r.name),["Sam","Kiki"]);
  assert.equal(board.leader.run,quick);
});

test("the board fails closed",async()=>{
  assert.deepEqual(await onRequestGet({env:{}}).then(r=>r.json()),{ready:false});
  assert.equal((await post({name:"Sam",run:quick},{})).status,503);
  const env={RACE_DB:await localD1()};
  assert.equal((await post({name:"Sam",run:quick},env,"https://elsewhere.test")).status,403);
  for(const bad of ["???","null",{name:"",run:quick},{name:"<>",run:quick},{name:"Sam"},{name:"Sam",run:"HA"}]) assert.equal((await post(bad,env)).status,400);
  assert.equal((await post("x".repeat(MAX_RUN+2000),env)).status,413);
});

test("the raceway has a place of its own, on level and dry ground",()=>{
  const {heightAt,waterAt,features}=createTerrain(), {x,z,y,facing}=RACE_GATE, places=[...AREAS,{...STORM_GATE,radius:10},{...features.lighthouse,radius:8},{...features.dock,radius:20},{...features.spawn,radius:19}];
  for(const p of places) assert.ok(Math.hypot(RACE_GROUND.x-p.x,RACE_GROUND.z-p.z)>RACE_GROUND.radius+p.radius+60,`too close to ${p.id}`);
  assert.equal(RACE_GROUND.height,y);
  assert.ok(Math.hypot(RACE_GROUND.x-x,RACE_GROUND.z-z)<RACE_GROUND.radius-4,"the gate stands inside its arena");
  for(let r=0;r<=RACE_GROUND.radius;r+=2) for(let a=0;a<6.28;a+=.2){
    const px=RACE_GROUND.x+Math.cos(a)*r,pz=RACE_GROUND.z+Math.sin(a)*r;
    assert.ok(Math.abs(heightAt(px,pz)-y)<.12,`bump ${heightAt(px,pz)} at ${px}, ${pz}`);assert.ok(heightAt(px,pz)>waterAt(px,pz));
  }
  // The field road leads in, straight at the opening.
  const road=features.roads.fields,end=road.at(-1),before=road.at(-4);
  assert.ok(Math.hypot(end.x-RACE_GROUND.x,end.z-RACE_GROUND.z)<RACE_GROUND.radius-8);
  assert.ok(Math.abs((end.x-x)*Math.cos(facing)-(end.z-z)*Math.sin(facing))<.5);
  assert.ok((before.x-end.x)*Math.sin(facing)+(before.z-end.z)*Math.cos(facing)>5);
});

test("nothing stands on the racing strip or in the way in",()=>{
  const colliders=[], terrain=createTerrain(), {x,z,facing}=RACE_GATE;
  createIslandLife(terrain,colliders,[]);
  for(const c of colliders){
    const dx=c.x-x, dz=c.z-z;
    const across=dx*Math.cos(facing)-dz*Math.sin(facing), ahead=dx*Math.sin(facing)+dz*Math.cos(facing);
    assert.ok(Math.hypot(c.x-RACE_GROUND.x,c.z-RACE_GROUND.z)>RACE_GROUND.radius+c.radius,`in the arena at ${c.x}, ${c.z}`);
    assert.ok(Math.abs(across)>7+c.radius || ahead<-8 || ahead>60,`blocked at ${c.x}, ${c.z}`);
  }
});

test("no kart gets into the stands, boards, masts or pillars of the arena",()=>{
  // Fill every spot a kart can reach from the grid and from the meadow outside, on a fine grid.
  const list=solids(),reach=1.35*.85,step=.2,N=300,at=i=>(i-N/2)*step,free=(x,z)=>list.every(c=>Math.hypot(x-c.x,z-c.z)>=c.radius+reach);
  const seen=new Uint8Array(N*N),queue=[];
  const visit=(i,j)=>{if(i<0||j<0||i>=N||j>=N||seen[j*N+i]||!free(at(i),at(j)+MIDDLE)) return;seen[j*N+i]=1;queue.push([i,j]);};
  visit(N/2,N/2);visit(2,N-3);assert.equal(queue.length,2);
  while(queue.length){const [i,j]=queue.pop();visit(i+1,j);visit(i-1,j);visit(i,j+1);visit(i,j-1);}
  const reached=(x,z)=>seen[Math.round((z-MIDDLE)/step+N/2)*N+Math.round(x/step+N/2)];
  for(let z=-3;z<36;z+=.5) for(const x of [-4,0,4]) assert.ok(reached(x,z),`the way to the gate is blocked at ${x}, ${z}`);
  for(let j=0;j<N;j++) for(let i=0;i<N;i++) if(seen[j*N+i]){
    const x=at(i),z=at(j)+MIDDLE,side=Math.abs(x),r=Math.hypot(x,z-MIDDLE),angle=Math.atan2(z-MIDDLE,side),where=`${x.toFixed(1)}, ${z.toFixed(1)}`;
    assert.ok(!(angle>STAND.from&&angle<STAND.to&&r>STAND.inner-.2&&r<STAND.outer+.2),`in the stand at ${where}`);
    assert.ok(!(side>PILLAR-1.2&&side<PILLAR+1.2&&Math.abs(z)<1.15),`in a pillar at ${where}`);
    const dx=side-BOARD.x,dz=z-BOARD.z,u=dx*Math.cos(BOARD.yaw)+dz*Math.sin(BOARD.yaw),v=-dx*Math.sin(BOARD.yaw)+dz*Math.cos(BOARD.yaw);
    assert.ok(!(Math.abs(u)<BOARD.w/2+.25&&Math.abs(v)<.5),`in a board at ${where}`);
  }
});

test("the stands are full of bots dressed like the racers, watching the strip",()=>{
  const seats=places();assert.ok(seats.length>100&&seats.length<220,`${seats.length} bots`);
  for(const seat of seats){
    const e=seat.elements,x=e[12],y=e[13],z=e[14]-MIDDLE,r=Math.hypot(x,z);
    assert.ok(r>STAND.inner&&r<STAND.outer,"a bot stands outside the terraces");
    assert.ok(Math.abs((y-.62)/.74-Math.round((r-STAND.inner-.62)/1.24))<.01,"a bot floats or is sunk into the stone");
    assert.ok((-e[8]*-x+-e[10]*-z)/r/Math.hypot(e[8],e[10])>.9,"a bot looks away from the strip");
  }
  const sets=fillSeats(seats,null).children,crew=[HERO,...RIVALS.map(dress)],hex=c=>c.map(v=>v.toFixed(3)).join();
  assert.equal(sets.reduce((n,mesh)=>n+mesh.count,0),seats.length);
  assert.deepEqual(new Set(sets.map(mesh=>mesh.name)),new Set(crew.map(who=>`Bots with ${who.gear}`)));
  for(const mesh of sets){
    const own=new Set(crew.filter(who=>mesh.name.endsWith(` ${who.gear}`)).map(who=>hex(new Color(who.color).toArray()))),paint=mesh.geometry.attributes.paint;
    for(let i=0;i<mesh.count;i++) assert.ok(own.has(hex([paint.getX(i),paint.getY(i),paint.getZ(i)])),"a bot wears colours no racer has");
    mesh.geometry.computeBoundingBox();const {min,max}=mesh.geometry.boundingBox;assert.ok(min.y>-.03&&min.y<.03&&max.y<2.1,`feet at ${min.y}`);
  }
});

test("it rains everywhere except under a roof",()=>{
  const {tunnel,"tunnel-end":end}=ROADS[0].marks,passage=ROADS.findIndex(r=>r.id==="passage");
  assert.equal(cover(0,(tunnel+end)/2),1);
  assert.equal(cover(0,tunnel-1),0);
  assert.equal(cover(0,end+1),0);
  assert.equal(cover(passage,140),1);
  ROADS.forEach((road,i)=>{if(i&&i!==passage) assert.equal(cover(i,road.n/2),0);});
});
