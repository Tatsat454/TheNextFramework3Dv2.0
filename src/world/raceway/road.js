import * as T from "three";
import { lit, shine, texture, dice, noise3, air, GLOW } from "./air.js";
import { ROADS, main, branches, LENGTH, SECTIONS, PADS, CRYSTALS, CHASM, FISTS, COLLAPSE, PASSAGE_WALL, LANE, WALL, TUBE, laid } from "./track.js";
import { edge as edgeAt, slabX, fist, COLLAPSE_WARNING, RIDER, WEDGE } from "./sim.js";
import { TRIPLANAR } from "./land.js";

const M=main.marks, clamp=(v,a,b)=>v<a?a:v>b?b:v;

// Position and axes anywhere on the course, blended between metres.
export const makeFrame=()=>({p:new T.Vector3(),t:new T.Vector3(),r:new T.Vector3(),u:new T.Vector3()});
export function frame(road,s,out){
  const n=road.n; let i=Math.floor(s),k=s-i,a,b;
  if(road.closed){a=((i%n)+n)%n;b=(a+1)%n;} else {if(s<=0){a=0;b=1;k=s;}else if(s>=n-1){a=n-2;b=n-1;k=s-(n-2);}else{a=i;b=i+1;}}
  const g=(key)=>road[key][a]+(road[key][b]-road[key][a])*k;
  out.p.set(g("px"),g("py"),g("pz"));out.t.set(g("tx"),g("ty"),g("tz")).normalize();
  out.r.set(g("rx"),g("ry"),g("rz")).normalize();out.u.set(g("ux"),g("uy"),g("uz")).normalize();
  return out;
}
export const onRoad=(f,x,h,out)=>out.copy(f.p).addScaledVector(f.r,x).addScaledVector(f.u,h);

// Which of the six looks the road wears, fading between neighbours.
const LOOK=SECTIONS.map((x,i)=>[x.from,i]);
function look(road,s){
  if(road!==main) return {leap:1,passage:2,inner:4,rider:4}[road.id];
  let i=5;while(i>0&&LOOK[i][0]>s)i--;
  if(s>M.landing-4) return 0;
  const next=i<5?LOOK[i+1][0]:M.landing;
  return next-s<18?i+(1-(next-s)/18):i;
}
const themeIndex=(road,s)=>Math.round(look(road,s)-.001)%6;

const EDGE=["#3fdcff","#ffb45a","#5dffb9","#49c8ff","#56f0e0","#b45cff"].map(c=>new T.Color(c));
const colorArray=(name,list)=>`vec3 ${name}(int i){${list.map((c,i)=>i<list.length-1?`if(i==${i})return vec3(${c.map(v=>v.toFixed(3)).join()});`:`return vec3(${c.map(v=>v.toFixed(3)).join()});`).join("")}}`;
const floatArray=(name,list)=>`float ${name}(int i){${list.map((v,i)=>i<list.length-1?`if(i==${i})return ${v.toFixed(3)};`:`return ${v.toFixed(3)};`).join("")}}`;

