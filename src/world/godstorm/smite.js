import * as T from "three";
import { SMITE } from "./battle.js";
import { lightning } from "./effects.js";
import { halo, TAU } from "../observatory/surfaces.js";

const smooth=T.MathUtils.smoothstep;

// Strike the actual altar in world space. Keep all the geometry pooled for replay.
export function createSmite(stage) {
  const root=new T.Group();
  root.name="Olympian thunder";
  root.visible=false;
  stage.add(root);
  const source=new T.Vector3(),foot=new T.Vector3();
  const bolts=Array.from({length:6},(_,i)=>lightning(root,i%2?"#ffa528":"#a4caff",i?.17:.42));
  const rings=[0,1,2].map(i=>{
    const ring=new T.Mesh(new T.RingGeometry(i?.981:.93,1,96),new T.MeshBasicMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:i?"#ffbe55":"#fffcce"
    }));
    ring.rotation.x=-Math.PI*.5;
    root.add(ring);
    return ring;
  });
  const bloom=halo(root,0,0,0,32,"#ffb63f",.78);
  return function update(b,reduced) {
    const t=b.finish-SMITE;
    root.visible=!reduced && b.phase==="finale" && t>=0 && t<1.61;
    if(!root.visible) return;
    const target=b.last;
    root.position.set(target.x,target.y,target.z);
    const strike=Math.floor(t*13);
    bolts.forEach((bolt,i)=>{
      const age=t-(i?.38+i*.068:0);
      bolt.root.visible=age>=0 && age<.68;
      if(!bolt.root.visible) return;
      const a=TAU*i/5, radius=i?target.size*9:0;
      foot.set(Math.sin(a)*radius,.2,Math.cos(a)*radius);
      source.set(foot.x*1.45,84,foot.z*1.45);
      bolt.draw(source,foot,113*i+strike,1-smooth(age,.17,.68));
    });
    rings.forEach((ring,i)=>{
      const age=t-[.03,.21,.72][i];
      ring.visible=age>0 && age<.86;
      if(!ring.visible) return;
      ring.scale.setScalar(2+age*84);
      ring.position.y=.62+age*(i===1?12:2);
      ring.material.opacity=1-smooth(age,.06,.83);
    });
    bloom.position.y=target.size*11;
    bloom.scale.setScalar(30+22*smooth(t,.22,.78));
    bloom.material.opacity=.69*(1-smooth(t,.28,1.11));
  };
}
