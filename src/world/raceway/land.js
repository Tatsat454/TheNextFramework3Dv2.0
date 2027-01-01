import * as T from "three";
import { lit, shine, texture, dice, rough, noise3, GLOW } from "./air.js";
import { ROADS, main, branches, LENGTH } from "./track.js";

const M=main.marks, clamp=(v,a,b)=>v<a?a:v>b?b:v, ease=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v);}, mix=(a,b,k)=>a+(b-a)*k;
const B=Object.fromEntries(branches.map(b=>[b.id,b]));

// Every metre of road, filed by place, so the land can keep out of its way:
// [x, y, z, half width, road, metre, how far it leans].
const CELL=24, files=new Map(), key=(x,z)=>Math.floor(x/CELL)+","+Math.floor(z/CELL);
ROADS.forEach((r,k)=>{ for(let s=0;s<r.n;s+=2){ const id=key(r.px[s],r.pz[s]); (files.get(id)||files.set(id,[]).get(id)).push([r.px[s],r.py[s],r.pz[s],Math.max(r.wl[s],r.wr[s]),k,s,Math.abs(r.ry[s])]); } });
export function roadsNear(x,z,reach){
  const out=[], n=Math.ceil(reach/CELL);
  for(let i=-n;i<=n;i++) for(let j=-n;j<=n;j++){ const f=files.get(key(x+i*CELL,z+j*CELL)); if(f) for(const p of f) if((p[0]-x)**2+(p[2]-z)**2<(reach+p[3])**2) out.push(p); }
  return out;
}
// Grandstands: [distance along the main road, side]. Their front row is STAND.near
// metres from the middle of the road and the wall behind them at STAND.far.
export const STANDS=[[-58,1],[-58,-1],[56,1],[56,-1]], STAND={near:18.5,far:40,long:56};
const plots=[-58,56].map(s=>{const at=q=>(Math.round(q)+main.n)%main.n,i=at(s),x=main.px[at(s+6)]-main.px[at(s-6)],z=main.pz[at(s+6)]-main.pz[at(s-6)],l=Math.hypot(x,z);return {x:main.px[i],z:main.pz[i],tx:x/l,tz:z/l};});
export const inStand=(x,z,pad=0)=>plots.some(q=>{const dx=x-q.x,dz=z-q.z,along=Math.abs(dx*q.tx+dz*q.tz),out=Math.abs(dz*q.tx-dx*q.tz);return along<STAND.long/2+3+pad&&out>STAND.near-2-pad&&out<STAND.far+pad;});
export const crowded=(x,y,z,r)=>roadsNear(x,z,r).some(p=>Math.abs(p[1]-y)<r*1.6);

const span=(r,a,b)=>{const out=[];for(let s=a;s<=b;s+=3){const i=r.closed?((s%r.n)+r.n)%r.n:clamp(s,0,r.n-1);out.push([r.px[i],r.py[i],r.pz[i],Math.max(r.wl[i],r.wr[i]),Math.abs(r.ry[i])]);}return out;};
const m=(name,off=0)=>Math.round(M[name]+off);

