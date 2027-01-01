import * as T from "three";
import { lit, shine, texture, GLOW } from "./air.js";
import { TRIPLANAR } from "./land.js";
import { makeFrame, frame, onRoad } from "./road.js";

// A builder's yard. Parts are stacked up in four materials and leave as four
// meshes per place, so a whole temple costs a handful of draw calls.
const shared=new Map();
const once=(k,f)=>shared.get(k)??(shared.set(k,f()),shared.get(k));
export const materials=()=>once("all",()=>({
  stone:lit({vertexColors:true,rim:.3,uniforms:{stone:{value:texture("stone.jpg")},grass:{value:texture("grass.jpg")}},pars:`uniform sampler2D stone,grass;${TRIPLANAR}`,surface:`
    vec3 n=normalize(vN);vec3 x=tri(stone,vW,n,.115);float big=noise2(vW.xz*.09+vW.y*.05);
    x*=mix(vec3(.80,.76,.84),vec3(1.16,1.05,.94),big);
    float moss=smoothstep(.55,.9,n.y)*smoothstep(.35,.62,noise2(vW.xz*.4)+.15);
    x=mix(x,texture2D(grass,vW.xz*.13).rgb*.9,moss*.8);
    diffuseColor.rgb*=x*1.12;normal=toView(emboss(stone,vW,n,.115,.13));`}),
  hull:lit({vertexColors:true,rim:.55,uniforms:{panel:{value:texture("panel.jpg")}},pars:`uniform sampler2D panel;${TRIPLANAR}`,surface:`
    vec3 x=tri(panel,vW,normalize(vN),.075);float lamp=smoothstep(.16,.36,x.b-x.r)*smoothstep(.34,.6,x.b);
    float seam=smoothstep(.30,.62,x.r);x=mix(x,mix(vec3(.50,.54,.66),vec3(.90,.90,.93),seam),.84+.12*smoothstep(20.,120.,length(vW-cameraPosition)));
    diffuseColor.rgb*=x*1.05;glow+=vec3(.15,1.1,1.5)*lamp*(1.1+.5*uStorm);`}),
  plain:lit({vertexColors:true,rim:.5}),
  glow:shine({vertexColors:true,add:false,haze:.5,surface:`c=vTint*(.93+.07*sin(uT*3.+vW.x*.3+vW.y*.7))*mix(1.,1.35,uStorm);`})
}));