export function roadMaterial(uniforms){
  return lit({uniforms:{paved:{value:texture("paved.jpg")},stone:{value:texture("stone.jpg")},panel:{value:texture("panel.jpg")},...uniforms},side:T.DoubleSide,rim:.22,
    vertexPars:"attribute vec4 way;varying vec4 vWay;varying float vPart;attribute float part;",vertexMain:"vWay=way;vPart=part;",
    pars:`uniform sampler2D paved,stone,panel;varying vec4 vWay;varying float vPart;${TRIPLANAR}
      ${colorArray("edgeTint",EDGE.map(c=>[c.r,c.g,c.b]))}
      ${colorArray("roadTint",[[.170,.175,.215],[.235,.215,.215],[.34,.32,.30],[.150,.175,.225],[.195,.220,.230],[.150,.135,.215]])}
      ${floatArray("pavedness",[0,.35,1,0,.55,0])}
      ${floatArray("metal",[.35,0,0,1,0,1])}
      float line(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a,w+a,abs(d));}`,
    surface:`
      float x=vWay.x,s=vWay.y,wide=vWay.z,zone=vWay.w;int z0=int(floor(zone+.001)),z1=z0>4?0:z0+1;float zk=fract(zone+.001)*step(.02,fract(zone+.001));
      vec3 tint=mix(edgeTint(z0),edgeTint(z1),zk),base=mix(roadTint(z0),roadTint(z1),zk);
      float pave=mix(pavedness(z0),pavedness(z1),zk),steel=mix(metal(z0),metal(z1),zk);
      int part=int(vPart+.5);
      float near=1.-smoothstep(60.,240.,length(vW-cameraPosition));
      if(part==0){
        float grain=fbm(vec2(x*.55,s*.12)),fine=noise2(vec2(x,s)*7.)*near+.5*(1.-near);
        vec3 tar=base*(.72+.5*grain+.22*(fine-.5));
        vec3 flag=texture2D(paved,vec2(x,s)*.115).rgb;
        tar=mix(tar,flag*(.75+.5*grain)*mix(vec3(.8),vec3(1.1,1.02,.92),pave),pave*mix(smoothstep(.35,.62,noise2(vec2(x*.2,s*.05)+4.)),1.,smoothstep(.55,1.,pave)));
        // Steel deck: long plates with lit seams.
        vec2 plate=vec2(x/3.4,s/8.);float seam=max(1.-smoothstep(.0,.02,abs(fract(plate.x)-.5)*-1.+.5),1.-smoothstep(0.,.012,.5-abs(fract(plate.y)-.5)));
        tar=mix(tar,base*(.8+.45*hash1(floor(plate))+.2*(fine-.5)),steel);
        tar*=1.-.45*seam*steel;
        // Rubber laid down by a season of racing.
        float lay=((1.-smoothstep(.2,1.5,abs(abs(x+sin(s*.013)*2.6)-1.35))))*smoothstep(.35,.7,noise2(vec2(x*.7,s*.045)));
        tar*=1.-.38*lay*(1.-.5*pave);
        diffuseColor.rgb=tar;{vec3 wn_=inverseTransformDirection(normal,viewMatrix);normal=toView(emboss(stone,vW,wn_,.32,.035*(1.-steel)*(1.-pave)));}
        float in_=wide-abs(x);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.76,.74),line(in_-.55,.11)*.7*near*(1.-steel*.8));
        float run=fract(s/14.-uT*1.6);
        glow+=tint*(line(in_-.28,.10)*1.5+exp(-in_*1.15)*.10)*mix(.65,1.35,uStorm)*(.55+.45*steel+.35*step(pave,.5));
        glow+=tint*steel*(line(in_-1.25,.05)*smoothstep(.55,1.,run)*3.+seam*.05*(1.+2.*uStorm));
        // Rain gathers in the hollows.
        wet=uStorm*uStorm*smoothstep(.42,.68,noise2(vec2(x*.23,s*.07)+20.))*.75+uStorm*.14+steel*.10;
        diffuseColor.rgb*=1.-.35*uStorm*(1.-.5*steel);
      }else if(part==1){
        float band=step(.5,fract(s/5.));
        vec3 kerb=mix(vec3(.80,.77,.74),vec3(.72,.055,.05),band);
        vec3 cool=mix(vec3(.10,.12,.18),tint*.35,band);
        diffuseColor.rgb=mix(kerb,cool,steel)*(.8+.3*noise2(vec2(x,s)*3.));
        glow+=tint*steel*band*.9;wet=uStorm*.12;
      }else if(part==2){
        vec3 q=texture2D(stone,vec2(s,vWay.x)*.09).rgb*vec3(.62,.58,.64);
        vec3 hull=texture2D(panel,vec2(s,vWay.x)*.085).rgb*.42;
        diffuseColor.rgb=mix(q,hull,max(steel,step(zone,.5)*.9));
        glow+=vec3(.2,.8,1.)*smoothstep(.12,.3,hull.b-hull.r)*2.*max(steel,step(zone,.5));
      }else if(part==3){
        vec3 q=texture2D(stone,vec2(s,vWay.x)*.16).rgb*mix(vec3(.92,.86,.84),vec3(.42,.46,.60),steel);
        diffuseColor.rgb=mix(q,vec3(.70,.72,.78),step(zone,.5)*.7);
      }else{
        float dash=smoothstep(.0,.08,fract(s/9.-uT*.7))*(1.-smoothstep(.75,1.,fract(s/9.-uT*.7)));
        diffuseColor.rgb=tint*.2;glow+=tint*(1.5+2.6*dash)*mix(.8,1.6,uStorm);
      }`});
}

