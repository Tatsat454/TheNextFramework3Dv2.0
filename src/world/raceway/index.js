import * as T from "three";
import { air, GLOW } from "./air.js";
import { ROADS, LAPS, LENGTH, CHASM, COLLAPSE, FISTS, WINDS, sectionAt } from "./track.js";
import { TICK, COUNTDOWN, TIERS, RIDER, racer, advance, packInput, encode, decode, replay, clock, distance, progress, gust, gustComing, ordinal, challengeHash, readChallenge } from "./sim.js";
import { RIVALS, pilot, createPack } from "./rivals.js";
import { createWorld } from "./world.js";
import { createPost } from "./post.js";
import { createKarts, createTags, dress, HERO, TIER } from "./karts.js";
import { createSparks, createRibbons, createRush } from "./effects.js";
import { createRig } from "./rig.js";
import { makeFrame, frame, onRoad } from "./road.js";
import { createHud } from "./hud.js";
import { createAudio } from "./audio.js";
import { fetchBoard, submitRun, personalBest, saveBest, saveName, savedName, rows as tableRows, standing, slower, REFUSED } from "./board.js";
import { poster } from "./poster.js";

const lerp=(a,b,k)=>a+(b-a)*k, GHOST="#8df5ff";
// What a kart looked like a tick ago, for drawing between ticks.
const KEEP=["road","s","x","h","th","v","steer"];
const keep=(r,o)=>{for(const k of KEEP) o[k]=r[k];return o;};
// Changing roads changes what s and x are measured from, so put the last place in the new road's terms first.
const recast=(o,r)=>{
  if(o.road===r.road||o.road&&r.road) return o;
  const q=ROADS[o.road||r.road];
  return o.road?{...o,road:0,s:q.to+o.s-q.n+1,x:o.x+q.back}:{...o,road:r.road,s:o.s-q.from,x:o.x-q.out};
};
const between=(o,r,k,out)=>{
  Object.assign(out,r);o=recast(o,r);
  let ds=r.s-o.s;if(!r.road&&ds<-LENGTH/2) ds+=LENGTH;
  if(o.road===r.road&&Math.abs(ds)<12){for(const key of KEEP) if(key!=="road"&&key!=="s") out[key]=lerp(o[key],r[key],k);out.s=o.s+ds*k;if(!r.road&&out.s>=LENGTH) out.s-=LENGTH;}
  return out;
};
const tierOf=r=>r.slide>=TIERS[2]?3:r.slide>=TIERS[1]?2:r.slide>=TIERS[0]?1:0;
// The storm builds through each lap as well as between them.
const weather=r=>{const k=Math.max(0,Math.min(1,progress(r)/LENGTH));return r.lap===1?.03+.20*k*(r.crossed?1:0):r.lap===2?.46+.22*k:.92+.08*k;};

