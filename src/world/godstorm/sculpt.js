import * as T from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { assembly, halo } from "../observatory/surfaces.js";
import { mulberry32 } from "../noise.js";

const v=(...p)=>new T.Vector3(...p);
const ivory="#fffaf1", white="#f4f1ed", shade="#b3b3cd", gold="#f5b438", amber="#a96723";
const skin="#d5976b", sun="#f1b887", bronze="#b67250", ink="#241f38";

// What a surface is made of. Only STONE cracks.
export const STONE=0, METAL=1, GLOW=2, BONE=3;

// One tile of broken rock: red is the distance to the nearest crack, green
// says how worn the area is, so the cracks gather instead of covering everything.
let cracked;
function crackMap() {
  if(cracked) return cracked;
  const size=256,cells=9,worn=5,rng=mulberry32(4079);
  const seeds=Array.from({length:cells*cells},()=>[rng(),rng()]);
  const wear=Array.from({length:worn*worn},()=>rng());
  const wrap=(i,n)=>(i+n)%n,ease=u=>u*u*(3-2*u);
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const px=x/size*cells,py=y/size*cells,cx=Math.floor(px),cy=Math.floor(py);
    let near=9,next=9;
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) {
      const [a,b]=seeds[wrap(cy+j,cells)*cells+wrap(cx+i,cells)];
      const d=Math.hypot(cx+i+a-px,cy+j+b-py);
      if(d<near) { next=near;near=d; } else if(d<next) next=d;
    }
    const wx=x/size*worn,wy=y/size*worn,ix=Math.floor(wx),iy=Math.floor(wy),u=ease(wx-ix),w=ease(wy-iy);
    const at=(i,j)=>wear[wrap(iy+j,worn)*worn+wrap(ix+i,worn)];
    const g=(at(0,0)*(1-u)+at(1,0)*u)*(1-w)+(at(0,1)*(1-u)+at(1,1)*u)*w;
    data.set([Math.min(255,(next-near)*255),g*255,0,255],(y*size+x)*4);
  }
  cracked=new T.DataTexture(data,size,size);
  cracked.wrapS=cracked.wrapT=T.RepeatWrapping;
  cracked.magFilter=T.LinearFilter;
  cracked.minFilter=T.LinearMipmapLinearFilter;
  cracked.generateMipmaps=true;
  cracked.needsUpdate=true;
  return cracked;
}

// Flat normals preserve the angular cut of cloth, stone and hair across merged parts.
export function carvedMaterial() {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{flare:{value:0},fracture:{value:0},element:{value:new T.Color()},
      menace:{value:0},pulse:{value:0},cracks:{value:crackMap()}},
    vertexShader:`
      attribute vec4 pigment;
      varying vec4 p;
      varying vec3 pos,at;
      void main(){
        p=pigment;
        at=position;
        vec4 world=modelMatrix*vec4(position,1.);
        pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec4 p;
      varying vec3 pos,at;
      uniform float flare,fracture,menace,pulse;
      uniform vec3 element;
      uniform sampler2D cracks;
      void main(){
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 eye=normalize(cameraPosition-pos);
        float edge=pow(1.-clamp(dot(n,eye),0.,1.),3.);
        vec3 sun=normalize(vec3(-.46,.8,.48));
        float key=max(0.,dot(n,sun));
        float fill=max(0.,dot(n,normalize(vec3(.67,.24,-.69))));
        vec3 light=vec3(.39,.38,.54)+key*vec3(.87,.77,.65)+fill*vec3(.33,.5,.96);
        vec3 rgb=p.rgb*light+vec3(.18,.23,.39)*edge*.5;
        bool metal=p.a>.5 && p.a<1.5,glow=p.a>1.5 && p.a<2.5;
        if(metal) rgb+=.65*pow(max(0.,dot(reflect(-eye,n),sun)),9.)*vec3(1.,.8,.47);
        if(menace>0.) {
          // Lit from above and behind, so brows and shoulders throw the rest into shadow.
          rgb*=mix(1.,mix(.5,1.12,smoothstep(-.75,.55,n.y)),menace);
          rgb+=element*edge*.5*menace;
          if(p.a<.5) {
            // The cracks are cut in the joint's own space and stay put as it moves.
            vec3 m=abs(cross(dFdx(at),dFdy(at)));
            vec2 uv=m.x>m.y && m.x>m.z?at.zy:m.y>m.z?at.xz:at.xy;
            vec2 rock=texture2D(cracks,uv*.105+.37).rg;
            float worn=smoothstep(.62-.75*fracture,.8-.55*fracture,rock.g);
            float width=.035+.11*fracture;
            float line=(1.-smoothstep(width*.35,width,rock.r))*worn;
            float spill=(1.-smoothstep(0.,width*6.,rock.r))*worn;
            rgb=mix(rgb,element*(1.5+.5*pulse),line*(.72+.28*pulse))+element*spill*(.1+.35*fracture);
          }
          rgb=mix(rgb,element*1.2,max(0.,fracture-.35)*.8);
        }
        if(glow) rgb=p.rgb*(1.65+.3*pulse);
        gl_FragColor=vec4(rgb+flare*mix(vec3(.8,.56,.26),element*.8,menace),1.);
        #include <colorspace_fragment>
      }`,
  });
}

