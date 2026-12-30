import * as T from "three";
import { assembly, halo } from "../observatory/surfaces.js";
import { mulberry32 } from "../noise.js";
import { course, frame, HALF_WIDTH, STEP } from "./course.js";
import { paintMaterial, roadMaterial, ringMaterial, seaMaterial, skyMaterial, koiMaterial, lanternMaterial, RED, GOLD, INK, PAPER } from "./materials.js";

const FLAT=0, METAL=1, LIGHT=2, WINDOWS=3;
const matrix=new T.Matrix4(), scaling=new T.Vector3(), back=new T.Vector3();
export const makeFrame=()=>({pos:new T.Vector3(),tangent:new T.Vector3(),up:new T.Vector3(),right:new T.Vector3()});
const f=makeFrame();
export const MOON=new T.Vector3(580,160,178);

// Matrix that stands something on the road: +X right, +Y off the surface, +Z back at the driver.
function onTrack(s,x=0,y=0,scale=1){
  frame(s,f);
  matrix.makeBasis(f.right,f.up,back.copy(f.tangent).negate());
  matrix.scale(scaling.setScalar(scale));
  return matrix.setPosition(f.pos.clone().addScaledVector(f.right,x).addScaledVector(f.up,y));
}
function instances(geometry,material,places,parent){
  const mesh=new T.InstancedMesh(geometry,material,places.length);
  places.forEach((m,i)=>mesh.setMatrixAt(i,m));
  mesh.frustumCulled=false;
  parent.add(mesh);
  return mesh;
}

function ribbon(parent,material,columns,{gap=true}={}){
  // columns: [lateral, height, shade] across the deck
  const position=[],lane=[],index=[], n=course.count, w=columns.length;
  for(let i=0;i<=n;i++){
    const s=i*STEP;
    frame(s,f);
    for(const [x,y,shade] of columns){
      position.push(f.pos.x+f.right.x*x+f.up.x*y,f.pos.y+f.right.y*x+f.up.y*y,f.pos.z+f.right.z*x+f.up.z*y);
      lane.push(x,s,course.line[i%n],shade);
    }
    const [from,to]=course.marks.gap;
    if(!i || (gap && s>from && s<=to)) continue;
    for(let k=1;k<w;k++){
      const a=(i-1)*w+k-1,b=a+1,c=i*w+k-1,d=c+1;
      index.push(a,b,c,b,d,c);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));
  g.setAttribute("lane",new T.Float32BufferAttribute(lane,4));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);
  mesh.frustumCulled=false;
  parent.add(mesh);
}

function toriiGeometry(mat,{half=10,height=11.5,column=RED,cap=INK,lanterns=false}={}){
  const a=assembly(mat);
  for(const side of [-1,1]){
    a.add(new T.CylinderGeometry(.5,.62,height+.4,10),column,FLAT,side*half,height/2-.2,0,0,0,side*.035);
    a.add(new T.CylinderGeometry(.78,.86,1.5,10),cap,FLAT,side*(half+.18),.55,0);
    a.box(side*half,height-.95,0,1.5,.34,1.3,cap,FLAT);
  }
  a.box(0,height-2.5,0,half*2+3.2,.72,.62,column,FLAT);
  a.box(0,height-1.25,0,.62,2.1,.42,column,FLAT);
  // The upswept lintel in five straight pieces.
  const reach=half+3.3;
  for(let i=-2;i<=2;i++){
    const w=reach*2/5, lift=[0,.1,.62][Math.abs(i)], roll=[0,.05,.16][Math.abs(i)]*Math.sign(i);
    a.box(i*w,height+lift,0,w+.12,.78,1.05,column,FLAT,0,roll);
    a.box(i*w,height+.56+lift,0,w+.2,.3,1.6,cap,FLAT,0,roll);
    a.box(i*w,height+.34+lift,.62,w+.12,.09,.1,GOLD,LIGHT,0,roll);
  }
  if(lanterns) for(const x of [-6.6,-3.3,3.3,6.6]){
    a.add(new T.SphereGeometry(.74,10,8).scale(1,1.24,1),"#ffb25a",LIGHT,x,height-4.05,0);
    a.add(new T.CylinderGeometry(.36,.36,.2,8),cap,FLAT,x,height-3.1,0);
    a.add(new T.CylinderGeometry(.36,.36,.2,8),cap,FLAT,x,height-5,0);
  }
  const holder=new T.Group();
  return a.finish(holder,"torii").geometry;
}