// Cross-sections swept along the road. Each piece is [x0,y0,x1,y1,part].
function sweep(road,a,b,step,section,{caps=[false,false],lookup=look}={}){
  const pos=[],nor=[],way=[],part=[],index=[],f=makeFrame(),v=new T.Vector3(),n=new T.Vector3();
  let before=null;
  for(let s=a;;s=Math.min(b,s+step)){
    frame(road,s,f);
    const list=section(s), z=lookup(road,s), first=pos.length/3;
    list.forEach(([x0,y0,x1,y1,id,wide=8])=>{
      const L=Math.hypot(x1-x0,y1-y0), nx=L?-(y1-y0)/L:0, ny=L?(x1-x0)/L:1;
      n.set(0,0,0).addScaledVector(f.r,nx).addScaledVector(f.u,ny);
      for(const [x,y] of [[x0,y0],[x1,y1]]){
        onRoad(f,x,y,v);pos.push(v.x,v.y,v.z);nor.push(n.x,n.y,n.z);
        way.push(id===0||id===1?x:x+y*1.0+(x<0?0:1),s,wide,z);part.push(id);
      }
    });
    if(before!==null) for(let i=0;i<list.length;i++){const p=before+i*2,q=first+i*2;index.push(p,p+1,q,p+1,q+1,q);}
    before=first;
    // Close a broken end, so nobody sees into a hollow road.
    if(caps[0]&&s===a||caps[1]&&s>=b){
      const way_=s>=b?1:-1, face=(...q)=>{const o=pos.length/3;for(const [x,y] of q){onRoad(f,x,y,v);pos.push(v.x,v.y,v.z);nor.push(f.t.x*way_,f.t.y*way_,f.t.z*way_);way.push(x+y,s,8,z);part.push(2);}index.push(o,o+1,o+2,o,o+2,o+3);};
      const under=list.at(-3)[1], left=list.at(-1)[2], right=list.at(-3)[0];
      for(const [x0,y0,x1,y1,id] of list.slice(0,-3)) if(id!==2&&Math.abs(x1-x0)>.001) face([x0,y0],[x1,y1],[x1,under],[x0,under]);
      face([left,under],[right,under],[right*.45,under-1.1],[left*.45,under-1.1]);
    }
    if(s>=b) break;
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("normal",new T.Float32BufferAttribute(nor,3));
  g.setAttribute("way",new T.Float32BufferAttribute(way,4));g.setAttribute("part",new T.Float32BufferAttribute(part,1));
  g.setIndex(index);g.computeBoundingSphere();
  return g;
}
export { sweep };

const calm={lap:1}, free={lap:3};
const isOpen=(road,side,s)=>road.open.some(([a,b,k])=>k===side&&s>a-1&&s<b+1);
const inTube=s=>s>TUBE[0]-2&&s<TUBE[1]+2;
// Side by side, two roads share the main road's wall. The branch grows its own once it has pulled clear.
function shared(road,side,s){
  const start=s<road.n/2, inward=-Math.sign(start?road.out:road.back);
  if(road===main||side!==inward) return false;
  const near=start?road.from+s:road.to-(road.n-1-s), i=clamp(Math.round(s),0,road.n-1), w=(side<0?road.wl:road.wr)[i]*side;
  const x=road.px[i]+road.rx[i]*w, y=road.py[i]+road.ry[i]*w, z=road.pz[i]+road.rz[i]*w;
  let best=1e9,gap=1e9;
  for(let o=-24;o<=24;o++){
    const q=Math.round(near)+o; if(start?q<=road.from:q>=road.to) continue; // there the main road is still wide
    const dx=x-main.px[q],dy=y-main.py[q],dz=z-main.pz[q],along=Math.abs(dx*main.tx[q]+dy*main.ty[q]+dz*main.tz[q]);
    if(along<best){best=along;const across=dx*main.rx[q]+dy*main.ry[q]+dz*main.rz[q],lift=Math.abs(dx*main.ux[q]+dy*main.uy[q]+dz*main.uz[q]);gap=lift>4?1e9:Math.abs(across)-(across<0?main.wl:main.wr)[q];}
  }
  return best<3&&gap<WALL*2+.3;
}

// The full profile at one point: surface, kerbs, a low wall or lit rail, skirts and belly.
function profile(road,s,{l,r,wallL=true,wallR=true,bare=0,deep=1.5}={}){
  const z=themeIndex(road,s), rail=z===3||z===5||z===0, wide=Math.max(-l,r), out=[];
  const kerb=.95, lip=.16;
  // left side, from the outside in, so every face looks outward
  const side=(k,x,wall)=>{
    // Beside a lane that will fall away the road simply carries on: no kerb down the middle to give it away.
    if(k===bare) return [1,1,3,3,3].map(id=>[x,0,x,0,id]).concat([[x,0,x,-deep,2]]);
    const e=x+k*kerb, w=[];
    // Always six pieces, whatever stands here, so each one joins on to itself a step further along.
    w.push([x,0,x+k*.42,lip,1]);w.push([x+k*.42,lip,e,lip,1]);
    if(!wall){
      for(let i=0;i<3;i++) w.push([e,lip,e,lip,3]);w.push([e,lip,e+k*.1,-deep,2]);
    }else if(rail){ // a slim lit rail
      w.push([e,lip,e+k*.02,.82,3]);w.push([e+k*.02,.82,e+k*.03,1.02,4]);w.push([e+k*.03,1.02,e+k*.4,1.02,3]);w.push([e+k*.4,1.02,e+k*.5,-deep,2]);
    }else{ // a stone parapet, broken here and there by time
      const gap=noise3(s*.055,k*7.3,road.n*.1), high=Math.max(.62,.95+.22*noise3(s*.33,k*3,1)-(gap>.38?Math.min(.4,(gap-.38)*9):0));
      w.push([e,lip,e+k*.04,high,3]);w.push([e+k*.04,high,e+k*.33,high,3]);w.push([e+k*.33,high,e+k*.62,high,3]);w.push([e+k*.62,high,e+k*.72,-deep,2]);
    }
    return w;
  };
  const L=side(-1,l,wallL).map(([a,b,c,d,p])=>[c,d,a,b,p]).reverse(), R=side(1,r,wallR);
  const xl=L[0][0], xr=R.at(-1)[2];
  out.push(...L);
  const cuts=4;for(let i=0;i<cuts;i++) out.push([l+(r-l)*i/cuts,0,l+(r-l)*(i+1)/cuts,0,0]);
  out.push(...R);
  out.push([xr,-deep,xr*.45,-deep-1.1,2]);out.push([xr*.45,-deep-1.1,xl*.45,-deep-1.1,2]);out.push([xl*.45,-deep-1.1,xl,-deep,2]);
  return out.map(p=>[...p,wide]);
}

export function createRoads(scene){
  const group=new T.Group();scene.add(group);
  const material=roadMaterial({});
  const add=(g,name)=>{const m=new T.Mesh(g,material);m.castShadow=m.receiveShadow=true;m.name=name;group.add(m);return m;};
  const cut=(road,a,b,make)=>{ // short chunks so distant road can be skipped
    const n=Math.max(1,Math.round((b-a)/190));for(let i=0;i<n;i++) add(sweep(road,a+(b-a)*i/n,a+(b-a)*(i+1)/n,2,make,{caps:[!i,i===n-1]}),road.id);
  };
  ROADS.forEach((road,k)=>{
    // Solid runs between the jumps. Where a lane will fall away, only its safe side is part of the road.
    for(const [a,b,keep] of laid(k)){
      const lo=!k&&branches.some(o=>o.from===a)?a+1:a, hi=!k&&branches.some(o=>o.to===b)?b-1:b;
      cut(road,a,b,s=>{
        const at=clamp(s,Math.max(0,lo),Math.min(road.n-1,hi)), l=keep?.l??-edgeAt(free,road,-1,at), r=keep?.r??edgeAt(free,road,1,at), mouth=side=>shared(road,side,s);
        return profile(road,s,{l,r,wallL:!(keep?.l!==undefined)&&!isOpen(road,-1,s)&&!mouth(-1)&&!inTube(k?-99:s),wallR:!(keep?.r!==undefined)&&!isOpen(road,1,s)&&!mouth(1)&&!inTube(k?-99:s),bare:keep?.bare,deep:k?1.2:1.5});
      });
    }
  });

  // A lit wedge parts the traffic wherever the road splits. It stands exactly where the driving says it does.
  for(const o of branches){
    const w=(o.side<0?main.wl:main.wr)[o.from+2], far=Math.abs(o.out)-LANE, c=(w+far)/2*o.side, half=(far-w)/2, tall=t=>.12+.95*Math.sqrt(t);
    add(sweep(main,o.from-WEDGE,o.from+1.5,1,s=>{const t=clamp((s-o.from+WEDGE)/WEDGE,.001,1),e=half*t,h=tall(t);return [[c-e,h,c-e,0,3],[c+e,h,c-e,h,4],[c+e,0,c+e,h,3]].map(q=>[...q,w]);}),"nose");
  }
  // On the first lap the way to Storm Rider is shut: a curtain of light stands where you cannot pass.
  const storm=branches[RIDER-1], shut=new T.Mesh(sweep(main,storm.from-60,storm.from+1,2,s=>{const x=edgeAt(calm,main,storm.side,s)*storm.side+storm.side*.1;return [[x,0,x,2.5,0]];}),shine({haze:.35,side:T.DoubleSide,vertexPars:"attribute vec4 way;varying vec2 q;",vertexMain:"q=vec2(way.y,step(.5,float(gl_VertexID%2)));",pars:"varying vec2 q;",
    surface:"float bar=smoothstep(.42,.5,abs(fract((q.x+q.y*2.2)/3.2-uT*.35)-.5)),edge_=smoothstep(.93,1.,q.y)+(1.-smoothstep(0.,.06,q.y));c=vec3(2.2,.55,.25)*(bar*.55*(1.-q.y*.6)+edge_*1.5+.10);"}));
  shut.renderOrder=4;group.add(shut);

  const f=makeFrame(), v=new T.Vector3(), mat=new T.Matrix4();
  // ---- Boost pads and arrows, painted in light ------------------------------
  const decal=(road,s,x,w,l,lift=.06)=>{
    const seg=6,p=[],uv=[],ix=[];
    for(let i=0;i<=seg;i++){frame(road,s-l/2+l*i/seg,f);for(const k of [-1,1]){onRoad(f,x+k*w/2,lift,v);p.push(v.x,v.y,v.z);uv.push(k*.5+.5,i/seg);}}
    for(let i=0;i<seg;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}
    return {p,uv,ix};
  };
  const merge=list=>{const g=new T.BufferGeometry(),p=[],uv=[],c=[],ix=[];for(const [d,color] of list){const b=p.length/3;p.push(...d.p);uv.push(...d.uv);for(let i=0;i<d.p.length/3;i++)c.push(color.r,color.g,color.b);ix.push(...d.ix.map(i=>i+b));}
    g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("color",new T.Float32BufferAttribute(c,3));g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(p.length),3));g.setIndex(ix);return g;};
  const cyan=new T.Color(GLOW.cyan);
  const pads=new T.Mesh(merge(PADS.map(p=>[decal(ROADS[p.road],p.s+.5,p.x,5.2,7.6),cyan])),shine({vertexColors:true,haze:.5,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,surface:`
    vec2 q=vUv;float e=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
    float arrow=fract(q.y*2.6+abs(q.x-.5)*1.9-uT*2.4),lit=smoothstep(.36,.46,arrow)*(1.-smoothstep(.93,1.,arrow));
    float frame_=(1.-smoothstep(.025,.05,e)),shape=smoothstep(0.,.03,e);
    c=c*(lit*2.7+frame_*2.2+.32)*shape+vec3(.9)*lit*shape*.8;`}));
  pads.renderOrder=2;group.add(pads);
  // Before the chasm, arrows of light lead across to the ledge that always holds, and a striped band marks the brink.
  const mint=new T.Color(GLOW.mint), amber=new T.Color("#ffb52e"), lead=[], brink=CHASM.from-2.2, left=-8.1;
  for(let i=0;i<7;i++) lead.push([decal(main,CHASM.from-66+i*9.5,-1+(left+1)*Math.min(1,i/5),3.6,6),mint]);
  for(let i=0;i<5;i++) lead.push([decal(main,CHASM.from+4+i*10.5,left,2.8,5),mint]);
  const guide=new T.Mesh(merge(lead),shine({vertexColors:true,haze:.4,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,surface:`
    float v=vUv.y+abs(vUv.x-.5)*.9,run=.55+.45*sin(uT*6.-vUv.y*3.),lit=smoothstep(.42,.48,v)*(1.-smoothstep(.66,.72,v))+smoothstep(.74,.80,v)*(1.-smoothstep(.95,1.,v));
    c=c*lit*(1.1+1.5*run);`}));
  const reach=main.wr[Math.round(brink)]-CHASM.ledge, band=new T.Mesh(merge([[decal(main,brink,CHASM.ledge+reach/2,reach,3),amber]]),shine({vertexColors:true,haze:.4,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,surface:`
    float bar=smoothstep(.44,.5,abs(fract(vUv.x*${(reach/2.2).toFixed(2)}+vUv.y*.9)-.5)+.12),lip=smoothstep(.9,.94,vUv.y);c=c*(bar*1.5+lip*3.);`}));
  for(const mesh of [guide,band]){mesh.renderOrder=2;group.add(mesh);}

  // Chevrons on the outside of every tight corner.
  const signs=[], turnAt=s=>main.turn[((Math.round(s)%LENGTH)+LENGTH)%LENGTH];
  for(let s=60;s<LENGTH-60;s+=9){
    const c=turnAt(s); if(Math.abs(c)<.017||inTube(s)||themeIndex(main,s)===2&&s>M.spiral) continue;
    const side=c>0?-1:1;
    if(isOpen(main,side,s)||main.gaps.some(([a,b])=>s>a-20&&s<b+20)||COLLAPSE.some(z=>s>z.from-6&&s<z.to+6)||branches.some(b=>Math.abs(s-b.from)<44||Math.abs(s-b.to)<44)) continue;
    signs.push({s,side,z:themeIndex(main,s)});
  }
  const board=new T.PlaneGeometry(4.2,1.7), chev=new T.InstancedMesh(board,shine({add:false,haze:.6,surface:`
    float e=min(min(vUv.x*2.4,(1.-vUv.x)*2.4),min(vUv.y,1.-vUv.y));
    float k=fract(vUv.x*2.+abs(vUv.y-.5)*1.05-uT*1.1),on=smoothstep(.42,.5,k)*(1.-smoothstep(.94,1.,k));
    c=vTint*(on*3.2+(1.-smoothstep(.04,.08,e))*1.6)+vec3(.03,.02,.07);`}),signs.length);
  signs.forEach(({s,side,z},i)=>{
    frame(main,s,f);const w=(side<0?main.wl:main.wr)[Math.round(s)]+2.1;onRoad(f,side*w,1.95,v);
    const face=f.r.clone().multiplyScalar(-side).addScaledVector(f.t,-.55).normalize(), up=f.u.clone(), rx=new T.Vector3().crossVectors(up,face).normalize();
    mat.makeBasis(rx,up,face).setPosition(v);
    // The arrows always point the way the road bends.
    if(side>0) mat.multiply(new T.Matrix4().makeScale(-1,1,1));
    chev.setMatrixAt(i,mat);chev.setColorAt(i,z===1?new T.Color("#c65cff"):EDGE[z]);
  });
  chev.computeBoundingSphere();group.add(chev);

  // ---- Storm crystals --------------------------------------------------------
  const gem=new T.OctahedronGeometry(.62,0);gem.scale(.72,1.25,.72);
  const crystal=new T.InstancedMesh(gem,shine({haze:.35,add:false,vertexPars:"attribute float gone;varying float vGone;",pars:"varying float vGone;",
    vertexMain:`vGone=gone;float a=uT*2.2+wm[3].x+wm[3].z;mat3 turn=mat3(cos(a),0.,sin(a),0.,1.,0.,-sin(a),0.,cos(a));moved=turn*moved*(1.-gone);turned=turn*normal;moved.y+=.16*sin(uT*2.6+wm[3].z);world=wm*vec4(moved,1.);`,
    surface:`vec3 e=normalize(cameraPosition-vW);float f=clamp(1.-abs(dot(e,normalize(cross(dFdx(vW),dFdy(vW))+1e-12))),0.,1.);c=mix(vec3(.45,.16,1.5),vec3(.55,1.9,2.6),f)*(1.05+.6*f)+vec3(1.4)*pow(f,5.);if(vGone>.99)discard;`}),CRYSTALS.length);
  const gone=new T.InstancedBufferAttribute(new Float32Array(CRYSTALS.length),1);gem.setAttribute("gone",gone);
  const crystalAt=CRYSTALS.map((c,i)=>{frame(ROADS[c.road],c.s,f);onRoad(f,c.x,1.15,v);mat.makeBasis(f.r,f.u,f.t.clone().negate()).setPosition(v);crystal.setMatrixAt(i,mat);return v.clone();});
  crystal.frustumCulled=false;group.add(crystal);

  // ---- Road that falls away --------------------------------------------------
  const drop={value:[0,0,0,0]};
  const slabMat=lit({uniforms:{stone:{value:texture("stone.jpg")},paved:{value:texture("paved.jpg")},drop},side:T.DoubleSide,
    vertexPars:"attribute vec4 way;attribute vec4 heart;varying vec4 vWay;varying float vHot;uniform float drop[4];",
    vertexMain:`vWay=way;float t=way.w<.5?drop[0]:way.w<1.5?drop[1]:way.w<2.5?drop[2]:drop[3];
      // Every piece is on its way down by the moment the road stops holding (t = 1), never after it.
      float wait=heart.w*.3,fall=max(0.,t-.7-wait),shake=clamp(t*1.4,0.,1.)*step(fall,.001);vHot=clamp(t*1.2,0.,1.);
      vec3 rel=position-heart.xyz;float a=fall*(1.2+heart.w*2.2)*(heart.w>.5?1.:-1.),ca=cos(a),sa=sin(a);
      rel=vec3(rel.x*ca-rel.y*sa,rel.x*sa+rel.y*ca,rel.z);
      moved=heart.xyz+rel+vec3(sin(uT*47.+heart.w*60.),sin(uT*59.+heart.w*90.),cos(uT*53.+heart.w*40.))*.09*shake-vec3(0.,17.*fall*fall,0.);`,
    pars:"uniform sampler2D stone,paved;varying vec4 vWay;varying float vHot;",
    surface:`vec2 q=vWay.xy;vec3 x=texture2D(paved,q*.12).rgb*vec3(.92,.80,.78);diffuseColor.rgb=x*(vWay.z>.5?1.:.55);
      // Cracks show from the first lap, and burn once the storm has them.
      float n=noise2(q*.62)+.5*noise2(q*1.7+4.),k=1.-smoothstep(.0,.055,abs(n-.75));
      diffuseColor.rgb*=1.-.8*k;glow+=vec3(3.4,.85,.22)*k*mix(.10*uStorm+.18*step(.9,uStorm),1.6,vHot)*vWay.z;`});
  const slabs=[], rails=[];
  COLLAPSE.forEach((c,i)=>{
    // Its rail stands until the road goes.
    const side=c.x0<-50?-1:1, wall=!isOpen(main,side,(c.from+c.to)/2);
    rails.push(wall?add(sweep(main,c.from,c.to,2,s=>{const list=profile(main,s,{l:-edgeAt(free,main,-1,s),r:edgeAt(free,main,1,s)});return side<0?list.slice(0,6):list.slice(-9,-3);}),"rail"):null);
    const p=[],n=[],way=[],heart=[],ix=[],r=dice(i*31+5), x0=Math.max(c.x0,-main.wl[c.from+20]-.9), x1=Math.min(c.x1,main.wr[c.from+20]+.9), cols=3, rows=Math.round((c.to-c.from)/4);
    for(let a=0;a<rows;a++) for(let b=0;b<cols;b++){
      const s0=c.from+(c.to-c.from)*a/rows+.05,s1=c.from+(c.to-c.from)*(a+1)/rows-.05,xa=x0+(x1-x0)*b/cols+.05,xb=x0+(x1-x0)*(b+1)/cols-.05,k=r();
      frame(main,(s0+s1)/2,f);const mid=onRoad(f,(xa+xb)/2,-.6,new T.Vector3());
      const corner=(s,x,h)=>{frame(main,s,f);return onRoad(f,x,h,new T.Vector3());};
      const top=[corner(s0,xa,.0),corner(s0,xb,.0),corner(s1,xb,.0),corner(s1,xa,.0)], low=[corner(s0,xa+.3,-1.5),corner(s0,xb-.3,-1.4),corner(s1,xb-.3,-1.6),corner(s1,xa+.3,-1.3)], ws=[[xa,s0],[xb,s0],[xb,s1],[xa,s1]];
      const face=(q,w,on)=>{const N=new T.Vector3().crossVectors(q[1].clone().sub(q[0]),q[2].clone().sub(q[0])).normalize(),o=p.length/3;q.forEach((e,j)=>{p.push(e.x,e.y,e.z);n.push(N.x,N.y,N.z);way.push(w[j][0],w[j][1],on,i);heart.push(mid.x,mid.y,mid.z,k);});ix.push(o,o+1,o+2,o,o+2,o+3);};
      face(top,ws,1);for(let j=0;j<4;j++){const e=(j+1)%4;face([top[e],top[j],low[j],low[e]],[[ws[e][0],ws[e][1]],[ws[j][0],ws[j][1]],[ws[j][0]+1.4,ws[j][1]+1.4],[ws[e][0]+1.4,ws[e][1]+1.4]],0);}
    }
    const g=new T.BufferGeometry();for(const [name,a,k] of [["position",p,3],["normal",n,3],["way",way,4],["heart",heart,4]]) g.setAttribute(name,new T.Float32BufferAttribute(a,k));
    g.setIndex(ix);const mesh=new T.Mesh(g,slabMat);mesh.receiveShadow=true;mesh.frustumCulled=false;group.add(mesh);slabs.push(mesh);
  });

  // ---- Temple machinery: sliding slabs and falling fists ---------------------
  const stone=lit({map:null,vertexColors:false,uniforms:{stone:{value:texture("stone.jpg")}},vertexPars:"varying vec3 vO;varying vec3 vNo;",vertexMain:"vO=position;vNo=normal;",
    pars:`uniform sampler2D stone;varying vec3 vO,vNo;${TRIPLANAR}`,surface:`vec3 x=tri(stone,vO,normalize(vNo),.16);diffuseColor.rgb=x*vec3(.95,.93,.9);normal=toView(emboss(stone,vW,normalize(vN),.16,.11));
      float band=abs(vO.y-.05),rune=step(.62,hash1(floor(vec2((vO.x+vO.z)*1.6,3.))))*(1.-smoothstep(.05,.09,abs(fract((vO.x+vO.z)*1.6)-.5)-.22));
      glow+=vec3(.25,1.7,1.05)*(1.-smoothstep(.10,.16,band))*rune*(1.-abs(vNo.y))*(1.2+.6*sin(uT*3.));`});
  const plates=CHASM.slabs.map(q=>{const mesh=new T.Mesh(new T.BoxGeometry(q.wide*2,1.5,q.half*2-.3,1,1,1),stone);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;});
  const ramGeo=(()=>{const g=new T.BoxGeometry(5.4,7,5.4,1,1,1);return g;})();
  const rams=FISTS.map(()=>{const mesh=new T.Mesh(ramGeo,stone);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;});
  const warn=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),shine({haze:.2,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6,surface:`
    vec2 q=vUv*2.-1.;float r=length(q),ring=(1.-smoothstep(.03,.10,abs(r-.9)))+(1.-smoothstep(.0,.07,abs(r-fract(uT*1.7)*.9)))*.8;float spin=.5+.5*sin(atan(q.y,q.x)*6.+uT*9.);
    c=vTint*(ring*(1.4+spin)+.28*(1.-smoothstep(.8,.95,r)));`}),16);
  warn.setColorAt(0,new T.Color());warn.frustumCulled=false;warn.renderOrder=3;group.add(warn);

  // The cracked wall across the hidden passage.
  const wall=new T.Group(), passage=branches[1], chunks=[];
  {
    const r=dice(12);frame(passage,PASSAGE_WALL,f);
    mat.makeBasis(f.r,f.u,f.t.clone().negate()).setPosition(f.p);wall.applyMatrix4(mat);
    for(let i=0;i<7;i++) for(let j=0;j<5;j++){
      const g=new T.BoxGeometry(1.72,1.35,1.3),q=g.attributes.position;for(let k=0;k<q.count;k++) q.setXYZ(k,q.getX(k)+r.between(-.08,.08),q.getY(k)+r.between(-.06,.06),q.getZ(k)+r.between(-.12,.12));
      const mesh=new T.Mesh(g,stone);mesh.position.set((i-3)*1.74+(j%2)*.4-.2,.66+j*1.36,0);mesh.castShadow=true;
      mesh.userData={home:mesh.position.clone(),go:new T.Vector3(r.between(-7,7),r.between(3,12),-r.between(20,38)),spin:new T.Vector3(r.between(-6,6),r.between(-6,6),r.between(-6,6))};
      wall.add(mesh);chunks.push(mesh);
    }
    const seam=new T.Mesh(new T.PlaneGeometry(11,7),shine({haze:.2,surface:`float n=noise2(vUv*vec2(7.,4.))+.5*noise2(vUv*17.);c=vec3(.5,2.2,1.5)*(1.-smoothstep(.0,.05,abs(n-.76)))*(1.3+.5*sin(uT*4.))*smoothstep(.0,.2,.5-abs(vUv.x-.5));`}));
    seam.position.set(0,3.4,.82);wall.add(seam);chunks.seam=seam;group.add(wall);
  }

  const hide=new T.Matrix4().makeScale(0,0,0), tintA=new T.Color(), up=new T.Vector3();
  return {
    group,material,crystalAt,signs,
    // Everything that moves is posed from the race clock of the kart being watched.
    update(r,tick){
      const lap=r.lap;shut.visible=lap<2;
      CHASM.slabs.forEach((q,i)=>{frame(main,q.s,f);const mesh=plates[i];onRoad(f,slabX(q,tick,lap),-.76+(lap>1?.05*Math.sin(tick*.05+i):0),mesh.position);mat.makeBasis(f.r,f.u,f.t.clone().negate());mesh.quaternion.setFromRotationMatrix(mat);});
      let n=0;
      FISTS.forEach((q,i)=>{
        const k=fist(q,tick,lap),mesh=rams[i];frame(main,q.s,f);
        const drop=k.down*k.down, h=3.5+(1-drop)*8.2+(k.shake?Math.sin(tick*1.7)*.12:0);
        onRoad(f,q.x,h,mesh.position);mat.makeBasis(f.r,f.u,f.t.clone().negate());mesh.quaternion.setFromRotationMatrix(mat);
        if(lap>1&&(k.shake||k.down>0&&k.t<215)){onRoad(f,q.x,.09,v);mat.makeBasis(f.r,f.u,f.t.clone().negate()).scale(up.set(7.4,1,7.4)).setPosition(v);warn.setMatrixAt(n,mat);warn.setColorAt(n,tintA.set("#ff6a3c").multiplyScalar(1.6));n++;}
      });
      const bolt=r.bolt;
      if(bolt.hit>tick&&bolt.hit-tick<=84&&tick>0){
        const k=1-(bolt.hit-tick)/84;frame(ROADS[bolt.road],bolt.s,f);onRoad(f,bolt.x,.1,v);mat.makeBasis(f.r,f.u,f.t.clone().negate()).scale(up.setScalar(8.6-1.2*k)).setPosition(v);
        warn.setMatrixAt(n,mat);warn.setColorAt(n,tintA.setRGB(1.6+k*2.6,1.1+k*1.4,2.8+k*1.6));n++;
      }
      while(n<16) warn.setMatrixAt(n++,hide);
      warn.instanceMatrix.needsUpdate=true;if(warn.instanceColor) warn.instanceColor.needsUpdate=true;
      drop.value=r.crumble.length?Array.from(r.crumble,t=>t>0?Math.max(0,(tick-t)/60*(60/COLLAPSE_WARNING)):0):[0,0,0,0];
      slabs.forEach((mesh,i)=>{mesh.visible=drop.value[i]<4.5;if(rails[i]) rails[i].visible=drop.value[i]<1;});
      for(let i=0;i<CRYSTALS.length;i++){const t=tick-r.got[i],want=t<600&&r.got[i]>-9000?1:0;gone.array[i]+=(want-gone.array[i])*.3;}
      gone.needsUpdate=true;
      // The wall is whole until it is hit, and rubble on the last lap.
      const open=lap>=3, t=r.wall?Math.max(0,(tick-r.wall)/60):0;
      wall.visible=!open&&t<2.4;
      if(wall.visible) for(const c of chunks){const o=c.userData;c.position.copy(o.home);if(t){c.position.addScaledVector(o.go,t);c.position.y-=11*t*t;}c.rotation.set(o.spin.x*t,o.spin.y*t,o.spin.z*t);chunks.seam.visible=!t;}
    },
  };
}
