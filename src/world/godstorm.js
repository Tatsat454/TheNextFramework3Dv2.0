import * as T from "three";
import { shared } from "./shading.js";
import { carvedMaterial, makeZeus, cloudGate } from "./godstorm/sculpt.js";
import { makeTitan } from "./godstorm/titans.js";
import { LINES, stormAudio } from "./godstorm/audio.js";
import { lightning, stormEffects } from "./godstorm/effects.js";
import { AID, GATE, CROSSING, DASH_WAIT, HEARTS, REST, ROAR, SMITE, createBattle, inCloud, rank } from "./godstorm/battle.js";
import { createDirector, performancePose, pickThrow } from "./godstorm/director.js";
import { createRealm, realmHeight } from "./godstorm/realm.js";
import { createHazards } from "./godstorm/hazards.js";
import { acting, warning } from "./godstorm/patterns.js";
import { createSmite } from "./godstorm/smite.js";
import { createCompanion, cloudSprite } from "./godstorm/pip.js";
import "./godstorm/storm.css";

const v=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const posture=t=>smooth(t,0,.65)*(1-smooth(t,.84,1.73));
const put=(el,value)=>{ if(el.textContent!==value) el.textContent=value; };
const RECORD="godstorm-trial-time",OLD_RECORD="godstorm-dimensions-time";
const stored=key=>{ try {return Number(localStorage.getItem(key)) || 0;} catch {return 0;} };
const clockText=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}`;
const HEART=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.2 11.9C.4 8.9 1 4.6 4.3 3.2 7.3 2 10.3 3.3 12 6c1.7-2.7 4.7-4 7.7-2.8 3.3 1.4 3.9 5.7 1.1 8.7z"/></svg>`;

function interfaceLayer() {
  const root=document.createElement("section");
  root.id="godstorm";
  root.hidden=true;
  root.setAttribute("aria-label","Godstorm");
  root.innerHTML=`
    <div class="gs-vignette"></div>
    <div class="gs-flash"></div>
    <div class="gs-warp"></div>
    <div class="gs-numbers" aria-hidden="true"></div>
    <header>
      <div class="gs-hearts" role="img"></div>
      <div class="gs-boss">
        <small></small><strong></strong>
        <div class="gs-health" role="progressbar" aria-label="Titan health" aria-valuemin="0" aria-valuemax="100"><i></i><b></b></div>
        <div class="gs-stagger"><b></b></div>
      </div>
      <div class="gs-actions">
        <button data-key="sound" title="Toggle storm sound" aria-label="Storm sound"></button>
        <button data-key="pause" aria-label="Pause game">Ⅱ</button>
        <button data-key="exit" aria-label="Leave Godstorm">Exit</button>
      </div>
    </header>
    <div class="gs-intro"><small>SECRET ENCOUNTER</small><h2>GODSTORM</h2>
      <p>Wield the thunderbolt of Zeus</p><button data-key="skip">Skip scene</button></div>
    <div class="gs-shout" role="status"></div>
    <div class="gs-combo" hidden><strong></strong><small>hits</small></div>
    <div class="gs-line" hidden><small></small><span></span></div>
    <div class="gs-warning" role="status"></div>
    <div class="gs-sight"></div>
    <footer>
      <div class="gs-pad">
        <button data-key="up" aria-label="Fly up">▲</button>
        <button data-key="left" aria-label="Fly left">◀</button>
        <button data-key="down" aria-label="Fly down">▼</button>
        <button data-key="right" aria-label="Fly right">▶</button>
      </div>
      <div class="gs-help"><kbd>WASD</kbd> Fly &nbsp; <kbd>Hold click</kbd> Throw bolts</div>
      <div class="gs-buttons">
        <button data-key="dash"><span>Dash</span><kbd>E</kbd></button>
        <button data-key="dive"><span>Dive</span><kbd>F</kbd></button>
        <button data-key="ult" hidden><span>Stormcall</span><kbd>Q</kbd></button>
      </div>
    </footer>
    <div class="gs-curtain" hidden><section>
      <small>GODSTORM</small><div class="gs-rank" hidden></div><h2></h2><p></p><dl hidden></dl>
      <button data-key="retry"></button>
      <button data-key="exit">Return to UFO</button>
    </section></div>`;
  document.body.appendChild(root);
  const $=sel=>root.querySelector(sel);
  const numbers=Array.from({length:16},()=>$(".gs-numbers").appendChild(document.createElement("span")));
  return {root,numbers,intro:$(".gs-intro"),warning:$(".gs-warning"),boss:$(".gs-boss strong"),realm:$(".gs-boss small"),
    warp:$(".gs-warp"),flash:$(".gs-flash"),ult:$('[data-key="ult"]'),shout:$(".gs-shout"),combo:$(".gs-combo"),line:$(".gs-line"),
    hearts:$(".gs-hearts"),health:$(".gs-health"),chip:$(".gs-health i"),fill:$(".gs-health b"),
    stagger:$(".gs-stagger"),pressure:$(".gs-stagger b"),
    dash:$('[data-key="dash"]'),sight:$(".gs-sight"),dive:$('[data-key="dive"]'),veil:$(".gs-vignette"),
    sound:$('[data-key="sound"]'),curtain:$(".gs-curtain"),retry:$('[data-key="retry"]'),
    title:$(".gs-curtain h2"),score:$(".gs-curtain p"),rank:$(".gs-rank"),stats:$(".gs-curtain dl")};
}

