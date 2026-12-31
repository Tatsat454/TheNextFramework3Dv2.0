import test from "node:test";
import assert from "node:assert/strict";
import { encode, decode, replay, MAX_RUN } from "../src/world/raceway/sim.js";
import { RIVALS, soloRun } from "../src/world/raceway/rivals.js";
import { rows, standing } from "../src/world/raceway/board.js";
import { respond } from "../worker/api.js";
import { household } from "../worker/http.js";
import { decent } from "../worker/names.js";
import { localBoard } from "../scripts/localBoard.mjs";

const site="https://example.test";
const runs=RIVALS.map((_,i)=>soloRun(i)).sort((a,b)=>a.r.time-b.r.time).map(({inputs})=>encode(inputs));
const times=runs.map(run=>replay(run).time), [quick,middle]=runs, slow=runs.at(-1);
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
let caller=0;
const post=(board,body,{origin=site,ip=`10.0.0.${++caller}`}={})=>respond(new Request(site+"/api/race",{method:"POST",
  headers:{Origin:origin,"CF-Connecting-IP":ip},body:typeof body==="string"?body:JSON.stringify(body)}),board);
const get=async(board,player)=>(await respond(new Request(site+"/api/race",{headers:player?{"X-Racer":player}:{}}),board)).json();
const said=async answer=>{const r=await answer;return [r.status,(await r.json()).reason];};

test("the server times the run itself and ranks it",async()=>{
  const board=await localBoard();
  assert.deepEqual(await get(board),{ready:true,top:[],leader:null,total:0,you:null});
  const first=await (await post(board,{player:id(1),name:"Kiki",run:slow,time:1})).json();
  assert.deepEqual([first.saved,first.you.time,first.you.rank,first.total],[true,times.at(-1),1,1]);
  const second=await (await post(board,{player:id(2),name:"Sam",run:quick})).json();
  assert.deepEqual([second.you.rank,second.you.ahead,second.total],[1,null,2]);
  const seen=await get(board,id(1));
  assert.deepEqual(seen.top,[{name:"Sam",time:times[0],mine:false},{name:"Kiki",time:times.at(-1),mine:true}]);
  assert.deepEqual(seen.you,{name:"Kiki",time:times.at(-1),rank:2,ahead:{name:"Sam",time:times[0]}});
  assert.deepEqual(seen.leader,{name:"Sam",run:quick});
});

test("everyone has one row, with their best time",async()=>{
  const board=await localBoard();
  await post(board,{player:id(1),name:"Kiki",run:middle});
  const worse=await (await post(board,{player:id(1),name:"Kiki",run:slow})).json();
  assert.deepEqual([worse.saved,worse.reason,worse.you.time],[false,"slower",times[1]]);
  const again=await (await post(board,{player:id(1),name:"Kiki",run:middle})).json();
  assert.equal(again.saved,true,"posting the same run twice is not an error, the first answer may have been lost");
  const better=await (await post(board,{player:id(1),name:"Kiki II",run:quick})).json();
  assert.deepEqual([better.saved,better.total,better.top.length,better.you.name],[true,1,1,"Kiki II"]);
});

test("nobody can post someone else's race, not even with a harmless change",async()=>{
  const board=await localBoard();
  await post(board,{player:id(1),name:"Sam",run:quick});
  assert.deepEqual(await said(post(board,{player:id(2),name:"Thief",run:quick})),[409,"copied"]);
  // Braking during the countdown changes the recording and nothing else.
  const inputs=decode(quick);let forged=null;
  for(let bit=1;bit<256&&!forged;bit<<=1){const copy=[...inputs];copy[0]^=bit;const text=encode(copy);if(text!==quick&&replay(text)?.time===times[0]) forged=text;}
  assert.ok(forged,"the test needs a changed recording with the same result");
  assert.deepEqual(await said(post(board,{player:id(2),name:"Thief",run:forged})),[409,"copied"]);
  assert.equal((await get(board)).total,1);
});

test("a tie goes to whoever got there first",async()=>{
  let clock=1000;const board=await localBoard(":memory:",()=>clock++);
  board.sql("INSERT INTO racers (player,name,time,splits,run,at) VALUES ('a','Late',5000,'1','x',20),('b','Early',5000,'2','y',10)");
  const {top}=board.standings("a");
  assert.deepEqual(top.map(r=>r.name),["Early","Late"]);
  assert.equal(board.standings("a").you.rank,2);
  assert.equal(board.standings("b").you.rank,1);
});

test("a row can be taken off the board for good",async()=>{
  const board=await localBoard();
  await post(board,{player:id(1),name:"Sam",run:middle});await post(board,{player:id(2),name:"Kiki",run:slow});
  board.sql("UPDATE racers SET hidden = 1 WHERE name = 'Sam'");
  const seen=await get(board,id(1));
  assert.deepEqual([seen.top.map(r=>r.name),seen.total,seen.you,seen.leader.name],[["Kiki"],1,null,"Kiki"]);
  assert.deepEqual(await said(post(board,{player:id(1),name:"Sam",run:quick})),[403,"blocked"]);
});

