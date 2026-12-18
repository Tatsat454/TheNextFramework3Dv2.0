import * as T from "three";
import { shared } from "./shading.js";
import { carvedMaterial, makeZeus, makeTitan, cloudGate } from "./godstorm/sculpt.js";
import { stormAudio } from "./godstorm/audio.js";
import { lightning, stormEffects } from "./godstorm/effects.js";
import { GATE, CROSSING, createBattle, inCloud, WIND, SMITE } from "./godstorm/battle.js";
import { createDirector, performancePose, pickThrow } from "./godstorm/director.js";
import { createRealm, realmHeight } from "./godstorm/realm.js";
import { createHazards } from "./godstorm/hazards.js";
import { danger, warning } from "./godstorm/patterns.js";
import { tapGesture } from "./godstorm/taps.js";
import { createCompanion, cloudSprite } from "./godstorm/pip.js";
import "./godstorm/storm.css";

const v=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const posture=t=>smooth(t,0,.65)*(1-smooth(t,.84,1.73));
const put=(el,value)=>{ if(el.textContent!==value) el.textContent=value; };

function interfaceLayer() {
  const root=document.createElement("section");
  root.id="godstorm";
  root.hidden=true;
  root.setAttribute("aria-label","Godstorm");
  root.innerHTML=`
    <div class="gs-vignette"></div>
    <div class="gs-warp"></div>
    <header>
      <div class="gs-identity">
        <svg width="36" height="46" viewBox="0 0 40 48" fill="none" aria-hidden="true">
          <path d="M20 2 38 24 20 46 2 24Z" stroke="#ffe2a1" stroke-width="1.3"/>
          <path d="M28 6 10 27h8l-5 15 18-22h-9Z" fill="#ffcf69"/>
        </svg>
        <div><b>GODSTORM</b><span class="gs-hearts" aria-label="Health"><i></i><i></i><i></i></span></div>
      </div>
      <div class="gs-boss">
        <small></small><strong></strong>
        <div class="gs-life" role="meter" aria-label="Titan health" aria-valuemin="0"><i></i></div>
      </div>
      <div class="gs-actions">
        <button data-key="sound" title="Toggle storm effects" aria-label="Storm sound"></button>
        <button data-key="pause" aria-label="Pause game">Ⅱ</button>
        <button data-key="exit" aria-label="Leave Godstorm">Exit</button>
      </div>
    </header>
    <div class="gs-intro"><small>SECRET ENCOUNTER</small><h2>GODSTORM</h2>
      <p>Wield the thunderbolt of Zeus</p><button data-key="skip">Skip scene</button></div>
    <div class="gs-warning" role="status"></div>
    <div class="gs-sight"></div>
    <footer>
      <div class="gs-help"><kbd>WASD</kbd> Fly &nbsp; <kbd>Q / Shift</kbd> Rise / fall &nbsp; <kbd>E</kbd> Dash</div>
      <div class="gs-pad">
        <button data-key="forward" aria-label="Fly forward">▲</button>
        <button data-key="left" aria-label="Fly left">◀</button>
        <button data-key="backward" aria-label="Fly back">▼</button>
        <button data-key="right" aria-label="Fly right">▶</button>
      </div>
      <div class="gs-buttons">
        <button data-key="up" aria-label="Ascend">↑</button>
        <button data-key="down" aria-label="Descend">↓</button>
        <button data-key="dive">Dive</button>
        <button data-key="ult" hidden>Stormcall</button>
      </div>
      <div class="gs-help">Hold to charge · Double-click to dash &nbsp; <kbd>F</kbd> Dive</div>
    </footer>
    <div class="gs-curtain" hidden><section>
      <small>GODSTORM</small><h2></h2><p></p>
      <button data-key="retry"></button>
      <button data-key="exit">Return to UFO</button>
    </section></div>`;
  document.body.appendChild(root);
  const $=sel=>root.querySelector(sel);
  return {root, intro:$(".gs-intro"), warning:$(".gs-warning"), boss:$(".gs-boss strong"),realm:$(".gs-boss small"),
    meter:$(".gs-life"),warp:$(".gs-warp"),ult:$('[data-key="ult"]'),
    hearts:[...root.querySelectorAll(".gs-hearts i")], sight:$(".gs-sight"),dive:$('[data-key="dive"]'),
    veil:$(".gs-vignette"),
    sound:$('[data-key="sound"]'), curtain:$(".gs-curtain"), retry:$('[data-key="retry"]'),
    title:$(".gs-curtain h2"), score:$(".gs-curtain p")};
}

