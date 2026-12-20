import * as T from "three";
import { AREAS, ROADS, RIVER, SHORES, WORLD_SIZE } from "./layout.js";
import { lerp, smoothstep } from "./noise.js";

// Scan the closed splines once, then propagate distance from the waterline.
// Cost scales with grid area, not with the number of coves or islets.
export function shoreField(grid){
  const step=WORLD_SIZE/(grid-1), half=WORLD_SIZE/2;
  const scan=Array.from({length:grid},()=>[]);
  for(const loop of SHORES){
    const curve=new T.CatmullRomCurve3(loop.map(([x,z])=>new T.Vector3(x,0,z)),true);
    const points=curve.getPoints(loop.length*10);
    for(let i=1;i<points.length;i++){
      const a=points[i-1], b=points[i];
      const start=Math.ceil((Math.min(a.z,b.z)+half)/step);
      for(let j=start; j*step-half<Math.max(a.z,b.z); j++){
        const x=lerp(a.x,b.x,(j*step-half-a.z)/(b.z-a.z));
        scan[j].push((x+half)/step);
      }
    }
  }
  const inside=new Uint8Array(grid*grid);
  const distance=new Float32Array(grid*grid).fill(1e4);
  scan.forEach((xs,j)=>{
    xs.sort((a,b)=>a-b);
    for(let k=0;k<xs.length;k+=2) inside.fill(1,j*grid+Math.ceil(xs[k]),j*grid+Math.ceil(xs[k+1]));
  });
  for(let j=1;j<grid-1;j++)for(let i=1;i<grid-1;i++){
    const n=j*grid+i;
    if(inside[n]!==inside[n-1]||inside[n]!==inside[n+1]||inside[n]!==inside[n-grid]||inside[n]!==inside[n+grid]) distance[n]=.5;
  }
  for(const s of [1,-1]){
    for(let j=1;j<grid-1;j++)for(let i=1;i<grid-1;i++){
      const n=s===1?j*grid+i:distance.length-1-(j*grid+i);
      const prev=n-s*grid;
      distance[n]=Math.min(distance[n],distance[n-s]+1,distance[prev]+1,distance[prev-s]+1.4142,distance[prev+s]+1.4142);
    }
  }
  for(let n=0;n<distance.length;n++)distance[n]*=inside[n]?step:-step;
  return distance;
}

function route(knots){
  const curve=new T.CatmullRomCurve3(knots.map(([x,z,y])=>new T.Vector3(x,y,z)));
  return curve.getSpacedPoints(Math.ceil(curve.getLength()/2.3));
}

export function landmarks(){
  const areas=AREAS.map(a=>{
    const [x,z]=a.approach;
    return {...a,y:a.height,direction:{x:-x,z:-z},entrance:{x:a.x+x*(a.radius+1),z:a.z+z*(a.radius+1)}};
  });
  const roads=Object.fromEntries(Object.entries(ROADS).map(([key,knots])=>[key,route(knots)]));
  return {
    spawn:{x:0,z:52}, mountain:{x:-107,z:-124},lighthouse:{x:-156,z:198},
    dock:{x:-198,z:166,dirX:-1,dirZ:0,length:34,width:5},
    areas,paths:Object.values(roads),roads,river:route(RIVER),
    bridge:{a:roads.east.at(-1),b:roads.wetland[0]},
  };
}

// Rasterize a narrow strip along each route. Interpolate at the projection
// onto the nearest segment so steep raw terrain cannot create steps in the road.
export function ribbon(grid,paths,width){
  const step=WORLD_SIZE/(grid-1), half=WORLD_SIZE/2;
  const gap=new Float32Array(grid*grid).fill(width*width);
  const level=new Float32Array(grid*grid);
  for(const path of paths) for(let k=1;k<path.length;k++){
    const a=path[k-1],b=path[k],dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz;
    const i0=Math.floor((half+Math.min(a.x,b.x)-width)/step);
    const i1=Math.ceil((half+Math.max(a.x,b.x)+width)/step);
    const j0=Math.floor((half+Math.min(a.z,b.z)-width)/step);
    const j1=Math.ceil((half+Math.max(a.z,b.z)+width)/step);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const n=j*grid+i,x=i*step-half-a.x,z=j*step-half-a.z;
      const t=Math.max(0,Math.min(1,(x*dx+z*dz)/l2));
      const d=(x-dx*t)**2+(z-dz*t)**2;
      if(d<gap[n]){gap[n]=d;level[n]=lerp(a.y,b.y,t);}
    }
  }
  for(let i=0;i<gap.length;i++) gap[i]=Math.sqrt(gap[i]);
  return {gap,level};
}

// The west stream runs out over two ledges before dropping into the ocean.
export const FALLS=[
  [-144,-79,27],[-161,-76,26],[-182,-59,24],[-204,-54,23],[-207,-32,22],[-207,-19,22],
  [-207,-16,11],[-207,-7,11],[-207,-4,0],[-207,3,0]
];
export function watercourses(features){
  features.cascade=route(FALLS);
  return [features.river,features.cascade];
}

export function carveWater(h,bank,level){
  return lerp(h,level-1.6+3*smoothstep(3.1,6.3,bank),1-smoothstep(6,15,bank));
}