// ---- The islands -----------------------------------------------------------
// ground: stretches of road that rest on this island. Its hills grow to meet them.
export const ISLANDS=[
  {id:"skyport",x:92,z:334,rx:246,rz:96,y:-1.5,deep:120,hills:5,seed:3,ground:[span(main,m("landing",18),LENGTH+138)],trees:90,pink:.75},
  {id:"cliffs",x:-292,z:192,rx:132,rz:150,y:22,deep:150,hills:9,seed:11,peak:[-262,190,40,46],ground:[span(main,m("cliffs",-56),m("t4",14)),span(B.leap,0,24)],trees:210,pink:.45,cut:[-404,232,34]},
  {id:"leap",x:-452,z:182,rx:62,rz:68,y:41,deep:86,hills:4,seed:17,ground:[span(B.leap,92,236)],trees:40,pink:.9,cut:[-392,232,34]},
  {id:"temple",x:-282,z:-116,rx:152,rz:138,y:92,deep:150,hills:5,seed:23,pits:[[-306,-159,15,27,34]],ground:[span(main,m("temple",-44),m("spiral",10)),span(B.passage,60,250)],trees:150,pink:.7},
  {id:"landing",x:274,z:-238,rx:58,rz:42,y:98,deep:72,hills:3,seed:31,ground:[span(main,m("falls",-2),m("falls",84))],trees:26,pink:.3},
  {id:"pool",x:474,z:-22,rx:104,rz:112,y:-38,deep:92,hills:4,seed:37,ground:[span(main,m("rider-lead",-26),m("tunnel-lead",-2)),span(B.inner,0,0)],trees:110,pink:.25,bowl:[470,-20,0]},
  {id:"crown",x:330,z:-152,rx:50,rz:50,y:152,deep:46,hills:3,seed:43,ground:[],trees:26,pink:.5},
  {id:"citadel",x:52,z:62,rx:104,rz:88,y:52,deep:150,hills:7,seed:53,ground:[],trees:130,pink:.6},
  {id:"coil",x:466,z:104,rx:36,rz:36,y:-14,deep:78,hills:3,seed:59,ground:[],trees:16,pink:.2}
];

function shape(def){
  const {x:cx,z:cz,seed}=def, ground=def.ground.flat(), SEG=clamp(Math.round((def.rx+def.rz)*Math.PI/3.4),72,330);
  // The rim always reaches past the road it has to carry.
  const rim=new Float32Array(SEG);
  for(let j=0;j<SEG;j++){
    const a=j/SEG*Math.PI*2, c=Math.cos(a), s=Math.sin(a), base=1/Math.hypot(c/def.rx,s/def.rz);
    rim[j]=base*(1+.13*noise3(c*1.7+seed,s*1.7,seed)+.07*noise3(c*5+seed,s*5,2)+.035*noise3(c*13,s*13+seed,4));
    if(def.cut){ // open sky for a jump: stop short of this circle
      const [x,z,r]=def.cut,along=(x-cx)*c+(z-cz)*s,off=Math.abs((x-cx)*s-(z-cz)*c);
      if(along>0&&off<r) rim[j]=Math.min(rim[j],along-Math.sqrt(r*r-off*off));
    }
  }
  for(const p of ground){
    const dx=p[0]-cx,dz=p[2]-cz,d=Math.hypot(dx,dz)+p[3]+7,a=(Math.atan2(dz,dx)/(Math.PI*2)+1)%1*SEG,wide=Math.ceil(SEG*(p[3]+10)/(Math.PI*2*Math.max(d,20)));
    if(d>Math.max(def.rx,def.rz)*1.22) continue;
    for(let o=-wide;o<=wide;o++){const j=((Math.round(a)+o)%SEG+SEG)%SEG;rim[j]=Math.max(rim[j],d-Math.max(0,Math.abs(o)/wide*6));}
  }
  for(let pass=0;pass<2;pass++){const c=rim.slice();for(let j=0;j<SEG;j++) rim[j]=Math.max(c[j]*.98,(c[(j+SEG-1)%SEG]+c[j]*2+c[(j+1)%SEG])/4);}
  const edge=(x,z)=>{const a=((Math.atan2(z-cz,x-cx)/(Math.PI*2)+1)%1)*SEG,i=Math.floor(a);return mix(rim[i%SEG],rim[(i+1)%SEG],a-i);};
  function height(x,z){
    let h=def.y+rough(x*.018+seed,z*.018)*def.hills*1.6+rough(x*.06,z*.06+seed)*1.5;
    if(def.peak){const [px,pz,r,up]=def.peak,d=Math.hypot(x-px,(z-pz)*1.1)/r;h+=up*Math.exp(-d*d*1.1)*(1+.35*rough(x*.05,z*.05,3));}
    let near=1e9,sum=0,all=0,cap=1e9;
    for(const p of ground){
      const d2=(p[0]-x)**2+(p[2]-z)**2, w=1/((d2+30)*(d2+30)); sum+=w*p[1];all+=w;
      const d=Math.sqrt(d2)-p[3]; if(d<near) near=d;
      if(d<5.5) cap=Math.min(cap,p[1]-.95-p[4]*p[3]*1.05-Math.max(0,1.4-d)*.12);
    }
    if(all){
      const flat=sum/all-1.1+rough(x*.05,z*.05,seed)*2.2*ease(6,26,near);
      h=mix(flat,h,ease(16,62,near));
      h=Math.min(h,cap);
    }
    if(def.pits) for(const [px,pz,rx,rz,deep] of def.pits){const d=Math.max(Math.abs(x-px)/rx,Math.abs(z-pz)/rz);h-=deep*ease(1.12,.92,d);}
    const q=Math.hypot(x-cx,z-cz)/edge(x,z);
    h-=ease(.86,1.02,q)*(3.5+2.5*rough(x*.09,z*.09,7))*(near<12?.35:1);
    // Whatever the hills would like, every road that passes keeps a clear cutting.
    if(def.roads!==false) for(const p of roadsNear(x,z,15)){
      const d=Math.max(0,Math.hypot(p[0]-x,p[2]-z)-p[3]), top=p[1]-1-p[6]*p[3]*1.05+Math.max(0,d-3.5)*1.35;
      if(h>top&&h<p[1]+34) h=top;
    }
    return h;
  }
  return {rim,SEG,edge,height,cx,cz,def,inside:(x,z,k=.94)=>Math.hypot(x-cx,z-cz)<edge(x,z)*k};
}