export class Kit{
  constructor(scene){this.scene=scene;this.sets={};this.m=new T.Matrix4();this.stack=[];this.f=makeFrame();}
  push(){this.stack.push(this.m.clone());return this;} pop(){this.m=this.stack.pop();return this;}
  at(x,y,z,yaw=0){this.m.makeRotationY(yaw).setPosition(x,y,z);return this;}
  // Stand upright beside the road, facing the drivers who arrive.
  beside(road,s,x,h=0,{tilt=false}={}){
    frame(road,s,this.f);const p=onRoad(this.f,x,h,new T.Vector3());
    if(tilt) this.m.makeBasis(this.f.r,this.f.u,this.f.t.clone().negate()).setPosition(p);
    else this.m.makeRotationY(Math.atan2(-this.f.t.x,-this.f.t.z)).setPosition(p);
    return this;
  }
  move(x,y,z,ry=0,rx=0,rz=0){this.m.multiply(new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,"YXZ")),new T.Vector3(1,1,1)));return this;}
  add(mat,geometry,color,x=0,y=0,z=0,ry=0,rx=0,rz=0,sx=1,sy=sx,sz=sx){
    const set=this.sets[mat]??={p:[],n:[],c:[],i:[]}, g=geometry, local=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,"YXZ")),new T.Vector3(sx,sy,sz)).premultiply(this.m);
    const nm=new T.Matrix3().getNormalMatrix(local),v=new T.Vector3(),c=color instanceof T.Color?color:new T.Color(color??"#fff"),base=set.p.length/3,P=g.attributes.position,N=g.attributes.normal,C=g.attributes.color;
    for(let k=0;k<P.count;k++){v.fromBufferAttribute(P,k).applyMatrix4(local);set.p.push(v.x,v.y,v.z);v.fromBufferAttribute(N,k).applyMatrix3(nm).normalize();set.n.push(v.x,v.y,v.z);const s=C?C.getX(k):1;set.c.push(c.r*s,c.g*s,c.b*s);}
    if(g.index) for(const k of g.index.array) set.i.push(base+k); else for(let k=0;k<P.count;k++) set.i.push(base+k);
    return this;
  }
  box(mat,w,h,d,color,x,y,z,ry,rx,rz){return this.add(mat,once(`b${w},${h},${d}`,()=>new T.BoxGeometry(w,h,d)),color,x,y,z,ry,rx,rz);}
  tube(mat,r0,r1,h,color,x,y,z,sides=10,ry=0,rx=0,rz=0){return this.add(mat,once(`c${r0},${r1},${h},${sides}`,()=>new T.CylinderGeometry(r0,r1,h,sides,1)),color,x,y,z,ry,rx,rz);}
  ring(mat,r,w,color,x,y,z,{arc=Math.PI*2,sides=6,seg=36,ry=0,rx=0,rz=0}={}){return this.add(mat,once(`t${r},${w},${arc},${sides},${seg}`,()=>new T.TorusGeometry(r,w,sides,seg,arc)),color,x,y,z,ry,rx,rz);}
  // A bar between two points.
  beam(mat,a,b,w,h,color){
    const A=new T.Vector3(...a),d=new T.Vector3(...b).sub(A),L=d.length();const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),d.normalize());
    const keep=this.m;this.m=keep.clone().multiply(new T.Matrix4().compose(A.addScaledVector(d,L/2),q,new T.Vector3(w,h,L)));this.add(mat,once("unit",()=>new T.BoxGeometry(1,1,1)),color);this.m=keep;return this;
  }
  // A stone column with foot and head. `broken` snaps it short.
  column(r,h,color,x,y,z,broken=0){
    const top=broken?h*broken:h;
    this.box("stone",r*3,r*.7,r*3,color,x,y+r*.35,z);this.tube("stone",r*1.15,r*1.35,r*.6,color,x,y+r*.95,z,12);
    this.tube("stone",r*.86,r,top,color,x,y+top/2+r,z,12,0,0,broken?.03:0);
    if(!broken){this.tube("stone",r*1.4,r*.95,r*.9,color,x,y+top+r*1.4,z,12);this.box("stone",r*3,r*.7,r*3,color,x,y+top+r*2.1,z);}
    else this.tube("stone",r*.3,r*.86,r*1.1,color,x+r*.1,y+top+r*1.4,z,7,1,.2,.2);
    return this;
  }
  // A round arch of cut blocks, open side down.
  arch(r,depth,thick,color,x,y,z,{n=13,ry=0,skip=[]}={}){
    this.push().move(x,y,z,ry);
    for(let i=0;i<n;i++){if(skip.includes(i)) continue;const a=(i+.5)/n*Math.PI,w=Math.PI*(r+thick/2)/n*1.05,k=i===(n>>1)?1.28:1;this.box("stone",w,thick*k,depth*(k>1?1.15:1),color,Math.cos(a)*(r+thick/2),Math.sin(a)*(r+thick/2),0,0,0,a-Math.PI/2);}
    return this.pop();
  }
  finish(name,{cast=true}={}){
    const all=materials(),out=[];
    for(const [k,s] of Object.entries(this.sets)){
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(s.p,3));g.setAttribute("normal",new T.Float32BufferAttribute(s.n,3));g.setAttribute("color",new T.Float32BufferAttribute(s.c,3));
      if(k==="glow") g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(s.p.length/3*2),2));
      g.setIndex(s.i);g.computeBoundingSphere();
      const mesh=new T.Mesh(g,all[k]);mesh.name=name+" "+k;mesh.castShadow=cast&&k!=="glow";mesh.receiveShadow=k!=="glow";this.scene.add(mesh);out.push(mesh);
    }
    this.sets={};return out;
  }
}
export const hot=(color,k)=>new T.Color(color).multiplyScalar(k);

