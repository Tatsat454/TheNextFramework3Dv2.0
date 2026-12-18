import * as T from "three";
import { mulberry32 } from "../noise.js";
import { halo } from "../observatory/surfaces.js";

const white="#fff9cf", gold="#ffb832";
const axis=new T.Vector3(0,1,0);
export function lightning(parent, color=gold, width=.16) {
  const root=new T.Group();
  parent.add(root);
  const scratch=new T.Object3D(), dir=new T.Vector3();
  const count=16;
  const shape=new T.CylinderGeometry(1,1,1,5);
  const make=(color,opacity)=>{
    const m=new T.InstancedMesh(shape,new T.MeshBasicMaterial({color,transparent:true,opacity,
      depthWrite:false,blending:T.AdditiveBlending}),count);
    m.frustumCulled=false;
    root.add(m);
    return m;
  };
  const core=make(white,1), glow=make(color,.28);
  const points=Array.from({length:count+1},()=>new T.Vector3());
  root.visible=false;
  function draw(start,end,seed,alpha=1) {
    root.visible=true;
    const rng=mulberry32(seed);
    const length=Math.min(6.5,start.distanceTo(end)*.101);
    const scale=width*(.6+.4*alpha);
    for(let i=0;i<=count;i++) {
      const p=points[i].lerpVectors(start,end,i/count);
      if(i!==0 && i!==count) {
        p.x+=(rng()-.5)*length;
        p.y+=(rng()-.5)*length*.67;
        p.z+=(rng()-.5)*length;
      }
      if(!i) continue;
      const last=points[i-1];
      dir.subVectors(p,last);
      scratch.position.lerpVectors(last,p,.5);
      scratch.scale.set(scale,dir.length()+scale*.51,scale);
      scratch.quaternion.setFromUnitVectors(axis,dir.normalize());
      scratch.updateMatrix();
      core.setMatrixAt(i-1,scratch.matrix);
      scratch.scale.x=scratch.scale.z=scale*3.35;
      scratch.updateMatrix();
      glow.setMatrixAt(i-1,scratch.matrix);
    }
    core.instanceMatrix.needsUpdate=glow.instanceMatrix.needsUpdate=true;
    glow.material.opacity=alpha*.27;
    core.material.opacity=alpha;
  }
  return {root,draw};
}