function islandGeometry(land,{rings,under=13,sides=0}={}){
  const {height,cx,cz,def}=land, SEG=sides||land.SEG, rim=sides?Array.from({length:sides},(_,j)=>land.rim[Math.round(j/sides*land.SEG)%land.SEG]):land.rim, reach=Math.max(def.rx,def.rz), R=rings??clamp(Math.round(reach/3.1),12,72);
  const pos=[],tint=[],index=[];
  const put=(x,y,z,g)=>{pos.push(x,y,z);tint.push(g);};
  for(let i=0;i<=R;i++) for(let j=0;j<SEG;j++){
    const a=j/SEG*Math.PI*2,k=i/R,r=rim[j]*k,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
    put(x,height(x,z),z,1);
  }
  const lip=pos.slice(-SEG*3), low=def.y-def.deep;
  // Underneath: ledges, then a root of hanging stone.
  for(let i=1;i<=under;i++) for(let j=0;j<SEG;j++){
    const a=j/SEG*Math.PI*2,c=Math.cos(a),s=Math.sin(a),t=i/under, top=lip[j*3+1];
    const fall=(1-t**1.25)*(.96+.04*c), hang=1+.32*noise3(c*2.4+def.seed,s*2.4,t*2.2)*t+.16*noise3(c*7,s*7+def.seed,t*4);
    const shelf=1+.055*Math.sin(t*under*2.1+noise3(c*2,s*2,def.seed)*3), r=rim[j]*Math.max(.02,fall)*hang*shelf*(i===1?1.02:1);
    const spike=t>.35?Math.max(0,noise3(c*5.5+def.seed,s*5.5,9))*def.deep*.42*(1-Math.abs(t-.72)*1.8):0;
    put(cx+c*r,mix(top-2,low,t**.86)-Math.max(0,spike),cz+s*r,0);
  }
  const total=R+under;
  for(let i=0;i<total;i++) for(let j=0;j<SEG;j++){const a=i*SEG+j,b=i*SEG+(j+1)%SEG;if(i) index.push(a,b,a+SEG);index.push(b,b+SEG,a+SEG);}
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("top",new T.Float32BufferAttribute(tint,1));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}

