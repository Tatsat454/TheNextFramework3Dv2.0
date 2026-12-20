import * as T from "three";
import { mulberry32 } from "./noise.js";
import { createStylizedMaterial } from "./shading.js";

// Small groups along the sand. Keep the centre of the crescent island and
// the line of sight from the Lotus Garden checkpoint free of trunks.
const groves = [
  // Western approach and lagoon rim
  [154,48,1.06], [158,45,.78], [162,70,.9],
  [182,49,1.07], [187,42,.81], [182,73,.95],
  [196,32,.85], [200,31,1.06], [208,86,1.09], [212,84,.71],
  [226,42,1.12], [230,45,.89], [227,76,.94], [230,72,1.16],
  // Outlying sandbars
  [150,100,.84], [263,48,1.02], [268,51,.76], [306,73,.96],
  // Outer beach of the southeastern island
  [96,192,.92], [102,188,1.11], [106,189,.73],
  [132,194,.94], [136,192,.8], [159,199,1.02], [164,200,.73],
  [194,202,.79], [199,199,1.12], [204,194,.9],
  [222,180,.99], [226,177,.74], [242,149,.91], [243,144,1.16],
  [273,110,.9], [276,105,1.18], [272,101,.8],
  // The sheltered side
  [129,159,1.09], [134,157,.81], [168,119,.81], [172,117,1.05],
  [202,124,.95], [222,116,1.09], [227,115,.76], [255,98,.92]
];

function palmSites(terrain, colliders){
  const sites=[];
  const random=mulberry32(4204);
  for(const [x,z,size] of groves){
    const y=terrain.heightAt(x,z);
    if(y<.25 || terrain.slopeAt(x,z)>.11 || terrain.pathAt(x,z)>.01) continue;
    if(colliders.some(c=>Math.hypot(c.x-x,c.z-z)<c.radius+2.1)) continue;
    sites.push({x,y,z,size,yaw:random()*Math.PI*2,stretch:.91+.18*random()});
  }
  return sites;
}

// One shared low-poly mesh inspired by the Quaternius palm. A flared
// collar at each segment gives the curved trunk its ringed silhouette.
function palmGeometry(){
  const positions=[], pigments=[];
  function triangle(a,b,c,tint){
    positions.push(...a,...b,...c);
    for(let i=0;i<3;i++) pigments.push(tint.r,tint.g,tint.b);
  }
  const sides=7, tau=Math.PI*2;
  const crown=[.51,5.6,-.21];
  function ring(t,r){
    const x=.51*t+.17*Math.sin(t*tau);
    const z=.24*Math.sin(4.2*t);
    return Array.from({length:sides},(_,i)=>{
      const a=i*tau/sides;
      return [x+r*Math.cos(a),-0.55+6.15*t+.045*Math.sin(2*a+t*9),z+r*Math.sin(a)];
    });
  }
  let base=ring(0,.59);
  for(let i=1;i<=6;i++){
    const t=i/6, radius=.51-.24*t;
    const lip=ring(t-.015,radius+.065), top=ring(t,radius-.03);
    const bark=new T.Color(i%2?"#9b7148":"#ab7d4f");
    const edge=new T.Color("#c89660");
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides;
      triangle(base[j],lip[j],lip[k],bark);
      triangle(base[j],lip[k],base[k],bark);
      triangle(lip[j],top[j],top[k],edge);
      triangle(lip[j],top[k],lip[k],edge);
      if(i===6) triangle(top[j],crown,top[k],edge);
    }
    base=top;
  }

  // Six hanging leaves and three upright sprays. A raised spine, folded
  // sides and staggered cuts along the margins keep the tips legible.
  const greens=["#6eab39","#86b942","#5fa43c","#77b83c","#609c32","#86b942","#9acb48","#8dc73a","#a4ce4d"];
  for(let i=0;i<9;i++){
    const angle=i<6 ? i*tau/6 : (i-6)*tau/3+.51;
    const dx=Math.cos(angle), dz=Math.sin(angle);
    const length=[3.38,3.16,3.8,3.22,3.52,3.28,3.75,3.95,3.6][i];
    const drop=[2.55,1.8,1.33,2.05,1.62,2.21,.14,-.12,.31][i];
    const color=new T.Color(greens[i]);
    function point(t,side=0){
      const w=.64*Math.pow(Math.sin(Math.PI*t),.7);
      const distance=length*t+.19*Math.abs(side)*Math.sin(t*Math.PI);
      const across=w*side+.23*Math.sin(t*Math.PI+i)*t;
      const y=(i<6 ? .59 : 1.27)*4*t*(1-t)-drop*t-.39*Math.abs(side)*w;
      return [crown[0]+dx*distance-dz*across,crown[1]+y,crown[2]+dz*distance+dx*across];
    }
    for(const side of [-1,1]){
      const tint=color.clone().multiplyScalar(side>0?1:.88);
      for(let j=0;j<7;j++){
        const t=j/7,u=(j+1)/7;
        const a=point(t), b=point(u), c=point(t,side), d=point(u,side);
        if(j>=2 && j<6){
          const notch=point(t+.046,side*.45);
          triangle(a,c,notch,tint);
          triangle(a,notch,b,tint);
          triangle(notch,d,b,tint);
        }else{
          if(j>0) triangle(a,c,b,tint);
          if(j<6) triangle(c,d,b,tint);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("pigment",new T.Float32BufferAttribute(pigments,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createWetlandPalms(terrain,colliders){
  const sites=palmSites(terrain,colliders);
  const material=createStylizedMaterial({
    side:T.DoubleSide,
    vertexPars:"attribute vec3 pigment; varying vec3 palmColor;",
    vertexMain:`
      palmColor=pigment;
      float phase=dot(instanceMatrix[3].xz,vec2(.41,.17));
      float flex=smoothstep(.65,3.65,length(position.xz-vec2(.51,-.21)));
      transformed.y+=flex*.13*sin(uTime*1.8+phase+position.x*.48);
      palmColor*=1.+.075*cos(phase);
    `,
    fragmentPars:"varying vec3 palmColor;",
    fragmentMain:"outColor=stylize(palmColor, normal, vWorldPosition, 0., shadowMask);"
  });
  const palms=new T.InstancedMesh(palmGeometry(),material,sites.length);
  palms.name="Eastern Wetlands palms";
  palms.castShadow=palms.receiveShadow=true;
  const tree=new T.Object3D();
  sites.forEach(({x,y,z,size,yaw,stretch},i)=>{
    tree.position.set(x,y,z);
    tree.rotation.y=yaw;
    tree.scale.set(size,size*stretch,size);
    tree.updateMatrix();
    palms.setMatrixAt(i,tree.matrix);
    colliders.push({x,z,radius:.51*size});
  });
  return palms;
}