export function stormEffects(parent,weapon) {
  const missile=weapon.clone();
  const screenDirection=new T.Vector3(),inverse=new T.Quaternion();
  const normal=new T.Vector3(0,0,1),direction=normal.clone(),source=new T.Vector3(),destination=new T.Vector3();
  const ring=new T.Mesh(new T.RingGeometry(.91,1,60),new T.MeshBasicMaterial({
    color:"#ffe494",side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  parent.add(missile,ring);
  const beam=lightning(parent,gold,.143);
  const channel=lightning(parent,"#ffbf52",.17);
  const fork=lightning(parent,"#998fff",.117);
  const sky=lightning(parent,"#9887ff",.221);
  const flash=halo(parent,0,0,0,15,"#ffae37",.9);
  const rock=new T.Group();
  parent.add(rock);
  const ember=new T.Mesh(new T.DodecahedronGeometry(1.13),new T.MeshBasicMaterial({color:"#ff8940"}));
  rock.add(ember);
  const crust=new T.Mesh(new T.IcosahedronGeometry(1.29,0),new T.MeshBasicMaterial({wireframe:true,color:"#fff5be"}));
  rock.add(crust);
  halo(rock,0,0,0,8,"#ff451b",.94);
  const target=new T.Mesh(new T.RingGeometry(4.93,5.17,64),new T.MeshBasicMaterial({
    color:"#ff775b",side:T.DoubleSide, transparent:true, opacity:.93, depthWrite:false,
  }));
  target.rotation.x=-Math.PI/2;
  const timer=target.clone();
  parent.add(target,timer);
  const rng=mulberry32(7127);
  const shards=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),96);
  shards.frustumCulled=false;
  parent.add(shards);
  const scratch=new T.Object3D();
  const fragments=Array.from({length:96},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}));
  let idx=0;
  function burst(p,color,n=22) {
    for(let i=0;i<n;i++) {
      const j=idx++%fragments.length, f=fragments[j];
      f.p.copy(p);
      f.life=.33+rng()*.86;
      f.size=.17+rng()*(n>33?1.32:.42);
      f.v.set((rng()-.5)*24,rng()*17,(rng()-.5)*22);
      shards.setColorAt(j,new T.Color(i%3?color:white));
    }
    shards.instanceColor.needsUpdate=true;
  }
  const data=[];
  for(let i=0;i<625;i++){
    const x=(rng()-.5)*169,y=rng()*100,z=rng()*127-80;
    data.push(x,y,z,x+.23,y+1.46,z);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(data,3));
  const rain=new T.LineSegments(geometry,new T.LineBasicMaterial({color:"#c4d6ff",transparent:true,opacity:.21,depthWrite:false}));
  parent.add(rain);
  const end=new T.Vector3(), origin=new T.Vector3(), forkStart=new T.Vector3();
  const strike=new T.Vector3();
  let boltTime=0, serial=0, power=1;
  return {
    rock,target,timer,burst,
    reset(){
      boltTime=0;
      missile.visible=ring.visible=false;
      fragments.forEach(f=>f.life=0);
      beam.root.visible=fork.root.visible=sky.root.visible=rock.visible=target.visible=timer.visible=flash.visible=false;
    },
    cast(p,force=1) {
      strike.copy(p);
      power=force;
      boltTime=.34;
      serial++;
      ring.position.copy(strike);
      burst(p,"#ffd350",force>1?32:17);
    },
    gather(hand,strength,t) {
      channel.root.visible=strength>0;
      if(channel.root.visible) {
        origin.copy(hand);
        origin.y+=34;
        origin.x-=4;
        channel.draw(origin,hand,Math.floor(t*14),strength);
      }
    },
    launch(hand,point,charge) {
      source.copy(hand);
      destination.copy(point);
      direction.subVectors(destination,source).normalize();

      missile.scale.setScalar(1.43+charge*.84);
      burst(hand,"#fff195",8);
    },
    update(dt,t,progress,reduced,clear,camera){
      rain.visible=!reduced && clear<1;
      rain.material.opacity=.21*(1-clear);
      rain.position.y=-((t*26)%40);
      boltTime-=dt;
      const seed=serial*477+(reduced?0:Math.floor(t*18));
      missile.visible=beam.root.visible=progress>=0 && progress<1;
      if(missile.visible) {
        missile.position.lerpVectors(source,destination,progress);
        // A shallow arc keeps the silhouette visible even for a straight-ahead shot.
        const length=source.distanceTo(destination);
        const arc=Math.min(6.6,length*.115);
        missile.position.y+=Math.sin(progress*Math.PI)*arc;
        const previous=Math.max(0,progress-15/Math.max(length,1));
        origin.lerpVectors(source,destination,previous);
        origin.y+=Math.sin(previous*Math.PI)*arc;
        screenDirection.subVectors(missile.position,origin).applyQuaternion(inverse.copy(camera.quaternion).invert());
        const roll=Math.atan2(screenDirection.y,screenDirection.x)-.83;
        missile.quaternion.copy(camera.quaternion);
        missile.rotateZ(roll);
        missile.rotateY(-.47);
        beam.draw(origin,missile.position,seed,.73);
      }
      ring.visible=flash.visible=fork.root.visible=boltTime>0;
      if(boltTime>0) {
        const a=Math.min(1,boltTime*4);
        fork.draw(forkStart.copy(strike).addScaledVector(axis,18*power),strike,seed+102,a*.89);
        ring.scale.setScalar((1-boltTime/.34)*10*power);
        ring.material.opacity=a*.81;
        ring.quaternion.setFromUnitVectors(normal,direction);
        flash.position.copy(strike);
        flash.scale.setScalar(power*19);
        flash.material.opacity=a*.93;
      }
      sky.root.visible=!reduced && clear===0 && (t+1.1)%6.4<.22;
      if(sky.root.visible) {
        const x=Math.sin(Math.floor((t+1.1)/6.4)+2)*58;
        sky.draw(origin.set(x+11,74,-67),end.set(x,8,-63),Math.floor(t*14),.8);
      }
      let total=0;
      for(let j=0;j<fragments.length;j++) {
        const f=fragments[j];
        if(f.life<=0) continue;
        f.life-=dt;
        f.v.y-=dt*32;
        f.p.addScaledVector(f.v,dt);
        scratch.position.copy(f.p);
        scratch.rotation.set(t*3+j,t*4,0);
        scratch.scale.setScalar(f.size*Math.min(Math.max(f.life*3,0),1));
        scratch.updateMatrix();
        // Keep stable indices for the independently colored shards.
        shards.setMatrixAt(j,scratch.matrix);
        total=j+1;
      }
      for(let j=0;j<total;j++) if(fragments[j].life<=0) {
        scratch.scale.setScalar(0);
        scratch.updateMatrix();
        shards.setMatrixAt(j,scratch.matrix);
      }
      shards.count=total;
      shards.instanceMatrix.needsUpdate=true;
    },
  };
}