export const TRIPLANAR=`
  vec3 tri(sampler2D t,vec3 p,vec3 n,float k){
    vec3 w=pow(abs(n),vec3(5.));w/=w.x+w.y+w.z;p*=k;
    return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;
  }
  // Tilt a normal by the painted relief. \`deep\` is how many metres a full step of brightness stands out.
  vec3 emboss(sampler2D t,vec3 p,vec3 n,float k,float deep){
    vec3 a=abs(n),U=vec3(1.,0.,0.),V=vec3(0.,1.,0.);vec2 q=p.xy;float far=length(p-cameraPosition);
    if(a.y>a.x&&a.y>a.z){q=p.xz;V=vec3(0.,0.,1.);}else if(a.x>a.z){q=p.zy;U=vec3(0.,0.,1.);}
    q*=k;float lod=max(.7,log2(far*k*1.1)),e=exp2(lod)/512.;
    float h=textureLod(t,q,lod).g,hu=textureLod(t,q+vec2(e,0.),lod).g,hv=textureLod(t,q+vec2(0.,e),lod).g;
    vec3 g=(U*(hu-h)+V*(hv-h))*deep*(1.-smoothstep(30.,150.,far))*k/e;
    return normalize(n-g+n*dot(g,n));
  }
  vec3 toView(vec3 n){return normalize((viewMatrix*vec4(n,0.)).xyz);}`;
export function groundMaterial(){
  return lit({uniforms:{rock:{value:texture("rock.jpg")},grass:{value:texture("grass.jpg")}},
    vertexPars:"attribute float top;varying float vTop;",vertexMain:"vTop=top;",
    pars:`uniform sampler2D rock,grass;varying float vTop;${TRIPLANAR}`,rim:.3,surface:`
      vec3 n=normalize(vN);float big=noise2(vW.xz*.021)*.6+noise2(vW.xz*.07+3.)*.4;
      vec3 r=tri(rock,vW,n,.062),r2=tri(rock,vW+17.,n,.017);
      float strata=.82+.3*noise2(vec2(vW.y*.34+big*2.,big*3.));
      r=r*mix(vec3(1.),r2*1.9,.55)*strata*mix(vec3(1.12,.98,.94),vec3(.80,.80,1.05),(1.-smoothstep(-60.,10.,vW.y-0.)));
      vec3 g=texture2D(grass,vW.xz*.075).rgb*mix(vec3(1.),texture2D(grass,vW.zx*.019).rgb*2.4,.6);
      g*=mix(vec3(.86,1.02,.78),vec3(1.28,1.12,.70),big);
      float flat_=smoothstep(.60,.80,n.y+(big-.5)*.24)*smoothstep(.4,.9,vTop);
      vec3 moss=mix(r,g*.8,.5*smoothstep(.25,.6,n.y)*vTop);
      diffuseColor.rgb=mix(moss,g,flat_);
      if(flat_<.95) normal=toView(emboss(rock,vW,n,.062,.75*(1.-flat_)));
      diffuseColor.rgb*=mix(1.,.62,uStorm*flat_*.5);`});
}