// ---- Falling water ---------------------------------------------------------
export function createWater(scene){
  const p=[],uv=[],way=[],ix=[],mist=[];
  const m=shine({add:false,haze:.6,uniforms:{water:{value:texture("water.jpg")}},vertexPars:"attribute vec4 way;varying vec4 vWay;",pars:"uniform sampler2D water;varying vec4 vWay;",
    vertexMain:"vWay=way;float sway=sin(way.y*.05-uT*2.4+way.z*9.);world.x+=sway*.012*way.y*(1.+2.*uStorm);world.z+=cos(way.y*.043-uT*2.+way.z*5.)*.012*way.y;",
    surface:`float x=vWay.x,d=vWay.y,seed=vWay.z,across=vUv.x*2.-1.;
      float speed=uT*(.55+seed*.1);
      vec3 a1=texture2D(water,vec2(x*.045+seed,d*.013*mix(1.,.55,smoothstep(0.,90.,d))-speed)).rgb,a2=texture2D(water,vec2(x*.09+seed*3.,d*.024-speed*1.55)).rgb;
      float w=dot(a1,vec3(.2,.4,.4))*.6+dot(a2,vec3(.2,.4,.4))*.55;
      float veil=1.-smoothstep(.62,1.,abs(across)+(.5-w)*.7);
      float tail=1.-smoothstep(.72,1.,vUv.y);
      a=veil*tail*(.62+.5*w);if(a<.02)discard;
      vec3 v=normalize(vW-cameraPosition);float back=pow(max(dot(v,uSun),0.),3.)*(1.-.85*uStorm);
      vec3 sky_=skyColor(vec3(-uSun.x*.3,.35,uSun.z));
      vec3 deep=mix(vec3(.10,.34,.42),vec3(.05,.11,.22),uStorm),foam=mix(vec3(1.25,1.12,1.10),vec3(.44,.50,.74),uStorm);
      c=mix(deep+sky_*.30,foam*(.72+.28*w),smoothstep(.36,.95,w+.30*exp(-d*.10)))+vec3(1.4,.8,.4)*back*w*.9+uFlash*vec3(.7,.7,1.2)*w;`});
  m.transparent=true;m.depthWrite=false;
  return {
    // `path(u)` gives the lip from one side to the other; the sheet leaps out along `out`.
    sheet(lip,out,drop,{leap=7,seg=22,wide=10,seed=Math.random()}={}){
      const base=p.length/3,N=lip.length;let run=0;
      for(let i=0;i<N;i++){
        if(i) run+=Math.hypot(lip[i][0]-lip[i-1][0],lip[i][2]-lip[i-1][2]);
        for(let j=0;j<=seg;j++){const t=j/seg,d=t<.06?0:(t-.06)/.94,o=out[i],fall=drop*d**1.25,reach=(t<.06?(t/.06-1)*3:0)+leap*Math.sqrt(d)*(1+.12*Math.sin(i*1.7));
          p.push(lip[i][0]+o[0]*reach,lip[i][1]-fall,lip[i][2]+o[1]*reach);uv.push(N>1?i/(N-1):.5,d);way.push(run,fall,seed,0);}
      }
      for(let i=0;i<N-1;i++) for(let j=0;j<seg;j++){const a=base+i*(seg+1)+j,b=a+seg+1;ix.push(a,b,a+1,b,b+1,a+1);}
      const mid=lip[N>>1],o=out[N>>1];mist.push([mid[0]+o[0]*leap,mid[1]-drop*.93,mid[2]+o[1]*leap,Math.max(run,12)*2.2]);
      return this;
    },
    // Straight off the edge of an island, `a` degrees round from east.
    off(land,a,width,drop,opts={}){
      const n=Math.max(4,Math.round(width/3)),R=land.edge(land.cx+Math.cos(a),land.cz+Math.sin(a)),lip=[],out=[];
      for(let i=0;i<=n;i++){const b=a+(i/n-.5)*width/R,r=land.edge(land.cx+Math.cos(b),land.cz+Math.sin(b))+.4,x=land.cx+Math.cos(b)*r,z=land.cz+Math.sin(b)*r;lip.push([x,land.height(x,z)+.9,z]);out.push([Math.cos(b),Math.sin(b)]);}
      const y=lip.reduce((s,q)=>s+q[1],0)/lip.length;for(const q of lip) q[1]=y*.6+q[1]*.4;
      return this.sheet(lip,out,drop,{seed:a,...opts});
    },
    finish(){
      const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(p.length),3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("way",new T.Float32BufferAttribute(way,4));g.setIndex(ix);
      const mesh=new T.Mesh(g,m);mesh.renderOrder=5;mesh.frustumCulled=false;scene.add(mesh);
      // Spray where the water breaks up.
      const q=new T.PlaneGeometry(1,1),list=mist.flatMap(([x,y,z,s],i)=>[0,1,2].map(k=>[x+Math.sin(i*7+k*2.1)*s*.25,y+k*s*.16,z+Math.cos(i*5+k*2.1)*s*.25,s*(1.1-k*.2)]));
      q.setAttribute("spot",new T.InstancedBufferAttribute(new Float32Array(list.flat()),4));
      const fog=new T.InstancedMesh(q,Object.assign(shine({add:false,haze:.8,uniforms:{map:{value:texture("cloud.jpg",{srgb:false,repeat:false})}},pars:"uniform sampler2D map;",vertexPars:"attribute vec4 spot;",
        vertexMain:`vec3 look=normalize(cameraPosition-spot.xyz),side_=normalize(cross(vec3(0,1,0),look)),up=cross(look,side_);float k=spot.x*.13+spot.y,grow=1.+.12*sin(uT*.9+k);
          world=vec4(spot.xyz+(side_*position.x+up*position.y*.8)*spot.w*grow,1.);vUv=(uv*.94+.03+vec2(step(.5,fract(k*.37)),step(.5,fract(k*.71))))*.5;`,
        surface:`float l=texture2D(map,vUv).r;a=smoothstep(.05,.8,l)*.5*smoothstep(6.,40.,length(vW-cameraPosition));if(a<.01)discard;c=mix(vec3(1.05,.86,.95),vec3(.22,.21,.42),uStorm)*(.5+.6*l)+uFlash*.5;`}),{transparent:true,depthWrite:false}),list.length);
      const one=new T.Matrix4();for(let i=0;i<list.length;i++) fog.setMatrixAt(i,one);fog.frustumCulled=false;fog.renderOrder=6;scene.add(fog);
      return mesh;
    }
  };
}

