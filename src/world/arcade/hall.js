import * as T from "three";
import { assembly, halo, LIGHT, METAL, radialLight } from "../observatory/surfaces.js";
import { artwork, glowText, lacquer, lightbox, panel, tileFloor } from "./graphics.js";
import { createCity } from "./city.js";
import { makeCabinet, recordBoard } from "./cabinets.js";
import { CABINETS } from "./layout.js";

const pink="#ff368a", cyan="#40e6ff", steel="#353a69", ink="#141635", indigo="#252554";

function hangingSign(parent,b) {
  const art = artwork(2048,512,(c,w,h)=>{
    c.lineJoin="round";
    c.lineCap="round";
    const outline = (color,width,blur,points)=>{
      c.beginPath();
      points.forEach(([x,y],i)=>i===0?c.moveTo(x,y):c.lineTo(x,y));
      c.strokeStyle = c.shadowColor = color;
      c.lineWidth = width;
      c.shadowBlur=blur;
      c.stroke();
    };
    c.fillStyle="#090b26";
    const plate=[[222,74],[1830,74],[1735,397],[1371,397],[1316,464],[733,464],[671,397],[132,397],[222,74]];
    outline("#150e36",43,12,plate);
    c.fill();
    outline(pink,10,30,plate);
    outline("#ffc8ea",2,9,plate);
    for (let i=0;i<3;i++) {
      const y = 172+i*72;
      for (const x of [52+i*23,1799-i*21]) outline(cyan,15,22,[[x,y],[x+175,y]]);
    }
    c.font = 'italic 1000 244px "Arial Black", "Helvetica Neue", sans-serif';
    c.textAlign="center";
    c.textBaseline="middle";
    c.fillStyle = "#9d124d";
    c.shadowBlur = 0;
    c.fillText("MARKET ROW",1002,238,1500);
    glowText(c,"MARKET ROW",1002,222,1500,pink,41);
    c.fillStyle="#090b26";
    c.shadowBlur=0;
    c.fillRect(673,354,691,68);
    c.font = "italic 900 93px sans-serif";
    glowText(c,"A R C A D E",1022,390,609,cyan,19);
  });
  panel(parent,art,0,6.69,4.1,12.2,3.05,Math.PI,true);
  panel(parent,art,0,6.69,4.29,12.2,3.05,0,true);
  for (const s of [-1,1]) {
    b.box(s*3.5,9.2,4.2,.088,3.5,.12,steel,METAL);
    const glow=halo(parent,s*2.3,6.9,4.01,9,pink,.15);
    glow.scale.y = 5;
  }
}

function dispenser(parent,material,x,z,yaw,variant) {
  const group = new T.Group();
  group.position.set(x,0,z);
  group.rotation.y=yaw;
  parent.add(group);
  const b = assembly(material);
  const trim = variant ? pink : cyan;
  b.box(0,2.44,0,2.94,4.82,1.49,variant?"#902456":"#2568ab",METAL);
  b.box(0,2.44,.785,2.78,4.68,.12,ink);
  panel(group,lightbox(variant?"ソーダ":"DRINKS",trim),0,4.33,.86,2.52,.65);
  b.box(0,2.97,.86,2.48,1.93,.09,"#98cbf4",LIGHT);
  const hues=["#127ec0","#f85e60","#ffba2f","#28ae8e","#9865d9","#1b3371"];
  for (let j=0;j<3;j++) {
    const y = 2.43+j*.64;
    b.box(0,y-.25,.98,2.52,.093,.33,steel);
    for(let i=0;i<8;i++) {
      const xpos = (i-3.5)*.301;
      const c=hues[(3*j+Math.floor(i/2)+Number(variant))%hues.length];
      b.add(new T.CylinderGeometry(.104,.104,.41,8),c,METAL,xpos,y,1);
      b.box(xpos,y+.019,1.102,.197,.091,.02,"#ffedd8",LIGHT);
      b.box(xpos,y-.267,1.154,.16,.032,.019,trim,LIGHT);
    }
  }
  b.box(.81,1.59,.92,.82,.55,.21,steel,METAL);
  b.box(.83,1.65,1.039,.47,.13,.02,"#97ffce",LIGHT);
  b.box(0,.68,.91,2.1,.62,.14,steel);
  b.box(0,.68,1.0,1.9,.44,.07,"#04071a");
  b.box(0,.97,1.01,2.01,.045,.04,trim,LIGHT);
  b.finish(group,"Drink dispenser");
  halo(group,0,3,1.3,4.2,trim,.18);
}

