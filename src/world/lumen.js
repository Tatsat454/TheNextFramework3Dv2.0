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

// The positive longitudinal axis points upstream. Mirror the far bank on
// the northern lake so the same shore details follow its reversed bays.
function basin(center,outlet,mirror=1){
  const {x,z}=center;
  const span=Math.hypot(x-outlet.x,z-outlet.z);
  const dx=(x-outlet.x)/span, dz=(z-outlet.z)/span;
  return {
    x,z,y:outlet.y,outlet,radiusX:span-2,radiusZ:10,dx,dz,mirror,
    point(u,v){
      return new T.Vector3(x+dx*u-dz*v*mirror,outlet.y,z+dz*u+dx*v*mirror);
    },
  };
}

export function landmarks(){
  const areas=AREAS.map(a=>{
    const [x,z]=a.approach;
    return {...a,y:a.height,direction:{x:-x,z:-z},entrance:{x:a.x+x*(a.radius+1),z:a.z+z*(a.radius+1)}};
  });
  const roads=Object.fromEntries(Object.entries(ROADS).map(([key,knots])=>[key,route(knots)]));
  // Replace the first 16 units of the river with still water. Keep all
  // downstream samples, including the bridge crossing, exactly in place.
  const course=route(RIVER);
  const source=course[0];
  const river=course.slice(course.findIndex(p=>Math.hypot(p.x-source.x,p.z-source.z)>=15));
  return {
    lake:basin({x:-144,z:-79},{x:-160,z:-79,y:26.25}),
    northLake:basin(source,river[0],-1),
    spawn:{x:0,z:52}, mountain:{x:-107,z:-124},lighthouse:{x:-156,z:198},
    dock:{x:-198,z:166,dirX:-1,dirZ:0,length:34,width:5},
    areas,paths:Object.values(roads),roads,river,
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

// Both the terrain and visible sheets follow this same downhill profile.
// Keep the intervening pool level. A spline through the drops overshoots
// the pool on both sides and dips below sea level at the outlet.
export const FALLS = [
  {x:-207, z:-20, y:22, reach:4.6, bottom:11, width:11.5},
  {x:-207, z:-9, y:11, reach:5.4, bottom:0, width:11.5}
];

export function fallHeight({y,bottom},t) {
  return y - (y-bottom)*t*(.15+.85*t);
}

export function watercourses(features){
  const [upper,lower]=FALLS;
  const lake=features.lake;
  const spring=route([
    [lake.outlet.x,lake.outlet.z,lake.y],[-166,-77,25.8],[-182,-59,24],[-204,-54,23],
    [upper.x,-32,22.2],[upper.x,-24,22.05],[upper.x,upper.z,upper.y]
  ]);
  const pool=[
    new T.Vector3(upper.x,upper.bottom,upper.z+upper.reach),
    new T.Vector3(lower.x,lower.y,lower.z)
  ];
  function descent(drop){
    return Array.from({length:10},(_,i)=>{
      const t=(i+1)/10;
      return new T.Vector3(drop.x,fallHeight(drop,t),drop.z+t*drop.reach);
    });
  }
  features.westRuns=[spring,pool];
  features.cascade=[...spring,...descent(upper),pool[1],...descent(lower),new T.Vector3(lower.x,0,3)];
  return [features.river,features.cascade];
}

export function carveWater(h,bank,level){
  const bed=level-1.6+3*smoothstep(3.1,6.3,bank);
  // Let the submerged channel open into the sea without building a
  // sand ridge across its mouth. Keep both banks on dry land.
  const open=lerp(Math.min(h,bed),bed,smoothstep(0,.8,level));
  return lerp(h,open,1-smoothstep(6,15,bank));
}


// Expand the channel's distance field into an irregular basin. Working on
// the same grid keeps shore foam, vegetation and flight clearance in sync.
export function carveLake(grid,heights,channels,lake){
  const {x,z,y,radiusX:rx,radiusZ:rz}=lake;
  const step=WORLD_SIZE/(grid-1), half=WORLD_SIZE/2;
  const extent=Math.max(rx,rz)+16;
  const start=Math.floor((z+half-extent)/step);
  const left=Math.floor((x+half-extent)/step);
  for(let j=start;j*step-half<=z+extent;j++){
    for(let i=left;i*step-half<=x+extent;i++){
      const n=j*grid+i, dx=i*step-half-x, dz=j*step-half-z;
      const u=(lake.dx*dx+lake.dz*dz)/rx;
      const v=(lake.dx*dz-lake.dz*dx)*lake.mirror/rz;
      const angle=Math.atan2(v,u);
      const edge=rz*(Math.hypot(u,v)-1)
        +1.15*Math.sin(angle*3+.5)+.72*Math.cos(angle*5-.7)+.43*Math.sin(angle*8);
      // Give the downhill side a longer grassy slope back to the plain.
      const downhill=smoothstep(0,2,y-heights[n]);
      if(edge>=12) continue;
      const bank=1-smoothstep(1.6+2.4*downhill,6+6*downhill,edge);
      const bed=y-2.6+2.15*smoothstep(-7,-.8,edge)+1.6*smoothstep(-1,2,edge);
      // Preserve the open outlet where it cuts through the shoreline.
      const outlet=1-smoothstep(4.8,7.5,channels.gap[n]);
      const target=lerp(bed,Math.min(bed,heights[n]),outlet);
      heights[n]=lerp(heights[n],target,bank);
      const gap=Math.max(0,edge+4.75);
      if(gap<channels.gap[n]){
        channels.gap[n]=gap;
        channels.level[n]=y;
      }
    }
  }
}
