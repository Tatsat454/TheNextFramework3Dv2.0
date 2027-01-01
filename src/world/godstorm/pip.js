import * as T from "three";
import { assembly, halo } from "../observatory/surfaces.js";
import { carvedMaterial } from "./sculpt.js";
import { lightning } from "./effects.js";
import { ULT_HIT, SMITE } from "./battle.js";

// Pip is the small thundercloud released from Atlas's breastplate.
export function cloudSprite() {
  const root=new T.Group(),mat=carvedMaterial();
  root.name="Pip";
  const puffs=assembly(mat),face=assembly(mat),crown=assembly(mat);
  function gem(batch,x,y,z,w,h,d,color,kind=0) {
    batch.add(new T.IcosahedronGeometry(1,1).scale(w,h,d),color,kind,x,y,z);
  }
  gem(puffs,0,.18,0,1.04,1,.83,"#fffaff");
  for(const s of [-1,1]) {
    gem(puffs,s*.85,-.14,0,.67,.64,.68,"#e6edff");
    gem(puffs,s*.44,-.47,.02,.73,.54,.69,"#bfcdf6");
    gem(face,s*.36,.02,.794,.135,.226,.083,"#181032");
    gem(face,s*.32,.106,.87,.048,.062,.03,"#ffffff",2);
    gem(face,s*.63,-.22,.67,.145,.074,.094,"#ff918e",2);
    crown.add(new T.ConeGeometry(.2,.63,5),"#ffc031",1,s*.36,1.27,0,0,0,-s*.38);
    puffs.box(s*.13,-1.17,0,.29,.6,.22,"#ffb62c",2,0,-.44);
  }
  face.add(new T.TorusGeometry(.135,.035,5,12,Math.PI),"#30213f",0,0,-.145,.84,0,0,Math.PI);
  crown.add(new T.ConeGeometry(.25,.83,6),"#ffcc4f",1,0,1.39,0);
  crown.add(new T.CylinderGeometry(.55,.47,.22,10),"#ffbc24",1,0,1.05,0);
  puffs.finish(root,"Rain curls");
  const eyes=face.finish(root,"Smile"),tiara=crown.finish(root,"Cinder’s crown");
  const glow=halo(root,0,0,-.1,5,"#ffcb62",.55);
  return {root,pose(t,crowned,charged){
    tiara.visible=crowned;
    eyes.scale.y=t>0 && t%3.1<.11 ? .11 : 1;
    glow.visible=charged;
    mat.uniforms.flare.value=charged?.09+.04*Math.sin(t*6):0;
  }};
}

export function createCompanion(stage) {
  const pip=cloudSprite();
  stage.add(pip.root);
  const forks=["#ffbf48","#7deaff","#ff6847"].map(c=>lightning(stage,c,.27));
  const start=new T.Vector3(),core=new T.Vector3(),side=new T.Vector3();
  const shock=new T.Mesh(new T.TorusGeometry(1,.035,6,64),new T.MeshBasicMaterial({
    color:"#fff2a2",transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  stage.add(shock);
  return function update(b,t,camera,actor,reduced) {
    const p=b.player;
    const ult=b.attack?.kind==="ultimate";
    const final=!!b.last,age=final?b.finish-SMITE+ULT_HIT:ult?b.attack.age:-1;
    const summon=(ult||final) && age>0 && age<1.19;
    pip.root.visible=b.round>0;
    if(!pip.root.visible) {
      shock.visible=false;
      forks.forEach(f=>f.root.visible=false);
      return;
    }
    actor.core.getWorldPosition(core);
    side.setFromMatrixColumn(camera.matrixWorld,0);
    const pos=pip.root.position;
    pos.set(p.x,p.y+10.24+.46*Math.sin(t*3.4),p.z).addScaledVector(side,.63);
    if(summon) {
      start.copy(core);
      start.y+=11;
      pos.lerp(start,T.MathUtils.smoothstep(age,0,.49)*(1-T.MathUtils.smoothstep(age,.9,1.19)));
    }
    pip.root.quaternion.copy(camera.quaternion);
    pip.root.rotateZ(.13*Math.sin(t*3));
    pip.root.scale.setScalar(summon?1.64:b.ultReady?1.04+.07*Math.sin(t*6):.62+.0022*b.storm);
    pip.pose(t,final && b.finish>=SMITE,b.ultReady||summon);
    forks.forEach((f,i)=>{
      f.root.visible=summon && age>.43 && age<1.08 && i<=(final?2:b.round);
      if(f.root.visible) {
        start.copy(pos).addScaledVector(side,(i-1)*5);
        start.y+=i===1?0:15;
        f.draw(start,core,133*i+Math.floor(t*16),reduced?.35:.93);
      }
    });
    shock.visible=summon && age>.62;
    if(shock.visible) {
      shock.position.copy(core);
      shock.quaternion.copy(camera.quaternion);
      shock.scale.setScalar(1+(age-.62)*35);
      shock.material.opacity=Math.max(0,1-(age-.62)*1.77);
    }
  };
}
