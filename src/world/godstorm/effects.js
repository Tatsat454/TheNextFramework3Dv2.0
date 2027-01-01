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
  const normal=new T.Vector3(0,0,1),facing=normal.clone();
  // Bolts overlap when Zeus throws fast, so each one in the air owns a slot.
  const missiles=Array.from({length:6},()=>{
    const mesh=weapon.clone();
    mesh.visible=false;
    parent.add(mesh);
    return {mesh,bolt:null,source:new T.Vector3(),target:new T.Vector3(),direction:normal.clone(),trail:lightning(parent,gold,.143)};
  });
  const ring=new T.Mesh(new T.RingGeometry(.91,1,60),new T.MeshBasicMaterial({
    color:"#ffe494",side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  parent.add(ring);
  const channel=lightning(parent,"#ffbf52",.17);
  const fork=lightning(parent,"#998fff",.117);
  const sky=lightning(parent,"#9887ff",.221);
  const flash=halo(parent,0,0,0,15,"#ffae37",.9);
  const rng=mulberry32(7127);
  const shards=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),220);
  shards.frustumCulled=false;
  parent.add(shards);
  const scratch=new T.Object3D();
  const fragments=Array.from({length:220},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}));
  let idx=0;
  function burst(p,color,n=22,element="") {
    for(let i=0;i<n;i++) {
      const j=idx++%fragments.length, f=fragments[j];
      f.p.copy(p);
      f.life=.33+rng()*.86;
      f.size=.17+rng()*(n>33?1.32:.42);
      f.v.set((rng()-.5)*24,rng()*17,(rng()-.5)*22);
      f.stretch=1;
      let tint=i%3?color:white;
      if(element==="Cinder") {
        f.v.y+=9+rng()*17;
        f.stretch=2.1;
        tint=i%3?"#ff632c":"#ffdf69";
      } else if(element==="Atlas") {
        f.size*=1.7;
        f.v.y*=.42;
        tint=i%4?"#86768f":color;
      } else if(element==="Rime") {
        f.stretch=3.8;
        f.v.multiplyScalar(1.7);
        f.size*=.61;
      }
      shards.setColorAt(j,new T.Color(tint));
    }
    shards.instanceColor.needsUpdate=true;
  }
  // Streaks follow the actual displacement, including altitude and boundary clamps.
  const wake=new T.Group(),tail=new T.Vector3(),directionWake=new T.Vector3();
  const streaks=Array.from({length:6},(_,i)=>{
    const mesh=new T.Mesh(new T.CylinderGeometry(.035,.18,1,5),new T.MeshBasicMaterial({
      transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false,color:i%2?"#fff8ce":"#83edff"
    }));
    wake.add(mesh);
    return mesh;
  });
  parent.add(wake);
  let lastDash=null;
  const end=new T.Vector3(), origin=new T.Vector3(), forkStart=new T.Vector3();
  const strike=new T.Vector3();
  let boltTime=0, serial=0, power=1;
  return {
    burst,
    reset(){
      boltTime=0;
      ring.visible=false;
      for(const m of missiles) { m.bolt=null;m.mesh.visible=m.trail.root.visible=false; }
      fragments.forEach(f=>f.life=0);
      fork.root.visible=sky.root.visible=flash.visible=false;
    },
    cast(p,force=1) {
      strike.copy(p);
      power=force;
      boltTime=.34;
      serial++;
      ring.position.copy(strike);
      burst(p,"#ffd350",force>1?32:force<.8?6:14);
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
    launch(bolt,hand,point,charge) {
      const m=missiles.find(a=>!a.bolt)||missiles.reduce((a,c)=>a.bolt.age>c.bolt.age?a:c);
      m.bolt=bolt;
      m.source.copy(hand);
      m.target.copy(point);
      m.direction.subVectors(m.target,m.source).normalize();
      facing.copy(m.direction);
      // The held bolt is scaled to zero at release. Read the hand's orientation
      // and local grip separately to avoid decomposing a singular world matrix.
      weapon.parent.getWorldQuaternion(m.mesh.quaternion);
      m.mesh.quaternion.multiply(weapon.quaternion);
      m.mesh.scale.setScalar(1.3+charge*.84);
      burst(hand,"#fff195",3);
    },
    update(dt,t,bolts,reduced,clear,dash,player){
      wake.visible=!!dash && !reduced;
      if(wake.visible) {
        if(dash!==lastDash) tail.copy(player);
        origin.copy(player);
        directionWake.subVectors(tail,origin);
        const length=directionWake.length();
        if(length>.001) wake.quaternion.setFromUnitVectors(axis,directionWake.normalize());
        wake.position.lerpVectors(origin,tail,.5);
        wake.position.y+=2;
        streaks.forEach((m,i)=>{
          const theta=i*Math.PI/3;
          m.position.set(Math.sin(theta)*2.43,0,Math.cos(theta)*2.43);
          m.scale.y=length*(.72+.24*(i%2));
          m.material.opacity=(dash.perfect?1:.73)*Math.max(0,Math.min(1,(.34-dash.age)*12));
        });
      }
      lastDash=dash;
      boltTime-=dt;
      const seed=serial*477+(reduced?0:Math.floor(t*18));
      missiles.forEach((m,i)=>{
        const u=m.bolt?m.bolt.age/m.bolt.travel:1;
        if(u>=1 || !bolts.includes(m.bolt)) m.bolt=null;
        m.mesh.visible=m.trail.root.visible=!!m.bolt;
        if(!m.bolt) return;
        // Follow a moving orb, so the bolt always meets what it was thrown at.
        if(m.bolt.shot?.shape==="orb") m.target.set(m.bolt.shot.x,m.bolt.shot.y,m.bolt.shot.z);
        m.mesh.position.lerpVectors(m.source,m.target,Math.max(0,u));
        const tail=Math.min(15,m.source.distanceTo(m.mesh.position));
        origin.copy(m.mesh.position).addScaledVector(m.direction,-tail);
        m.trail.draw(origin,m.mesh.position,seed+i*31,m.bolt.strong?1:.73);
      });
      ring.visible=flash.visible=fork.root.visible=boltTime>0;
      if(boltTime>0) {
        const a=Math.min(1,boltTime*4);
        fork.draw(forkStart.copy(strike).addScaledVector(axis,18*power),strike,seed+102,a*.89);
        ring.scale.setScalar((1-boltTime/.34)*10*power);
        ring.material.opacity=a*.81;
        ring.quaternion.setFromUnitVectors(normal,facing);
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
        scratch.scale.y*=f.stretch;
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
