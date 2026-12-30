import * as T from "three";
import { air, lit, shine, texture, dice, noise3, texturesReady } from "./air.js";
import { createLand, roadsNear, crowded, M } from "./land.js";
import { cover } from "./track.js";
import { createSky, EYE } from "./sky.js";
import { createRoads } from "./road.js";
import { createWater, createCrystals, createArcs, createSigns, hot } from "./kit.js";
import { PLACES } from "./places.js";

// Assembles the race world in named steps, so a loading screen can show each
// one, then runs its weather, light and machinery every frame.
export function createWorld(scene){
  const land=createLand(scene), w={scene,lands:land.lands,ground:land.ground,spin:[],ships:[],riderRings:[],vines:[],guards:[],groves:[],
    blocked:(x,z,r,y0,y1)=>roadsNear(x,z,r).some(p=>p[1]>y0&&p[1]<y1),
    crystals:createCrystals(scene),arcs:createArcs(scene),signs:createSigns(scene),water:createWater(scene),
    glowMat:(color,k)=>new T.MeshBasicMaterial({color:hot(color,k)}),
    windMat:shine({haze:.4,uniforms:{},surface:"float k=fract(vUv.x*3.-uT*1.2);c=vec3(.35,1.5,1.7)*(.25+1.5*smoothstep(.55,1.,k))*smoothstep(.2,.6,uStorm+.12);"}),
    islet(x,y,z,k,seed){
      const def={id:"islet",x,z,rx:58*k,rz:50*k,y,deep:86*k,hills:4*k,seed:seed*7+200,ground:[]},own=land.shape(def),mesh=new T.Mesh(land.islandGeometry(own,{rings:9,under:9,sides:60}),land.ground);
      mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const r=dice(seed+70);
      for(let i=0;i<9;i++){const a=r()*6.283,d=r.between(.5,.86)*own.edge(x+Math.cos(a),z+Math.sin(a));w.groves.push([x+Math.cos(a)*d,own.height(x+Math.cos(a)*d,z+Math.sin(a)*d)-.2,z+Math.sin(a)*d,r.between(.7,1.2),r()*6.283,r()<.6]);}
    },
    pillar(x,top,z,R,seed){
      const g=new T.CylinderGeometry(1,1,1,18,34),p=g.attributes.position,r=dice(seed*17);
      for(let i=0;i<p.count;i++){
        const t=p.getY(i)+.5,a=Math.atan2(p.getZ(i),p.getX(i)),flat=Math.hypot(p.getX(i),p.getZ(i)),y=-126+t*(top+126);
        const k=R*(1.35-.5*t+.22*Math.sin(t*9+seed)+.26*noise3(Math.cos(a)*1.6+seed,y*.055,Math.sin(a)*1.6)+.12*noise3(Math.cos(a)*5,y*.16+seed,Math.sin(a)*5))*(t>.985?.86:1);
        p.setXYZ(i,Math.cos(a)*k*Math.min(1,flat),y+(flat<.5?.8:0),Math.sin(a)*k*Math.min(1,flat));
      }
      g.computeVertexNormals();g.setAttribute("top",new T.Float32BufferAttribute(Float32Array.from({length:p.count},(_,i)=>p.getY(i)>top-3?1:.6),1));
      const mesh=new T.Mesh(g,land.ground);mesh.position.set(x,0,z);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
      for(let i=0;i<4;i++){const a=r()*6.283,d=R*.5*r();w.groves.push([x+Math.cos(a)*d,top-.2,z+Math.sin(a)*d,r.between(.55,.95),r()*6.283,r()<.4]);}
    }
  };
  const sun=new T.DirectionalLight("#ffc890",3.6), hemi=new T.HemisphereLight("#a79cff","#8a5a50",1.55), RANGE=92;
  scene.add(sun,sun.target,hemi);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0005;sun.shadow.normalBias=.35;sun.shadow.radius=2.2;
  Object.assign(sun.shadow.camera,{left:-RANGE,right:RANGE,top:RANGE,bottom:-RANGE,near:20,far:760});
  let sky,roads;
  const names=["Raising the skyport island","Stacking the cliffs","Setting out the leap","Growing the temple hill","Floating the landing","Filling the lagoon","Crowning the falls","Founding the citadel","Anchoring the coil","Scattering the archipelago"];
  const steps=land.steps.map((run,i)=>({name:names[i]??"Growing islands",run}));
  steps.push({name:"Laying the road",run(){roads=w.roads=createRoads(scene);}});
  for(const [name,build] of PLACES) steps.push({name,run(){build(w);}});
  steps.push({name:"Gathering the storm",run(){
    const m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0);
    for(const pink of [true,false]) land.place(w.groves.filter(g=>g[5]===pink).map(([x,y,z,k,yaw])=>m.clone().compose(new T.Vector3(x,y,z),q.setFromAxisAngle(up,yaw),new T.Vector3(k,k,k))),land.kinds[pink?"pink":"green"][1],land.leaf);
    land.place(w.vines.map(v=>v.clone().multiply(m.makeScale(1.5,1.7,1.5))),land.kinds.vine[0],land.leaf,{cast:false});
    w.crystals.finish();w.arcs.finish();w.signs.finish();w.water.finish();
    sky=w.sky=createSky(scene,(x,y,z,s)=>crowded(x,y,z,s));
  }});

  const warm=new T.Color("#ffc890"), pale=new T.Color("#8f9cff"), day=new T.Color("#bcb2ff"), night=new T.Color("#5a5fae"), low=new T.Color("#8a5a50"), deep=new T.Color("#2a2347"), look=new T.Vector3(), side=new T.Vector3(), rise=new T.Vector3();
  w.steps=steps;
  w.ready=texturesReady;
  w.light={sun,hemi};
  w.shadows=size=>{ if(sun.shadow.mapSize.x!==size){sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null;} };
  // storm: where the weather should be heading. gust: metres a second across the road.
  w.update=(dt,camera,focus,{storm=0,gust=0,wind=null,racer=null,tick=0,cheer=.35,reduced=false,snap=false}={})=>{
    air.uT.value+=dt;
    const s=air.uStorm.value+=(storm-air.uStorm.value)*(snap?1:1-Math.exp(-dt*.28));
    air.uGust.value+=(gust-air.uGust.value)*(snap?1:1-Math.exp(-dt*5));
    air.uRain.value=T.MathUtils.clamp((s-.3)*1.45,0,1)*(1-(racer?cover(racer.road,racer.s):0));
    if(wind) sky.near.side.value.copy(wind);
    // The shadow box walks with the kart in whole texels, so edges never crawl.
    const step=RANGE*2/sun.shadow.mapSize.x;look.copy(air.uSun.value);side.set(0,1,0).cross(look).normalize();rise.crossVectors(look,side);
    const a=Math.round(focus.dot(side)/step)*step,b=Math.round(focus.dot(rise)/step)*step,c=focus.dot(look);
    sun.target.position.set(0,0,0).addScaledVector(side,a).addScaledVector(rise,b).addScaledVector(look,c);
    sun.position.copy(sun.target.position).addScaledVector(look,380);
    sun.color.lerpColors(warm,pale,s*.72);sun.intensity=T.MathUtils.lerp(3.9,1.0,s);
    hemi.color.lerpColors(day,night,s);hemi.groundColor.lerpColors(low,deep,s);hemi.intensity=T.MathUtils.lerp(1.95,1.75,s);
    for(const [mesh,speed] of w.spin) mesh.rotateZ(dt*speed*(1+s));
    w.ships.forEach((o,i)=>{const t=air.uT.value*(i<1?.0:.05)+i;o.g.position.set(o.x+(i?Math.sin(t*.7)*38:0),o.y+Math.sin(air.uT.value*.5+i*2)*1.6,o.z+(i?Math.cos(t*.7)*38:0));o.g.rotation.set(Math.sin(air.uT.value*.4+i)*.02,o.yaw-(i?t*.7:0),Math.sin(air.uT.value*.6+i)*.03);});
    if(w.cheer) w.cheer.value+=(cheer-w.cheer.value)*Math.min(1,dt*3);
    // From far down the course the bots in the stands are smaller than a pixel.
    for(const fans of w.fans??[]) fans.visible=camera.position.distanceToSquared(fans.userData.middle)<360*360;
    if(racer) roads.update(racer,tick);
    return sky.update(dt,camera,{reduced});
  };
  return w;
}