export function createRaceway({renderer,music,clearKeys,follow,onLeave}){
  const camera=new T.PerspectiveCamera(64,innerWidth/innerHeight,.3,6000), scene=new T.Scene(), post=createPost(renderer);
  scene.add(camera);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)"), coarse=matchMedia("(pointer: coarse)"), audio=createAudio(music), rig=createRig(camera,()=>reduced.matches);
  const crew=[HERO,...RIVALS.map(dress)];
  let world=null,karts=null,spirit=null,tags=null,spray=null,ribbon=null,rush=null,building=null;

  let active=false,phase="load",paused=false,visit=0,carry=0,inputs=[];
  let me=racer(),pack=null,auto=null,ghost=null,best=null,friend=null,board=null,result=null,posted=false,posts=0;
  let area=-1,place=8,round=0,cut=true,hold=0,cheer=.3,hurt=0,fade=0,gapNote="",gapTime=0;
  const old=crew.map(()=>({})), pose=crew.map(()=>({})), ghostOld={}, ghostPose={}, focus=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3(), f=makeFrame();
  const keys=new Set(), touches=new Map(); let touchBoost=false,touchDrift=false,manual=false;

  const hud=createHud({race:start,leave,pause(){if(phase==="race") setPaused(!paused);},sound(){hud.sound(audio.toggle());},share,submit});

  // ---- Picture quality ------------------------------------------------------
  const LEVELS=[{ratio:.7,samples:0,mips:4,shadow:0},{ratio:1,samples:2,mips:4,shadow:1024},{ratio:1.25,samples:4,mips:5,shadow:2048},{ratio:1.6,samples:4,mips:5,shadow:2048}];
  let quality=coarse.matches?1:2,ratio=1,slow=0,frames=0,settle=0,locked=false;
  const size=new T.Vector2();
  function resize(){
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(!active) return;
    const q=LEVELS[quality];renderer.setPixelRatio(Math.min(devicePixelRatio,q.ratio));renderer.setSize(innerWidth,innerHeight);
    renderer.getDrawingBufferSize(size);post.setSize(size.x,size.y,{samples:q.samples,mipCount:q.mips});
    if(world){world.light.sun.castShadow=q.shadow>0;if(q.shadow) world.shadows(q.shadow);}
  }
  function watchSpeed(dt){
    if(locked||document.hidden) return;
    if(settle>0){settle-=dt;return;}
    frames++;slow+=dt;if(slow<1.2) return;
    if(frames/slow<46&&quality){quality--;settle=1;resize();}
    frames=slow=0;
  }

  // ---- Building the course, behind the loading screen -----------------------
  const breathe=()=>new Promise(done=>{const t=setTimeout(done,60);requestAnimationFrame(()=>{clearTimeout(t);setTimeout(done,0);});});
  async function build(){
    world=createWorld(scene);
    const n=world.steps.length+4;let i=0;
    const say=text=>{hud.loading(i++/n,text);return breathe();};
    for(const step of world.steps){await say(step.name);step.run();}
    await say("Rolling out the karts");
    karts=createKarts(scene,crew);tags=createTags(scene,crew.slice(1));spray=createSparks(scene);ribbon=createRibbons(scene);rush=createRush(camera);
    await say("Painting the islands");
    await Promise.all([world.ready(),Promise.race([document.fonts?.load("italic 800 40px Kanit").catch(()=>{}),new Promise(r=>setTimeout(r,2500))])]);
    world.signs.rewrite();tags.dispose();tags=createTags(scene,crew.slice(1));
    await say("Warming up the engines");
    frame(ROADS[0],LENGTH-40,f);onRoad(f,0,4,camera.position);camera.lookAt(a.copy(f.p).addScaledVector(f.t,50));camera.updateMatrixWorld();
    resize();
    const probe=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType});renderer.setRenderTarget(probe);
    // The island may be on screen again while we wait, so give the picture straight back.
    let ready;try{ready=renderer.compileAsync(scene,camera);}finally{renderer.setRenderTarget(null);}
    try{await Promise.race([ready,new Promise(r=>setTimeout(r,12000))]);}catch{/* they compile on first sight instead */}
    probe.dispose();
    await say("Lights on");
  }

  // ---- Coming and going -----------------------------------------------------
  async function enter({challenge}={}){
    if(active) return;
    active=true;const id=++visit;
    clearKeys();follow.releaseLook();keys.clear();touches.clear();touchBoost=touchDrift=false;
    ratio=renderer.getPixelRatio();document.body.classList.add("racing");hud.root.hidden=false;hud.sound(true);
    friend=challenge||friend;phase="load";hud.phase("load");
    audio.enter();audio.unlock();hud.sound(audio.audible);
    try{ if(!building) building=build(); await building; }
    catch(error){ building=world=karts=null;scene.clear();scene.add(camera);console.error(error);if(id===visit) {hud.loading(0,"The course didn't load. Leave and drive back in to try again.");} return; }
    if(id!==visit||!active) return;
    resize();menu();render(.016);await breathe();hud.loaded();settle=1.5;
    if(await refresh()&&id===visit&&phase==="menu") standings();
  }
  function reset(){
    me=racer();pack=createPack();auto=null;inputs=[];carry=0;area=-1;round++;cut=true;hold=0;hurt=0;result=null;posted=false;place=8;gapNote="";
    pack.pack.forEach((k,i)=>keep(k.r,old[i+1]));keep(me,old[0]);ribbon.clear();
  }
  function menu(){
    reset();phase="menu";paused=false;hud.paused(false);best=personalBest();
    // The demo race starts already rolling.
    for(let i=0;i<COUNTDOWN+40;i++) pack.step(pack.pack[2].r);
    rig.begin();air.uStorm.value=.03;
    hud.clear();hud.phase("menu");hud.menu({touch:coarse.matches,friend,best});standings();
  }
  function start(){
    if(!active||!karts) return;
    audio.unlock();hud.sound(audio.audible);reset();best=personalBest();
    keys.clear();touchBoost=touchDrift=false;manual=false;hud.clear();setPaused(false);
    // One ghost at most: a friend's challenge first, then your own best, then the board's leader.
    const who=friend?{name:friend.name,run:friend.run}:best?{name:"Your best",run:best.run}:board?.leader?{name:board.leader.name,run:board.leader.run}:null;
    ghost=null;spirit?.dispose();spirit=null;
    if(who){
      const list=decode(who.run),r=racer(),marks=[];
      for(const input of list){advance(r,input);for(const e of r.events) if(e==="gate"||e==="lap") marks.push(r.tick);if(r.done) break;}
      ghost={name:who.name,inputs:list,marks,time:r.time,r:racer(),passed:0};keep(ghost.r,ghostOld);
      spirit=createKarts(scene,[{...HERO,color:GHOST,trim:GHOST}],{ghost:GHOST});
    }
    air.uStorm.value=.03;phase="race";hud.phase("race");rig.begin();
    world.lamps.forEach(l=>l.material.color.set("#200808"));
    document.activeElement?.blur();
  }
  function setPaused(v){paused=v;hud.paused(v);audio.pause(v);if(v){keys.clear();touchBoost=touchDrift=false;}else document.activeElement?.blur();}
  function leave(){
    if(!active) return;
    active=false;paused=false;visit++;audio.leave();keys.clear();clearKeys();hud.root.hidden=true;hud.clear();
    document.body.classList.remove("racing");renderer.setRenderTarget(null);renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);
    if(friend){friend=null;history.replaceState(null,"",location.pathname+location.search);}
    onLeave();
  }

  // ---- The end of a race ----------------------------------------------------
  const copy=r=>({...r,got:r.got.slice(),crumble:r.crumble.slice(),bolt:{...r.bolt},splits:[...r.splits],events:[]});
  const coast=r=>{r.done=false;r.lap=LAPS;r.gate=0;r.crossed=1;}; // keep everyone rolling behind the results
  async function finish(){
    const run=encode(inputs),previous=best,time=me.time,id=round,out=pack.pack.map(k=>({name:k.name,color:k.color,time:k.time,r:k.time?null:copy(k.r)}));
    hud.clear();live(time);
    phase="finish";auto={r:me,think:pilot(2)};coast(me);rig.begin();audio.quiet();audio.cue("finish");cheer=1;
    // Everyone still out there drives the rest of their race now, a slice per frame, so the order is real.
    for(const k of out) if(k.r){
      const think=pilot(RIVALS.findIndex(q=>q.name===k.name));
      for(let i=1;i<=60*200&&!k.r.done;i++){advance(k.r,think(k.r));if(i%1200===0){await breathe();if(id!==round||!active) return;}}
      k.time=k.r.done?k.r.time:Infinity;
    }
    const rows=out.map(({name,color,time:t})=>({name,color,time:t}));
    rows.push({name:savedName()||"You",color:HERO.color,time,mine:true});rows.sort((x,y)=>x.time-y.time);
    const spot=rows.findIndex(r=>r.mine)+1,record=!previous||time<previous.time;
    result={run,time,place:spot};
    if(record){saveBest(run);best={run,time};}
    const lead=rows[0].time;
    hud.order(rows.map((r,i)=>({...r,place:i+1,value:i?(r.time===Infinity?"":"+"+((r.time-lead)/1000).toFixed(2)):clock(r.time)})));
    const rival=rows[spot===1?1:spot-2],gap=(Math.abs(rival.time-time)/1000).toFixed(2);
    let verdict=spot===1?`${gap} seconds clear of ${rival.name}.`:`${gap} seconds behind ${rival.name}.`;
    if(friend) verdict+=time<friend.time?` You beat ${friend.name}'s ${clock(friend.time)}.`:` ${friend.name}'s ${clock(friend.time)} still stands.`;
    else if(record&&previous) verdict+=" That's a new best.";
    const kept=board?.you&&board.you.time<=time,offline=!board;
    hud.result({place:spot,time,verdict,name:savedName(),canPost:!!board&&!kept});if(kept) hud.note(slower(board));hud.phase("finish");standings();
    // Others may have posted while you were out there, or the board has only now come back.
    refresh().then(latest=>{if(!latest||id!==round||!active||phase!=="finish"||posted) return;standings();if(offline) hud.offer(!(latest.you?.time<=time));});
    if(!reduced.matches) for(let i=0;i<9;i++) setTimeout(()=>{if(!active||phase!=="finish") return;frame(ROADS[0],(30+Math.random()*60),f);onRoad(f,(Math.random()-.5)*60,24+Math.random()*22,a);const c=[GLOW.gold,GLOW.cyan,GLOW.rose,GLOW.violet][i%4];spray.burst(a,c,46,26,{size:.5,life:1.5,fall:9,glow:3});spray.burst(a,"#ffffff",12,12,{size:1.1,life:.8,as:"star",glow:2});},200+i*330);
  }
  // Null means no board answered, and then the last one it gave still stands.
  // An answer from before your own post landed is out of date.
  async function refresh(){const before=posts,latest=await fetchBoard();if(!latest||before!==posts) return null;return board=latest;}
  function standings(){
    if(board) return hud.standings(tableRows(board),{title:"Fastest races",note:board.top.length?(posted&&phase==="finish"?"":standing(board)):"Nobody has posted a time yet. Be the first."});
    hud.standings(best?[{name:"Your best",time:best.time}]:[],{title:"On this device",note:best?"":"Finish a race to set a time."});
  }
  async function submit(name){
    if(!result||posted) return;
    saveName(name);hud.busy();const id=visit,sent=result.run,answer=await submitRun(name,sent);
    // A saved time comes with the new standings, and so does one that didn't beat your own.
    if(answer.top){posts++;board={...board,...answer};}
    if(id!==visit||result?.run!==sent) return;
    if(answer.top){posted=true;hud.note(answer.saved?`Posted. ${standing(answer)}`:slower(answer),true);standings();}
    else hud.note(REFUSED[answer.reason]||"The board didn't answer. Your run is safe, so try again.");
  }
  async function share(){
    if(!result) return;
    const url=location.origin+location.pathname+"?race"+challengeHash(savedName(),result.run);
    try{await navigator.clipboard.writeText(url);hud.note(`Link copied. Whoever opens it races your ${clock(result.time)}.`);}
    catch{hud.note("This browser blocked copying the link.");}
  }

  // ---- Controls -------------------------------------------------------------
  let robot=null;
  const held=(...codes)=>codes.some(c=>keys.has(c));
  function readInput(){
    if(robot) return robot();
    let steer=Number(held("KeyD","ArrowRight"))-Number(held("KeyA","ArrowLeft"));for(const s of touches.values()) steer+=s;
    const brake=held("KeyS","ArrowDown");
    // Until someone finds the accelerator, the kart drives itself forward.
    const boost=held("ShiftLeft","ShiftRight","KeyE")||touchBoost;
    const gas=held("KeyW","ArrowUp")||boost&&me.tick>0||(!manual&&!brake&&me.tick>-22);
    return packInput(Math.max(-1,Math.min(1,steer)),{gas,brake,hop:held("Space")||touchDrift,boost});
  }
  window.addEventListener("keydown",e=>{
    if(!active) return;
    e.stopImmediatePropagation();
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.target.matches?.("input")){if(e.code==="Escape") e.target.blur();return;}
    if(e.code==="Escape"){e.preventDefault();if(!e.repeat) phase==="race"?setPaused(!paused):leave();return;}
    if(phase!=="race") return;
    // Next to the boost key, R would throw away a good lap. It restarts from the pause screen only.
    if(paused){if(e.code==="KeyR"&&!e.repeat) start();return;}
    if(/^(Key[WASDE]|Arrow(Left|Right|Down|Up)|Space|Shift(Left|Right))$/.test(e.code)){e.preventDefault();keys.add(e.code);if(e.code==="KeyW"||e.code==="ArrowUp") manual=true;}
  },true);
  window.addEventListener("keyup",e=>keys.delete(e.code));
  const rest=()=>{keys.clear();touches.clear();touchBoost=touchDrift=false;if(active&&phase==="race"&&!paused) setPaused(true);};
  window.addEventListener("blur",rest);
  document.addEventListener("visibilitychange",()=>{if(document.hidden) rest();});
  window.addEventListener("resize",()=>{if(active) resize();});
  const side=e=>{const box=hud.steer.getBoundingClientRect();return e.clientX<box.left+box.width/2?-1:1;};
  hud.steer.addEventListener("pointerdown",e=>{touches.set(e.pointerId,side(e));hud.steer.setPointerCapture(e.pointerId);});
  hud.steer.addEventListener("pointermove",e=>{if(touches.has(e.pointerId)) touches.set(e.pointerId,side(e));});
  for(const type of ["pointerup","pointercancel","lostpointercapture"]) hud.steer.addEventListener(type,e=>touches.delete(e.pointerId));
  for(const [node,set] of [[hud.boost,v=>touchBoost=v],[hud.drift,v=>touchDrift=v]]){
    node.addEventListener("pointerdown",e=>{e.preventDefault();set(true);node.setPointerCapture(e.pointerId);});
    for(const type of ["pointerup","pointercancel","lostpointercapture"]) node.addEventListener(type,()=>set(false));
  }

  // ---- One tick ---------------------------------------------------------------
  const wheel=(k,s,out)=>out.copy(k.at).addScaledVector(k.right,s*1.0).addScaledVector(k.ahead,-1.0).addScaledVector(k.up,.12);
  function react(r,k,mine){
    const lively=mine||k.at.distanceToSquared(camera.position)<4900;if(!lively) return;
    const run=b.copy(k.ahead).multiplyScalar(r.v*.55).clone(),n=mine?1:.4,cue=id=>mine&&audio.cue(id);
    for(const e of r.events){
      if(e==="hop") cue("hop");
      else if(e==="jump"){cue("jump");spray.burst(k.at,GLOW.cyan,20*n,9,{drift:run,size:.22,glow:3});}
      else if(e==="land"){cue("land");if(mine) rig.kick(.7);spray.ring(k.at,k.up,"#ffe9c9",9,.45,.9);for(let i=0;i<8*n;i++) spray.one(k.at,a.randomDirection().multiplyScalar(6).setY(1.5).add(run),"#cbbfd6",{as:"puff",size:2.4,life:.8});}
      else if(e==="trick") {cue("trick");spray.burst(k.at,"#ffffff",8*n,5,{as:"star",size:.7,life:.6,glow:1.6,drift:run});}
      else if(e==="flair"){cue("flair");spray.ring(k.at,k.up,GLOW.gold,8,.4,2);spray.burst(k.at,GLOW.gold,24*n,10,{drift:run,size:.24,glow:3});}
      else if(e.startsWith("turbo")||e==="start"){const c=e==="start"?GLOW.gold:TIER[+e.slice(5)];cue(e);if(mine) rig.kick(.3);spray.burst(k.at,c,30*n,11,{drift:run,size:.26,glow:3.2});spray.ring(k.at,k.up,c,6,.35,2);if(e==="start"&&mine) hud.call("Rocket start",1,"good");}
      else if(e==="pad"){cue("pad");if(mine) rig.kick(.35);spray.burst(k.at,GLOW.cyan,20*n,8,{drift:run,size:.24,glow:3});}
      else if(e==="burn"){cue("burn");if(mine) rig.kick(.4);spray.ring(k.at,a.copy(k.ahead),GLOW.cyan,7,.4,2.4);}
      else if(e==="crystal"){cue("crystal");spray.burst(a.copy(k.at).addScaledVector(k.up,1),"#b58bff",7*n,6,{drift:run,size:.2,glow:3});if(mine) spray.one(a,run,"#e8d8ff",{as:"star",size:1.7,life:.35,glow:1.5});}
      else if(e==="bump"){cue("bump");if(mine) rig.kick(.8);spray.burst(a.copy(k.at).addScaledVector(k.right,Math.sign(r.x||1)*1.2),"#ffb566",16*n,10,{size:.2,fall:16,glow:3,drift:run});}
      else if(e==="smash"){cue("smash");if(mine){rig.kick(1.2);hud.call("Hidden passage",1.4,"good");}for(let i=0;i<16;i++) spray.one(k.at,a.randomDirection().multiplyScalar(12).add(run),"#c9b8a8",{as:"puff",size:4,life:1.2});}
      else if(e==="crush"){cue("crush");if(mine){rig.kick(1.6);hurt=1;}spray.ring(k.at,k.up,"#ffd9a0",11,.5,1.4);}
      else if(e==="zap"){cue("zap");if(mine){rig.kick(1.4);hurt=1;hud.call("Struck",1,"bad");}spray.burst(k.at,"#cfe4ff",40*n,14,{size:.3,glow:4});}
      else if(e==="fall"){cue("fall");for(let i=0;i<6;i++) spray.one(k.at,a.randomDirection().multiplyScalar(4),"#e8dcf4",{as:"puff",size:3,life:1});}
      else if(e==="rescue"){cue("rescue");spray.burst(k.at,GLOW.cyan,26,7,{size:.24,glow:3});if(mine) cut=true;}
      else if(e==="strike"){frame(ROADS[r.bolt.road],r.bolt.s,f);onRoad(f,r.bolt.x,.2,a);if(mine){world.sky.strike(a);audio.thunder(a.distanceTo(k.at)*2,1.1);rig.kick(.9);spray.ring(a,f.u,"#d9ccff",13,.5,2.4);spray.burst(a,"#cfd8ff",40,15,{size:.3,fall:14,glow:4});}}
    }
    // Sparks grow with the drift, and say how big the boost will be.
    const tier=tierOf(r);
    if(r.drift&&r.h<=0&&(mine||r.tick%3===0)){
      wheel(k,-r.drift,a);const c=tier?TIER[tier]:"#ffe6c4";
      for(let i=0;i<(tier?2:1);i++) spray.one(a,b.randomDirection().multiplyScalar(3.4).addScaledVector(k.ahead,r.v*.45).addScaledVector(k.right,-r.drift*4).setY(2+Math.random()*4),c,{size:tier?.16+tier*.05:.10,life:.35,fall:15,glow:tier?3.6:1.6});
      if(r.tick%4===0) spray.one(a,b.copy(k.ahead).multiplyScalar(r.v*.25).setY(1),"#d8cde4",{as:"puff",size:1.3+tier*.3,life:.6});
    }
    if(mine&&r.scrape>0&&r.v>8){a.copy(k.at).addScaledVector(k.right,Math.sign(r.x)*1.2).addScaledVector(k.up,.5);spray.burst(a,"#ffab52",2,6,{size:.15,fall:16,glow:3,drift:run});}
    if(air.uRain.value>.25&&r.h<=0&&r.v>16&&r.tick%(mine?2:5)===0){wheel(k,r.tick%4<2?-1:1,a);spray.one(a,b.copy(k.ahead).multiplyScalar(r.v*.42).setY(2.4),"#b9c4e6",{as:"puff",size:1.5,life:.42});}
  }
  function step(){
    keep(me,old[0]);pack.pack.forEach((k,i)=>keep(k.r,old[i+1]));
    if(phase==="menu"){pack.step(pack.pack[2].r);for(const k of pack.pack) if(k.r.done) {coast(k.r);k.r.lap=1+(k.demo=((k.demo||0)+1)%3);}return;}
    const tierBefore=tierOf(me),crumbled=[...me.crumble];
    if(auto){advance(me,auto.think(me));if(me.done) coast(me);}
    else{const input=readInput();inputs.push(input);advance(me,input);}
    pack.step(me);
    for(const k of pack.pack) if(k.r.done){k.time||=k.r.time;coast(k.r);}
    if(ghost&&!ghost.over){keep(ghost.r,ghostOld);const input=ghost.inputs[ghost.at=(ghost.at??-1)+1];if(input===undefined||ghost.r.done) ghost.over=true;else advance(ghost.r,input);}
    react(me,karts.state[0],true);pack.pack.forEach((k,i)=>react(k.r,karts.state[i+1],false));
    if(auto) return;
    if(tierOf(me)>tierBefore&&me.drift) audio.cue("tier");
    // Three, two, one.
    if(me.tick<=0){
      const n=Math.ceil(-me.tick/60),was=Math.ceil(-(me.tick-1)/60);
      if(n!==was&&n>0&&n<=2||me.tick===-COUNTDOWN+1){const say=me.tick===-COUNTDOWN+1?3:n;hud.call(String(say),.8);audio.cue("count");}
      const lit=Math.min(4,Math.floor((me.tick+COUNTDOWN)/(COUNTDOWN/4.4)));world.lamps.forEach((l,i)=>l.material.color.setRGB(i<=lit?5:.13,i<=lit?.35:.03,i<=lit?.2:.03));
      if(me.tick===0){hud.call("Go",.9,"big");audio.cue("go");world.lamps.forEach(l=>l.material.color.setRGB(.4,5,1.4));cheer=1;}
    }
    for(const e of me.events){
      if(e==="lap"&&!me.done){cheer=1;const last=me.lap===LAPS;audio.cue(last?"final":"lap");hud.call(last?"Final lap":`Lap ${me.lap}`,1.8,"big");}
      if((e==="gate"||e==="lap")&&ghost){const t=ghost.marks[ghost.passed++];if(t!==undefined&&e==="gate"&&ghost.passed%4===2){const d=(me.tick-t)/60;hud.call(`${d<=0?"−":"+"}${Math.abs(d).toFixed(2)} ${ghost.name}`,1.3,d<=0?"good":"bad");}}
      if(e==="crumble") audio.cue("crumble");
    }
    if(me.done) return finish();
    const here=sectionAt(progress(me));
    if(me.tick>0&&me.crossed&&here!==area){area=here;if(!(here===0&&progress(me)>LENGTH/2)) hud.section(here);}
    warn(crumbled);
    if(inputs.length>=60*60*11.9) menu(); // nobody is out this long by accident
  }
  // Every hazard is announced before it can hurt.
  let told="",lost=0;
  function warn(){
    let kind="",text="",dir=0;const now=progress(me),wind=gustComing(me.tick,me.lap),blow=gust(me.tick,me.lap),strike=me.tick>0&&me.bolt.hit>me.tick;
    if(me.lap===LAPS&&me.crossed&&!me.road) for(let i=0;i<COLLAPSE.length;i++){const c=COLLAPSE[i],d=c.from-now;if(d<230&&now<c.to){const mid=(Math.max(c.x0,-14)+Math.min(c.x1,14))/2;kind="fall";dir=mid<0?1:-1;text=mid<0?"Road collapsing, keep right":"Road collapsing, keep left";}}
    if(!kind&&!me.road&&CHASM.from-now<Math.max(76,me.v*2.6)&&now<CHASM.to-6){kind="fall";dir=-1;text="Gap ahead, keep left";}
    if(!kind&&strike){kind="strike";const d=me.x-me.bolt.x;text=d>=0?"Lightning, go right":"Lightning, go left";dir=d>=0?1:-1;}
    if(!kind&&me.lap>1&&!me.road&&FISTS.some(q=>q.s-now<110&&q.s-now>4)){kind="strike";text="Watch the stone rams";}
    if(!kind&&me.wind!==0&&Math.abs(blow)>1){kind="wind";dir=blow;text="Crosswind";}
    else if(!kind&&wind&&inWind(now)){kind="wind";dir=wind;text=wind>0?"Wind building from the left":"Wind building from the right";}
    if(!kind&&me.lap>1&&!me.road){const rider=ROADS[RIDER],d=rider.from-now;if(d>0&&d<210){kind="wind";dir=rider.side??rider.out;text="Storm Rider is open";}}
    lost=Math.abs(me.th)>1.9&&me.v>5&&!me.fall?lost+1:0;
    if(lost>40){kind="fall";dir=0;text="Wrong way, turn around";}
    if(kind&&kind+text!==told) audio.cue("warn");told=kind+text;hud.alert(kind,text,dir);
  }
  const inWind=s=>WINDS.some(([p,q])=>s>p-160&&s<q);
  function flow(){ // who is where
    const mine=distance(me);let ahead=null,behind=null,n=1;
    for(const k of pack.pack){const d=distance(k.r)-mine;if(k.time||d>0){n++;if(!k.time&&(!ahead||d<ahead.d)) ahead={d,k};}else if(!behind||d>behind.d) behind={d,k};}
    place=n;const near=n===1?behind:ahead;
    if((gapTime-=1)<0){gapTime=20;gapNote=near&&me.tick>120?`${n===1?"+":"−"}${(Math.abs(near.d)/Math.max(14,me.v)).toFixed(1)} s ${near.k.name}`:"";}
  }

  const live=(ms,dt=0)=>hud.update(dt,{ms:Math.max(0,ms),place,lap:me.lap,gap:gapNote,r:me,karts:[...pack.pack.map(q=>({r:q.r,color:q.color})),{r:me,color:HERO.color,me:true}]});

  // ---- One frame --------------------------------------------------------------
  function render(dt,draw=true){
    if(!world||!karts||!pack) return;
    dt=Math.min(dt,.1);const run=paused?0:dt;
    if(!paused&&phase!=="load"){
      carry=Math.min(carry+dt,.13);
      while(carry>=TICK){step();carry-=TICK;}
    }
    const k=carry/TICK;
    between(old[0],me,k,pose[0]);pack.pack.forEach((q,i)=>between(old[i+1],q.r,k,pose[i+1]));pose[0].hidden=phase==="menu"||phase==="load";
    karts.update(run,pose,{lens:camera});
    const mine=karts.state[0],lead=phase==="menu"||phase==="load"?pack.pack[2].r:me;
    if(spirit){between(ghostOld,ghost.r,k,ghostPose);ghostPose.hidden=ghost.over||phase!=="race";spirit.update(run,[ghostPose]);spirit.skin.uniforms.shown.value=T.MathUtils.smoothstep(spirit.state[0].at.distanceTo(mine.at),1.5,8)*(me.tick<30?0:1);}
    if(phase==="menu"||phase==="load"){rig.show(dt,{state:karts.state.slice(1)},pack.pack.map(q=>q.r));focus.copy(karts.state[3].at);}
    else if(phase==="finish"){rig.orbit(dt,mine);focus.copy(mine.at);}
    else if(!paused||hold<2){rig.chase(Math.max(dt,.001),mine,pose[0],{drop:reduced.matches?0:T.MathUtils.smoothstep(-me.tick,40,176),snap:cut});cut=false;hold++;focus.copy(mine.at).addScaledVector(mine.ahead,26);}
    if(phase==="menu") focus.copy(camera.position).lerp(karts.state[3].at,.5);
    camera.updateMatrixWorld();
    cheer+=((phase==="finish"?.8:.3)-cheer)*Math.min(1,run*.5);hurt*=Math.exp(-run*2.4);
    const want=phase==="menu"?weather(lead)*.9:weather(me),blow=phase==="race"&&me.wind?gust(me.tick,me.lap):0;
    const heard=world.update(run,camera,focus,{storm:want,gust:blow,wind:mine.right,racer:phase==="menu"?lead:me,tick:(phase==="menu"?lead:me).tick+k,cheer,reduced:reduced.matches});
    if(heard!==null&&phase!=="menu"&&!paused) audio.thunder(heard,.7);
    spray.update();
    if(phase==="race"&&!paused){const tier=tierOf(me);ribbon.update(run,mine,me.fall?null:me.boost>0?GLOW.cyan:me.drift&&tier?TIER[tier]:null);}else if(phase!=="race") ribbon.clear();
    rush.update(run,phase==="race"&&!reduced.matches?(me.boost>0?1:T.MathUtils.clamp((me.v-40)/14,0,.35)):0);
    tags.update(karts.state.slice(1),camera,phase==="race"&&me.tick>0);
    if(phase==="race"){
      flow();
      if(!paused){const crowd=(1-T.MathUtils.smoothstep(Math.min(progress(me),LENGTH-progress(me)),60,330))*.5;audio.drive(me,{rain:air.uRain.value,gust:blow,crowd});}
      fade+=((me.fall?Math.min(1,me.fall/40):0)-fade)*Math.min(1,dt*7);
    }else fade*=Math.exp(-dt*6);
    if(phase==="race") live((me.tick+k)*TICK*1000,paused?0:dt);
    const auto_=renderer.autoClear;
    if(draw) post.render(scene,camera,{speed:phase==="race"&&!reduced.matches?T.MathUtils.clamp((me.v-30)/24,0,1)*(me.boost>0?1:.4):0,hurt,fade});
    renderer.autoClear=auto_;
    if(!paused&&phase!=="load") watchSpeed(dt);
  }

  // The island gate looks into the real course once it has been built.
  const inside=new T.Matrix4(),seen=new T.Matrix4(),peek=new T.PerspectiveCamera(),up=new T.Vector3(0,1,0),TIP=new T.Matrix4().makeRotationX(.23);let turn=0; // tipped back, so the sky shows from the island's high camera
  function preview(from,gate,buffer,dt,near){
    if(!world||!karts||active) return false;
    if(turn++%3) return true;
    frame(ROADS[0],LENGTH-52,f);inside.makeBasis(a.copy(f.t).cross(up).normalize(),up,b.copy(f.t).setY(0).normalize().negate()).multiply(TIP).setPosition(f.p.addScaledVector(up,4.2));
    const fresh=phase!=="gate"; // one set of shadows is enough for a still view
    if(fresh){reset();phase="gate";for(let i=0;i<COUNTDOWN;i++) pack.step(pack.pack[2].r);}
    peek.copy(from,false);peek.matrixAutoUpdate=false;seen.copy(gate).invert().multiply(from.matrixWorld);peek.matrix.multiplyMatrices(inside,seen);peek.matrix.decompose(peek.position,peek.quaternion,peek.scale);
    peek.near=Math.max(.3,near);peek.far=5000;peek.updateProjectionMatrix();peek.updateMatrixWorld(true);
    pack.pack.forEach((q,i)=>Object.assign(pose[i+1],q.r));pose[0]={...me};karts.update(dt*2,pose);
    tags.update([],peek,false);rush.update(0,0);
    world.update(dt*2,peek,f.p,{storm:.05,racer:me,tick:0});
    const auto=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=auto&&fresh;
    renderer.setRenderTarget(buffer);renderer.render(scene,peek);renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=auto;
    return true;
  }

  return {
    get active(){return active;},enter,render,preview,readChallenge,
    refresh,poster:(left,right)=>poster(left,right,personalBest()?.time,board),
    debug:{
      set quality(q){quality=q;locked=true;resize();},get quality(){return quality;},get state(){return {phase,paused,quality,place,tick:me.tick,lap:me.lap,road:me.road,s:me.s,x:me.x,v:me.v,h:me.h,gate:me.gate,boost:me.boost,tank:me.tank,fall:me.fall,done:me.done};},
      get world(){return world;},get karts(){return karts;},get pack(){return pack;},get me(){return me;},camera,renderer,scene,
      // Skip ahead with the autopilot at the wheel.
      run(ticks,index=2){const think=pilot(index);for(let i=0;i<ticks&&phase==="race";i++){const input=think(me);keep(me,old[0]);inputs.push(input);advance(me,input);pack.step(me);for(const q of pack.pack) if(q.r.done){q.time||=q.r.time;coast(q.r);}if(me.done) finish();}air.uStorm.value=weather(me);rig.begin();hold=0;return this.state;},
      pilot(on,index=2,only=0){const think=pilot(index,only);robot=on?()=>think(me):null;}
    }
  };
}
