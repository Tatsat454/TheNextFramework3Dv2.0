import * as T from "three";
import { buildCar } from "../vehicle.js";
import { halo, radialLight } from "../observatory/surfaces.js";
import { ghostMaterial, GOLD, SPIRIT } from "./materials.js";
import { frame } from "./course.js";
import { makeFrame } from "./scene.js";

const f=makeFrame(), basis=new T.Matrix4(), left=new T.Vector3(), turn=new T.Quaternion(), euler=new T.Euler();

// Everything on the road is drawn from {s,x,h,vx,v}. A remote player only has to send those.
export function place(object,pose,offset=0){
  frame(pose.s,f);
  object.position.copy(f.pos).addScaledVector(f.right,pose.x+offset).addScaledVector(f.up,pose.h);
  basis.makeBasis(left.copy(f.right).negate(),f.up,f.tangent);
  object.quaternion.setFromRotationMatrix(basis);
  const slide=pose.vx/Math.max(20,pose.v);
  object.quaternion.multiply(turn.setFromEuler(euler.set(pose.h>0?-.16+pose.h*.012:0,-slide*1.15,slide*.42,"YXZ")));
}

export function playerKart(scene){
  const {root,body,wheels}=buildCar();
  root.scale.setScalar(1.06);
  const shadow=new T.Mesh(new T.PlaneGeometry(4.6,6).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:radialLight(),color:0x02030c,transparent:true,opacity:.9,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  const under=new T.Mesh(new T.PlaneGeometry(9,11).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:radialLight(),color:GOLD,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-3}));
  const flames=[-1,1].map(side=>{
    const mesh=new T.Mesh(new T.ConeGeometry(.3,2.6,8,1,true).rotateX(-Math.PI/2).translate(0,0,-1.3),
      new T.MeshBasicMaterial({color:new T.Color(SPIRIT).multiplyScalar(1.7),transparent:true,opacity:.9,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
    mesh.position.set(side*.58,.78,-1.7);
    body.add(mesh);
    return mesh;
  });
  const flare=halo(root,0,.95,-1.9,4.5,SPIRIT,0);
  scene.add(root,shadow,under);
  let spin=0;
  return {
    root,
    update(pose,dt,t){
      place(root,pose);
      place(shadow,{...pose,h:.04,vx:0});
      place(under,{...pose,h:.05,vx:0});
      shadow.material.opacity=.9/(1+pose.h*.5);
      under.material.opacity+=((pose.on?.24:0)-under.material.opacity)*Math.min(1,dt*9);
      spin+=pose.v*dt/.52;
      for(const wheel of wheels){
        wheel.spin.rotation.x=spin%6.283;
        if(wheel.front) wheel.steer.rotation.y=-pose.steer*.4;
      }
      body.position.y=Math.sin(t*37)*.012*Math.min(1,pose.v/30);
      body.rotation.z=pose.steer*.075;
      body.rotation.x=pose.boosting?-.05:0;
      const push=pose.boosting?1:pose.surge>0?.7:0;
      for(const flame of flames){
        flame.visible=push>0;
        flame.scale.set(1,1,push*(.8+.35*Math.sin(t*61+flame.position.x*9)));
      }
      flare.material.opacity+=((push*.75)-flare.material.opacity)*Math.min(1,dt*12);
    }
  };
}

function label(name,color){
  const c=document.createElement("canvas");
  c.width=256;c.height=64;
  const g=c.getContext("2d");
  g.font='900 38px Nunito,sans-serif';
  g.textAlign="center";g.textBaseline="middle";
  g.lineWidth=9;g.strokeStyle="#0b1030cc";g.strokeText(name,128,33,244);
  g.fillStyle=color;g.fillText(name,128,33,244);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}));
  sprite.scale.set(5.2,1.3,1);
  sprite.position.y=3.5;
  return sprite;
}

export function spiritKart(scene,{name,color}){
  const {root,body}=buildCar(), skin=ghostMaterial(color), old=new Set();
  root.traverse(o=>{
    if(!o.isMesh) return;
    old.add(o.material);
    o.visible=!o.material.blending || o.material.blending===T.NormalBlending;
    o.material=skin;
    o.renderOrder=3;
  });
  for(const m of old) m.dispose();
  const tag=label(name,color);
  root.add(tag);
  scene.add(root);
  return {
    root,
    update(pose,offset,distance,behind=false){
      place(root,pose,offset);
      body.rotation.z=(pose.steer||0)*.075;
      // Step aside visually when the player drives through.
      const a=T.MathUtils.smoothstep(distance,2,9);
      skin.uniforms.alpha.value=(.15+.85*a)*(behind?.12:1);
      tag.material.opacity=behind?0:T.MathUtils.smoothstep(distance,7,16);
    },
    dispose(){
      scene.remove(root);
      root.traverse(o=>{if(o.isMesh) o.geometry.dispose();});
      skin.dispose();tag.material.map.dispose();tag.material.dispose();
    }
  };
}