// A local batch for each rigid joint. Shapes are faceted in model space, then merged.
export function sculpt(parent,mat,name,origin=[0,0,0]) {
  const batch=assembly(mat);
  const root=new T.Group();
  root.position.set(...origin);
  parent.add(root);
  const gem=(pos,radii,c,k=0,roll=0,detail=1)=>{
    const g=new T.IcosahedronGeometry(1,detail).scale(...radii);
    batch.add(g,c,k,...pos,0,0,roll);
  };
  const limb=(a,b,r,top,c,k=0,sides=8)=>{
    const start=v(...a), end=v(...b), axis=end.clone().sub(start);
    const g=new T.CylinderGeometry(top,r,axis.length(),sides);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis.normalize()));
    batch.add(g,c,k,...start.lerp(end,.5).toArray());
  };
  function sheet(rows,c,k=0) {
    const coords=[];
    for(let i=1;i<rows.length;i++) {
      const [a,b]=rows[i-1], [d,e]=rows[i];
      coords.push(...a,...b,...d,...b,...e,...d);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(coords,3));
    g.computeVertexNormals();
    batch.add(g,c,k,0,0,0);
  }
  // A chiselled boulder: the convex hull of a rough, slightly squared sphere.
  let grain=origin.length;
  const rock=(pos,radii,c,{k=0,turn=[0,0,0],n=16,square=.45}={})=>{
    const rng=mulberry32(++grain*977+n),points=[];
    for(let i=0;i<n;i++) {
      const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),a=i*2.39996+rng()*.6;
      const q=v(r*Math.cos(a),y,r*Math.sin(a));
      q.multiplyScalar((.86+rng()*.22)/Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))**square);
      points.push(q.multiply(v(...radii)));
    }
    batch.add(new ConvexGeometry(points),c,k,...pos,turn[1],turn[0],turn[2]);
  };
  // A plate, a jaw or a blade from its corners.
  const hull=(points,c,k=0)=>batch.add(new ConvexGeometry(points.map(q=>v(...q))),c,k,0,0,0);
  const spike=(a,b,r,c,k=0,sides=4)=>limb(a,b,r,.015,c,k,sides);
  // Horns, ribs, claws and tails: overlapping rings along a curve. The last
  // `hot` rings take the tip colour and glow.
  const horn=(points,from,to,n,c,{k=0,sides=6,hot=0,tip=c,tipKind=GLOW,ring=1.1}={})=>{
    const curve=new T.CatmullRomCurve3(points.map(q=>v(...q)));
    const size=i=>from+(to-from)*i/n;
    for(let i=0;i<n;i++) {
      const lit=i>=n-hot;
      limb(curve.getPoint(i/n).toArray(),curve.getPoint((i+1)/n).toArray(),size(i)*ring,size(i+1)*(i===n-1?1:.94),
        lit?tip:Array.isArray(c)?c[i%c.length]:c,lit?tipKind:k,sides);
    }
  };
  const ringlet=(pos,r,thick,c,k,yaw)=>batch.add(new T.TorusGeometry(r,thick,4,7),c,k,...pos,yaw);
  function finish(){
    const mesh=batch.finish(root,name);
    mesh.frustumCulled=true;
    return root;
  }
  return {gem,limb,sheet,rock,hull,spike,horn,ringlet,box:batch.box,finish,root};
}

