import "./style.css";
import * as T from "three";
import { stations, walk } from "../socials.js";
import { hall } from "./hall.js";
import { postUI } from "./cards.js";

export function postOffice({clearKeys,follow,onExit}){
  const camera=new T.PerspectiveCamera(54,1,.04,90);
  const ray=new T.Raycaster(), pointer=new T.Vector2(), keys=new Set();
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const p={x:0,z:0}, stick={x:0,y:0};
  const ui=postUI(choose,leave);
  const {root,dialog}=ui;
  const samIndex=stations.length, doorIndex=samIndex+1;
  let room,active=false,t=0,yaw=0,pitch=0,near=-1,hover=-1,drag=null,thumb=null;

  function reset(){
    keys.clear();
    drag=null;
    thumb=null;
    stick.x=stick.y=0;
    ui.stick.firstElementChild.style.transform="";
    hover=-1;
    root.classList.remove("aim");
  }
  function enter(){
    if(active) return;
    room??=hall();
    reset();
    clearKeys();
    follow.releaseLook();
    active=true;
    root.hidden=false;
    document.body.classList.add("posting");
    p.x=yaw=pitch=t=0;
    p.z=7.83;
    near=-1;
    ui.near.hidden=true;
    refreshHint();
    room.sam.root.rotation.y=0;
    room.sam.greet();
    pose();
  }
  window.addEventListener("resize",refreshHint);
  function refreshHint(){
    if(!active) return;
    ui.hint.textContent=getComputedStyle(ui.stick).display==="none"?
      "WASD to walk   ·   Drag to look   ·   Select a mailbox":
      "Stick to walk   ·   Drag to look   ·   Tap a mailbox";
  }
  function leave(){
    ui.close();
    active=false;
    root.hidden=true;
    reset();
    clearKeys();
    document.body.classList.remove("posting");
    onExit?.();
  }
  function choose(i){
    if(i<0) return;
    if(i===doorIndex) return leave();
    reset();
    room.sam.greet();
    ui.open(i);
  }
  ui.near.onclick=()=>choose(near);
  window.addEventListener("blur",reset);
  window.addEventListener("keydown",e=>{
    if(!active) return;
    e.stopImmediatePropagation();
    if(e.code==="Escape"){
      e.preventDefault();
      if(!e.repeat) dialog.open?ui.close():leave();
      return;
    }
    if(dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if(e.code==="KeyE"){
      e.preventDefault();
      if(!e.repeat) choose(near>=0?near:hover);
    }
    if(/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)){
      e.preventDefault();
      keys.add(e.code);
      hover=-1;
    }
  },true);
  window.addEventListener("keyup",e=>keys.delete(e.code));
  function pick(e){
    pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(room.targets,true)[0];
    if(!hit) return -1;
    let node=hit.object;
    while(node && !room.targets.includes(node)) node=node.parent;
    return room.targets.indexOf(node);
  }
  function moveStick(e){
    const rect=ui.stick.getBoundingClientRect();
    const dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2;
    const d=Math.max(30,Math.hypot(dx,dy));
    stick.x=dx/d;
    stick.y=dy/d;
    ui.stick.firstElementChild.style.transform=`translate(${stick.x*30}px,${stick.y*30}px)`;
  }
  root.addEventListener("pointerdown",e=>{
    if(dialog.open||e.button!==0) return;
    if(e.target===ui.stick && thumb===null){
      thumb=e.pointerId;
      ui.stick.setPointerCapture(thumb);
      moveStick(e);
    }else if(e.target===root && !drag){
      root.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
    }
  });
  root.addEventListener("pointermove",e=>{
    if(dialog.open) return;
    if(thumb===e.pointerId) return moveStick(e);
    if(drag?.id===e.pointerId){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.hypot(dx,dy)>5) drag.moved=true;
      if(drag.moved){
        yaw=drag.yaw+dx*.005;
        pitch=T.MathUtils.clamp(drag.pitch+dy*.004,-1.12,1.32);
        hover=-1;
      }
    }else if(!drag){
      hover=e.target===root?pick(e):-1;
      root.classList.toggle("aim",hover!==-1);
    }
  });
  for(const event of ["pointerup","pointercancel","lostpointercapture"]) root.addEventListener(event,e=>{
    if(e.pointerId===thumb){
      thumb=null;
      stick.x=stick.y=0;
      ui.stick.firstElementChild.style.transform="";
    }else if(e.pointerId===drag?.id){
      const click=!drag.moved && event==="pointerup" && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7;
      drag=null;
      if(click) choose(pick(e));
    }
  });
  function pose(){
    const aspect=innerWidth/innerHeight;
    const nearest=Math.min(...stations.map(m=>Math.hypot(p.x-m.x,p.z-m.z)));
    const close=1-T.MathUtils.smoothstep(nearest,2.98,7);
    const fov=T.MathUtils.clamp(2*Math.atan(.76/aspect)*180/Math.PI,49+close*28,86);
    if(camera.aspect!==aspect || camera.fov!==fov){
      camera.aspect=aspect;
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(p.x,2.37-.131*close,p.z);
    camera.rotation.set(pitch,yaw,0,"YXZ");
    camera.updateMatrixWorld();
  }
  function render(dt,renderer){
    if(!reduced.matches) t+=dt;
    const held=(...codes)=>Number(codes.some(k=>keys.has(k)));
    yaw+=(held("ArrowLeft")-held("ArrowRight"))*dt*1.88;
    const x=held("KeyD")-held("KeyA")+stick.x;
    const z=held("KeyS","ArrowDown")-held("KeyW","ArrowUp")+stick.y;
    const scale=4.45*dt/Math.max(1,Math.hypot(x,z));
    walk(p,(x*Math.cos(yaw)+z*Math.sin(yaw))*scale,(z*Math.cos(yaw)-x*Math.sin(yaw))*scale);
    pose();
    let next=-1, best=3.84;
    stations.forEach((m,i)=>{
      const dx=m.x-p.x,dz=m.z-p.z;
      const d=Math.hypot(dx,dz);
      if(d<best && -dx*Math.sin(yaw)-dz*Math.cos(yaw)>d*.48){next=i;best=d;}
    });
    if(p.z>7 && Math.abs(p.x)<2.75 && Math.cos(yaw)<-.5) next=doorIndex;
    if(next!==near){
      near=next;
      ui.near.hidden=near<0;
      ui.near.textContent=near===doorIndex?"Return to island":near>=0?"E  ·  "+stations[near].route.label:"";
    }
    const focused=hover>=0?hover:near;
    ui.highlight(focused);
    room.update(t,dt,p,focused,reduced.matches);
    renderer.render(room.scene,camera);
  }
  return {get active(){return active;},enter,render};
}
