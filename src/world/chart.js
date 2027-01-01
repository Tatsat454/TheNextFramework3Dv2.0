import * as T from "three";
import {shared} from "./shading.js";
import { RACE_GATE } from "./layout.js";
import "./chart.css";

// A second camera looks at the actual island. No second copy of terrain or models.
export function createChart({features,props,areas,grass,sky,scene,renderer,vehicle,clearKeys,follow,canOpen,jump}){
  const map=new T.OrthographicCamera(-350,350,350,-350,1,1900);
  const root=document.createElement("section");
  root.setAttribute("aria-label","Island map");
  root.className="lumen-chart";
  root.hidden=true;
  root.innerHTML=`<header><small>✦ &nbsp; ISLAND ATLAS &nbsp; / &nbsp; 01</small><h1>The Lumen Isle</h1></header>
    <svg viewBox="-60 -70 120 140" aria-label="North" role="img">
    <g stroke="currentColor" stroke-width="1.4" fill="none"><circle r="36"/><circle r="31"/><path d="M0 -47L8 -8 46 0 8 8 0 47 -8 8 -46 0 -8 -8Z" fill="#173d51"/>
    <path d="M0 -47L8 -8 0 0M46 0L8 8 0 0M0 47L-8 8 0 0M-46 0L-8 -8 0 0" fill="currentColor"/></g>
    <text x="0" y="-52" text-anchor="middle" fill="currentColor" font-size="16">N</text></svg>
    <div class="lumen-here" aria-label="Your position"></div>
    <footer><span>Choose a destination to travel</span><button type="button">Return to island &nbsp; ↗</button></footer>`;
  document.body.append(root);
  const toggle=document.querySelector("#minimap");
  toggle.title="Open island map (M)";
  const places=[...features.areas,RACE_GATE];
  const labels=places.map((area,i)=>{
    const button=document.createElement("button");
    button.className="lumen-pin";
    button.dataset.area=area.id;
    button.innerHTML=`<b>${i+1}</b> ${area.name}`;
    button.onclick=()=>close(i);
    root.append(button);
    return button;
  });
  const regions=[[-237,30,"Western Cliffs"],[173,-184,"Northern Fields"],[-248,-242,"Highlands"],
    [18,92,"Central Basin"],[-111,228,"Southern Shores"],[216,118,"Eastern Wetlands"]];
  const captions=regions.map(([x,z,label])=>{
    const node=document.createElement("span");
    node.className="lumen-region"; node.textContent=label;
    root.append(node);return node;
  });
  const dot=root.querySelector(".lumen-here");
  const point=new T.Vector3();
  let open=false,prevFocus,visibility,lastWidth,lastHeight;
  const hidden=[grass.mesh,props.clouds,props.glows,...areas.beacons];
  function show(){
    if(open || !canOpen()) return;
    clearKeys();follow.releaseLook();
    prevFocus=document.activeElement;
    lastWidth=lastHeight=0;
    visibility=hidden.map(m=>m.visible);
    open=true;root.hidden=false;
    document.body.classList.add("mapping");
    root.querySelector("footer button").focus({preventScroll:true});
  }
  function close(i){
    clearKeys();
    root.hidden=true;open=false;
    document.body.classList.remove("mapping");
    prevFocus?.focus({preventScroll:true});
    if(i!==undefined)jump(i);
  }
  toggle.setAttribute("role","button");
  toggle.tabIndex=0;
  toggle.setAttribute("aria-label","Open island map");
  toggle.onkeydown=e=>{
    if(e.code==="Enter" || e.code==="Space"){e.preventDefault();e.stopPropagation();show();}
  };
  toggle.onclick=show;
  root.querySelector("footer button").onclick=()=>close();
  window.addEventListener("keydown",e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(!open){
      if(e.code==="KeyM" && !e.repeat) show();
      return;
    }
    e.stopImmediatePropagation();
    if(e.repeat)return;
    if(e.code==="Escape"||e.code==="KeyM")close();
    if(/^Digit[0-5]$/.test(e.code))close(Number(e.code.at(-1))-1);
  },true);
  function position(node,x,y,z){
    point.set(x,y,z).project(map);
    node.style.left=50*(1+point.x)+"%";
    node.style.top=50*(1-point.y)+"%";
  }
  function arrange(width,height){
    lastWidth=width;lastHeight=height;
    const size=Math.min(width/746,height/634);
    map.left=-(map.right=width/size*.5);
    map.bottom=-(map.top=height/size*.5);
    map.position.set(0,706,513);map.lookAt(0,0,-18);
    map.updateProjectionMatrix();map.updateMatrixWorld();
    labels.forEach((l,i)=>{
      const a=places[i];position(l,a.x,a.y+9,a.z);
    });
    captions.forEach((node,i)=>position(node,regions[i][0],0,regions[i][1]));
    position(dot,vehicle.position.x,vehicle.position.y,vehicle.position.z);
  }
  function draw(){
    // While the atlas is open the vehicle stays still. Reproject only on resize.
    if(innerWidth!==lastWidth || innerHeight!==lastHeight) arrange(innerWidth,innerHeight);
    const {uFogNear:near,uFogFar:far,uRevealRadius:radius}=shared;
    const saved=[near.value,far.value,radius.value];
    near.value=1200;far.value=1800;radius.value=1500;
    hidden.forEach(m=>m.visible=false);
    sky.mesh.position.copy(map.position);
    renderer.render(scene,map);
    hidden.forEach((m,i)=>m.visible=visibility[i]);
    [near.value,far.value,radius.value]=saved;
  }
  return {show,draw,get active(){return open;}};
}