function thunderbolt(s,center,scale) {
  const profile=[[-1.64,-1.72],[-.34,-.09],[-.83,-.05],[.49,1.19],[.26,.61],[1.55,1.89],[.54,.29],[.9,.34],[-.16,-.57],[-.05,-.23]];
  const shape=new T.Shape(profile.map(([x,y])=>new T.Vector2(x*scale,y*scale)));
  const g=new T.ExtrudeGeometry(shape,{depth:.085,bevelThickness:.05,bevelSize:.033,bevelSegments:1});
  // Extrusions enter the batch as triangles, preserving the sharp tips.
  const geo=assembly(s.material);
  geo.add(g,"#ffe163",2,...center);
  geo.finish(s.root,"Thunderbolt");
}

// Zeus's own bolt: a barbed spear that lies along the same line in the hand.
function stormSpear(s) {
  const edge=[[3.5,.04],[1.3,.72],[1.55,.22],[-.1,.5],[.12,.05],[-3.2,-.06],[-.75,-.52],[-.5,-.16],[.95,-.46],[.78,-.1]];
  const a=Math.atan2(3.61,3.19),c=Math.cos(a),d=Math.sin(a);
  const shape=new T.Shape(edge.map(([x,y])=>new T.Vector2(x*c-y*d,x*d+y*c)));
  const g=new T.ExtrudeGeometry(shape,{depth:.12,bevelThickness:.09,bevelSize:.05,bevelSegments:1}).translate(0,0,-.06);
  const geo=assembly(s.material);
  geo.add(g,"#ffa622",GLOW,0,0,0);
  const heart=new T.Shape([[2.7,.1],[1.05,.46],[1.25,.08],[.1,.3],[.3,-.06],[-2.4,-.08],[-.5,-.34],[-.25,-.06],[.8,-.28],[.62,0]].map(([x,y])=>new T.Vector2(x*c-y*d,x*d+y*c)));
  geo.add(new T.ExtrudeGeometry(heart,{depth:.38,bevelEnabled:false}).translate(0,0,-.19),"#ffe9a8",GLOW,0,0,0);
  geo.finish(s.root,"Storm spear");
}

const cloth="#21347f", fold="#121d52";
// One half of the cape. Pleats alternate forward and back so they catch light.
function drape(s,top,bottom,rows,ragged) {
  const pleats=10;
  for(let i=0;i<pleats;i++) {
    const at=(k,u)=>{
      const t=k/pleats*2-1,w=top+(bottom-top)*u,drop=ragged?rows*(.68+.32*Math.abs(Math.sin(k*2.7+1))):rows;
      return [t*w,-drop*u,(k%2?-.2:.16)*(.5+u)-.42*(1-t*t)*(ragged?1:u)];
    };
    const n=4;
    s.sheet(Array.from({length:n+1},(_,j)=>[at(i,j/n),at(i+1,j/n)]),i%2?cloth:fold,BONE);
    if(ragged) s.hull([at(i,1),at(i+1,1),[(at(i,1)[0]+at(i+1,1)[0])/2,Math.min(at(i,1)[1],at(i+1,1)[1])-.5-.5*(i%3),at(i,1)[2]],[at(i,1)[0],at(i,1)[1]+.1,at(i,1)[2]-.06]],i%2?cloth:fold,BONE);
  }
}