test("bad requests are refused with a reason",async()=>{
  const board=await localBoard(), ok={player:id(1),name:"Sam",run:quick};
  assert.equal((await post(board,ok,{origin:"https://elsewhere.test"})).status,403);
  for(const bad of ["???","null","[]",{...ok,player:"me"},{...ok,player:undefined}]) assert.deepEqual(await said(post(board,bad)),[400,"request"]);
  for(const name of ["","<>",undefined,"   "]) assert.deepEqual(await said(post(board,{...ok,name})),[400,"name"]);
  for(const run of [undefined,"HA",7,quick.slice(0,quick.length>>1)]) assert.deepEqual(await said(post(board,{...ok,run})),[400,"run"]);
  assert.deepEqual(await said(post(board,{...ok,name:"F u c k"})),[400,"rude"]);
  assert.equal((await post(board,"x".repeat(MAX_RUN+3000))).status,413);
  assert.equal((await respond(new Request(site+"/api/race",{method:"DELETE"}),board)).status,405);
  assert.equal((await get(board)).total,0);
});

test("one address, and everybody together, can only post so often",async()=>{
  let clock=0;const board=await localBoard(":memory:",()=>clock);
  const junk={player:id(1),name:"Sam",run:"HA"};
  for(let i=0;i<6;i++) assert.deepEqual(await said(post(board,junk,{ip:"1.1.1.1"})),[400,"run"]);
  assert.deepEqual(await said(post(board,junk,{ip:"1.1.1.1"})),[429,"busy"]);
  assert.deepEqual(await said(post(board,junk,{ip:"2.2.2.2"})),[400,"run"]);
  clock+=61_000;
  assert.deepEqual(await said(post(board,junk,{ip:"1.1.1.1"})),[400,"run"]);
  for(let i=0;i<59;i++) await post(board,junk);
  assert.deepEqual(await said(post(board,junk)),[429,"busy"]);
});

test("a whole IPv6 block counts as one address",()=>{
  assert.equal(household("2001:db8:1:2:3:4:5:6"),household("2001:0db8:0001:0002::9"));
  assert.notEqual(household("2001:db8:1:2::9"),household("2001:db8:1:3::9"));
  assert.equal(household("2001:db8::1"),"2001:db8:0:0");
  assert.equal(household("203.0.113.7"),"203.0.113.7");
  assert.equal(household(null),"");
});

test("a board that breaks says so and gives nothing away",async()=>{
  const broken={standings(){throw new Error("secret path");},post(){throw new Error("secret path");}}, log=console.error;console.error=()=>{};
  try{
    const seen=await respond(new Request(site+"/api/race"),broken);
    assert.equal(seen.status,503);assert.deepEqual(await seen.json(),{ready:false});
    const sent=await post(broken,{player:id(1),name:"Sam",run:quick});
    assert.equal(sent.status,503);assert.deepEqual(await sent.json(),{saved:false,reason:"down"});
  }finally{console.error=log;}
});

test("names: rude ones are caught, ordinary ones are not",()=>{
  for(const name of ["fuck","FuCk3r","f.u.c.k","sh1t","$hit"]) assert.equal(decent(name.replace(/[^\p{L}\p{N} ._'-]/gu,"s")),false,name);
  for(const name of ["Sam","Tatsat","Kiki 2","Scunthorpe","Cassandra","Hancock","Zoë","王小明","Assad","Essex","Matsushita","Class of 99","Grape","Analyst","Shital","Dikshit","Cumming","Titania","Peacock","Basement"]) assert.equal(decent(name),true,name);
});

test("the list shows eight rows and always finds room for you",()=>{
  const top=Array.from({length:10},(_,i)=>({name:"R"+i,time:1000+i,mine:false}));
  assert.equal(rows({top,you:null}).length,8);
  const inside=rows({top:top.map((r,i)=>({...r,mine:i===2})),you:{name:"R2",time:1002,rank:3}});
  assert.deepEqual([inside.length,inside[2].mine,inside[2].place],[8,true,3]);
  for(const rank of [9,57]){
    const list=rows({top:top.map((r,i)=>({...r,mine:i===rank-1})),you:{name:"Me",time:9000,rank}});
    assert.deepEqual([list.length,list[6].place,list[7]],[8,7,{name:"Me",time:9000,place:rank,mine:true}]);
  }
});

test("your place is put in words",()=>{
  assert.equal(standing({you:null,total:4}),"");
  assert.equal(standing({you:{rank:1,ahead:null},total:1}),"You're 1st, and the only one on the board.");
  assert.equal(standing({you:{rank:1,ahead:null},total:9}),"You're 1st of 9.");
  assert.equal(standing({you:{rank:3,time:5840,ahead:{name:"Kiki",time:5000}},total:57}),"You're 3rd of 57, 0.84 seconds behind Kiki.");
  assert.equal(standing({you:{rank:2,time:5000,ahead:{name:"Kiki",time:5000}},total:2}),"You're 2nd of 2, level with Kiki, who was there first.");
});
