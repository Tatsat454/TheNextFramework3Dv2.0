import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { assembly, halo, LIGHT, METAL } from "../observatory/surfaces.js";
import { createCabinetGame, bestScore } from "../minigames.js";
import { artwork, glowText, panel } from "./graphics.js";
import { CABINETS, obscuresPlayer } from "./layout.js";

const navy = "#14152c", edge = "#424566", black = "#070817";

// The attract loops have independent game state. They never read player input or write scores.
function attractMode(group, def) {
  const game = createCabinetGame(def.id);
  const map = artwork(320,240);
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  const ctx = map.image.getContext("2d");
  ctx.scale(.5,.5);
  let frame = 0, record = bestScore(def.id);
  const refresh = () => {
    if (game.dead) game.reset();
    const step = frame++ % 24;
    const action = def.id !== "hopper" || step===0 || step===10;
    const input = {left:step<6 || step>=18, right:step>=6 && step<18,
      action, tap:{action}};
    for (let i=0; i<4 && !game.dead; i++) {
      game.update(1/40,input);
      input.tap.action = false;
    }
    ctx.save();
    game.draw(ctx,def.color);
    ctx.fillStyle = "#0a0a23";
    ctx.fillRect(0,0,640,44);
    ctx.font = "bold 25px monospace";
    ctx.fillStyle = def.color;
    ctx.textAlign = "left";
    ctx.fillText("DEMO",18,31);
    ctx.textAlign = "right";
    ctx.fillText("HI "+String(record).padStart(5,"0"),620,31);
    ctx.fillStyle = "#10173d36";
    for (let y=0;y<480;y+=8) ctx.fillRect(0,y,640,2);
    ctx.restore();
    map.needsUpdate = true;
  };
  for (let i=0;i<7;i++) refresh();
  const crt = panel(group,map,0,2.63,.730,2.10,1.575);
  crt.material.color.setRGB(1.35,1.35,1.35);
  return {
    refresh,
    syncScore() { record = bestScore(def.id); refresh(); },
  };
}

function marquee(def) {
  return artwork(768,160,(c,w,h)=>{
    const gradient = c.createLinearGradient(0,0,w,h);
    gradient.addColorStop(0,def.color);
    gradient.addColorStop(.20,"#180f37");
    gradient.addColorStop(.80,"#180f37");
    gradient.addColorStop(1,def.color);
    c.fillStyle = gradient;
    c.fillRect(0,0,w,h);
    c.transform(1,0,-.14,1,12,0);
    c.fillStyle = "#151433";
    for (const x of [0,665]) for(let i=0;i<3;i++) c.fillRect(x+i*42,0,21,h);
    c.font = '1000 110px "Arial Black",sans-serif';
    glowText(c,def.label,w/2,h*.53,w*.86,def.color,14);
  });
}

