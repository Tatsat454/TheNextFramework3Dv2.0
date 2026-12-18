import * as T from "three";
import { shared } from "./shading.js";
import { carvedMaterial, makeZeus, makeTitan, cloudGate } from "./godstorm/sculpt.js";
import { stormAudio } from "./godstorm/audio.js";
import { lightning, stormEffects } from "./godstorm/effects.js";
import { GATE, TITANS, createBattle, inCloud, WIND, SMITE, FLIGHT, distance } from "./godstorm/battle.js";
import { createDirector, performancePose, pickThrow } from "./godstorm/director.js";
import "./godstorm/storm.css";

const v=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const limit=T.MathUtils.clamp;
const stormColors={
  sky:new T.Color("#161032"), mist:new T.Color("#58578c"), shade:new T.Color("#2e315c"),
  sun:new T.Color("#dbdbff"),
};
const put=(el,value)=>{ if(el.textContent!==value) el.textContent=value; };

function interfaceLayer() {
  const root=document.createElement("section");
  root.id="godstorm";
  root.hidden=true;
  root.setAttribute("aria-label","Godstorm");
  root.innerHTML=`
    <div class="gs-vignette"></div>
    <header>
      <div class="gs-identity">
        <svg width="36" height="46" viewBox="0 0 40 48" fill="none" aria-hidden="true">
          <path d="M20 2 38 24 20 46 2 24Z" stroke="#ffe2a1" stroke-width="1.3"/>
          <path d="M28 6 10 27h8l-5 15 18-22h-9Z" fill="#ffcf69"/>
        </svg>
        <div><b>GODSTORM</b><span class="gs-hearts" aria-label="Health"><i></i><i></i><i></i></span></div>
      </div>
      <div class="gs-count"><strong></strong><span>TITANS FALLEN</span></div>
      <div class="gs-actions">
        <button data-key="sound" title="Toggle storm effects" aria-label="Storm sound"></button>
        <button data-key="pause" aria-label="Pause game">Ⅱ</button>
        <button data-key="exit" aria-label="Leave Godstorm">Exit</button>
      </div>
    </header>
    <div class="gs-intro"><small>SECRET ENCOUNTER</small><h2>GODSTORM</h2>
      <p>Wield the thunderbolt of Zeus</p><button data-key="skip">Skip scene</button></div>
    <div class="gs-targets">${TITANS.map((t,i)=>`
      <button type="button" data-enemy="${i}" aria-label="Lock on to ${t.name}" style="--tint:${t.color}">
        ${t.name}<span><i></i></span>
      </button>`).join("")}</div>
    <div class="gs-warning" role="status"></div>
    <div class="gs-sight"></div>
    <footer>
      <div class="gs-help"><kbd>WASD</kbd> Fly &nbsp; <kbd>Q / Shift</kbd> Rise / fall &nbsp; <kbd>E</kbd> Lock</div>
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
      </div>
      <div class="gs-help">Hold to charge · Release to throw &nbsp; <kbd>F</kbd> Dive</div>
    </footer>
    <div class="gs-curtain" hidden><section>
      <small>GODSTORM</small><h2></h2><p></p>
      <button data-key="retry"></button>
      <button data-key="exit">Return to UFO</button>
    </section></div>`;
  document.body.appendChild(root);
  const $=sel=>root.querySelector(sel);
  return {root, intro:$(".gs-intro"), warning:$(".gs-warning"), count:$(".gs-count strong"),
    hearts:[...root.querySelectorAll(".gs-hearts i")], sight:$(".gs-sight"),dive:$('[data-key="dive"]'),
    targets:[...root.querySelectorAll("[data-enemy]")], veil:$(".gs-vignette"),
    sound:$('[data-key="sound"]'), curtain:$(".gs-curtain"), retry:$('[data-key="retry"]'),
    title:$(".gs-curtain h2"), score:$(".gs-curtain p")};
}