function signTexture(lines,{w=256,h=768,ink=PAPER,ground="#1b1034",edge=RED,vertical=true}={}){
  const c=document.createElement("canvas");
  c.width=w;c.height=h;
  const g=c.getContext("2d");
  g.fillStyle=ground;g.fillRect(0,0,w,h);
  g.strokeStyle=edge;g.lineWidth=12;g.strokeRect(14,14,w-28,h-28);
  g.fillStyle=ink;g.textAlign="center";g.textBaseline="middle";
  const text=[...lines];
  const size=vertical?Math.min(w*.62,(h-70)/text.length*.92):h*.46;
  g.font=`400 ${size}px "Dela Gothic One",Nunito,sans-serif`;
  if(vertical) text.forEach((ch,i)=>g.fillText(ch,w/2,52+(h-100)*(i+.5)/text.length));
  else g.fillText(lines,w/2,h*.53,w-70);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function koiGeometry(){
  // Nose at +Z, 26 metres long. The shader paints and bends it.
  const rows=26, ring=12, position=[], index=[];
  for(let i=0;i<=rows;i++){
    const t=i/rows, z=13-26*t;
    const w=2.7*Math.pow(Math.sin(Math.PI*Math.min(1,.06+t*.97)),.62)*(1-.55*t), h=w*1.12;
    for(let j=0;j<ring;j++){
      const a=j/ring*Math.PI*2;
      position.push(Math.cos(a)*w,Math.sin(a)*h,z);
    }
    if(i) for(let j=0;j<ring;j++){
      const p=(i-1)*ring+j,q=(i-1)*ring+(j+1)%ring;
      index.push(p,q,p+ring,q,q+ring,p+ring);
    }
  }
  const fin=(...points)=>{const b=position.length/3;for(const p of points) position.push(...p);for(let i=1;i<points.length-1;i++) index.push(b,b+i,b+i+1);};
  fin([0,0,-11],[0,5.4,-19],[0,2,-16.6],[0,0,-15.6],[0,-2,-16.6],[0,-5,-18.6]);
  fin([0,2.2,4.5],[0,5.4,1],[0,4.6,-4],[0,1.7,-6]);
  for(const s of [-1,1]) fin([s*2.1,-.9,6.4],[s*6.6,-2.6,3.4],[s*6,-2.7,1],[s*1.9,-1,3.4]);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));
  g.setIndex(index);
  const flat=g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export function createRaceScene(){
  const scene=new T.Scene(), rng=mulberry32(1009);
  const clock={value:0}, glow={value:0}, kart={value:0}, viewer={value:new T.Vector3()};
  const paint=paintMaterial(clock);

  const dome=new T.Mesh(new T.SphereGeometry(2600,48,28),skyMaterial(clock));
  dome.frustumCulled=false; dome.renderOrder=-2;
  scene.add(dome);
  const sea=new T.Mesh(new T.PlaneGeometry(4600,4600,170,170).rotateX(-Math.PI/2),seaMaterial(clock));
  sea.position.set(370,-4,140);
  sea.frustumCulled=false;
  scene.add(sea);

  const road=roadMaterial({clock,glow,kart,pads:course.pads,gap:course.marks.gap});
  const W=HALF_WIDTH;
  ribbon(scene,road,[[-W,0,0],[W,0,0]]);
  ribbon(scene,road,[[-W,0,1],[-W-.42,.95,1],[-W-.7,.95,2],[-W-.95,-.9,3],[0,-1.7,3],[W+.95,-.9,3],[W+.7,.95,2],[W+.42,.95,1],[W,0,1]]);

  // One tunnel of vermilion gates, close enough to blur into a red corridor.
  const [t0,t1]=course.marks.torii, tunnel=[];
  for(let s=t0;s<=t1;s+=6) tunnel.push(onTrack(s).clone());
  instances(toriiGeometry(paint),paint,tunnel,scene);
  const split=toriiGeometry(paint,{half:11.5,height:14.5,lanterns:true});
  instances(split,paint,[...course.gates.slice(0,4).map(s=>onTrack(s).clone()),onTrack(0,0,0,1.18).clone()],scene);

  const board=new T.Mesh(new T.PlaneGeometry(15,3),new T.MeshBasicMaterial({map:signTexture("Thousand Gates",{w:1280,h:256,vertical:false,ground:"#2a0c1c"}),toneMapped:false}));
  board.applyMatrix4(onTrack(0,0,9.6));
  board.position.addScaledVector(f.tangent,-1.1);
  scene.add(board);
  const face=board.clone();
  face.rotateY(Math.PI);face.translateZ(.1);
  scene.add(face);

  // Light rings down the dive.
  const [r0,r1]=course.marks.rings, rings=[], phase=[];
  for(let s=r0;s<=r1;s+=13){ rings.push(onTrack(s,0,4.6).clone()); phase.push(phase.length); }
  const ringShape=new T.TorusGeometry(13.4,.26,6,56);
  ringShape.setAttribute("phase",new T.InstancedBufferAttribute(new Float32Array(phase),1));
  instances(ringShape,ringMaterial(clock,phase.length),rings,scene);

  // The moon hangs in the middle of the loop.
  const moon=new T.Mesh(new T.IcosahedronGeometry(16.5,3),new T.ShaderMaterial({
    vertexShader:`varying vec3 n,p;void main(){n=normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n,p;
      void main(){
        float sea=sin(p.x*.31+1.7*sin(p.y*.23))*sin(p.y*.27+sin(p.z*.3));
        float rib=.94+.06*smoothstep(.1,.24,abs(fract(p.y*.34)-.5));
        gl_FragColor=vec4(mix(vec3(1.02,.8,.5),vec3(.8,.53,.31),smoothstep(.1,.55,sea))*rib,1.);
        #include <colorspace_fragment>
      }`
  }));
  moon.position.copy(MOON);
  scene.add(moon);
  halo(scene,MOON.x,MOON.y,MOON.z,120,"#ffb76b",.36);

  // Two koi circle through the missing piece of road.
  const koiMat=koiMaterial(clock), koiShape=koiGeometry();
  const mid=(course.marks.gap[0]+course.marks.gap[1])/2;
  const pool=makeFrame(); frame(mid,pool);
  const koi=[0,1].map(i=>{
    const mesh=new T.Mesh(koiShape,koiMat);
    mesh.scale.setScalar(i?.82:1);
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  });

  // City around the start and the final sweepers.
  const clear=(x,z,r)=>course.pos.every(p=>(p[0]-x)**2+(p[2]-z)**2>r*r);
  const blocks=[];
  for(let k=0;k<2600 && blocks.length<190;k++){
    const s=course.marks.city[0]-90+rng()*(course.length+430-course.marks.city[0]);
    frame(s,f);
    const x=f.pos.x+f.right.x*(rng()-.5)*330, z=f.pos.z+f.right.z*(rng()-.5)*330;
    const w=13+rng()*15, d=13+rng()*15;
    if(!clear(x,z,18+Math.hypot(w,d)/2) || blocks.some(b=>Math.abs(b.x-x)<(b.w+w)/2+3 && Math.abs(b.z-z)<(b.d+d)/2+3)) continue;
    const top=f.pos.y-8+rng()*rng()*105;
    blocks.push({x,z,w,d,top});
  }
  const tower=assembly(paint);
  tower.box(0,.5,0,1,1,1,"#181f4b",WINDOWS);
  const towerShape=tower.finish(new T.Group(),"tower").geometry;
  instances(towerShape,paint,blocks.map(b=>new T.Matrix4().makeScale(b.w,b.top+40,b.d).setPosition(b.x,-40,b.z)),scene);
  const trim=assembly(paint);
  for(const b of blocks){
    trim.box(b.x,b.top+.35,b.z,b.w+.7,.7,b.d+.7,"#0d1233",FLAT);
    if(rng()<.42) trim.box(b.x,b.top+.3,b.z,b.w+1,.22,b.d+1,rng()<.5?RED:"#58c8ff",LIGHT);
    if(rng()<.3) trim.box(b.x,b.top+5,b.z,.35,9,.35,"#0d1233",FLAT);
  }
  trim.finish(scene,"Rooftops");

  // The signs advertise the projects waiting in the temple.
  const signs=["光の道","FLO","千本","TAXI","月","POKÉMON","アーケード","PJM","STOCKS","SAM","門"];
  const maps=signs.map((t,i)=>new T.MeshBasicMaterial({toneMapped:false,color:new T.Color().setScalar(1.12),
    map:signTexture(t,{ground:["#360d22","#0f1d4d","#30102f"][i%3],edge:[RED,"#58c8ff",GOLD][i%3],ink:[PAPER,"#d5f3ff","#ffe3a6"][i%3]})}));
  let hung=0;
  for(let s=course.marks.city[0];s<course.length+320 && hung<26;s+=31){
    const side=hung%2?1:-1;
    frame(s,f);
    const x=f.pos.x+f.right.x*side*17.5,z=f.pos.z+f.right.z*side*17.5;
    if(!clear(x,z,13)) continue;
    const sign=new T.Mesh(new T.BoxGeometry(5,15,.7),maps[hung%maps.length]);
    sign.applyMatrix4(onTrack(s,side*17.5,9));
    sign.rotateY(-side*.42);
    scene.add(sign);
    hung++;
  }

  // Mountains around the horizon. The tallest sits straight ahead of the grid.
  const peak=new T.ConeGeometry(1,1,11,5).toNonIndexed();
  {
    const p=peak.attributes.position, seed=new Map(), noise=mulberry32(5);
    for(let i=0;i<p.count;i++){
      const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join();
      if(!seed.has(key)) seed.set(key,[noise()-.5,noise()-.5,noise()-.5]);
      const [a,b,c]=seed.get(key), y=p.getY(i)+.5, r=Math.pow(1-y,.35);
      const amount=y>.98?0:.16;
      p.setXYZ(i,p.getX(i)*(.72+.28*r)+a*amount,y+b*amount*.5,p.getZ(i)*(.72+.28*r)+c*amount);
    }
    peak.computeVertexNormals();
    peak.deleteAttribute("uv");
    const tint=new Float32Array(p.count*4), snow=new T.Color("#ffe6dd"), rock=new T.Color("#2b2759");
    for(let i=0;i<p.count;i+=3){
      const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3;
      for(let j=0;j<3;j++) (y>.66?snow:rock).toArray(tint,(i+j)*4);
    }
    peak.setAttribute("pigment",new T.BufferAttribute(tint,4));
  }
  const range=[new T.Matrix4().makeScale(640,640,640).setPosition(40,-60,-1560)];
  for(let i=0;i<22;i++){
    const a=i/22*Math.PI*2+rng()*.2, d=1350+rng()*480, h=170+rng()*250;
    const x=370+Math.sin(a)*d, z=140-Math.cos(a)*d;
    if(Math.abs(x-40)<620 && z<-700) continue;
    range.push(new T.Matrix4().makeRotationY(rng()*6).scale(new T.Vector3(h*1.5,h,h*1.5)).setPosition(x,-50,z));
  }
  instances(peak,paint,range,scene);

  // Paper lanterns drifting up beside the road.
  const drift=[];
  for(let i=0;i<420;i++){
    frame(rng()*course.length,f);
    const side=rng()<.5?-1:1, away=15+rng()*rng()*95;
    drift.push(new T.Matrix4().makeRotationY(rng()*3).scale(new T.Vector3().setScalar(.55+rng()*.8))
      .setPosition(f.pos.x+f.right.x*side*away,f.pos.y-16+rng()*44,f.pos.z+f.right.z*side*away));
  }
  const lantern=new T.CylinderGeometry(.62,.46,1.5,6);
  lantern.setAttribute("seed",new T.InstancedBufferAttribute(Float32Array.from(drift,()=>rng()),1));
  instances(lantern,lanternMaterial(clock),drift,scene);

  const ahead=new T.Vector3();
  return {
    scene,clock,glow,kart,
    update(t,camera){
      clock.value=t;
      dome.position.copy(camera.position);
      moon.rotation.y=t*.05;
      koi.forEach((mesh,i)=>{
        // Vertical circles across the gap, one on each side of the jump arc.
        const a=t*.62+i*Math.PI, r=24+i*3, shift=i?12:30;
        const spot=k=>ahead.copy(pool.pos).addScaledVector(pool.right,Math.cos(k)*r)
          .addScaledVector(pool.up,Math.sin(k)*r-3).addScaledVector(pool.tangent,shift);
        mesh.position.copy(spot(a));
        mesh.up.copy(mesh.position).sub(pool.pos).negate();
        mesh.lookAt(spot(a+.12));
      });
    }
  };
}