export function makeCabinet(parent, def, material, index) {
  const group = new T.Group();
  group.position.set(def.x,0,def.z);
  group.rotation.y = def.yaw;
  group.name = def.label;
  parent.add(group);
  const b = assembly(material), color = def.color;
  const shell = new T.Color(color).multiplyScalar(.34);
  const round = (x,y,z,w,h,d,r,c,kind=METAL) =>
    b.add(new RoundedBoxGeometry(w,h,d,2,r),c,kind,x,y,z);
  // Side cheek profile from plinth to control deck, recessed CRT and projecting lightbox.
  const profile = [[-.91,.12],[.83,.12],[.87,1.13],[1.24,1.39],[1.24,1.62],
    [.88,1.78],[.77,3.36],[1.02,3.61],[1.02,4.23],[.79,4.4],[-.78,4.4],[-.91,4.14]];
  const shape = new T.Shape(profile.map(([z,y])=>new T.Vector2(-z,y)));
  for (const side of [-1,1]) {
    const x = 1.30*side;
    b.add(new T.ExtrudeGeometry(shape,{depth:.115,bevelEnabled:false}),shell,METAL,x-.0575,0,0,Math.PI/2);
    for(let i=1;i<10;i++) {
      const from = new T.Vector3(x,profile[i][1],profile[i][0]+.012);
      const to = new T.Vector3(x,profile[i+1][1],profile[i+1][0]+.012);
      b.rod(from,to,.033,color,LIGHT,6);
    }
    for(let i=0;i<3;i++) b.add(new T.BoxGeometry(.024,.22,1.47),i===1 ? color : edge,
      i===1?LIGHT:METAL,side*1.37,2.24+i*.38,0,0,.46);
    b.box(side*1.365,3.5,0,.04,.05,1.45,color,LIGHT);
    b.box(side*1.1,.13,0,.26,.26,1.6,black);
  }
  round(0,2.22,-.17,2.55,4.24,1.49,.09,navy);
  round(0,.8,.32,2.51,1.32,1.06,.07,shell);
  round(0,.77,.85,2.19,1.07,.08,.025,navy);
  b.box(0,.27,.91,2.05,.045,.04,color,LIGHT);
  for (let i=0;i<6;i++) b.box(-.80+i*.092,.77,.91,.04,.42,.03,edge,METAL);
  round(.42,.82,.92,.86,.73,.09,.04,black);
  for (const x of [.23,.61]) {
    b.box(x,.96,.982,.19,.21,.05,"#ff3c53",LIGHT);
    b.box(x,.975,1.014,.045,.14,.02,black);
    b.box(x,.68,.99,.19,.09,.05,edge,METAL);
  }
  round(0,1.51,.43,2.64,.31,1.68,.055,edge);
  b.box(0,1.5,1.281,2.55,.12,.018,black);
  b.box(0,1.53,1.295,2.48,.031,.02,color,LIGHT);
  round(0,2.64,.57,2.43,1.99,.29,.12,black);
  for (const side of [-1,1]) {
    b.box(side*1.109,2.63,.718,.033,1.69,.033,edge,METAL);
    b.box(0,2.63+side*.856,.714,2.25,.032,.036,edge,METAL);
  }
  round(0,3.985,.42,2.62,.77,1.21,.07,navy);
  b.box(0,4.338,1.015,2.49,.035,.04,color,LIGHT);
  b.box(0,3.645,1.025,2.51,.051,.04,color,LIGHT);
  panel(group,marquee(def),0,3.99,1.034,2.49,.562);
  for (let i=0;i<10;i++) b.box(-.85+i*.19,3.538,.89,.09,.05,.079,black);
  // Stick and individually moulded buttons.
  const knob = (x,y,z,r,h,c,kind) => b.add(new T.CylinderGeometry(r,r,h,12),c,kind,x,y,z);
  knob(-.65,1.68,1,.159,.052,black,METAL);
  knob(-.65,1.81,1,.037,.24,"#c7dbff",METAL);
  b.add(new T.SphereGeometry(.119,12,8),"#ff315f",LIGHT,-.65,1.96,1);
  for (let i=0;i<4;i++) {
    const x=.20+i*.22, z=i%2 ? 1.105 : .92;
    knob(x,1.69,z,.106,.055,black,METAL);
    knob(x,1.73,z,.081,.048,i<2?color:"#f4f1ff",LIGHT);
  }
  // Low pool of reflected light, plus an inset indicator at the foot of each station.
  b.box(0,.106,.79,2.33,.069,.13,color,LIGHT);
  b.box(0,.025,1.53,2.63,.023,.074,color,LIGHT);
  const body = b.finish(group,def.label+" cabinet");
  body.userData.cabinet = def;
  const glow = halo(group,0,4,1.11,3.9,color,.24);
  glow.scale.y = 1.98;
  halo(group,0,.16,1.12,2.8,color,.25);
  const marker = new T.Mesh(new T.RingGeometry(.73,.79,48),new T.MeshBasicMaterial({
    color, transparent:true, opacity:.88, side:T.DoubleSide,
  }));
  marker.rotation.x = -Math.PI/2;
  marker.position.set(0,.027,2.09);
  group.add(marker);
  const demo = attractMode(group,def);
  let nextFrame = index*.025;
  return {
    body, syncScore:demo.syncScore,
    update(time,selected,moving) {
      marker.visible = selected===def;
      glow.material.opacity = selected===def ? .61 : .24;
      if (moving && group.visible && time>=nextFrame) {
        demo.refresh();
        nextFrame = time+.1;
      }
    },
    setVisibility(camera,player) {
      group.visible = !obscuresPlayer(def,camera.position,player);
    },
  };
}

export function recordBoard(parent) {
  const map = artwork(1024,640);
  panel(parent,map,6,3.4,-13.305,6.5,4.06);
  return () => {
    const ctx = map.image.getContext("2d");
    ctx.fillStyle="#0b0b24";
    ctx.fillRect(0,0,1024,640);
    ctx.strokeStyle = "#6c4fe0";
    ctx.lineWidth = 10;
    ctx.strokeRect(8,8,1008,624);
    ctx.font = "italic 900 76px sans-serif";
    glowText(ctx,"PERSONAL BESTS",512,99,891,"#ff418a");
    ctx.font = "bold 55px monospace";
    CABINETS.forEach(({id,label,color},i)=>{
      ctx.textAlign = "left";
      ctx.fillStyle=color;
      ctx.fillText(label,63,225+103*i);
      ctx.textAlign="right";
      ctx.fillStyle="#fff";
      ctx.fillText(String(bestScore(id)).padStart(6,"0"),957,225+103*i);
    });
    map.needsUpdate=true;
  };
}