export function makeZeus(parent,mat) {
  const hero=new T.Group();
  hero.name="Zeus";
  parent.add(hero);
  // The body pivots at the belt independently of the rolling cloud underneath.
  const waist=new T.Group(), body=new T.Group(), neck=new T.Group();
  hero.add(waist);
  waist.add(body);
  body.position.y=-2.28;
  body.add(neck);
  neck.position.y=4.9;
  const s=sculpt(body,mat,"Chest and drapery");
  const {gem,limb,sheet}=s;
  // Torso tapers into the belt. The chest, deltoids and flank overlap at the arm pivots.
  gem([0,3.12,0],[1.06,1.47,.713],skin);
  for(const side of [-1,1]) s.hull([[.1,4.7,-.55],[1.95,4.5,-.3],[1.75,3.4,-.45],[.55,2.3,-.62],[.1,2.4,-.72],[.9,4,-.98],[1,4.2,.3]].map(([x,y,z])=>[side*x,y,z]),side>0?skin:"#dfa274");
  for(const side of [-1,1]) {
    gem([side*.82,3.18,-.12],[.41,.97,.633],skin,0,-side*.28);
  }
  gem([0,3.86,0],[1.67,.84,.83],skin);
  for(const side of [-1,1]) {
    gem([side*.66,3.95,.54],[.86,.46,.47],sun,0,side*.12);
    for(let i=0;i<3;i++) gem([side*.325,3.41-i*.37,.68-i*.05],[.39,.28,.205],i%2?skin:"#e2a376");
  }
  limb([0,4.08,0],[0,5.27,0],.72,.49,skin);
  // Skirt folds and slanting sash, with gold woven along one edge.
  limb([0,.05,0],[0,2.31,0],1.65,.94,white,0,13);
  for(let i=0;i<11;i++) {
    const a=2*Math.PI*i/11;
    limb([1.5*Math.sin(a),.27+.2*Math.cos(a*3),1.46*Math.cos(a)],
      [.68*Math.sin(a+.38),2.31,.68*Math.cos(a+.38)],.53,.19,i%3===0?"#d6d5e1":ivory);
  }
  const folds=[
    [[.91,4.78,-.11],[1.58,4.57,-.09]],
    [[.78,4.25,1.12],[1.34,4.19,1.02]],
    [[.42,3.51,1.11],[1,3.53,1.09]],
    [[-.16,2.95,.946],[.63,2.94,.93]],
    [[-.92,2.42,.71],[-.18,2.28,1.04]],
    [[-1.52,1.52,.87],[-.45,1.38,1.72]],
    [[-1.97,.91,.62],[-.99,.68,1.68]],
  ];
  sheet(folds,ivory);
  sheet(folds.map(([a,b])=>[.2,.32].map((t,i)=>v(...a).lerp(v(...b),t).add(v(0,.012,.043-.017*i)).toArray())),"#ddd7db");
  sheet(folds.map(([a,b])=>[v(...a).lerp(v(...b),.84).add(v(0,0,.016)).toArray(),[b[0],b[1],b[2]+.02]]),gold,1);
  sheet(folds.slice(0,5).map(([a,b])=>[a,b].map(q=>[q[0],q[1],-Math.abs(q[2])-.07])),"#eae7ea");
  limb([0,2.13,0],[0,2.48,0],1.13,1.12,gold,1,16);
  limb([0,2.14,-1],[0,2.48,-1],.15,.15,amber,1);
  limb([0,2.32,1],[0,2.32,1.22],.43,.37,amber,1,12);
  limb([0,2.32,1.23],[0,2.32,1.27],.32,.32,gold,1,12);
  limb([-.13,2.12,1.32],[.10,2.51,1.32],.064,.064,ivory,2);
  s.finish();
  const head=sculpt(neck,mat,"Laurel and beard",[0,-4.9,0]);
  // Face, swept hair, cheeks, brows, beard and a two-sided laurel.
  head.gem([0,5.44,-.16],[1.04,1.19,1.05],shade);
  head.gem([0,5.48,.23],[.82,.97,.76],sun);
  for(const side of [-1,1]) {
    head.gem([side*.73,5.25,.24],[.19,.29,.19],skin);
    for(let i=0;i<3;i++) {
      const x=side*(.66+i*.13),y=5.92-i*.38;
      head.gem([x,y,-.33-i*.15],[.48,.61,.76],i%2?"#c1c4d3":white,0,side*.36);
      head.limb([x,y,-.38-i*.15],[x+side*(.5+i*.1),y-.49,-1.39-i*.11],.42,.03,i%2?white:shade);
    }
    head.gem([side*.53,6.16,.48],[.28,.64,.38],white,0,side*.96);
    head.gem([side*.30,5.54,.91],[.206,.079,.077],ink,0,side*.13);
    head.gem([side*.285,5.55,.974],[.15,.07,.05],"#9fe9ff",2);
    head.gem([side*.32,5.726,.95],[.345,.092,.107],ivory,0,side*.23);
    head.gem([side*.45,4.94,.69],[.35,.46,.28],white,0,-side*.24);
    head.limb([side*.09,5.11,1.058],[side*.645,4.82,.91],.16,.049,ivory);
    // A wing on each side of the crown.
    for(let j=0;j<4;j++) head.hull([[1.02,5.95-j*.1,.3],[1.1,5.72-j*.1,-.2],[1.22,5.9,.05],[1.72+j*.34,7.75-j*.52,-.75-.16*j],[1.5+j*.34,7.2-j*.5,-.5-.16*j]].map(([x,y,z])=>[side*x,y,z]),j%2?amber:gold,METAL);
    head.spike([side*.42,6.1,.95],[side*.56,7.05,1.05],.2,gold,METAL);
  }
  // A mane down the back, blown to one side.
  const wind=mulberry32(37);
  for(let row=0;row<3;row++) for(let k=0;k<9;k++) {
    const a=(k-4)*.34+(row%2)*.17,x=Math.sin(a),z=-Math.cos(a),loose=wind();
    head.horn([[x*.92,6.05-row*.34,z*.9-.05],[x*1.4+.1,5.25-row*.42,z*1.3-.3],[x*1.75+.45,4.35-row*.42-loose*.35,z*1.35-.62],[x*2.05+1.05+loose*.3,3.95-row*.3-loose*.5,z*1.3-1.15]],
      .46-.03*row,.03,4,[white,shade,"#d9dbe8"][(k+row)%3],{k:BONE,sides:5,ring:1});
  }
  head.limb([0,5.9,.02],[0,6.16,-.02],1.16,1.2,gold,METAL,11);
  head.spike([0,6.1,1.05],[0,7.5,1.2],.25,gold,METAL);
  head.gem([0,5.329,.955],[.144,.231,.212],skin,0,0,0);
  head.gem([0,4.724,.84],[.665,.485,.41],white);
  for(let i=-2;i<=2;i++) head.limb([.23*i,4.817,.96],[.19*i,4.021+Math.abs(i)*.172,1.12],.253,.024,i%2?"#e7e6ef":ivory);
  head.finish();
  const armour=(s,side)=>{
    const m=([x,y,z])=>[side*x,y,z];
    s.hull([[-.35,.5,-.75],[-.35,.5,.75],[.62,.62,-.7],[.62,.62,.7],[1.05,.1,-.55],[1.05,.1,.55],[.1,.95,0],[.7,.86,0]].map(m),gold,METAL);
    s.hull([[.25,.2,-.84],[.25,.2,.84],[1.2,-.05,-.6],[1.2,-.05,.6],[1.16,-.5,0],[.95,.34,0]].map(m),amber,METAL);
    for(let j=-1;j<=1;j++) s.spike(m([.55,.62,j*.42]),m([1.15+.25*(1-Math.abs(j)),1.5+.3*(1-Math.abs(j)),j*.62]),.2,gold,METAL);
  };
  // Raised throwing arm. Local +Z is the front of the character.
  const arm=sculpt(body,mat,"Throwing arm",[-1.35,4.04,0]);
  arm.gem([-.23,0,0],[.7,.68,.7],sun);
  armour(arm,-1);
  arm.limb([-.17,0,0],[-1.34,.27,.19],.6,.42,skin);
  arm.gem([-.89,.22,.12],[.756,.425,.45],sun,0,-.21);
  arm.finish();
  const elbow=new T.Group();
  arm.root.add(elbow);
  elbow.position.set(-1.34,.22,.19);
  const fore=sculpt(elbow,mat,"Golden bracer",[1.34,-.22,-.19]);
  fore.limb([-1.34,.22,.19],[-1.84,1.55,.54],.45,.28,sun);
  fore.limb([-1.5,.705,.32],[-1.76,1.37,.47],.52,.4,gold,1);
  fore.spike([-1.75,.8,.1],[-2.5,.35,-.35],.2,gold,METAL);
  fore.gem([-1.86,1.62,.52],[.352,.38,.354],skin);
  for(let j=0;j<4;j++) fore.gem([-2.08+j*.141,1.67,.805],[.109,.212,.111],sun,0,-.22,0);
  fore.finish();
  const hand=new T.Object3D(), weapon=new T.Group();
  hand.position.set(-1.81,1.77,.46);
  fore.root.add(hand);
  hand.add(weapon);
  stormSpear({root:weapon,material:mat});
  const aura=halo(weapon,.06,.17,.07,4.5,"#ffb422",.76);
  const off=sculpt(body,mat,"Balancing arm",[1.4,4.04,0]);
  off.gem([.18,0,0],[.68,.7,.68],sun);
  armour(off,1);
  off.limb([.22,0,0],[1.05,-.96,.14],.55,.36,skin);
  off.limb([1.05,-.96,.14],[2.24,-1.32,.6],.368,.226,sun);
  off.limb([1.31,-1.03,.22],[2.02,-1.27,.52],.43,.317,gold,1);
  off.gem([2.38,-1.34,.67],[.394,.21,.323],skin);
  for(let j=0;j<4;j++) off.limb([2.35,-1.32,.45+j*.136],[2.86-j*.045,-1.2,.54+j*.162],.112,.075,sun);
  off.finish();
  const cape=sculpt(body,mat,"Cape",[0,4.72,-.72]);
  drape(cape,1.3,1.5,2.3,false);
  cape.limb([-1.5,.05,.1],[1.5,.05,.1],.17,.17,gold,METAL,6);
  cape.finish();
  const train=sculpt(cape.root,mat,"Torn train",[0,-2.27,0]);
  drape(train,1.5,1.95,2.1,true);
  train.finish();
  const cloud=sculpt(hero,mat,"Nimbus");
  const rng=mulberry32(91);
  for(let i=0;i<28;i++) {
    const a=i*2.4, r=1.2+rng()*1.75, size=.5+rng()*.86;
    cloud.gem([Math.sin(a)*r,.84-r*.38+rng()*.65,Math.cos(a)*r*.74],
      [size*1.3,size*.93,size],["#66638b","#45426b","#8481a8"][i%3]);
  }
  cloud.gem([0,-.6,0],[2.5,1.1,1.75],"#2c2a4b");
  for(const side of [-1,1]) {
    cloud.gem([3.1*side,-.15,.2],[1.15,.52,.7],"#3f3c64",0,side*.2);
    cloud.gem([4.2*side,-.45,-.1],[.62,.28,.4],"#2c2a4b",0,side*.3);
  }
  // Lightning loose in the cloud, each fork on its own joint so it can flicker.
  const forks=[0,1,2].map(i=>{
    const fork=sculpt(cloud.root,mat,"Cloud lightning"),turn=i*2.1+.5;
    const q=[[0,1.05],[.32,.62],[.1,.34],[.5,-.2],[.26,-.5],[.62,-1.25]].map(([d,h])=>{
      const a=turn+d,wide=1.07-.16*h*h;
      return [3.2*wide*Math.sin(a),h,2.65*wide*Math.cos(a)];
    });
    for(let j=1;j<q.length;j++) fork.limb(q[j-1],q[j],.15-.018*j,.13-.02*j,"#bfe0ff",GLOW,4);
    fork.limb(q[3],[q[3][0]*1.25,q[3][1]-.35,q[3][2]*1.25],.07,.01,"#bfe0ff",GLOW,4);
    return fork.finish();
  });
  cloud.finish();
  return {root:hero,hand,weapon,pose(time,motion={}) {
    const {wind=0,throwing=0,fly=0,bank=0,dive=0,lift=0,hurt=0,grip=1,charge=0,pitch=0}=motion;
    const breath=Math.sin(time*2.32), sway=Math.sin(time*1.65);
    // Lead upward with the chest and fist, tuck on descent. Ease out
    // the flight pose during a cast to preserve the hand release point.
    const rise=(motion.climb||0)*(1-Math.min(1,wind+throwing+dive));
    const thrust=throwing+.77*dive;
    waist.position.set(.14*sway-.38*wind+.32*thrust,2.28+.14*breath-.43*wind+.42*lift-.34*thrust+.38*rise,
      -.42*wind+.67*thrust+.24*fly);
    waist.rotation.set(.07*breath-.21*wind+.33*throwing+.24*fly+.61*dive-.29*hurt-.16*lift-.31*rise,
      -.48*wind+.59*throwing+.1*sway,.11*sway+.19*wind-.22*thrust+.29*bank);
    neck.rotation.set(-.04*breath+.19*wind-.3*throwing-.29*dive-.22*fly-pitch+.19*rise,
      .32*wind-.44*throwing-.08*sway,-.1*sway-.14*bank);
    arm.root.rotation.set(-.22+.13*breath-.28*wind+.89*throwing-.64*dive-.22*lift+.24*rise,
      -.42*wind+.77*throwing+.12*sway,-.09+.12*sway-.41*wind+.4*throwing-.52*lift-.46*rise);
    elbow.rotation.set(-.19*wind+.24*throwing+.12*sway,.09*breath,-.2*wind+.28*throwing);
    off.root.rotation.set(-.86*wind+.68*thrust+.18*breath+.38*fly+.25*rise,-.38*wind+.35*thrust,
      .14*breath+.44*wind+.28*dive+.65*lift-.2*throwing-.47*rise);
    cloud.root.rotation.set(.08*breath+.11*fly-.14*rise,time*.115,-.12*bank+.06*sway);
    cloud.root.scale.set(1+.13*wind+.11*bank*bank,1-.16*wind+.12*thrust+.12*rise,1+.24*dive);
    // The cape hangs from the shoulders and trails whatever he does.
    const gust=Math.sin(time*2.3),swift=Math.abs(bank);
    cape.root.rotation.set(.3+.05*gust+.3*swift+.5*dive-.28*rise+.16*wind-.1*thrust,-.18*bank,-.34*bank+.03*sway);
    train.root.rotation.set(.16+.13*Math.sin(time*2.3-1.1)+.34*swift+.3*dive-.3*rise,-.12*bank,-.3*bank+.05*Math.sin(time*1.7));
    forks.forEach((fork,i)=>{ fork.visible=Math.sin(time*(5.3+i*1.7)+i*2.3)>.25-.7*Math.max(wind,charge-.3); });
    hero.rotation.z=bank*.15;
    weapon.visible=grip>0;
    weapon.scale.setScalar(grip*(1+.46*charge));
    weapon.rotation.y=.17*sway+.41*wind;
    aura.material.opacity=.67+.21*charge+.09*breath;
  }};
}

export function cloudGate(parent,mat) {
  const cloud=sculpt(parent,mat,"Thunderhead");
  const rng=mulberry32(1118);
  for(let i=0;i<38;i++){
    const t=i*2.4,r=Math.sqrt(rng()),sz=2.73+rng()*2.8;
    cloud.gem([Math.cos(t)*r*11,(1-r)*6-2+rng()*2.7,Math.sin(t)*r*7.3],
      [sz*1.24,sz,sz],i%3===0?"#302d51":i%3===1?"#514975":"#23233c");
  }
  cloud.finish();
  for(let i=0;i<3;i++) {
    const glow=halo(cloud.root,0,0,0,14,"#9465ff",.7);
    const a=i*2.094;
    glow.position.set(Math.sin(a)*10,-2,Math.cos(a)*9.8);
  }
  const symbol=new T.Group();
  parent.add(symbol);
  thunderbolt({root:symbol,material:mat},[0,0,0],1.57);
  const ring=new T.Mesh(new T.TorusGeometry(3.69,.087,6,48),new T.MeshBasicMaterial({color:"#ffe188"}));
  symbol.add(ring);
  halo(symbol,0,0,.1,13,"#ffb038",.9);
  return {body:cloud.root,symbol};
}