export function createGodstorm({world,sky,camera,vehicle,follow,cycles,music,mobile,clearKeys}) {
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const gate=new T.Group(), stage=new T.Group();
  world.add(gate);
  world.parent.add(stage);
  gate.position.copy(GATE);
  gate.visible=stage.visible=false;
  const mat=carvedMaterial();
  const {body,symbol}=cloudGate(gate,mat);
  const gateArcs=[lightning(gate,"#ac8aff",.105),lightning(gate,"#b763ff",.09)];
  const ui=interfaceLayer(), audio=stormAudio(music);
  const input={},held=new Map(),taps=tapGesture();
  let companion,escort,champion=false;
  try {champion=!!localStorage.getItem("godstorm-dimensions-time");} catch {}
  let dash=0,ultimate=false;
  let actors,hero,fx,realm,hazards,active=false,paused=false,clock=0,accumulator=0,queued=null;
  let oldFov,oldNear,fogStart,fogEnd,shown="",safeTime=0,waitForRelease=false;
  const spot=v(),hand=v(),start=v(),end=v(),core=v();
  const director=createDirector(camera,realmHeight);
  const motion={},cursor={x:0,y:0};
  const clouds=body.clone();
  stage.add(clouds);
  let firing=null,plunge=false,flightStart=false,signal="";
  const battle=createBattle(realmHeight,(event,target,damage,point)=>{
    audio.cue(event,target?.kind||target?.name);
    if(event==="arrive") {
      resetInputs();
      fx.reset();
      director.reset();
      safeTime=0;
      cursor.x=cursor.y=0;
    }
    if(event==="perfect" || event==="dash") {
      fx.burst(spot.copy(target),event==="perfect"?"#ffc344":"#7cdfff",25);
    }
    if(event==="guard" || event==="armor") {
      actors[battle.titans.indexOf(target)].core.getWorldPosition(core);
      fx.burst(point||core,"#abb9d6",9);
      signal=event==="guard"?"Armored · Dodge first":"Aim for the glowing core";
      safeTime=.76;
    }
    if(event==="rupture") {
      actors[battle.titans.indexOf(target)].core.getWorldPosition(core);
      fx.burst(core,target.color,92,target.name);
      director.impact(target.name==="Atlas"?1.24:.88,true);
    }
    if(event==="cast") director.impact(target.kind==="quake"?.71:.29);
    if(event==="break" || event==="finale") resetInputs();
    if(event==="victory") {
      champion=true;
      try {
        const best=Number(localStorage.getItem("godstorm-dimensions-time")) || Infinity;
        if(battle.elapsed<best) localStorage.setItem("godstorm-dimensions-time",String(battle.elapsed));
      } catch { /* Private browsing may disallow local records. */ }
    }
    if(event==="release") { flightStart=true;director.impact(.19); }
    if(event==="miss") { signal="Miss";safeTime=.53; }
    if(event==="strike" || event==="break") {
      const actor=actors[battle.titans.indexOf(target)];
      actor.core.getWorldPosition(core);
      if(event==="strike") {
        const heavy=damage>=3;
        fx.cast(point||core,battle.attack?.kind==="ultimate"?2.45:heavy?1.65:1);
        director.impact(heavy ? .89 : .38,heavy);
        signal=(battle.attack?.kind==="ultimate"?"Stormcall":battle.attack?.kind==="dive"?"Dive":battle.attack?.core?"Core hit":"Hit")+"  −"+damage;
        safeTime=.62;
      } else {
        fx.burst(core,target.color,15);
        if(battle.last) { fx.cast(core,2.7);director.impact(1.46,true); }
      }
    }
    if(event==="hit" || event==="dodge") {
      fx.burst(spot.copy(target),target.from.color,31);
      if(event==="hit") director.impact(1.06);
      else {signal="";safeTime=0;}
    }
  });

  function resetInputs() {
    clearKeys();
    taps.reset();
    dash=0;
    ultimate=false;
    held.clear();
    queued=firing=null;
    plunge=flightStart=false;
    battle.charge=0;
    for(const key of Object.keys(input)) input[key]=false;
  }
  function reset(reveal) {
    resetInputs();
    fx.reset();
    director.reset();
    cursor.x=cursor.y=0;
    audio.stop();
    battle.reset(reveal && !reduced.matches);
    paused=false;
    waitForRelease=true;
    clock=accumulator=safeTime=0;
    shown="";
    ui.curtain.hidden=true;
    if(reveal) audio.cue("reveal");
  }
  function enter() {
    if(active) return;
    if(!hero) {
      hero=makeZeus(stage,mat);
      hero.root.scale.setScalar(1.23);
      actors=battle.titans.map((d,i)=>makeTitan(stage,d,i));
      fx=stormEffects(stage,hero.weapon);
      realm=createRealm(stage);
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
    reset(true);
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
    audio.stop();
    audio.restore();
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
    hud();
  }
  function retry() {
    if(paused) pause();
    else if(battle.phase==="defeat" || battle.phase==="victory") {
      reset(false);
      update(0);
    }
  }
  function skip() {
    if(battle.crossing || ["reveal","finale"].includes(battle.phase)) battle.tick(0,{skip:true});
  }
  const keyActions={KeyW:"forward",ArrowUp:"forward",KeyS:"backward",ArrowDown:"backward",
    KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",KeyQ:"up",ShiftLeft:"down",ShiftRight:"down"};

  function fireStart(id) {
    if(battle.falling || firing!==null || queued || (battle.attack && id==="Space")) return;
    firing=id;
  }
  function release(id,cancel=false,e=null) {
    held.delete(id);
    if(firing!==id) return;
    firing=null;
    if(cancel) {taps.reset();return;}
    if(active && !paused && battle.phase==="fight" && !battle.crossing) {
      const aim=pickThrow(camera,actors,battle.titans,cursor.x,cursor.y);
      aim.exposed=aim.target?.open>0;
      aim.power=battle.charge;
      queued=e?taps.finish(e,aim):aim;
    }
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
    if(battle.phase!=="fight" || battle.crossing || battle.falling) return;
    if(e.code==="KeyE") dash=cursor.x<0?-1:1;
    if(e.code==="KeyU" && firing===null) ultimate=true;
    if(e.code==="KeyF" && firing===null) plunge=true;
    if(e.code==="Space") fireStart(e.code);
    if(keyActions[e.code]) held.set(e.code,keyActions[e.code]);
  },true);
  window.addEventListener("keyup",e=>release(e.code),true);
  window.addEventListener("blur",()=>{if(active && !paused) pause();});
  document.addEventListener("visibilitychange",()=>{if(document.hidden && active && !paused) pause();});
  ui.root.addEventListener("pointerdown",e=>{
    if(!active || e.button!==0) return;
    audio.unlock();
    const button=e.target.closest("button");
    const action=button?.dataset.key;
    if(paused || !ui.curtain.hidden) return;
    if(battle.phase!=="fight" || battle.crossing || battle.falling) return;
    if(button) {
      if(!["left","right","up","down","forward","backward"].includes(action)) return;
      held.set(e.pointerId,action);
    } else {
      if(firing!==null) return;
      aimAt(e);
      if(taps.start(e)) dash=cursor.x<0?-1:1;
      else fireStart(e.pointerId);
    }
    e.preventDefault();
    ui.root.setPointerCapture(e.pointerId);
  });
  ui.root.addEventListener("pointermove",e=>{
    if(e.pointerId===firing || (e.pointerType==="mouse" && !held.has(e.pointerId))) aimAt(e);
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"]) {
    ui.root.addEventListener(event,e=>{
      if(e.pointerId===firing && event==="pointerup") aimAt(e);
      release(e.pointerId,event!=="pointerup",e);
    });
  }
  ui.root.addEventListener("click",e=>{
    const btn=e.target.closest("button");
    if(!btn) return;
    const key=btn.dataset.key;
    if(key==="exit") return leave();
    if(key==="sound") audio.toggle();
    if(key==="skip") skip();
    if(key==="pause") pause();
    if(key==="retry") retry();
    if(paused || battle.phase!=="fight") return;
    if(key==="dive" && firing===null) plunge=true;
    if(key==="ult" && firing===null) ultimate=true;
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

  function hud() {
    const done=battle.phase==="victory" || battle.phase==="defeat";
    const t=battle.titans[battle.selected];
    const crossing=battle.crossing>0;
    const reveal=crossing || battle.phase==="reveal" || battle.phase==="finale";
    ui.root.style.setProperty("--element",t.color);
    ui.root.classList.toggle("gs-perfect",battle.slow>0);
    ui.warp.style.opacity=reduced.matches?"0":String(crossing?smooth(battle.crossing,CROSSING-.45,CROSSING):smooth(t.fall,.77,1)*(battle.falling?1:0));
    if(reveal) {
      put(ui.intro.querySelector("small"),crossing?"DIMENSION 0"+(battle.round+1)+"   /   "+t.name.toUpperCase():"SECRET ENCOUNTER");
      put(ui.intro.querySelector("h2"),crossing?t.realm:"GODSTORM");
      put(ui.intro.querySelector("p"),!crossing?"Wield the thunderbolt of Zeus":
        battle.round===1?"Pip joined you! Use Stormcall on an open core.":"Stormcall now restores one heart.");
    }
    ui.root.classList.toggle("gs-finale",battle.phase==="finale");
    ui.root.classList.toggle("gs-playing",battle.phase==="fight" && !paused && !crossing);
    const fell=battle.titans.filter(t=>!t.hp).length;
    const state=paused?"paused":done && battle.finish>.94?battle.phase:"";
    if(state!==shown) {
      ui.curtain.hidden=!state;
      put(ui.title,paused?"Paused":battle.phase==="victory"?"Olympus stands":"Storm broken");
      let record="";
      if(state==="victory") {
        try {
          const best=Number(localStorage.getItem("godstorm-dimensions-time"));
          if(best) record="  ·  Best "+best.toFixed(1)+" s";
        } catch { /* The round is still playable without storage. */ }
      }
      put(ui.score,paused?"Double-tap or double-click to dash. Dodge just before impact to slow time. Aim at the open core, dive, or use Stormcall once per realm after Atlas. Wounded Titans attack twice.":
        `${fell} of 3 Titans  ·  ${battle.perfects} perfect dodges  ·  ${battle.elapsed.toFixed(1)} s${record}${state==="victory"?" · Crowned Pip now flies beside your UFO!":""}`);
      put(ui.retry,paused?"Resume":"Play again");
      shown=state;
    }
    ui.root.classList.toggle("gs-reveal",reveal);
    ui.root.classList.toggle("gs-ready",!battle.started && !reveal);
    ui.root.classList.toggle("gs-finished",done);
    put(ui.sound,audio.audible?"Sound on":"Sound off");
    put(ui.realm,"0"+(battle.round+1)+"  /  "+t.realm);
    put(ui.boss,t.name);
    ui.meter.setAttribute("aria-valuemax",t.max);
    ui.meter.setAttribute("aria-valuenow",t.hp);
    ui.meter.firstElementChild.style.transform="scaleX("+t.hp/t.max+")";
    ui.hearts.forEach((el,i)=>el.classList.toggle("lost",i>=battle.player.hp));
    ui.veil.style.opacity=String(battle.flash*2.1);
    ui.sight.style.left=(cursor.x+1)*50+"%";
    ui.sight.style.top=(1-cursor.y)*50+"%";
    ui.sight.style.setProperty("--power",battle.charge*360+"deg");
    ui.sight.classList.toggle("loaded",battle.charge===1);
    ui.sight.classList.toggle("busy",!!battle.attack);
    ui.sight.classList.toggle("dashing",!!battle.dash);
    ui.sight.classList.toggle("recovering",battle.dashWait>0);
    put(ui.dive,battle.diveWait>0?battle.diveWait.toFixed(1)+" s":"Dive");
    ui.dive.disabled=!!battle.falling || !!battle.attack || battle.diveWait>0 || firing!==null;
    ui.ult.hidden=battle.round===0;
    ui.ult.disabled=!battle.ultReady || !t.open || !!battle.attack || !!battle.dash || firing!==null;
    put(ui.ult,battle.ultReady?"Stormcall · U":"Stormcall used");
    const shot=battle.incoming;
    const open=battle.titans.find(t=>t.open>0);
    ui.warning.classList.toggle("danger",!!shot && danger(shot,battle.player));
    ui.warning.classList.toggle("exposed",!!open);
    put(ui.warning,done?"":!battle.started?"Double-tap to dash · Strike the open core":
      battle.slow>0?"Perfect dodge!":battle.attack?.kind==="ultimate"?"Stormcall!":
      battle.falling?battle.falling.name+" falls":battle.followUp?"One more!":shot?warning(shot,battle.player):
      open?open.name+" · "+(battle.charge===1?"Release at core":"Hit the core")+" · "+open.open.toFixed(1)+"s":
      safeTime>0?signal:battle.charge===1?"Charged · Wait for an opening":"");
  }

  function update(dt) {
    if(paused) return;
    const delta=Math.min(.1,dt)*(battle.slow>0 && !reduced.matches ? .38 : 1);
    if(!queued) queued=taps.flush(performance.now());
    clock+=delta;
    accumulator+=delta;
    for(const key of Object.keys(input)) input[key]=false;
    for(const value of held.values()) input[value]=true;
    input.fire=firing!==null;
    const prev=battle.finish;
    while(accumulator>=1/60) {
      input.aim=queued;
      input.dive=plunge;
      input.dash=dash;
      input.ultimate=ultimate;
      dash=0;
      ultimate=false;
      queued=null;
      plunge=false;
      battle.tick(1/60,input);
      accumulator-=1/60;
    }
    if(reduced.matches && (battle.phase==="finale" || battle.crossing)) skip();
    safeTime=Math.max(0,safeTime-delta);
    const time=reduced.matches?0:clock;
    const p=battle.player,shot=battle.incoming,enemy=battle.last||battle.titans[battle.selected];
    const intro=battle.phase==="reveal";
    const rise=smooth(battle.reveal,0,1.63);
    clouds.visible=intro && battle.reveal<2.72;
    clouds.position.set(p.x,p.y-1-9*rise,p.z-2);
    clouds.rotation.y=time*.24;
    hero.root.position.set(p.x,p.y+Math.sin(time*2.08)*.35-(1-rise)*9,p.z);
    const yaw=Math.atan2(enemy.x-p.x,enemy.z-p.z);
    let goal=intro?T.MathUtils.lerp(-.16,yaw,smooth(battle.reveal,2.44,4.43)):yaw;
    const attack=battle.attack;
    if(attack?.kind==="bolt") {
      const target=attack.point;
      const turn=Math.atan2(target.x-p.x,target.z-p.z)-yaw;
      goal+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-smooth(attack.age,WIND+.08,WIND+.42));
    }
    const diff=goal-hero.root.rotation.y;
    hero.root.rotation.y=dt===0 || reduced.matches || intro || battle.last?goal:
      hero.root.rotation.y+Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-12*delta));
    hero.pose(time,performancePose(battle,motion));
    hero.hand.getWorldPosition(hand);
    const entrance=posture(intro?battle.reveal-2.72:battle.crossing?CROSSING-battle.crossing:-1);
    actors.forEach((a,i)=>{
      a.root.visible=i===battle.selected;
      if(a.root.visible) a.pose(time,battle.titans[i],shot,p,entrance);
    });
    hazards(shot,p,shot && actors[battle.titans.indexOf(shot.from)],time);
    const channel=intro ? smooth(battle.reveal,.76,1.21)*(1-smooth(battle.reveal,1.56,1.99)):
      battle.last ? smooth(battle.finish,.18,.91)*(1-smooth(battle.finish,1.29,1.55)):0;
    fx.gather(hand,reduced.matches?0:channel,time);
    let progress=-1;
    if(attack?.kind==="bolt" && attack.age>=WIND) {
      if(flightStart) {fx.launch(hand,attack.point,attack.power);flightStart=false;}
      progress=(attack.age-WIND)/attack.travel;
    } else if(battle.phase==="finale" && battle.finish>=1.57) {
      if(prev<1.57) {
        actors[battle.titans.indexOf(enemy)].core.getWorldPosition(core);
        fx.launch(hand,core,2.4);
        audio.cue("release");
      }
      progress=(battle.finish-1.57)/(SMITE-1.57);
    }
    const clear=battle.last?smooth(battle.finish,SMITE,4.23):0;
    director.frame(battle,delta,clock,reduced.matches);
    fx.update(delta,time,progress,reduced.matches,clear,battle.dash,p);
    realm(time,camera,clear,battle.titans,battle.selected);
    companion(battle,time,camera,actors[battle.selected],reduced.matches);
    hud();
  }
  return {get active(){return active;},updateGate,update,leave};
}