// ---- Things that grow ------------------------------------------------------
const CARD=[[0,.5],[.5,.5],[0,0],[.5,0]]; // atlas corners: blossom, leaves, ivy, grass
function cards(){
  const pos=[],nor=[],uv=[],col=[],index=[];
  return {pos,nor,uv,col,index,
    card(kind,x,y,z,w,h,yaw,pitch,roll,heart,shade=1){
      const e=new T.Euler(pitch,yaw,roll,"YXZ"), v=new T.Vector3(), b=pos.length/3, [u0,v0]=CARD[kind];
      for(const [i,j] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
        v.set(i*w,j*h,0).applyEuler(e); const px=x+v.x,py=y+v.y,pz=z+v.z; pos.push(px,py,pz);
        if(heart) v.set(px-heart[0],(py-heart[1])*1.15+.25,pz-heart[2]).normalize(); else v.set(0,1,0);
        nor.push(v.x,v.y,v.z); uv.push(u0+(i+.5)*.5,v0+(j+.5)*.5);
        const d=heart?clamp(.62+.45*Math.hypot(px-heart[0],py-heart[1],pz-heart[2])/heart[3]+.18*(py-heart[1])/heart[3],.5,1.15):(j>0?1:.55); col.push(d*shade,d*shade,d*shade);
      }
      index.push(b,b+1,b+2,b,b+2,b+3);
    },
    limb(a,b,r0,r1,color,sides=6){
      const A=new T.Vector3(...a),D=new T.Vector3(...b).sub(A),L=D.length(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),D.normalize()),v=new T.Vector3(),n=new T.Vector3(),base=pos.length/3;
      for(let i=0;i<2;i++) for(let j=0;j<=sides;j++){
        const t=j/sides*Math.PI*2;n.set(Math.cos(t),0,Math.sin(t)).applyQuaternion(q);v.set(Math.cos(t)*(i?r1:r0),i*L,Math.sin(t)*(i?r1:r0)).applyQuaternion(q).add(A);
        pos.push(v.x,v.y,v.z);nor.push(n.x,n.y,n.z);uv.push(.009,.991);col.push(...color);
      }
      for(let j=0;j<sides;j++){const k=base+j;index.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}
    },
    done(){
      const g=new T.BufferGeometry();
      for(const [n,a,s] of [["position",pos,3],["normal",nor,3],["uv",uv,2],["color",col,3]]) g.setAttribute(n,new T.Float32BufferAttribute(a,s));
      g.setIndex(index);return g;
    }};
}
const BARK=[.20,.115,.10];
function tree(seed,kind){
  const r=dice(seed),c=cards(),lean=r.between(-1.1,1.1),h=kind?r.between(4.6,6):r.between(3.6,4.8);
  const k1=[lean*.5,h*.5,r.between(-.5,.5)],k2=[lean,h,r.between(-.7,.7)];
  c.limb([0,-1.2,0],k1,.52,.34,BARK);c.limb(k1,k2,.34,.24,BARK);
  const puffs=[];
  const arms=kind?4:5;
  for(let i=0;i<arms;i++){
    const a=i/arms*6.283+r()*.9,out=kind?r.between(1.3,2.3):r.between(2.2,3.6),up=r.between(.6,2.1),tip=[k2[0]+Math.cos(a)*out,k2[1]+up,k2[2]+Math.sin(a)*out];
    c.limb(i%2?k1:k2,tip,.2,.07,BARK,4);puffs.push([...tip,r.between(1.7,2.4)]);
  }
  puffs.push([k2[0],k2[1]+(kind?3.3:2.5),k2[2],kind?2.6:2.5]);
  const heart=[k2[0],k2[1]+1.4,k2[2],kind?4.2:4.6];
  for(const [x,y,z,s] of puffs) for(let i=0;i<6;i++){
    const w=s*r.between(1.5,2.1);
    c.card(kind,x+r.between(-.6,.6)*s,y+r.between(-.4,.5)*s,z+r.between(-.6,.6)*s,w*1.12,w,r()*6.283,r.between(-.55,.35),r.between(-.4,.4),heart);
  }
  return c.done();
}
function bush(seed,kind){
  const r=dice(seed),c=cards();
  for(let i=0;i<7;i++){const a=i/7*6.283,w=r.between(1.5,2.3);c.card(kind,Math.cos(a)*.6,.55+r()*.4,Math.sin(a)*.6,w,w*.85,a+r()*.8,r.between(-.4,.1),0,[0,.1,0,1.6]);}
  return c.done();
}
function tuft(){const c=cards();for(let i=0;i<3;i++) c.card(3,0,.62,0,1.75,1.3,i*1.05,0,0,null);return c.done();}
function vine(){const c=cards();for(let i=0;i<2;i++) c.card(2,0,-1.4,i*.12,2.2,3.1,(i-.5)*.5,0,0,[0,0,-3,4]);return c.done();}