function interior(parent,material) {
  const b=assembly(material);
  // One uninterrupted gallery in front of the machines, with a second route along the glass.
  b.box(0,10.95,-3.5,30,.42,22,ink);
  b.box(0,5.5,-14.02,30,11,.5,indigo);
  b.box(0,.52,7.09,30,1.08,.46,ink);
  b.box(0,1.12,7.03,30,.13,.63,steel,METAL);
  b.box(0,1.08,6.69,30,.048,.064,cyan,LIGHT);
  for (const x of [-13.7,-7.68,7.68,13.7]) {
    b.box(x,5.42,7,.33,10.8,.5,steel,METAL);
    b.box(x,5.42,6.72,.083,10.8,.062,"#6d78b4",METAL);
  }
  for (let z=-13;z<=7;z+=2) b.box(0,10.54,z,29,.26,.21,steel,METAL);
  for (let x=-14;x<=14;x+=2) b.box(x,10.54,-3.5,.21,.26,21,steel,METAL);
  for (const s of [-1,1]) {
    const color = s>0 ? cyan : pink;
    b.box(14.24*s,5.39,-3.5,.54,11,22,indigo);
    for (let i=0;i<7;i++) {
      const z=-12.4+3.04*i;
      b.box(s*13.7,5.3,z,.58,10.7,.35,ink,METAL);
      b.box(s*13.38,5.32,z,.049,10.4,.081,color,LIGHT);
    }
    for (const y of [.23,5.61,8.7,9.01]) {
      b.box(13.32*s,y,-3.5,.54,.25,21.18,steel,METAL);
      b.box(13.01*s,y,-3.5,.08,.083,21.18,color,LIGHT);
    }
    for (const x of [3.5,7.6,11.8]) {
      b.box(s*x,10.14,-3.5,.54,.57,21,ink);
      b.box(s*x,9.83,-3.5,.157,.078,21,x===7.6?"#f0edff":color,LIGHT);
    }
    // Layered portal frames at the edge of the panorama.
    const point = (x,y,z)=>new T.Vector3(s*x,y,z);
    for (let i=0;i<3;i++) {
      const x=10.9+i*.74,z=2.95-i*1.64;
      const a=point(x,0,z), c=point(x,6.3,z), d=point(x-3.6,9.9,z);
      b.rod(a,c,.38,steel,METAL,4);
      b.rod(c,d,.38,steel,METAL,4);
      for(const v of [a,c,d]) v.z-=.411;
      b.rod(a,c,.088,color,LIGHT);
      b.rod(c,d,.088,color,LIGHT);
    }
    // Lane edges turn from the door toward the row of machines.
    for (const dx of [0,.21]) {
      const a = point(4.95+dx,.016,-13.68);
      const c = point(4.95+dx,.016,-6.14);
      const d = point(8.48+dx,.016,-2.2);
      const end = point(8.48+dx,.016,6.71);
      b.rod(a,c,dx?.023:.048,color,LIGHT);
      b.rod(c,d,dx?.023:.048,color,LIGHT);
      b.rod(d,end,dx?.023:.048,color,LIGHT);
    }
    for (let j=0;j<15;j++) {
      const x=s*(2.46+j*.72);
      b.box(x,5.54,-13.72,.51,10.8,.21,ink,METAL);
      if(j%3===1) b.box(x,5.46,-13.54,.063,10.73,.09,color,LIGHT);
    }
    b.box(s*1.02,2.28,-13.58,1.98,4.55,.24,steel,METAL);
    b.box(s*1.02,2.86,-13.425,1.55,2.58,.08,ink);
    b.box(s*1.02,1.4,-13.38,1.9,.1,.15,color,LIGHT);
    b.box(s*2.14,2.35,-13.46,.14,4.7,.11,cyan,LIGHT);
    for(let j=0;j<4;j++) {
      b.box(s*12.93,6.98,3.31-j*4.64,.45,1.84,4.28,ink,METAL);
      const label = (s>0?["ゲーム","TOKYO","ゲーム","PLAY"]:["ARCADE","夜市","ARCADE","東京"])[j];
      panel(parent,lightbox(label,color),s*12.68,6.98,3.31-j*4.64,3.98,1.24,-s*Math.PI/2);
    }
    dispenser(parent,material,s*12.42,-4.3,-s*Math.PI/2,s<0);
    dispenser(parent,material,s*12.42,-7.49,-s*Math.PI/2,s>0);
  }
  b.box(6,3.4,-13.41,6.67,4.23,.17,steel,METAL);
  b.box(0,.018,-11.4,3.65,.022,.08,cyan,LIGHT);
  panel(parent,lightbox("EXIT  出口","#42ffbb"),0,5.37,-13.36,3.66,.87);
  panel(parent,lightbox("TOKYO  •  東京",pink),-6.6,3.41,-13.42,6.88,1.72);
  hangingSign(parent,b);
  b.finish(parent,"Midnight gallery");
}

export function createArcadeHall(parent) {
  const material = lacquer();
  tileFloor(parent);
  const train = createCity(parent,material);
  interior(parent,material);
  const machines = CABINETS.map((d,i)=>makeCabinet(parent,d,material,i));
  const refreshRecords = recordBoard(parent);
  const shadow = new T.Mesh(new T.PlaneGeometry(2.4,1.9),new T.MeshBasicMaterial({
    map:radialLight(),color:"#010313",opacity:.94,transparent:true,depthWrite:false,
  }));
  shadow.rotation.x = -Math.PI/2;
  parent.add(shadow);
  return {
    targets: machines.map(m=>m.body),
    refreshRecords() {
      refreshRecords();
      machines.forEach(machine=>machine.syncScore());
    },
    update(time,selected,moving,player) {
      if (moving) train.position.x = (time*7.9+55)%146-73;
      shadow.position.set(player.x,.035,player.z);
      machines.forEach(machine=>machine.update(time,selected,moving));
    },
    setVisibility(camera,player) {
      machines.forEach(machine=>machine.setVisibility(camera,player));
    },
  };
}
