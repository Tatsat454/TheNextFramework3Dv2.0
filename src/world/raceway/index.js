import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { shared } from "../shading.js";
import { course, frame } from "./course.js";
import { TICK, PILOTS, racer, advance, packInput, encode, replay, drive, clock, challengeHash, readChallenge } from "./sim.js";
import { createRaceScene, makeFrame } from "./scene.js";
import { playerKart, spiritKart, trail, sparks, streaks, place } from "./karts.js";
import { raceHUD } from "./hud.js";
import { raceAudio } from "./audio.js";
import { fetchBoard, submitRun, personalBest, saveBest, saveName, savedName } from "./board.js";

const lerp=(a,b,k)=>a+(b-a)*k;
const POSE=["s","x","h","v","vx","steer"];
const blend=(a,b,k)=>{const out={...b};for(const key of POSE) out[key]=lerp(a[key],b[key],k);return out;};

// An opponent is anything with a name, a colour and pose(tick). Recorded runs do it
// today. A network racer only needs to return its latest {s,x,h,v,vx,steer}.
export function recorded(name,color,run){
  const result=typeof run==="string"?replay(run):run;
  const r=racer(), states=[{...r}];
  for(const input of result.inputs){ advance(r,input); states.push({...r}); if(r.done) break; }
  const last=states.at(-1);
  return {
    name,color,time:result.time,splits:result.splits,
    pose(tick){
      const i=Math.floor(tick);
      if(i+1<states.length) return blend(states[i],states[i+1],tick-i);
      // Roll on past the line instead of freezing under the gate.
      return {...last,s:last.s+Math.min(400,(tick-states.length+1)*TICK*last.v*.6),vx:0,steer:0};
    }
  };
}