export function leafMaterial(){
  const m=lit({map:texture("leaf.webp",{repeat:false}),vertexColors:true,side:T.DoubleSide,alphaTest:.42,rim:.12,
    vertexMain:`
      #ifdef USE_INSTANCING
        vec3 at=instanceMatrix[3].xyz;
        float wave=sin(uT*(1.4+uStorm*2.6)+at.x*.31+at.z*.27+position.y*.35),bend=max(position.y,0.);
        moved.x+=(wave*(.03+.09*uStorm)+uGust*.045)*bend*.55;moved.z+=cos(uT*1.7+at.z*.4+position.x)*.03*bend*(1.+uStorm);
      #endif`,
    surface:`
      // Light comes through thin petals and leaves when the sun is behind them.
      vec3 v=normalize(vW-cameraPosition);float through=pow(max(dot(v,uSun),0.),3.)*(1.-.85*uStorm);
      diffuseColor.rgb*=1.18;glow+=diffuseColor.rgb*vec3(1.5,.85,.5)*through*.75;
      normal=normalize(mix(normal,normalize((viewMatrix*vec4(vN,0.)).xyz),1.));`});
  return m;
}
function boulder(seed){
  const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,v=new T.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=1+.34*noise3(v.x*1.4+seed,v.y*1.4,v.z*1.4)+.12*noise3(v.x*4,v.y*4+seed,v.z*4);p.setXYZ(i,v.x*k,Math.max(-.6,v.y*k*.82),v.z*k);}
  g.computeVertexNormals();return g;
}