// ---- Crystals, arcs and signs ----------------------------------------------
export function createCrystals(scene){
  const list=[],g=new T.CylinderGeometry(.34,.5,2,6,1);g.translate(0,1,0);
  const tip=new T.ConeGeometry(.34,.8,6).translate(0,2.4,0),merged=new T.BufferGeometry(),A=g.toNonIndexed(),B=tip.toNonIndexed();
  for(const k of ["position","normal","uv"]) merged.setAttribute(k,new T.Float32BufferAttribute([...A.attributes[k].array,...B.attributes[k].array],k==="uv"?2:3));
  const m=shine({add:false,haze:.4,surface:`vec3 n=normalize(cross(dFdx(vW),dFdy(vW))+1e-12),e=normalize(cameraPosition-vW);float f=pow(clamp(1.-abs(dot(n,e)),0.,1.),1.6),k=.5+.5*sin(uT*1.6+vW.x*.2+vW.z*.17);
    float inner=noise2(vW.xy*1.3+vW.z)*.5+.35;c=vTint*(inner*(.65+.35*k)+f*1.6)*mix(1.,1.5,uStorm)+vec3(.9)*pow(f,4.);`});
  return {
    cluster(x,y,z,size,color,n=6,r=Math.random){
      for(let i=0;i<n;i++){const a=r()*6.283,k=size*(i?.35+.45*r():1),t=i?.25+.45*r():.08;
        const q=new T.Quaternion().setFromEuler(new T.Euler(Math.cos(a)*t,r()*6,Math.sin(a)*t));
        list.push([new T.Matrix4().compose(new T.Vector3(x+Math.sin(a)*size*.45*(i?1:0),y-.3*k,z-Math.cos(a)*size*.45*(i?1:0)),q,new T.Vector3(k*.8,k*1.25,k*.8)),color]);}
      return this;
    },
    finish(){const mesh=new T.InstancedMesh(merged,m,list.length),c=new T.Color();list.forEach(([q,color],i)=>{mesh.setMatrixAt(i,q);mesh.setColorAt(i,c.set(color));});mesh.frustumCulled=false;scene.add(mesh);return mesh;}
  };
}
export function createArcs(scene){
  const list=[];
  return {
    // Live current jumping between two points. `calm` is how busy it is before the storm.
    link(a,b,width=6,calm=.35){list.push([a,b,width,calm]);return this;},
    finish(){
      const g=new T.PlaneGeometry(1,1),A=[],B=[];
      for(const [a,b,w,k] of list){A.push(...a,w);B.push(...b,k);}
      g.setAttribute("from",new T.InstancedBufferAttribute(new Float32Array(A),4));g.setAttribute("to",new T.InstancedBufferAttribute(new Float32Array(B),4));
      const mesh=new T.InstancedMesh(g,shine({haze:.4,uniforms:{map:{value:texture("bolts.jpg",{repeat:false})}},pars:"uniform sampler2D map;varying float live;",vertexPars:"attribute vec4 from,to;varying float live;",
        vertexMain:`vec3 mid=mix(from.xyz,to.xyz,uv.y),along=normalize(to.xyz-from.xyz),look=normalize(cameraPosition-mid),side_=normalize(cross(along,look));
          float beat=floor(uT*11.+from.x*.7+from.z*.3),dice_=fract(sin(beat*12.9898+from.x)*43758.5);
          live=step(1.-mix(to.w,min(1.,to.w+.45),uStorm),dice_);
          world=vec4(mid+side_*position.x*from.w,1.);vUv=vec2((uv.x+floor(fract(dice_*7.)*4.))*.25,uv.y);`,
        surface:`if(live<.5)discard;vec3 x=texture2D(map,vUv).rgb;c=x*x*vec3(3.4,3.8,5.);`}),list.length);
      const one=new T.Matrix4();list.forEach((_,i)=>mesh.setMatrixAt(i,one));mesh.frustumCulled=false;mesh.renderOrder=7;scene.add(mesh);return mesh;
    }
  };
}
const WORDS=["SKYPORT STATION","CLOUDBREAKER CLIFFS","FORGOTTEN TEMPLE","LIGHTNING BRIDGE","GRAVITY FALLS","THUNDER TUNNEL","CLOUD LEAP","TEMPLE PASSAGE","CASCADE LINE","STORM RIDER"];
export function createSigns(scene){
  const c=document.createElement("canvas");c.width=1024;c.height=1024;const g=c.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,1024,1024);
  g.textAlign="center";g.textBaseline="middle";
  const write=()=>{g.fillStyle="#000";g.fillRect(0,0,1024,1024);WORDS.forEach((w,i)=>{g.font="italic 800 78px Kanit,'Arial Narrow',sans-serif";g.fillStyle="#fff";g.fillText(w,512,51+i*102,980);});map.needsUpdate=true;};
  const map=new T.CanvasTexture(c);map.anisotropy=8;write();
  const list=[];
  return {
    rewrite:write,
    add(word,matrix,w,h,color){list.push([word,matrix.clone().multiply(new T.Matrix4().makeScale(w,h,1)),color]);return this;},
    finish(){
      const q=new T.PlaneGeometry(1,1);q.setAttribute("word",new T.InstancedBufferAttribute(new Float32Array(list.map(l=>l[0])),1));
      const mesh=new T.InstancedMesh(q,shine({add:false,haze:.45,uniforms:{map:{value:map}},pars:"uniform sampler2D map;varying float w;",vertexPars:"attribute float word;varying float w;",vertexMain:"w=word;",
        surface:`float t=texture2D(map,vec2(vUv.x,1.-(w+1.-clamp(vUv.y*1.5-.25,0.,1.))*102./1024.)).r;
          float e=min(min(vUv.x*9.,(1.-vUv.x)*9.),min(vUv.y,1.-vUv.y)),scan=.88+.12*sin(vW.y*30.-uT*9.);
          float sweep_=(1.-smoothstep(.0,.06,abs(vUv.x-fract(uT*.22)*1.4+.2+vUv.y*.08)));
          c=(vTint*((1.-smoothstep(.045,.075,e))*2.+.10+sweep_*.35)+mix(vTint,vec3(1.),.72)*t*2.3)*scan;a=.93;`}),list.length);
      mesh.material.transparent=true;const col=new T.Color();list.forEach(([,m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,col.set(color));});mesh.frustumCulled=false;mesh.renderOrder=3;scene.add(mesh);return mesh;
    }
  };
}
