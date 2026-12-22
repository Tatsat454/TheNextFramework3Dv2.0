import * as T from "three";
import { shared } from "../shading.js";
import { makeRoom } from "./room.js";
import { residents } from "./story.js";
import { createRoomWalk } from "./navigation.js";
import "./visits.css";

const movement={
  KeyW:"forward",KeyS:"backward",KeyA:"left",KeyD:"right",
  ArrowUp:"forward",ArrowDown:"backward",ArrowLeft:"turnLeft",ArrowRight:"turnRight",
  ShiftLeft:"boost",ShiftRight:"boost"
};

export function createVisits({homes,clearKeys,follow,leave,arrive}) {
  const ray=new T.Raycaster(), pointer=new T.Vector2();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const touch=matchMedia("(any-pointer: coarse)");
  const overlay=document.createElement("section");
  overlay.className="island-visit";
  overlay.hidden=true;
  overlay.setAttribute("aria-labelledby","home-place");
  overlay.innerHTML=`<header><div><small></small><h1 id="home-place"></h1></div>
    <button type="button" class="v-return">Leave <span aria-hidden="true">↗</span></button></header>
    <div class="v-stick" aria-hidden="true"><i></i></div>
    <footer><div class="v-speech" aria-live="polite"><strong></strong><p></p></div>
    <button type="button" class="v-action" hidden><kbd>E</kbd> <span></span></button></footer>
    <div class="v-hint"></div>`;
  document.body.append(overlay);
  const el=s=>overlay.querySelector(s);
  const action=el(".v-action"), label=el(".v-action span"), line=el("p");
  const speech=el(".v-speech"), hint=el(".v-hint"), stick=el(".v-stick");
  let nearby=null, home=null, room=null, walk=null, t=0, hover=-1, near=-1, discovered=false;
  let drag=null, thumb=null, speechTime=0, hintUntil=0, previousFocus;
  const held=new Set(), axis={x:0,y:0};

  function say(text){
    line.textContent=text;
    speech.hidden=false;
    speechTime=6.5;
  }
  function resetControls(){
    held.clear();
    hover=-1;
    drag=thumb=null;
    axis.x=axis.y=0;
    stick.firstElementChild.style.transform="";
    overlay.classList.remove("v-aim");
  }
  function enter(site) {
    arrive();
    previousFocus=document.activeElement;
    home=site;
    nearby=null;
    room=makeRoom(home.id);
    walk??=createRoomWalk();
    walk.reset();
    room.scene.add(walk.explorer.group,walk.shadow);
    clearKeys();
    resetControls();
    follow.releaseLook();
    t=0;
    discovered=false;
    near=-1;
    action.hidden=true;
    const {info}=room;
    el("small").textContent=site.id==="beacon"?"Western lighthouse":site.id.startsWith("mill")?"Windmill workshop":
      Number(site.id.slice(-1))<4?"Central village":"Harbor cottages";
    el("h1").textContent=info.place;
    el("strong").textContent=info.name;
    say(info.hello);
    hintUntil=7;
    hint.textContent=touch.matches?"Stick to walk  ·  Drag to look":"WASD to walk  ·  Drag to look  ·  E to interact";
    hint.hidden=false;
    overlay.hidden=false;
    document.body.classList.add("visiting");
    overlay.tabIndex=-1;
    overlay.focus({preventScroll:true});
  }
  function exit(){
    if(!home)return;
    overlay.hidden=true;
    document.body.classList.remove("visiting");
    room.scene.remove(walk.explorer.group,walk.shadow);
    room.dispose();
    room=null;
    const pose=home.returnPose;
    home=null;
    resetControls();
    clearKeys();
    leave(pose);
    previousFocus?.focus({preventScroll:true});
  }
  function choose(index){
    if(!room || index<0)return;
    if(!walk.inReach(index)){
      hintUntil=t+2.5;
      hint.hidden=false;
      hint.textContent=index===2?"Walk over to the door":index===1?"Move closer to the workbench":"Walk up to "+room.info.name;
      return;
    }
    if(index===2)return exit();
    if(index===1)discovered=true;
    say(room.interact(index));
    hint.hidden=true;
  }
  function pick(e){
    pointer.set(e.clientX/innerWidth*2-1,1-2*e.clientY/innerHeight);
    ray.setFromCamera(pointer,walk.camera);
    let obj=ray.intersectObjects(room.targets,true)[0]?.object;
    while(obj && !room.targets.includes(obj))obj=obj.parent;
    return room.targets.indexOf(obj);
  }
  function steer(e){
    const r=stick.getBoundingClientRect();
    const x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
    const max=r.width*.32;
    const length=Math.max(max,Math.hypot(x,y));
    axis.x=x/length;axis.y=y/length;
    stick.firstElementChild.style.transform=`translate(${axis.x*max}px,${axis.y*max}px)`;
  }
  overlay.addEventListener("pointerdown",e=>{
    if(e.button!==0)return;
    if(e.target===stick && thumb===null){
      thumb=e.pointerId;
      stick.setPointerCapture(thumb);
      steer(e);
    }else if(e.target===overlay && !drag){
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
      overlay.setPointerCapture(drag.id);
    }
  });
  overlay.addEventListener("pointermove",e=>{
    if(!room)return;
    if(thumb===e.pointerId)return steer(e);
    if(drag?.id===e.pointerId){
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if(drag.moved || Math.hypot(dx,dy)>4){
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:true};
        walk.look(dx,dy);
        hover=-1;
      }
    }else if(!drag){
      hover=e.target===overlay?pick(e):-1;
      overlay.classList.toggle("v-aim",hover>=0);
    }
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])overlay.addEventListener(type,e=>{
    if(thumb===e.pointerId){
      thumb=null;
      axis.x=axis.y=0;
      stick.firstElementChild.style.transform="";
    }else if(drag?.id===e.pointerId){
      const tap=!drag.moved && type==="pointerup";
      drag=null;
      if(tap && room)choose(pick(e));
    }
  });
  el(".v-return").onclick=exit;
  action.onclick=()=>choose(near);
  window.addEventListener("blur",resetControls);
  window.addEventListener("keydown",e=>{
    if(!room)return;
    e.stopImmediatePropagation();
    if(e.metaKey || e.altKey || e.ctrlKey)return;
    if(movement[e.code]){
      e.preventDefault();
      held.add(e.code);
      hover=-1;
      return;
    }
    if(e.repeat)return;
    if(e.code==="Escape")exit();
    if(e.code==="KeyE")choose(near);
  },true);
  window.addEventListener("keyup",e=>held.delete(e.code));

  return {
    get active(){return !!room;},
    get nearby(){return nearby && residents[nearby.id];},
    visitNeighbor(){if (nearby && !room) enter(nearby);},
    find(name){return homes.find(h=>residents[h.id].name.toLowerCase()===name?.toLowerCase());},
    approach(position,dt,enabled){
      nearby=null;
      for(const site of homes) {
        if(enabled && site.near(position)) nearby=site;
        if(site.approach(position,dt,reduced.matches) && enabled){
          enter(site);
          break;
        }
      }
    },
    render(dt,renderer){
      t+=dt;
      const input={left:axis.x<-.3,right:axis.x>.3,forward:axis.y<-.3,backward:axis.y>.3};
      for(const key of held)input[movement[key]]=true;
      walk.step(dt,input,innerWidth/innerHeight);
      near=walk.inReach(hover)?hover:walk.nearest();
      action.hidden=near<0;
      const text=near===2?"Return to island":near===1?(discovered?"Play again":room.info.action):"Talk to "+room.info.name;
      if(text!==label.textContent)label.textContent=text;
      speechTime-=dt;
      speech.hidden=speechTime<=0;
      if(t>hintUntil || walk.explorer.speed>.2)hint.hidden=true;
      room.update(t,dt,near,reduced.matches,walk.explorer.position);
      // Render the explorer in the same warm light at all times of day.
      const outside=shared.uIndoor.value;
      shared.uIndoor.value=1;
      try { renderer.render(room.scene,walk.camera); }
      finally { shared.uIndoor.value=outside; }
    }
  };
}
