import * as T from "three";
import { assembly, halo, LIGHT } from "../observatory/surfaces.js";
import { mulberry32 } from "../noise.js";
import { artwork, glowText, panel } from "./graphics.js";

function cityLights() {
  return new T.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec4 pigment;
      varying vec4 paint;
      varying vec3 p, n;
      void main(){
        paint = pigment;
        p = position;
        n = normal;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 paint;
      varying vec3 p, n;
      float hash(vec2 v) {
        vec3 a = fract(v.xyx * vec3(.11369,.13787,.10757));
        a += dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      void main(){
        float seed = paint.a;
        float haze = smoothstep(18.,103.,length(p.xz));
        vec2 grid = vec2(abs(n.x)>.5 ? p.z : p.x,p.y) * vec2(.84+seed*.76,.98+seed*.31);
        vec2 id = floor(grid);
        vec2 coords = abs(fract(grid)-.5);
        float floorLit = hash(vec2(id.y,seed));
        float r = hash(id + seed*100.);
        vec3 glass = paint.rgb * (.85+.5*n.x+.28*floorLit);
        vec3 window = mix(vec3(.09,.47,.98),vec3(.8,.84,1.),hash(id+5.));
        if(floorLit > .84 || r>.94) window = vec3(1.,.56,.23);
        vec2 borders = smoothstep(vec2(.32,.17),vec2(.37,.23)+.3*fwidth(grid),coords);
        float lit = (1.-borders.x)*(1.-borders.y)*step(.58,r*.77+floorLit*.39);
        vec3 rgb = glass+lit*window*(.17+.45*r)*step(abs(n.y),.2);
        rgb += vec3(.049,.012,.108)*exp(-abs(p.y)*.13);
        rgb = mix(rgb,vec3(.043,.053,.25),haze*.77);
        gl_FragColor = vec4(rgb,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

function tower(parent, material) {
  const group = new T.Group();
  group.position.set(-24.2,-.45,35);
  group.scale.y=.89;
  parent.add(group);
  const b = assembly(material);
  const v = (s,t,i) => new T.Vector3(s*levels[i][1],levels[i][0],t*levels[i][1]);
  const levels = [[-7,5.2],[-2,3.2],[2,2.05],[6.7,1.28],[8.1,1.13],[10,.83],[12,.61],[14.2,.46]];
  for (let i=0;i<levels.length-1;i++) {
    const tone = i===4 || i===1 ? "#ffc189" : "#ff4d24";
    for (const sign of [-1,1]) {
      b.rod(v(sign,-1,i),v(sign,-1,i+1),.14,tone,LIGHT);
      b.rod(v(sign,1,i),v(sign,1,i+1),.14,tone,LIGHT);
      b.rod(v(sign,-1,i),v(-sign,-1,i+1),.066,"#ff682e",LIGHT);
      b.rod(v(sign,1,i),v(sign,-1,i+1),.054,"#ffa044",LIGHT);
      b.rod(v(sign,-1,i),v(sign,1,i+1),.054,"#ff5423",LIGHT);
    }
    const [y,r] = levels[i];
    b.box(0,y,0,r*2.1,.14,r*2.1,tone,LIGHT);
  }
  for (const [y,w] of [[7.4,4.1],[14.5,1.9]]) {
    b.box(0,y,0,w,1.06,w,"#541b38",LIGHT);
    for (const dy of [-.52,0,.52]) b.box(0,y+dy,0,w+.1,.15,w+.1,dy ? "#ff602b":"#fff3c7",LIGHT);
  }
  for (let i=0;i<9;i++) b.box(0,15.2+i*.59,0,.46-i*.04,.61,.46-i*.04,i%2?"#ff5634":"#fff1c4",LIGHT);
  b.finish(group,"Lattice broadcasting tower");
  halo(group,0,20.1,0,3.8,"#ff3322",1);
  halo(group,0,8,-2.4,14,"#ff592e",.42);
}

function railway(parent,material) {
  const b = assembly(material);
  b.box(0,5.13,18.5,106,.88,2.5,"#1c2048");
  b.box(0,5.44,17.23,106,.075,.08,"#657bce",LIGHT);
  b.box(0,4.81,17.22,106,.07,.08,"#232246",LIGHT);
  for (let x=-48; x<=48; x+=8) {
    b.box(x,-2.2,18.5,.68,14,1.2,"#30365d");
    b.box(x,4.3,18.5,2.3,.86,1.6,"#32325a");
    b.box(x,5.21,17.18,.64,.11,.12,"#ffd79b",LIGHT);
    b.box(x,7.55,19.73,.086,4.3,.08,"#202752");
  }
  b.box(0,9.25,19.65,106,.05,.05,"#182041");
  b.finish(parent,"Yamanote viaduct");

  const train = new T.Group();
  parent.add(train);
  const cars = assembly(material);
  for (let i=-2;i<=2;i++) {
    const x=i*8.14;
    cars.box(x,0,0,8,1.82,1.83,"#abbcdc");
    cars.box(x,.94,0,7.77,.14,1.65,"#8191bd");
    cars.box(x,1.1,0,3.4,.24,1.25,"#54698b");
    cars.box(x,-.54,-.94,7.99,.17,.06,"#20dbb8",LIGHT);
    cars.box(x,.68,-.94,7.99,.06,.05,"#40ffe8",LIGHT);
    for (let j=-4;j<=4;j++) {
      const door = Math.abs(j)===3 || j===0;
      cars.box(x+j*.836,door?-.02:.16,-.94,.75,door?1.55:.8,.04,"#233052");
      cars.box(x+j*.836,.17,-.974,door?.44:.66,.60,.03,(j+i)%3?"#ffdda2":"#c7efff",LIGHT);
      if ((i+j)%2) cars.box(x+j*.836,.0,-1,.16,.28,.025,"#3c4058");
    }
    cars.box(x,-.98,0,6.5,.36,1.43,"#12172f");
  }
  for (const side of [-1,1]) {
    cars.box(side*20.31,.14,0,.12,1.04,1.71,"#132341");
    cars.box(side*20.26,-.39,-.9,.21,.15,.19,side===1?"#ffe9b9":"#ff305c",LIGHT);
    halo(train,side*20.42,-.34,-1,3.6,side===1?"#fff3bc":"#ff2643",.76);
  }
  cars.finish(train,"Midnight local");
  train.position.set(-17,6.65,18.5);
  return train;
}

export function createCity(parent, material) {
  const rng = mulberry32(32511);
  const sky = new T.Mesh(new T.SphereGeometry(153,48,24),new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;
      void main(){
        float h = normalize(p).y;
        vec3 color = mix(vec3(.285,.06,.35),vec3(.043,.072,.32),smoothstep(-.08,.18,h));
        color = mix(color,vec3(.004,.004,.043),smoothstep(.12,.59,h));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -0.5;
  parent.add(sky);
  const towers = assembly(cityLights());
  const roof = assembly(material);
  const blue = ["#152052","#14153a","#202c68","#282358","#22214d","#101533"];
  // Three independent depth bands provide parallax all the way to the window.
  for (const [distance,height] of [[87,34],[54,22],[27,11]]) {
    for (let x=-97;x<97;) {
      const w=3+rng()*7, z=distance+rng()*9;
      const y = -1+height*(.25+rng()*.87);
      const tint = blue[Math.floor(rng()*blue.length)];
      towers.box(x,y/2-12,z,w,y+24,5,tint,rng());
      towers.box(x+w*.16,y+.45,z,w*.51,1.2,3,tint,rng());
      if (rng()>.41) {
        roof.box(x,y+1.92,z,.13,3.2,.12,"#17254b");
        roof.box(x,y+3.57,z,.17,.18,.15,"#ff3548",LIGHT);
      }
      if (rng()>.66) roof.box(x,y-.21,z-2.55,w,.115,.09,rng()>.5?"#68acff":"#f549b2",LIGHT);
      x += w + .7 + rng()*1.7;
    }
  }
  // Closer buildings below the observation windows.
  for (let x=-49;x<51;x+=5.8) {
    const h = rng()*5-1;
    towers.box(x,h/2-11,13+rng()*1.6,5.1,h+22,4,blue[Math.floor(rng()*6)],rng());
  }
  towers.finish(parent,"Tokyo office windows");
  tower(parent,material);
  for (const [x,y,z,text,color] of [
    [19,5.9,21,"カラオケ","#f13499"],[21,12.65,26,"東京","#69eaff"],
    [-21.4,4.8,22,"ホテル","#ec52ff"],[-16,2.8,20,"東京","#ff8a4d"],
    [11,2.2,19,"夜市","#fb417e"],[-33,9,25,"ラーメン","#ff4d65"],
  ]) {
    const map = artwork(128,512,(c,w,h)=>{
      c.fillStyle = "#0c123e";
      c.fillRect(0,0,w,h);
      c.strokeStyle = color;
      c.lineWidth = 7;
      c.strokeRect(6,6,w-12,h-12);
      c.font = '900 87px "Hiragino Sans","Noto Sans CJK JP",sans-serif';
      [...text].forEach((s,i)=>glowText(c,s,w/2,30+(h-60)*(i+.5)/text.length,96,color,21));
    });
    roof.box(x,y,z+.24,1.99,7.58,.39,"#232450",LIGHT);
    roof.box(x,(y-14)/2,z+.29,.25,y+9,.28,"#212142",LIGHT);
    panel(parent,map,x,y,z,1.86,7.44,Math.PI);
    halo(parent,x,y,z-.2,7,color,.22);
  }
  roof.finish(parent,"Rooftop markers");
  return railway(parent,material);
}
