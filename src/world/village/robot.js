import * as T from "three";
import { group, kit, gold, cream, navy, wood, v } from "../post/art.js";

// Local +Z is the face. Keep the silhouette, hat and face on separate joints
// so a little tilt, blink or wave is readable even from across the room.
export function makeRobot(parent, mat, color, variant, neighborhood) {
  const root=group(parent), torso=group(root), head=group(torso,0,1.47,0);
  const shell=kit(mat);
  shell.round(0,.73,0,.98,.92,.73,.24,color);
  shell.round(0,.73,.31,.76,.57,.18,.12,cream);
  shell.star(0,.75,.423,.18,gold,1);
  shell.drum(1.14,.245,.38,navy,0,.245,12);
  for(const s of [-1,1]){
    shell.round(.284*s,.21,.03,.448,.37,.57,.14,navy);
    shell.round(.284*s,.24,.17,.454,.21,.31,.082,color);
  }
  shell.finish(torso,"Enamel and boots");
  const helmet=kit(mat);
  helmet.round(0,.23,0,1.51,1.12,1.03,.31,cream);
  helmet.round(0,.21,.32,1.38,.91,.58,.28,color);
  helmet.round(0,.214,.451,1.27,.786,.428,.211,"#091633");
  for(const s of [-1,1]){
    helmet.round(s*.767,.21,0,.185,.49,.499,.08,gold,1);
    helmet.round(s*.429,.056,.663,.14,.054,.024,.012,"#ff7762",2);
  }
  if(neighborhood==="harbor"){
    // Diver's bubble, porthole bolts and striped watch cap.
    helmet.circle(0,.206,.631,.621,.054,gold,1);
    helmet.drum(.842,.535,.181,navy,0,.56,16);
    helmet.drum(.977,.54,.107,cream,0,.42,16);
    helmet.star(0,.887,.573,.115);
    if(variant%2)helmet.add(new T.DodecahedronGeometry(.156),color,0,0,1.1,0);
  } else if(neighborhood==="fields"){
    // Mill hands have amber optics and little brass wind vanes.
    for(const s of [-1,1]){
      helmet.circle(.26*s,.246,.674,.227,.026,gold,1);
      helmet.rod(v(s*.57,.51,0),v(s*.773,1.03,0),.049);
      helmet.round(s*.79,1.059,0,.53,.191,.14,.069,color,0,s*.38);
    }
    helmet.drum(.777,.568,.142,wood,0,.425,12);
  } else switch(variant%4) {
    case 0:
      helmet.drum(.806,.51,.12,color);
      helmet.drum(.923,.39,.199,color,0,.27,12);
      helmet.add(new T.IcosahedronGeometry(.11),gold,1,0,1.062,0);
      break;
    case 1:
      for(const s of [-1,1]) helmet.round(s*.45,.941,0,.24,.78,.26,.116,color,0,-s*.28);
      break;
    case 2:
      helmet.drum(.778,.705,.114,gold);
      helmet.drum(.934,.499,.28,color,0,.37,10);
      helmet.circle(0,.931,.488,.12,.033);
      break;
    case 3:
      helmet.rod(v(0,.68,0),v(.17,1.183,0),.055,navy);
      helmet.add(new T.DodecahedronGeometry(.166),color,2,.17,1.21,0);
  }
  helmet.finish(head,"Helmet");
  const eyes=group(head,0,.255,.67);
  const face=kit(mat);
  for(const s of [-1,1]) face.round(s*.259,0,0,.142,.306,.059,.048,neighborhood==="fields"?"#ffcb50":"#71fff2",2);
  face.finish(eyes,"Eyes");
  const arms=[-1,1].map(s=>{
    const arm=group(torso,s*.53,.99,0);
    const hand=kit(mat);
    hand.rod(v(0,0,0),v(s*.13,-.405,.08),.106,navy,0);
    hand.round(s*.138,-.393,.093,.32,.46,.37,.136,cream);
    hand.round(s*.14,-.578,.11,.297,.18,.307,.067,color);
    hand.finish(arm,"Mitten");
    return arm;
  });
  let wave=0;
  return {
    root,
    wave(){ wave=1.55; },
    update(t,dt,look,reduced) {
      wave=Math.max(0,wave-dt);
      const w=reduced?0:Math.min(1,wave*4,(1.55-wave)*7);
      const phase=t*2.5+variant;
      head.rotation.y=T.MathUtils.clamp(look,-.98,.98);
      head.rotation.z=reduced?0:.055*Math.sin(phase*.55)+w*.17;
      torso.position.y=reduced?0:.043*Math.sin(phase)+w*.18*Math.abs(Math.sin(phase*2));
      eyes.scale.y=reduced?1:Math.min(1,.07+Math.abs(Math.sin(t*.86+variant)) * 16);
      arms[0].rotation.z=-.2-w*.42;
      arms[1].rotation.z=.21+w*(2.06+.38*Math.sin(phase*6));
    }
  };
}