export function createRaceway({renderer,music,clearKeys,follow,onLeave}){
  const camera=new T.PerspectiveCamera(62,innerWidth/innerHeight,.3,5200);
  const world=createRaceScene(), {scene}=world;
  scene.add(camera);
  const me=playerKart(scene), tail=trail(scene), spray=sparks(scene), rush=streaks(camera);
  const audio=raceAudio(music);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const sam=recorded(PILOTS.sam.name,PILOTS.sam.color,drive(PILOTS.sam));
  const pip=recorded(PILOTS.pip.name,PILOTS.pip.color,drive(PILOTS.pip));
  const f=makeFrame(), look=makeFrame(), eye=new T.Vector3(), aim=new T.Vector3(), upward=new T.Vector3(0,1,0), at=new T.Vector3();

  let active=false,phase="menu",paused=false,t=0,ticks=0,carry=0,count=0,now=racer(),before={...now},inputs=[];
  let field=[],karts=[],target=sam,best=null,friend=null,board=null,result=null,finished=0,shake=0,shot=-1,posted=false,visit=0;
  const keys=new Set(), touches=new Map();
  let touchBoost=false;

  const hud=raceHUD({
    race:start,
    leave,
    pause(){ if(phase==="race"||phase==="count") setPaused(!paused); },
    sound(){ audio.toggle(); hud.sound(audio.audible); },
    share, submit
  });

  // Bloom at half size, with a cheaper path for slower devices.
  let composer=null,bloom=null,quality=2,ratio=1,slow=0,frames=0;
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    if(!active) return;
    const wanted=Math.min(devicePixelRatio,quality===2?1.75:quality===1?1.25:1);
    renderer.setPixelRatio(wanted);
    renderer.setSize(innerWidth,innerHeight);
    composer?.setPixelRatio(wanted);
    composer?.setSize(innerWidth,innerHeight);
    bloom?.resolution.set(innerWidth/2,innerHeight/2);
  }
  function buildComposer(){
    const buffer=new T.WebGLRenderTarget(innerWidth,innerHeight,{type:T.HalfFloatType,samples:4});
    composer=new EffectComposer(renderer,buffer);
    composer.addPass(new RenderPass(scene,camera));
    bloom=new UnrealBloomPass(new T.Vector2(innerWidth/2,innerHeight/2),.42,.55,.92);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  let locked=false;
  function watchSpeed(dt){
    if(locked) return;
    // Judge a second at a time and only ever step down.
    frames++; slow+=dt;
    if(slow<1) return;
    if(frames<38 && quality && !document.hidden){ quality--; resize(); }
    frames=slow=0;
  }

  function loadField(){
    for(const k of karts) k.dispose();
    best=personalBest();
    field=[sam,pip];
    if(best) field.push(recorded("Your best","#ffffff",best));
    if(friend) field.push(recorded(friend.name,"#ff9ad2",friend));
    else if(board?.leader && board.leader.run!==best?.run) field.push(recorded(board.leader.name,"#ff9ad2",board.leader));
    target=friend?field.at(-1):best?field[2]:sam;
    karts=field.map(o=>spiritKart(scene,o));
  }
  function showStandings(mark=-1,rank=0){
    if(board) return hud.standings(board.top,{title:"Fastest runs",mark,
      note:board.top.length?(rank>10?`You are number ${rank}.`:""):"No runs yet. Yours could be the first plaque here."});
    // Without the online board, show who is on the road.
    const rows=field.map(({name,time})=>({name,time})).sort((a,b)=>a.time-b.time);
    hud.standings(rows,{title:"On the road tonight",mark:rows.findIndex(r=>r.name==="Your best")});
  }

  async function enter({challenge}={}){
    if(active) return;
    active=true; const id=++visit;
    clearKeys(); follow.releaseLook();
    keys.clear(); touches.clear(); touchBoost=false;
    ratio=renderer.getPixelRatio();
    document.body.classList.add("racing");
    hud.root.hidden=false;
    friend=challenge||friend;
    if(!composer) buildComposer();
    resize();
    loadField(); menu();
    audio.unlock(); hud.sound(audio.audible);
    const latest=await fetchBoard();
    if(id!==visit || !active) return;
    board=latest;
    // The leader can only join before the lights go out.
    if(phase==="menu") loadField();
    showStandings();
  }
  function menu(){
    phase="menu"; paused=false; hud.paused(false);
    shot=-1; ticks=60; tail.clear();
    hud.phase("menu");
    hud.menu({touch:matchMedia("(pointer: coarse)").matches,friend,best});
    showStandings();
  }
  function start(){
    if(!active) return;
    audio.unlock(); hud.sound(audio.audible);
    loadField();
    now=racer(); before={...now}; inputs=[]; ticks=0; carry=0; count=3.4; result=null; posted=false; shake=0;
    keys.clear(); touchBoost=false; tail.clear(); hud.clear();
    setPaused(false);
    phase="count"; hud.phase("count");
    document.activeElement?.blur();
  }
  function setPaused(value){
    paused=value; hud.paused(value);
    if(value){ audio.quiet(); keys.clear(); touchBoost=false; }
    else document.activeElement?.blur();
  }
  function leave(){
    if(!active) return;
    active=false; paused=false; visit++;
    audio.quiet(); keys.clear(); clearKeys();
    hud.root.hidden=true; hud.clear();
    document.body.classList.remove("racing");
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth,innerHeight);
    if(friend){ friend=null; history.replaceState(null,"",location.pathname+location.search); }
    onLeave();
  }
  function finish(){
    const run=encode(inputs), previous=best;
    result={run,time:now.time,splits:[...now.splits]};
    phase="finish"; finished=t;
    const record=!previous || now.time<previous.time;
    if(record) saveBest(run);
    const beaten=field.filter(o=>o!==field[2]||!best).filter(o=>o.time<now.time).length;
    const gap=Math.abs(now.time-target.time)/1000;
    const who=target.name==="Your best"?"your best":target.name;
    const verdict=now.time<target.time?`${gap.toFixed(2)} seconds faster than ${who}.`:`${gap.toFixed(2)} seconds behind ${who}.`;
    hud.result({title:!beaten?"First through the gates":record&&previous?"A new best":"Run complete",time:now.time,verdict,name:savedName(),canPost:!!board});
    if(record) best={...result};
    hud.phase("finish");
    tail.clear();
    showStandings();
    audio.quiet(); audio.cue("finish");
    if(!reduced.matches) burst();
  }
  function burst(){
    frame(now.s+34,f);
    for(let i=0;i<5;i++) setTimeout(()=>{
      if(!active||phase!=="finish") return;
      frame(now.s+45,f);
      at.copy(f.pos).addScaledVector(f.right,(Math.random()-.5)*46).addScaledVector(f.up,14+Math.random()*16);
      spray.emit(at,["#ff5a3c","#ffd27a","#7fe9ff"][i%3],64,17,{gravity:7,time:1.5});
    },i*330);
  }
  async function submit(name){
    if(!result || posted) return;
    saveName(name);
    hud.busy();
    const id=visit, sent=result.run, answer=await submitRun(name,sent);
    if(id!==visit || result?.run!==sent) return;
    if(answer.saved){
      posted=true;
      board={...board,top:answer.top};
      hud.note(answer.rank===1?"Your plaque is at the top.":`Your plaque is up. You are number ${answer.rank}.`,true);
      showStandings(answer.top.findIndex(r=>r.time===answer.time),answer.rank);
    }else hud.note(answer.status===409?"This run is already on the board.":
      answer.status===400?"That name has no letters or numbers in it. Try another.":
      "The board didn't answer. Your run is safe, so try again.");
  }
  async function share(){
    if(!result) return;
    const url=location.origin+location.pathname+"?race"+challengeHash(savedName(),result.run);
    try{ await navigator.clipboard.writeText(url); hud.note(`Copied. Whoever opens it races your ${clock(result.time)}.`); }
    catch{ prompt("Copy this challenge link",url); }
  }

  const held=(...codes)=>codes.some(c=>keys.has(c));
  function readInput(){
    let steer=Number(held("KeyD","ArrowRight"))-Number(held("KeyA","ArrowLeft"));
    for(const side of touches.values()) steer+=side;
    return packInput(Math.max(-1,Math.min(1,steer)),held("KeyS","ArrowDown"),touchBoost||held("Space","ShiftLeft","ShiftRight"));
  }
  window.addEventListener("keydown",e=>{
    if(!active) return;
    e.stopImmediatePropagation();
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.target.matches?.("input")){ if(e.code==="Escape") e.target.blur(); return; }
    if(e.code==="Escape"){
      e.preventDefault();
      if(!e.repeat) phase==="race"||phase==="count"?setPaused(!paused):leave();
      return;
    }
    if(e.code==="KeyR" && !e.repeat && phase!=="menu") return start();
    if(phase==="menu"||phase==="finish"||paused) return;
    if(/^(Key[ASD]|Arrow(Left|Right|Down|Up)|Space|Shift(Left|Right))$/.test(e.code)){ e.preventDefault(); keys.add(e.code); }
  },true);
  window.addEventListener("keyup",e=>keys.delete(e.code));
  const rest=()=>{ keys.clear(); touches.clear(); touchBoost=false; if(active && phase==="race" && !paused) setPaused(true); };
  window.addEventListener("blur",rest);
  document.addEventListener("visibilitychange",()=>{ if(document.hidden) rest(); });
  window.addEventListener("resize",()=>{ if(active) resize(); });
  hud.steer.addEventListener("pointerdown",e=>{
    touches.set(e.pointerId,Number(e.target.dataset.steer)||0);
    hud.steer.setPointerCapture(e.pointerId);
  });
  hud.boost.addEventListener("pointerdown",e=>{ e.preventDefault(); touchBoost=true; hud.boost.setPointerCapture(e.pointerId); });
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    hud.steer.addEventListener(type,e=>touches.delete(e.pointerId));
    hud.boost.addEventListener(type,()=>{ touchBoost=false; });
  }

  function step(){
    before={...now};
    const input=readInput();
    inputs.push(input);
    const {boosting,surge,scrape,h,gate,charge}=now;
    advance(now,input);
    ticks++;
    if(now.boosting && !boosting){ audio.cue("boost"); shake=Math.max(shake,.35); }
    if(now.surge>surge){ audio.cue("pad"); shake=Math.max(shake,.4); }
    if(now.charge>=.985 && charge<.985) audio.cue("ready");
    if(now.scrape>scrape){
      if(!scrape){ audio.cue("scrape"); shake=Math.max(shake,.7); }
      frame(now.s,f);
      at.copy(f.pos).addScaledVector(f.right,Math.sign(now.x)*7.9).addScaledVector(f.up,.8);
      spray.emit(at,"#ff9a4a",5,9,{drift:f.tangent.clone().multiplyScalar(now.v*.6)});
    }
    if(now.on && ticks%5===0){
      frame(now.s,f);
      at.copy(f.pos).addScaledVector(f.right,now.x).addScaledVector(f.up,.5);
      spray.emit(at,"#ffcf7a",1,3,{gravity:-7,drift:f.tangent.clone().multiplyScalar(now.v*.72),time:.7});
    }
    if(h===0 && now.h>0) audio.cue("jump");
    if(h>0 && now.h===0){ audio.cue("land"); shake=Math.max(shake,.8); }
    if(now.gate>gate && !now.done){
      const delta=now.splits[gate]-target.splits[gate];
      audio.cue("gate");
      hud.call(`${delta<=0?"−":"+"}${(Math.abs(delta)/1000).toFixed(2)}`,1.3,"split");
    }
    // Nobody is on the road this long by accident.
    if(!now.done && inputs.length>=179*60) return menu();
    if(now.done) finish();
  }

  function chase(pose,dt,distance=9.4,height=3.7){
    const pace=T.MathUtils.clamp((pose.v-30)/42,0,1), calm=reduced.matches;
    frame(pose.s-distance+(calm?0:pace*1.1),f);
    frame(pose.s+13,look);
    eye.copy(f.pos).addScaledVector(f.right,pose.x*.76).addScaledVector(f.up,height+pose.h*.72);
    aim.copy(look.pos).addScaledVector(look.right,pose.x*.62).addScaledVector(look.up,1.7+pose.h*.55);
    // Where the road curls up steeply, look at the kart rather than the wall ahead.
    const curl=T.MathUtils.clamp((1-f.tangent.dot(look.tangent))*2.6,0,.72);
    if(curl>.02){
      frame(pose.s,look);
      at.copy(look.pos).addScaledVector(look.right,pose.x*.8).addScaledVector(look.up,2.4+pose.h);
      aim.lerp(at,curl);
    }
    upward.lerp(f.up,1-Math.exp(-14*dt)).normalize();
    camera.position.copy(eye);
    if(shake>.01 && !calm){
      camera.position.addScaledVector(f.right,(Math.random()-.5)*shake*.5).addScaledVector(f.up,(Math.random()-.5)*shake*.4);
    }
    shake*=Math.exp(-6*dt);
    camera.up.copy(upward);
    camera.lookAt(aim);
    if(!calm) camera.rotateZ(-pose.steer*.035);
    const narrow=camera.aspect<1?12:0;
    zoom(64+narrow+(calm?4:pace*13)+(pose.boosting&&!calm?7:0),dt*5);
  }
  function zoom(fov,k){
    camera.fov=lerp(camera.fov,fov,Math.min(1,k));
    camera.updateProjectionMatrix();
  }
  // Trackside cameras for the start screen, following Sam around the course.
  const SHOTS=[[40,11,3.2],[250,-13,9],[560,14,6],[860,-7,2.2],[1190,-26,-4],[1420,34,10],[1690,12,8],[1940,-7,3],[2380,-17,3],[2590,13,11],[2850,-14,4]];
  function trackside(pose,dt){
    let i=SHOTS.length-1;
    while(i>0 && pose.s<SHOTS[i][0]-150) i--;
    const [s,x,y]=SHOTS[i];
    frame(s,f);
    eye.copy(f.pos).addScaledVector(f.right,x).addScaledVector(f.up,y);
    frame(pose.s+5,look);
    aim.copy(look.pos).addScaledVector(look.up,1.5+pose.h);
    const cut=i!==shot; shot=i;
    camera.position.copy(eye);
    camera.up.set(0,1,0);
    camera.lookAt(aim);
    const distance=eye.distanceTo(aim);
    const fov=T.MathUtils.clamp(2*Math.atan(13/distance)*180/Math.PI,24,66);
    zoom(fov,cut?1:dt*4);
  }
  function podium(pose,dt){
    // Swing from the chase view round to a slow orbit of the kart.
    const a=(t-finished)*(reduced.matches?0:.16)+2.6, settle=reduced.matches?1:T.MathUtils.smoothstep(t-finished,0,2.2);
    frame(pose.s,f);
    at.copy(f.pos).addScaledVector(f.tangent,-9.4).addScaledVector(f.up,3.7).addScaledVector(f.right,pose.x*.76);
    eye.copy(f.pos).addScaledVector(f.tangent,Math.cos(a)*13).addScaledVector(f.right,Math.sin(a)*11).addScaledVector(f.up,4.6);
    aim.copy(f.pos).addScaledVector(f.up,1.5).addScaledVector(f.right,pose.x);
    camera.position.copy(at).lerp(eye,settle);
    camera.up.copy(f.up);
    camera.lookAt(aim);
    zoom(48,dt*3);
  }

  function render(dt){
    if(!paused) t+=dt;
    const live=paused?0:dt;
    let pose=now;
    if(phase==="menu"){
      ticks+=live/TICK*.92;
      if(ticks*TICK*1000>sam.time) ticks=60;
      pose=sam.pose(ticks);
      me.root.visible=false;
    }else if(phase==="count"){
      me.root.visible=true;
      const last=Math.ceil(count);
      count-=live;
      const n=Math.ceil(count);
      if(n!==last && n>0 && n<=3){ hud.call(String(n),.8); audio.cue("count"); }
      if(count<=0){ phase="race"; hud.phase("race"); hud.call("Go",.8); audio.cue("go"); }
    }
    if(phase==="race" && !paused){
      carry=Math.min(carry+dt,.12);
      while(carry>=TICK && phase==="race"){ step(); carry-=TICK; }
      pose=phase==="race"?blend(before,now,carry/TICK):now;
      audio.drive(now,dt);
    }else if(phase==="finish"){
      // Coast after the flag.
      now.v=lerp(now.v,11,1-Math.exp(-.8*live)); now.s+=now.v*live;
      now.x=lerp(now.x,0,1-Math.exp(-live)); now.vx=0; now.steer=0; now.boosting=false; now.surge=0;
      ticks+=live/TICK;
    }
    const tick=phase==="menu"?ticks:ticks+carry/TICK*(phase==="race"?1:0);
    const poses=field.map(o=>o.pose(Math.max(0,tick)));
    karts.forEach((kart,i)=>{
      const p=poses[i], lineup=[-3.1,3.1,-6,6][i]||0;
      const offset=lineup*(1-T.MathUtils.smoothstep(p.s,25,150));
      kart.update(p,offset,phase==="menu"?99:Math.abs(p.s-pose.s)+Math.abs(p.x+offset-pose.x),phase==="race"&&p.s<pose.s-1);
      kart.root.visible=phase!=="menu"||i<2;
    });
    if(phase==="menu") trackside(pose,dt);
    else{
      me.update(pose,live,t);
      if(phase==="finish") podium(pose,dt);
      else{
        tail.update(pose);
        // The countdown swoops down from above the grid.
        const drop=phase==="count"&&!reduced.matches?T.MathUtils.smoothstep(count,.2,3.2):0;
        chase(pose,phase==="count"?1:Math.max(dt,.001),9.4+drop*24,3.7+drop*9);
      }
    }
    world.glow.value+=((phase!=="menu"&&pose.on?.4+.6*pose.flow:0)-world.glow.value)*Math.min(1,dt*7);
    world.kart.value=pose.s%course.length;
    spray.update(live);
    rush.update(live,phase==="race"&&!reduced.matches?(pose.boosting?1:pose.surge>0?.8:T.MathUtils.clamp((pose.v-48)/40,0,.4)):0);
    world.update(t,camera);
    const place=1+poses.filter(p=>p.s>pose.s+.01).length;
    hud.update(live,{
      ms:phase==="race"?(ticks+carry/TICK)*TICK*1000:phase==="finish"?now.time:0,
      place:phase==="count"?field.length+1:place,field:field.length+1,rival:target.name==="Your best"?"best":target.name,
      delta:phase==="race"&&now.gate?now.splits.at(-1)-target.splits[now.gate-1]:null,
      pose,karts:[...field.map((o,i)=>({s:poses[i].s,color:o.color})),{s:pose.s,color:"#ff5b4a",me:true}]
    });
    const indoor=shared.uIndoor.value;
    shared.uIndoor.value=2;
    if(quality) composer.render(dt); else renderer.render(scene,camera);
    shared.uIndoor.value=indoor;
    if(!paused) watchSpeed(dt);
  }

  // The island gate looks into the real course. The window's own frame maps
  // onto a spot just past the start line.
  const inside=new T.Matrix4(), seen=new T.Matrix4(), peek=new T.PerspectiveCamera();
  frame(30,f);
  inside.makeBasis(f.right,f.up,f.tangent.clone().negate()).setPosition(f.pos);
  function preview(from,gate,buffer,dt){
    t+=dt;
    peek.copy(from,false);
    peek.matrixAutoUpdate=false;
    seen.copy(gate).invert().multiply(from.matrixWorld);
    peek.matrix.multiplyMatrices(inside,seen);
    peek.matrix.decompose(peek.position,peek.quaternion,peek.scale);
    peek.near=.3;peek.far=5200;
    peek.updateProjectionMatrix();peek.updateMatrixWorld(true);
    me.root.visible=false;
    ticks=(ticks+dt/TICK)%(sam.time/1000*60);
    karts.forEach((kart,i)=>{const p=field[i].pose(ticks);kart.root.visible=i<2;kart.update(p,0,99);});
    world.update(t,peek);
    const indoor=shared.uIndoor.value;
    shared.uIndoor.value=2;
    renderer.setRenderTarget(buffer);
    renderer.render(scene,peek);
    renderer.setRenderTarget(null);
    shared.uIndoor.value=indoor;
  }
  loadField(); tail.clear();

  return {
    get active(){return active;},
    enter,render,preview,readChallenge,
    warm(){ renderer.compile(scene,camera); },
    debug:{set quality(q){quality=q;locked=true;resize();},get state(){return {phase,ticks,paused,quality,...now};},world,renderer,drive(run){const list=typeof run==="string"?replay(run).inputs:run;for(const i of list){before={...now};inputs.push(i);advance(now,i);ticks++;if(now.done){finish();break;}}},sam,camera}
  };
}