export function createGodstorm({world,terrain,sky,camera,vehicle,follow,cycles,music,mobile,clearKeys}) {
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const gate=new T.Group(), stage=new T.Group();
  world.add(gate,stage);
  gate.position.copy(GATE);
  gate.visible=stage.visible=false;
  const mat=carvedMaterial();
  const {body,symbol}=cloudGate(gate,mat);
  const gateArcs=[lightning(gate,"#ac8aff",.105),lightning(gate,"#b763ff",.09)];
  const ui=interfaceLayer(), audio=stormAudio(music);
  const input={},held=new Map();
  let actors,hero,fx,active=false,paused=false,clock=0,accumulator=0,queued=null;
  let oldFov,oldNear,fogStart,fogEnd,shown="",safeTime=0,waitForRelease=false;
  const hint=document.createElement("div");
  hint.className="gs-approach";
  hint.hidden=true;
  hint.textContent=mobile.enabled ? "Fly into the storm" : "Hold W to fly into the storm";
  document.body.appendChild(hint);
  const spot=v(),hand=v(),start=v(),end=v(),core=v();
  const director=createDirector(camera,terrain.heightAt);
  const motion={},cursor={x:0,y:0};
  const clouds=body.clone();
  stage.add(clouds);
  let firing=null,plunge=false,flightStart=false,signal="";
  const battle=createBattle(terrain.heightAt,(event,target,damage,point)=>{
    audio.cue(event);
    if(event==="victory") {
      try {
        const best=Number(localStorage.getItem("godstorm-time")) || Infinity;
        if(battle.elapsed<best) localStorage.setItem("godstorm-time",String(battle.elapsed));
      } catch { /* Private browsing may disallow local records. */ }
    }
    if(event==="release") { flightStart=true;director.impact(.19); }
    if(event==="miss") { signal="Miss";safeTime=.53; }
    if(event==="strike" || event==="break") {
      const actor=actors[battle.titans.indexOf(target)];
      actor.core.getWorldPosition(core);
      if(event==="strike") {
        const heavy=damage>=3;
        fx.cast(point||core,heavy?1.65:1);
        director.impact(heavy ? .89 : .38,heavy);
        signal=(battle.attack?.kind==="dive"?"Dive":battle.attack?.core?"Core hit":"Hit")+"  −"+damage;
        safeTime=.62;
      } else {
        fx.burst(core,target.color,69);
        if(battle.last) { fx.cast(core,2.7);director.impact(1.46,true); }
      }
    }
    if(event==="hit" || event==="dodge") {
      fx.burst(spot.copy(target),event==="dodge"?"#ffbc59":"#ff7356",31);
      if(event==="hit") director.impact(1.06);
      else {signal="Dodge · Next hit +1";safeTime=.83;}
    }
  });

  function resetInputs() {
    clearKeys();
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
    }
    oldFov=camera.fov;
    fogStart=shared.uFogNear.value;
    fogEnd=shared.uFogFar.value;
    oldNear=camera.near;
    active=true;
    stage.visible=true;
    hint.hidden=true;
    gate.visible=vehicle.group.visible=false;
    follow.setFlyLook(false);
    follow.releaseLook();
    follow.setBlockLock(true);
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
    follow.setBlockLock(false);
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
    if(["reveal","finale"].includes(battle.phase)) battle.tick(0,{skip:true});
  }
  const keyActions={KeyW:"forward",ArrowUp:"forward",KeyS:"backward",ArrowDown:"backward",
    KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right",KeyQ:"up",ShiftLeft:"down",ShiftRight:"down"};

  function fireStart(id) {
    if(firing!==null || battle.attack || queued) return;
    firing=id;
  }
  function release(id,cancel=false) {
    held.delete(id);
    if(firing!==id) return;
    firing=null;
    if(!cancel && active && !paused && battle.phase==="fight")
      queued=pickThrow(camera,actors,battle.titans,cursor.x,cursor.y);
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
    if(["reveal","finale"].includes(battle.phase)) {
      if(["Enter","Space","KeyE"].includes(e.code)) skip();
      return;
    }
    if(battle.phase!=="fight") return;
    if(e.code==="KeyE") battle.cycle();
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
    if(battle.phase!=="fight") return;
    if(button) {
      if(!["left","right","up","down","forward","backward"].includes(action)) return;
      held.set(e.pointerId,action);
    } else {
      if(firing!==null) return;
      aimAt(e);
      fireStart(e.pointerId);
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
      release(e.pointerId,event!=="pointerup");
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
    if(btn.dataset.enemy!=null) battle.select(Number(btn.dataset.enemy));
  });

  function updateGate(time,available) {
    gate.visible=available && !active;
    hint.hidden=!(gate.visible && document.documentElement.classList.contains("storm-entry") &&
      !waitForRelease && vehicle.position.distanceTo(gate.position)<30 && vehicle.position.z>11);
    if(!gate.visible) return;
    const moving=!reduced.matches;
    body.rotation.y=moving?time*.058:0;
    body.position.y=moving?Math.sin(time*1.37)*.56:0;
    // A rotating bank can extend beyond the trigger ellipsoid. Hold its crest on the near surface.
    symbol.position.copy(camera.position).sub(gate.position).normalize().multiplyScalar(16.1);
    symbol.position.y=limit(symbol.position.y,-6.4,6.4);
    symbol.quaternion.copy(camera.quaternion);
    symbol.rotation.z+=moving ? .036*Math.sin(time*2.9) : 0;
    for(let i=0;i<2;i++) {
      const s=i?1:-1;
      gateArcs[i].draw(start.set(s*9,1,3),end.set(s*7,-8,5),i*327+(moving?Math.floor(time*5):0),.76);
    }
    if(waitForRelease && !inCloud(vehicle.position)) waitForRelease=false;
    if(!waitForRelease && inCloud(vehicle.position)) enter();
  }

  function weather(clear) {
    cycles.update(0);
    const intensity=1-clear;
    const u=sky.uniforms;
    u.uZenith.value.lerp(stormColors.sky,intensity);
    u.uHorizon.value.lerp(stormColors.mist,intensity);
    u.uSunColor.value.lerp(stormColors.sun,intensity);
    shared.uLightColor.value.lerp(stormColors.sun,intensity);
    shared.uShadowColor.value.lerp(stormColors.shade,intensity);
    shared.uFogColor.value.lerp(stormColors.mist,intensity);
    shared.uFogNear.value=80;
    shared.uFogFar.value=235;
    shared.uLightIntensity.value=T.MathUtils.lerp(shared.uLightIntensity.value,.47+.22*battle.charge,intensity);
    shared.uNight.value=T.MathUtils.lerp(shared.uNight.value,.78,intensity);
  }

  function hud() {
    const done=battle.phase==="victory" || battle.phase==="defeat";
    const reveal=battle.phase==="reveal" || battle.phase==="finale";
    ui.root.classList.toggle("gs-finale",battle.phase==="finale");
    ui.root.classList.toggle("gs-playing",battle.phase==="fight" && !paused);
    const fell=battle.titans.filter(t=>!t.hp).length;
    const state=paused?"paused":done && battle.finish>.94?battle.phase:"";
    if(state!==shown) {
      ui.curtain.hidden=!state;
      put(ui.title,paused?"Paused":battle.phase==="victory"?"Olympus stands":"Storm broken");
      let record="";
      if(state==="victory") {
        try {
          const best=Number(localStorage.getItem("godstorm-time"));
          if(best) record="  ·  Best "+best.toFixed(1)+" s";
        } catch { /* The round is still playable without storage. */ }
      }
      put(ui.score,paused?"Aim at a glowing core and release to throw. Hold for a stronger hit. Fly out of the red ring to empower your next attack.":
        `${fell} of 3 Titans  ·  ${battle.combo} dodged  ·  ${battle.elapsed.toFixed(1)} s${record}`);
      put(ui.retry,paused?"Resume":"Play again");
      shown=state;
    }
    ui.root.classList.toggle("gs-reveal",reveal);
    ui.root.classList.toggle("gs-ready",!battle.started && !reveal);
    ui.root.classList.toggle("gs-finished",done);
    put(ui.sound,audio.audible?"Sound on":"Sound off");
    put(ui.count,fell+" / 3");
    ui.hearts.forEach((el,i)=>el.classList.toggle("lost",i>=battle.player.hp));
    ui.veil.style.opacity=String(battle.flash*2.1);
    ui.sight.style.left=(cursor.x+1)*50+"%";
    ui.sight.style.top=(1-cursor.y)*50+"%";
    ui.sight.style.setProperty("--power",battle.charge*360+"deg");
    ui.sight.classList.toggle("loaded",battle.charge===1);
    ui.sight.classList.toggle("busy",!!battle.attack);
    put(ui.dive,battle.diveWait>0?battle.diveWait.toFixed(1)+" s":"Dive");
    ui.dive.disabled=!!battle.attack || battle.diveWait>0 || firing!==null;
    ui.targets.forEach((el,i)=>{
      const t=battle.titans[i];
      el.hidden=!t.hp;
      if(!t.hp) return;
      el.classList.toggle("aimed",i===battle.selected);
      el.firstElementChild.firstElementChild.style.transform="scaleX("+(t.hp/t.max)+")";
    });
    const shot=battle.incoming;
    const danger=shot && distance(shot,battle.player)<5.2;
    ui.warning.classList.toggle("danger",!!danger);
    put(ui.warning,done?"":!battle.started?"Aim at a glowing core · Hold and release":danger?"Meteor incoming · Fly clear!":
      battle.charge===1?"Charged · Release":safeTime>0?signal:shot?"Clear of impact":battle.player.charged?"Dodge bonus +1":"");
  }

  function update(dt) {
    if(paused) return;
    const delta=Math.min(.1,dt);
    clock+=delta;
    accumulator+=delta;
    for(const key of Object.keys(input)) input[key]=false;
    for(const value of held.values()) input[value]=true;
    input.fire=firing!==null;
    const prev=battle.finish;
    while(accumulator>=1/60) {
      input.aim=queued;
      input.dive=plunge;
      queued=null;
      plunge=false;
      battle.tick(1/60,input);
      accumulator-=1/60;
    }
    if(reduced.matches && battle.phase==="finale") skip();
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
    actors.forEach((a,i)=>{
      const windup=shot?.from===battle.titans[i] ? Math.sin(Math.min(1,shot.age/.86)*Math.PI) : 0;
      a.pose(time,battle.titans[i],windup,p);
    });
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
    fx.rock.visible=fx.target.visible=fx.timer.visible=!!shot;
    if(shot) {
      const u=limit((shot.age-.42)/(FLIGHT-.42),0,1);
      const a=shot.from;
      fx.rock.position.set(a.x,a.y+a.size*12.6,a.z).lerp(spot.copy(shot),u);
      fx.rock.position.y+=Math.sin(u*Math.PI)*10+2;
      fx.rock.rotation.set(clock*2,clock*3,0);
      fx.target.position.set(shot.x,shot.y-.77,shot.z);
      fx.timer.position.copy(fx.target.position);
      fx.timer.scale.setScalar(Math.max(.05,1-shot.age/FLIGHT));
    }
    const clear=battle.last?smooth(battle.finish,SMITE,4.23):0;
    weather(clear);
    director.frame(battle,delta,clock,reduced.matches);
    fx.update(delta,time,progress,reduced.matches,clear,camera);
    sky.mesh.position.copy(camera.position);
    hud();
  }
  return {get active(){return active;},updateGate,update,leave};
}