// Each tail light leaves a thin ribbon. Gold while holding the light, blue on boost.
export function trail(scene,length=30){
  const position=new Float32Array(length*4*3), tint=new Float32Array(length*4*3), index=[];
  for(let i=1;i<length;i++) for(const o of [0,2]){const p=(i-1)*4+o,q=i*4+o;index.push(p,p+1,q,p+1,q+1,q);}
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(position,3));
  g.setAttribute("color",new T.BufferAttribute(tint,3));
  g.setIndex(index);
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
  mesh.frustumCulled=false;
  scene.add(mesh);
  const gold=new T.Color("#ff8a2e"),blue=new T.Color("#2fc4ff"),red=new T.Color("#b81e14");
  let history=[];
  return {
    clear(){history=[];mesh.visible=false;},
    update(pose){
      mesh.visible=true;
      if(!history.length || pose.s-history[0].s>.9) history.unshift({s:pose.s,x:pose.x,h:pose.h,c:pose.boosting||pose.surge>0?blue:pose.on?gold:red});
      history.length=Math.min(history.length,length);
      for(let i=0;i<length;i++){
        const p=i?history[Math.min(i,history.length-1)]:{...pose,c:history[0].c};
        frame(p.s-1.75,f);
        const fade=(1-i/length)**1.6, w=.05+.13*fade, y=p.h+.72;
        [-.74-w,-.74+w,.74-w,.74+w].forEach((side,j)=>{
          const k=(i*4+j)*3, x=p.x+side;
          position[k]=f.pos.x+f.right.x*x+f.up.x*y;
          position[k+1]=f.pos.y+f.right.y*x+f.up.y*y;
          position[k+2]=f.pos.z+f.right.z*x+f.up.z*y;
          tint[k]=p.c.r*fade;tint[k+1]=p.c.g*fade;tint[k+2]=p.c.b*fade;
        });
      }
      g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
    }
  };
}

// One pool for sparks, collected light and the finish fireworks.
export function sparks(scene,count=420){
  const position=new Float32Array(count*3).fill(-9999), tint=new Float32Array(count*3), speed=new Float32Array(count*3);
  const life=new Float32Array(count), base=new Float32Array(count*3), fall=new Float32Array(count);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(position,3));
  g.setAttribute("color",new T.BufferAttribute(tint,3));
  const points=new T.Points(g,new T.PointsMaterial({size:.62,map:radialLight(),vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  points.frustumCulled=false;
  scene.add(points);
  let next=0;
  const v=new T.Vector3(), c=new T.Color();
  return {
    emit(at,color,n,power,{gravity=16,drift=null,time=.6}={}){
      c.set(color);
      for(let i=0;i<n;i++){
        const k=next*3;
        v.randomDirection().multiplyScalar(power*(.4+.6*Math.random()));
        if(drift) v.add(drift);
        position.set([at.x,at.y,at.z],k);speed.set([v.x,v.y,v.z],k);
        base.set([c.r*2,c.g*2,c.b*2],k);
        life[next]=time*(.6+.7*Math.random());fall[next]=gravity;
        next=(next+1)%count;
      }
    },
    update(dt){
      for(let i=0;i<count;i++){
        const k=i*3;
        if(life[i]<=0) continue;
        life[i]-=dt;
        if(life[i]<=0){position[k+1]=-9999;continue;}
        speed[k+1]-=fall[i]*dt;
        for(let j=0;j<3;j++){position[k+j]+=speed[k+j]*dt;tint[k+j]=base[k+j]*Math.min(1,life[i]*2.4);}
      }
      g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
    }
  };
}

// Streaks fixed to the camera. They only show at boost pace.
export function streaks(camera,count=70){
  const g=new T.PlaneGeometry(.022,1).rotateX(-Math.PI/2);
  const seed=new Float32Array(count*3);
  for(let i=0;i<count;i++) seed.set([Math.random(),Math.random(),Math.random()],i*3);
  g.setAttribute("seed",new T.InstancedBufferAttribute(seed,3));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    uniforms:{t:{value:0},power:{value:0}},
    vertexShader:`attribute vec3 seed;uniform float t,power;varying float a;
      void main(){
        float ang=seed.x*6.2832,r=2.6+seed.y*3.6,z=fract(seed.z+t*(1.4+seed.y));
        vec3 q=vec3(cos(ang)*r+position.x*(1.+2.*power),sin(ang)*r*.8+position.y,mix(-34.,2.,z)+position.z*(3.+7.*power));
        a=smoothstep(0.,.3,z)*(1.-smoothstep(.8,1.,z));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`uniform float power;varying float a;void main(){gl_FragColor=vec4(vec3(.75,.93,1.25)*a*power*.62,1.);}`
  });
  const mesh=new T.InstancedMesh(g,mat,count);
  mesh.frustumCulled=false;mesh.renderOrder=9;
  camera.add(mesh);
  return {update(dt,power){mat.uniforms.t.value+=dt;mat.uniforms.power.value+=(power-mat.uniforms.power.value)*Math.min(1,dt*7);mesh.visible=mat.uniforms.power.value>.02;}};
}