export function createGodstorm({world,sky,camera,vehicle,follow,cycles,music,mobile,clearKeys}) {
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const thumbs=window.matchMedia("(pointer: coarse)");
  const gate=new T.Group(), stage=new T.Group();
  world.add(gate);
  world.parent.add(stage);
  gate.position.copy(GATE);
  gate.visible=stage.visible=false;
  const mat=carvedMaterial();
  const {body,symbol}=cloudGate(gate,mat);
  const gateArcs=[lightning(gate,"#ac8aff",.105),lightning(gate,"#b763ff",.09)];
  const ui=interfaceLayer(), audio=stormAudio(music);
  const input={},held=new Map();
  let companion,escort,champion=!!(stored(RECORD) || stored(OLD_RECORD));
  let actors,hero,fx,realm,hazards,smite,active=false,paused=false,clock=0,accumulator=0;
  let oldFov,oldNear,fogStart,fogEnd,shown="",waitForRelease=false;
  const spot=v(),hand=v(),start=v(),end=v(),core=v();
  const director=createDirector(camera,realmHeight);
  const motion={},cursor={x:0,y:0};
  const art={};
  const clouds=body.clone();
  stage.add(clouds);
  // Presses made a moment too early wait here instead of being lost.
  const wish={dash:0,dive:0,ultimate:0};
  let firing=null,touch=false,aim=null,freeze=0,trace=1,signal="",signalTime=0,lineTime=0,lineDelay=0,finisher=null,count=0;
  const released=[];

  const coreOf=t=>actors[battle.titans.indexOf(t)].core.getWorldPosition(core);
  const hold=time=>{ if(!reduced.matches) freeze=Math.max(freeze,time); };
  function shout(text,style="") {
    put(ui.shout,text);
    ui.shout.className="gs-shout "+style;
    ui.shout.getAnimations().forEach(a=>a.cancel());
    const rest={opacity:1,transform:"translate(-50%,-50%) scale(1)"};
    ui.shout.animate(reduced.matches?[{opacity:1},{opacity:1,offset:.8},{opacity:0}]:
      [{opacity:0,transform:"translate(-50%,-50%) scale(1.9)"},{...rest,offset:.14},{...rest,offset:.72},
        {opacity:0,transform:"translate(-50%,-62%) scale(1)"}],{duration:style==="big"?1250:820,easing:"ease-out"});
  }
  function flash(color,power=.5) {
    if(reduced.matches) return;
    ui.flash.style.background=color;
    ui.flash.getAnimations().forEach(a=>a.cancel());
    ui.flash.animate([{opacity:power},{opacity:0}],{duration:320,easing:"ease-out"});
  }
  function number(point,damage,strong) {
    spot.copy(point).project(camera);
    if(spot.z>1) return;
    const el=ui.numbers[count++%ui.numbers.length];
    el.textContent=String(Math.round(damage*10));
    el.className=strong?"strong":damage>=2.5?"solid":"";
    const x=(spot.x+1)*50+(Math.random()-.5)*5,y=(1-spot.y)*50+(Math.random()-.5)*5;
    el.style.left=x+"%";
    el.style.top=y+"%";
    el.getAnimations().forEach(a=>a.cancel());
    el.animate([{opacity:0,transform:"translate(-50%,-50%) scale(1.7)"},{opacity:1,transform:"translate(-50%,-60%) scale(1)",offset:.16},
      {opacity:1,transform:"translate(-50%,-150%) scale(1)",offset:.66},{opacity:0,transform:"translate(-50%,-210%) scale(.9)"}],
      {duration:strong?900:620,easing:"ease-out"});
  }
  function speak(name,key,delay=0) {
    put(ui.line.querySelector("small"),name);
    put(ui.line.querySelector("span"),LINES[name][key]);
    lineDelay=delay;
    lineTime=delay+1.3+LINES[name][key].length*.062;
  }
  function note(text,time=.8) { signal=text;signalTime=time; }

  const battle=createBattle(realmHeight,(event,target,damage,point,hitCore)=>{
    audio.cue(event,target?.kind||target?.name,damage);
    if(event==="warn") {
      // Have the result pictures ready before they can be needed.
      const scenes=[target.from.name.toLowerCase()];
      if(battle.round===2) scenes.push("victory");
      for(const scene of scenes) art[scene]??=Object.assign(new Image(),{src:`/storm/${scene}.webp`});
    }
    if(event==="arrive") {
      resetInputs();
      fx.reset();
      director.reset();
      released.length=0;
      signalTime=0;
      cursor.x=cursor.y=0;
      speak(target.name,"intro",.35);
    }
    if(event==="perfect" || event==="dash") fx.burst(spot.copy(target),event==="perfect"?"#ffc344":"#7cdfff",event==="perfect"?34:16);
    if(event==="perfect") { shout("Perfect dodge!","gold");flash("#ffe9a8",.3); }
    if(event==="guard") { fx.burst(point||coreOf(target),"#abb9d6",5); }
    if(event==="ready") shout("Stormcall ready","gold");
    if(event==="rupture") {
      fx.burst(coreOf(target),target.color,92,target.name);
      director.impact(target.name==="Atlas"?1.24:.88,true);
    }
    if(event==="cast") director.impact(["quake","nova","zero","rush"].includes(target.kind)?.62:.24);
    if(event==="land" && ["fist","eruption","boulder"].includes(target.kind)) {
      fx.burst(spot.copy(target),target.from.color,14);
      director.impact(.3);
    }
    if(event==="break" || event==="finale") { resetInputs();hold(.16); }
    if(event==="victory") {
      champion=true;
      const best=stored(RECORD) || Infinity;
      if(battle.elapsed<best) try {localStorage.setItem(RECORD,String(battle.elapsed));}
      catch { /* Private browsing may disallow local records. */ }
    }
    if(event==="release") { released.push(target);director.impact(target.strong?.16:.07); }
    if(event==="strike") {
      const at=point||coreOf(target),heavy=damage>=20;
      fx.cast(at,heavy?2.3:hitCore?1.25:damage>=2.5?.95:.62);
      director.impact(heavy?1.1:hitCore?.34:.1,heavy);
      if(heavy) hold(.09);
      number(at,damage,heavy || hitCore);
    }
    if(event==="break") {
      fx.burst(coreOf(target),target.color,15);
      if(battle.last) { fx.cast(core,2.7);director.impact(1.46,true); }
    }
    if(event==="crack") { fx.burst(point,"#fff0b8",14);director.impact(.2); }
    if(event==="pop") fx.burst(point,target.from.color,16);
    if(event==="reflect") { fx.cast(spot.copy(point),1.5);director.impact(.6,true);hold(.1);shout("Sent it back!","gold"); }
    if(event==="returned") { fx.burst(coreOf(target.from),"#ffe07a",46,"Atlas");director.impact(1.1,true);hold(.08); }
    if(event==="stagger") {
      fx.burst(coreOf(target),target.color,70,"Atlas");
      director.impact(1.2,true);
      hold(.14);
      flash("#fff4c8",.5);
      shout("Core open!","big");
    }
    if(event==="enrage") {
      fx.burst(coreOf(target),target.color,80,"Cinder");
      director.impact(1.3,true);
      flash(target.color,.5);
      speak(target.name,"rage",.75);
    }
    if(event==="hit") {
      fx.burst(spot.copy(battle.player),"#ff8a70",26);
      director.impact(1.06);
      hold(.08);
      note(battle.player.hp===1?"Last heart!":"",1.1);
    }
    if(event==="defeat") { resetInputs();speak(target.name,"win",.5); }
  });

  function resetInputs() {
    clearKeys();
    held.clear();
    firing=aim=null;
    for(const key of Object.keys(wish)) wish[key]=0;
    for(const key of Object.keys(input)) input[key]=false;
  }
  function fresh() {
    resetInputs();
    fx.reset();
    director.reset();
    released.length=0;
    finisher=null;
    cursor.x=cursor.y=0;
    audio.stop();
    paused=false;
    clock=accumulator=signalTime=lineTime=freeze=0;
    shown="";
    ui.curtain.hidden=true;
  }
  function begin(reveal) {
    fresh();
    battle.reset(reveal && !reduced.matches);
    waitForRelease=true;
    audio.cue("reveal","Atlas");
    speak("Atlas","intro",battle.phase==="reveal"?2.7:.2);
  }
  function enter() {
    if(active) return;
    if(!hero) {
      hero=makeZeus(stage,mat);
      hero.root.scale.setScalar(1.12);
      actors=battle.titans.map((d,i)=>makeTitan(stage,d,i));
      fx=stormEffects(stage,hero.weapon);
      realm=createRealm(stage);
      smite=createSmite(stage);
      hazards=createHazards(stage);
      companion=createCompanion(stage);
    }
    oldFov=camera.fov;
    fogStart=shared.uFogNear.value;
    fogEnd=shared.uFogFar.value;
    oldNear=camera.near;
    active=true;
    stage.visible=true;
    world.visible=sky.mesh.visible=false;
    gate.visible=vehicle.group.visible=false;
    follow.setFlyLook(false);
    follow.releaseLook();
    follow.state.intro=0;
    mobile.hide();
    document.body.classList.add("godstorm-active");
    ui.root.hidden=false;
    shared.uRevealRadius.value=1800;
    audio.enter(document.documentElement.classList.contains("storm-entry") &&
      new URLSearchParams(location.search).get("godstorm")==="fight");
    begin(true);
    update(0);
  }
  function leave() {
    if(!active) return;
    active=paused=false;
    document.documentElement.classList.remove("storm-entry");
    stage.visible=false;
    world.visible=sky.mesh.visible=true;
    ui.root.hidden=true;
    document.body.classList.remove("godstorm-active");
    audio.leave();
    resetInputs();
    vehicle.teleport(GATE.x,GATE.z+25,Math.PI);
    vehicle.position.y=GATE.y;
    vehicle.group.position.copy(vehicle.position);
    vehicle.group.visible=true;
    shared.uRevealRadius.value=565;
    shared.uFogNear.value=fogStart;
    shared.uFogFar.value=fogEnd;
    camera.fov=oldFov;
    camera.near=oldNear;
    camera.updateProjectionMatrix();
    follow.setFlyLook(true);
    follow.state.phi=follow.state.targetPhi=1.46;
    follow.alignTo(Math.PI);
    follow.snap(vehicle.position);
    cycles.update(0);
  }
  function pause() {
    if(!active || !["fight","reveal","finale"].includes(battle.phase)) return;
    paused=!paused;
    resetInputs();
    audio.stop();
    audio.mood(paused?document.hidden?"hidden":"paused":"");
    hud();
  }
  function retry() {
    if(paused) pause();
    else if(battle.phase==="victory") { begin(false);update(0); }
    else if(battle.phase==="defeat") {
      fresh();
      battle.retry();
      audio.score(battle.titans[battle.selected].name);
      update(0);
    }
  }
  function skip() {
    if(battle.crossing || ["reveal","finale"].includes(battle.phase)) battle.tick(0,{skip:true});
  }
  const keyActions={KeyW:"up",ArrowUp:"up",KeyS:"down",ArrowDown:"down",
    KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right"};
  const keyWishes={KeyE:"dash",ShiftLeft:"dash",ShiftRight:"dash",KeyF:"dive",KeyQ:"ultimate",KeyU:"ultimate"};
  const buttonWishes={dash:"dash",dive:"dive",ult:"ultimate"};
  const fighting=()=>battle.phase==="fight" && !battle.crossing && !battle.falling;
  function ask(action) { wish[action]=action==="dash"?.15:.3; }

  function release(id) {
    held.delete(id);
    if(firing===id) firing=null;
  }
  function aimAt(e) {
    cursor.x=e.clientX/innerWidth*2-1;
    cursor.y=1-e.clientY/innerHeight*2;
  }

  // Capture encounter input before the island's ride, travel and interaction shortcuts.
  window.addEventListener("keydown",e=>{
    if(!active) {
      if(e.code==="KeyV" || (gate.visible && ["KeyW","Space"].includes(e.code))) audio.unlock();
      return;
    }
    if(e.metaKey || e.ctrlKey || e.altKey || e.code==="Tab") return;
    e.stopImmediatePropagation();
    if(e.code==="Enter" && e.target.closest?.("button") && !e.target.closest("[hidden]")) return;
    e.preventDefault();
    if(e.code==="Escape" && !e.repeat) return leave();
    if(e.repeat) return;
    audio.unlock();
    if(e.code==="KeyP") return pause();
    if(e.code==="KeyR" || (e.code==="Enter" && ui.curtain.hidden===false)) return retry();
    if(paused) return;
    if(battle.crossing || ["reveal","finale"].includes(battle.phase)) {
      if(["Enter","Space","KeyE"].includes(e.code)) skip();
      return;
    }
    if(!fighting()) return;
    if(keyWishes[e.code]) ask(keyWishes[e.code]);
    if(e.code==="Space" && firing===null) firing=e.code;
    if(keyActions[e.code]) held.set(e.code,keyActions[e.code]);
  },true);
  window.addEventListener("keyup",e=>release(e.code),true);
  window.addEventListener("blur",()=>{if(active && !paused) pause();});
  document.addEventListener("visibilitychange",()=>{
    if(!active) return;
    if(document.hidden && !paused) pause();
    if(paused) audio.mood(document.hidden?"hidden":"paused");
  });
  ui.root.addEventListener("contextmenu",e=>e.preventDefault());
  ui.root.addEventListener("pointerdown",e=>{
    if(!active) return;
    audio.unlock();
    const button=e.target.closest("button");
    const action=button?.dataset.key;
    if(paused || !ui.curtain.hidden || !fighting()) return;
    if(e.button===2) { ask("dash");e.preventDefault();return; }
    if(e.button!==0) return;
    if(button) {
      // Act on the press. Waiting for the click costs the dodge.
      if(buttonWishes[action]) { ask(buttonWishes[action]);e.preventDefault();return; }
      if(!["left","right","up","down"].includes(action)) return;
      held.set(e.pointerId,action);
    } else {
      if(firing!==null) return;
      aimAt(e);
      touch=e.pointerType==="touch";
      firing=e.pointerId;
    }
    e.preventDefault();
    ui.root.setPointerCapture(e.pointerId);
  });
  ui.root.addEventListener("pointermove",e=>{
    if(held.has(e.pointerId)) {
      // Slide a thumb across the pad without lifting it.
      const next=document.elementFromPoint(e.clientX,e.clientY)?.closest?.(".gs-pad button")?.dataset.key;
      if(next) held.set(e.pointerId,next);
    } else if(e.pointerId===firing || e.pointerType==="mouse") aimAt(e);
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"]) ui.root.addEventListener(event,e=>release(e.pointerId));
  ui.root.addEventListener("click",e=>{
    const btn=e.target.closest("button");
    if(!btn) return;
    const key=btn.dataset.key;
    if(key==="exit") return leave();
    if(key==="sound") audio.toggle();
    if(key==="skip") skip();
    if(key==="pause") pause();
    if(key==="retry") retry();
    // Keyboard activation. A pointer already acted on the press.
    if(!paused && fighting() && e.detail===0 && buttonWishes[key]) ask(buttonWishes[key]);
  });

  function updateGate(time,available) {
    if(champion && !escort) {
      escort=cloudSprite();
      world.add(escort.root);
    }
    if(escort) {
      escort.root.visible=available && !active;
      if(escort.root.visible) {
        const t=reduced.matches?1:time;
        escort.root.position.copy(vehicle.position);
        escort.root.position.addScaledVector(spot.setFromMatrixColumn(camera.matrixWorld,0),2.9);
        escort.root.position.y+=1.5+Math.sin(t*3)*.23;
        escort.root.quaternion.copy(camera.quaternion);
        escort.root.scale.setScalar(.62);
        escort.pose(t,true,true);
      }
    }
    gate.visible=available && !active;
    if(!gate.visible) return;
    const moving=!reduced.matches;
    body.rotation.y=moving?time*.058:0;
    body.position.y=moving?Math.sin(time*1.37)*.56:0;
    // A rotating bank can extend beyond the trigger ellipsoid. Hold its crest on the near surface.
    symbol.position.copy(camera.position).sub(gate.position).normalize().multiplyScalar(16.1);
    symbol.position.y=T.MathUtils.clamp(symbol.position.y,-6.4,6.4);
    symbol.quaternion.copy(camera.quaternion);
    symbol.rotation.z+=moving ? .036*Math.sin(time*2.9) : 0;
    for(let i=0;i<2;i++) {
      const s=i?1:-1;
      gateArcs[i].draw(start.set(s*9,1,3),end.set(s*7,-8,5),i*327+(moving?Math.floor(time*5):0),.76);
    }
    if(waitForRelease && !inCloud(vehicle.position)) waitForRelease=false;
    if(!waitForRelease && inCloud(vehicle.position)) enter();
  }

  function stats(rows) {
    ui.stats.replaceChildren(...rows.flatMap(([name,value])=>{
      const term=document.createElement("dt"),detail=document.createElement("dd");
      term.textContent=name;
      detail.textContent=value;
      return [term,detail];
    }));
  }
  function curtain(state,t) {
    ui.curtain.hidden=!state;
    ui.curtain.dataset.scene=state==="victory"?"victory":state==="defeat"?t.name.toLowerCase():"";
    const won=state==="victory",lost=state==="defeat";
    ui.stats.hidden=ui.rank.hidden=!won;
    put(ui.title,paused?"Paused":won?"Olympus stands":`${t.name} stands`);
    if(won) {
      const best=stored(RECORD);
      ui.rank.dataset.rank=rank(battle);
      put(ui.rank,rank(battle));
      stats([["Time",clockText(battle.elapsed)],["Best",best?clockText(best):"–"],["Hits taken",battle.hurts],
        ["Perfect dodges",battle.perfects],["Boulders returned",battle.reflects],["Longest combo",battle.best]]);
    }
    put(ui.score,paused?"Fly with WASD or the arrows and hold click to throw. Dash with E, Shift or right click: it passes through anything. Dive with F when the core is open. Stormcall is Q.":
      won?"Crowned Pip now flies beside your UFO.":lost?(battle.aid<AID?"Olympus lends you another heart and stronger bolts.":"Olympus is still with you.")+" You keep your place.":"");
    put(ui.retry,paused?"Resume":won?"Play again":`Face ${t.name} again`);
  }

  function hud() {
    const done=battle.phase==="victory" || battle.phase==="defeat";
    const t=battle.titans[battle.selected],p=battle.player;
    const crossing=battle.crossing>0;
    const reveal=crossing || battle.phase==="reveal" || battle.phase==="finale";
    const classes=ui.root.classList;
    ui.root.style.setProperty("--element",t.color);
    classes.toggle("gs-perfect",battle.slow>0);
    classes.toggle("gs-over",battle.overcharge>0);
    classes.toggle("gs-rage",t.rage && !!t.hp);
    classes.toggle("gs-finale",battle.phase==="finale");
    classes.toggle("gs-playing",battle.phase==="fight" && !paused && !crossing && !battle.falling);
    classes.toggle("gs-collapse",!!battle.falling);
    classes.toggle("gs-reveal",reveal);
    classes.toggle("gs-ready",!battle.started && !reveal && battle.round===0);
    classes.toggle("gs-finished",done);
    ui.warp.style.opacity=reduced.matches?"0":String(crossing?smooth(battle.crossing,CROSSING-.45,CROSSING):smooth(t.fall,.77,1)*(battle.falling?1:0));
    if(reveal) {
      put(ui.intro.querySelector("small"),crossing?"DIMENSION 0"+(battle.round+1)+"   /   "+t.name.toUpperCase():"SECRET ENCOUNTER");
      put(ui.intro.querySelector("h2"),crossing?t.realm:"GODSTORM");
      put(ui.intro.querySelector("p"),!crossing?"Wield the thunderbolt of Zeus":
        battle.round===1?"Pip joined you! Fill the storm, then press Q for Stormcall.":"Stormcall now restores a heart too.");
    }
    const state=paused?"paused":done && battle.finish>.94?battle.phase:"";
    if(state!==shown) { curtain(state,t);shown=state; }
    put(ui.sound,audio.audible?"Sound on":"Sound off");
    put(ui.realm,"0"+(battle.round+1)+"  /  "+t.realm);
    put(ui.boss,t.name);
    const life=t.hp/t.max,full=HEARTS+battle.aid;
    ui.fill.style.transform=`scaleX(${life})`;
    ui.chip.style.transform=`scaleX(${Math.max(life,trace)})`;
    ui.health.setAttribute("aria-valuenow",String(Math.round(life*100)));
    ui.pressure.style.transform=`scaleX(${t.open>0?t.open/4.8:t.stagger/100})`;
    ui.stagger.classList.toggle("open",t.open>0);
    const hearts=p.hp+"/"+full;
    if(ui.hearts.dataset.value!==hearts) {
      ui.hearts.dataset.value=hearts;
      ui.hearts.setAttribute("aria-label",`${p.hp} of ${full} hearts`);
      ui.hearts.innerHTML=Array.from({length:full},(_,i)=>`<i class="${i<p.hp?"":"lost"}">${HEART}</i>`).join("");
    }
    ui.hearts.classList.toggle("low",p.hp===1);
    ui.veil.style.opacity=String(battle.flash*2.1+(p.hp===1?.2:0));
    ui.combo.hidden=battle.combo<8;
    put(ui.combo.querySelector("strong"),String(battle.combo));
    ui.line.hidden=!(lineTime>0 && lineDelay<=0) || paused || battle.phase==="victory";
    ui.sight.style.left=(cursor.x+1)*50+"%";
    ui.sight.style.top=(1-cursor.y)*50+"%";
    ui.sight.classList.toggle("loaded",battle.overcharge>0);
    ui.sight.classList.toggle("target",!!aim?.shot);
    ui.sight.classList.toggle("core",!!aim?.core && t.open>0);
    ui.sight.classList.toggle("firing",!!battle.throwing);
    const idle=!fighting() || !!battle.attack;
    const ability=(button,ready,off)=>{
      button.style.setProperty("--ready",Math.min(1,ready));
      button.classList.toggle("ready",ready>=1);
      button.disabled=off;
    };
    ability(ui.dash,1-battle.dashWait/DASH_WAIT,!fighting());
    ability(ui.dive,1-battle.diveWait/REST,idle || battle.diveWait>0);
    ui.ult.hidden=!battle.round;
    ability(ui.ult,battle.storm/100,idle || !battle.ultReady);
    ui.dive.classList.toggle("urge",t.open>0 && !battle.diveWait);
    const next=warning(battle.shots,p);
    const text=done || battle.falling?"":!battle.started && !battle.round?thumbs.matches?"Steer with the pad, hold anywhere to throw":"Fly with WASD, hold click to throw bolts":
      signalTime>0 && signal?signal:battle.attack?.kind==="ultimate"?"":t.open>0?"Hit the glowing core!":t.roar>0?"":next?next.text:"";
    put(ui.warning,text);
    ui.warning.classList.toggle("danger",!!next?.danger && !t.open);
    ui.warning.classList.toggle("exposed",t.open>0);
  }

  function takeAim() {
    const assist=touch || firing==="Space";
    const result=pickThrow(camera,actors,battle.titans,cursor.x,cursor.y,battle.shots,assist?.34:.1);
    if(!assist || result.target || result.shot) return result;
    // A finger hides what it points at, and the keyboard can't point at all.
    const t=battle.titans[battle.selected];
    return {target:t,point:coreOf(t).clone(),core:t.open>0,shot:null};
  }

  function update(dt) {
    if(paused) return;
    dt=Math.min(.1,dt);
    freeze=Math.max(0,freeze-dt);
    const delta=dt*(freeze>0?.03:battle.slow>0 && !reduced.matches?.38:1);
    clock+=delta;
    accumulator+=delta;
    for(const key of Object.keys(input)) input[key]=false;
    for(const value of held.values()) input[value]=true;
    input.fire=firing!==null;
    if(fighting()) aim=takeAim();
    input.aim=aim;
    for(const key of Object.keys(wish)) wish[key]=Math.max(0,wish[key]-dt);
    const prev=battle.finish;
    while(accumulator>=1/60) {
      input.dash=wish.dash>0?(cursor.x<0?-1:1):0;
      input.dive=wish.dive>0;
      input.ultimate=wish.ultimate>0;
      const {dash,attack}=battle;
      battle.tick(1/60,input);
      if(battle.dash && battle.dash!==dash) wish.dash=0;
      if(battle.attack && battle.attack!==attack) wish.dive=wish.ultimate=0;
      accumulator-=1/60;
    }
    if(reduced.matches && (battle.phase==="finale" || battle.crossing)) skip();
    signalTime=Math.max(0,signalTime-dt);
    lineDelay=Math.max(0,lineDelay-dt);
    lineTime=Math.max(0,lineTime-dt);
    const time=reduced.matches?0:clock;
    const p=battle.player,enemy=battle.last||battle.titans[battle.selected];
    const life=enemy.hp/enemy.max;
    trace=trace<life?life:Math.max(life,trace-dt*(enemy.hit>0?.02:.5));
    audio.mood(battle.slow>0?"slow":p.hp===1 && battle.phase==="fight"?"weak":"");
    const intro=battle.phase==="reveal";
    const rise=smooth(battle.reveal,0,1.63);
    clouds.visible=intro && battle.reveal<2.72;
    clouds.position.set(p.x,p.y-1-9*rise,p.z-2);
    clouds.rotation.y=time*.24;
    // Blink while untouchable after a hit.
    hero.root.visible=reduced.matches || !(battle.safe>0) || battle.phase!=="fight" || Math.sin(battle.safe*34)>-.35;
    hero.root.position.set(p.x,p.y+Math.sin(time*2.08)*.35-(1-rise)*9,p.z);
    const yaw=Math.atan2(enemy.x-p.x,enemy.z-p.z);
    let goal=intro?T.MathUtils.lerp(-.16,yaw,smooth(battle.reveal,2.44,4.43)):yaw;
    if(battle.throwing && aim) {
      const turn=Math.atan2(aim.point.x-p.x,aim.point.z-p.z)-yaw;
      goal+=T.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.7,.7);
    }
    const diff=goal-hero.root.rotation.y;
    hero.root.rotation.y=dt===0 || reduced.matches || intro || battle.last?goal:
      hero.root.rotation.y+Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-14*delta));
    hero.pose(time,performancePose(battle,motion));
    hero.hand.getWorldPosition(hand);
    const roar=enemy.roar>0?posture((ROAR-enemy.roar)*.9):0;
    const entrance=Math.max(roar,posture(intro?battle.reveal-2.72:battle.crossing?CROSSING-.4-battle.crossing:-1));
    const shot=acting(battle.shots);
    actors.forEach((a,i)=>{
      a.root.visible=i===battle.selected;
      if(!a.root.visible) return;
      a.pose(time,battle.titans[i],shot,p,entrance);
      a.settle(reduced.matches || battle.falling || battle.last?0:delta);
    });
    hazards(battle,actors[battle.selected],time,reduced.matches);
    const channel=intro ? smooth(battle.reveal,.76,1.21)*(1-smooth(battle.reveal,1.56,1.99)):
      battle.last ? smooth(battle.finish,.18,.91)*(1-smooth(battle.finish,1.29,1.55)):0;
    fx.gather(hand,reduced.matches?0:channel,time);
    for(const bolt of released.splice(0)) fx.launch(bolt,hand,bolt.point,bolt.strong?1.1:.15);
    if(battle.phase==="finale" && battle.finish>=1.57) {
      if(prev<1.57) {
        finisher={travel:SMITE-1.57,strong:true};
        fx.launch(finisher,hand,coreOf(enemy),2.4);
        audio.cue("release");
      }
      if(finisher) finisher.age=battle.finish-1.57;
    } else finisher=null;
    const clear=battle.last?smooth(battle.finish,SMITE,4.23):0;
    director.frame(battle,delta,clock,reduced.matches);
    fx.update(delta,time,finisher?[finisher]:battle.bolts,reduced.matches,clear,battle.dash,p);
    smite(battle,reduced.matches);
    realm(time,camera,clear,battle.titans,battle.selected,dt);
    companion(battle,time,camera,actors[battle.selected],reduced.matches);
    hud();
  }
  return {get active(){return active;},get battle(){return battle;},updateGate,update,leave};
}