export function createLand(scene){
  const ground=groundMaterial(), leaf=leafMaterial(), depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:leaf.map,alphaTest:.42});
  const kinds={pink:[tree(5,0),tree(8,0),tree(13,0)],green:[tree(21,1),tree(34,1)],bushP:[bush(3,0)],bushG:[bush(9,1)],grass:[tuft()],vine:[vine()]};
  const stones=[boulder(2),boulder(6)], lands={}, mat=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),p=new T.Vector3(),s=new T.Vector3(),e=new T.Euler();
  const place=(list,geometry,material,{cast=true,receive=true,colors=null}={})=>{
    if(!list.length) return null;
    const mesh=new T.InstancedMesh(geometry,material,list.length);
    list.forEach((m,i)=>mesh.setMatrixAt(i,m));
    if(colors) list.forEach((_,i)=>mesh.setColorAt(i,colors(i)));
    mesh.castShadow=cast;mesh.receiveShadow=receive;if(material===leaf) mesh.customDepthMaterial=depth;
    mesh.computeBoundingSphere();scene.add(mesh);return mesh;
  };
  // How far each tree spreads and how tall it stands, so none leans over a road.
  const reach=Object.fromEntries(["pink","green"].map(name=>{let w=0,h=0;for(const g of kinds[name]){const p=g.attributes.position;for(let i=0;i<p.count;i++){w=Math.max(w,Math.hypot(p.getX(i),p.getZ(i)));h=Math.max(h,p.getY(i));}}return [name,[w,h]];}));
  const upright=(x,y,z,k,yaw,tilt=0)=>mat.clone().compose(p.set(x,y,z),q.setFromEuler(e.set(tilt,yaw,tilt*.6)),s.set(k,k*(.9+.2*((yaw*7)%1)),k));

  function dressing(land,{trees,pink,grass=true,big=1}){
    const {def,height,edge,cx,cz}=land, r=dice(def.seed*97), bins={}, rocks=[[],[]];
    // Nothing grows up through the grandstands.
    const add=(name,m)=>{const v=Math.floor(r()*kinds[name].length);if(inStand(m.elements[12],m.elements[14],name==="pink"||name==="green"?reach[name][0]*.8:0)) return;(bins[name+v]??=[name,v,[]])[2].push(m);};
    const slope=(x,z)=>Math.hypot(height(x+1.5,z)-height(x-1.5,z),height(x,z+1.5)-height(x,z-1.5))/3;
    const free=(x,y,z,w,tall)=>!roadsNear(x,z,w).some(p=>p[1]>y-5 && p[1]<y+tall);
    for(let i=0,made=0;i<trees*9 && made<trees;i++){
      const a=r()*6.283,k=Math.sqrt(r())*.93,d=edge(cx+Math.cos(a),cz+Math.sin(a))*k,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;
      if(noise3(x*.024,z*.024,def.seed)<-.12-.25*r()) continue; // groves with clearings between
      const y=height(x,z); if(slope(x,z)>.75) continue;
      const kind=noise3(x*.012+9,z*.012,def.seed)*.55+.5+(r()-.5)*.35<pink?"pink":"green";
      const size=r.between(.85,1.5)*big, yaw=r()*6.283, [wide,tall]=reach[kind];
      if(!free(x,y,z,wide*size+1.6,tall*size*1.1+1)) continue;
      made++; add(kind,upright(x,y-.2,z,size,yaw));
      if(r()<.7) add(r()<.3?"bushP":"bushG",upright(x+r.between(-4,4),height(x,z)-.1,z+r.between(-4,4),r.between(.7,1.3)*big,r()*6.283));
    }
    for(let i=0;i<trees*1.6;i++){
      const a=r()*6.283,rimmed=r()<.55,d=edge(cx+Math.cos(a),cz+Math.sin(a))*(rimmed?r.between(.9,1.0):Math.sqrt(r())*.9),x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d,y=height(x,z),k=r.between(.7,rimmed?4.6:2.4)*big;
      if(!free(x,y,z,k*1.5+1,k*2.5+4)) continue;
      const rock=mat.clone().compose(p.set(x,y+k*.1,z),q.setFromEuler(e.set(r()*.5,r()*6.28,r()*.5)),s.set(k*r.between(.8,1.5),k*r.between(.6,1.3),k));if(!inStand(x,z,k)) rocks[i%2].push(rock);
    }
    if(grass){
      for(const list of def.ground) list.forEach((c,i)=>{ // verges
        const n=list[Math.min(i+1,list.length-1)],o=list[Math.max(0,i-1)],tx=n[0]-o[0],tz=n[2]-o[2],L=Math.hypot(tx,tz)||1;
        for(const side of [-1,1]) for(let j=0;j<3;j++){
          const d=c[3]+r.between(2.1,9),x=c[0]-tz/L*d*side+r.between(-1.5,1.5),z=c[2]+tx/L*d*side+r.between(-1.5,1.5);
          if(!land.inside(x,z,.96)) continue; const y=height(x,z);
          if(slope(x,z)<.9 && !roadsNear(x,z,1.7).some(p=>Math.abs(p[1]-y)<6)) add("grass",upright(x,y-.12,z,r.between(.7,1.35),r()*6.283));
        }
      });
      for(let i=0;i<trees*3;i++){const a=r()*6.283,d=edge(cx+Math.cos(a),cz+Math.sin(a))*Math.sqrt(r())*.9,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d,y=height(x,z);if(slope(x,z)<.7&&free(x,y,z,1.7,6)) add("grass",upright(x,y-.12,z,r.between(.8,1.6)*big,r()*6.283));}
    }
    for(let i=0;i<trees*.8;i++){ // ivy over the edge
      const a=r()*6.283,d=edge(cx+Math.cos(a),cz+Math.sin(a))*1.005,x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d;
      if(roadsNear(x,z,5).some(p=>Math.abs(p[1]-height(x,z))<14)) continue;
      add("vine",mat.clone().compose(p.set(x,height(x,z)-.6,z),q.setFromEuler(e.set(0,Math.atan2(Math.cos(a),Math.sin(a)),0)),s.setScalar(r.between(1.2,3.4)*big)));
    }
    const shades=[new T.Color("#ffffff"),new T.Color("#ffe3da"),new T.Color("#f3d9ff"),new T.Color("#fff6d8")];
    for(const [name,v,list] of Object.values(bins)) place(list,kinds[name][v],leaf,{cast:name!=="grass"&&name!=="vine",colors:i=>shades[(i*7)%4]});
    rocks.forEach((list,i)=>place(list,stones[i],stoneRock));
  }
  const stoneRock=ground;
  for(const g of stones) g.setAttribute("top",new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(.55),1));

  const steps=ISLANDS.map(def=>()=>{
    const land=lands[def.id]=shape(def);
    const mesh=new T.Mesh(islandGeometry(land),ground);
    mesh.castShadow=mesh.receiveShadow=true;mesh.name=def.id;scene.add(mesh);land.mesh=mesh;
    dressing(land,def);
  });
  // The rest of the archipelago, out to the horizon.
  steps.push(()=>{
    const r=dice(77), shapes=[0,1,2].map(i=>{
      const def={id:"far"+i,x:0,z:0,rx:[62,88,46][i],rz:[54,60,50][i],y:0,deep:[84,96,92][i],hills:7,seed:101+i*13,ground:[],peak:[[8,4,24,34],[-26,6,30,22],[0,0,18,40]][i]};
      const land=shape({...def,roads:false});return {land,geometry:islandGeometry(land,{rings:9,under:8,sides:44}),small:islandGeometry(land,{rings:4,under:5,sides:20})};
    });
    const spots=[], clear=(x,y,z,k)=>!roadsNear(x,z,k*108+18).some(p=>p[1]>y-k*120-16&&p[1]<y+k*70+16);
    for(let i=0;i<30;i++){
      const a=i/30*6.283+r()*.16,d=i%3?r.between(640,1500):r.between(470,640),x=Math.cos(a)*d+30,z=Math.sin(a)*d+30,k=r.between(.45,1.25)*(d>900?1.7:1);
      const o={x,y:r.between(-70,150)+(d>900?20:0),z,k,yaw:r()*6.283,kind:Math.floor(r()*3)};
      while(!clear(o.x,o.y,o.z,o.k)){o.x+=Math.cos(a)*30;o.z+=Math.sin(a)*30;} // drift outwards until no road passes through
      spots.push(o);
    }
    // A few small stones close to the road, for something to rush past.
    for(let i=0;i<46;i++){const a=r()*6.283,d=r.between(120,560),x=Math.cos(a)*d+40,z=Math.sin(a)*d+40,y=r.between(-60,150),k=r.between(.05,.16);if(!roadsNear(x,z,k*90+16).some(p=>Math.abs(p[1]-y)<k*110+22)&&!ISLANDS.some(o=>Math.hypot(x-o.x,z-o.z)<Math.max(o.rx,o.rz)*1.2+k*60&&y<o.y+40&&y>o.y-o.deep)) spots.push({x,y,z,k,yaw:r()*6.283,kind:2});}
    const pinks=[],greens=[],v=new T.Vector3(),world=new T.Matrix4();
    shapes.forEach(({land,geometry,small},kind)=>{
      const stand=o=>{
        const m=mat.clone().compose(p.set(o.x,o.y,o.z),q.setFromAxisAngle(up,o.yaw),s.setScalar(o.k)),t=dice(Math.round(o.x*13+o.z*7));
        for(let i=0;i<(o.k<.2?4:24);i++){const a=t()*6.283,d=Math.sqrt(t())*.82*land.edge(Math.cos(a),Math.sin(a)),x=Math.cos(a)*d,z=Math.sin(a)*d;v.set(x,land.height(x,z)-.3,z).applyMatrix4(m);
          (t()<.5?pinks:greens).push(world.clone().compose(v.clone(),new T.Quaternion().setFromAxisAngle(up,t()*6.283),s.setScalar(o.k<.2?t.between(.5,.9):t.between(1.5,2.7)*Math.min(1.3,o.k)).clone()));}
        return m;
      },mine=spots.filter(o=>o.kind===kind);
      place(mine.filter(o=>o.k>=.2).map(stand),geometry,ground,{cast:false,receive:false});place(mine.filter(o=>o.k<.2).map(stand),small,ground,{cast:false,receive:false});
    });
    place(pinks,kinds.pink[0],leaf,{cast:false,receive:false});place(greens,kinds.green[0],leaf,{cast:false,receive:false});
    lands.spots=spots;
  });
  return {steps,lands,ground,leaf,kinds,place,shape,islandGeometry};
}
export { M, B, m, mix, ease, clamp };
