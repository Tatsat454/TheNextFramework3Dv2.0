import * as T from "three";
import { kit, group, gold, navy, cream, wood, v } from "../post/art.js";
import { TAU } from "../observatory/surfaces.js";

// All actions have a persistent pose and a replayable response. Parts are
// merged by joint so even the orrery and mill gears only need two batches.
export function makeToy(parent,mat,{toy,color}) {
  const root=group(parent,1.38,1.01,-1.08,-.22);
  const base=kit(mat), part=kit(mat);
  const joint=group(root);
  let mode="spin", height=.62;
  const wheel=(r,teeth)=>{
    part.circle(0,0,0,r,.094,gold);
    for(let i=0;i<teeth;i++){
      const a=i*TAU/teeth;
      part.box(-r*Math.sin(a),r*Math.cos(a),0,.135,.239,.146,color,0,0,a);
    }
    for(let i=0;i<3;i++) part.box(0,0,0,r*2,.056,.057,gold,1,0,i*Math.PI/3);
    part.star(0,0,.12,.17);
  };
  base.drum(.06,.63,.12,navy,0,.64,24);
  base.drum(.135,.57,.067,gold,1,.55,24);
  switch(toy){
    case "spool":
      height=.64;
      for(const y of [-.39,.39]) part.drum(y,.49,.11,wood,0,.49,16);
      for(let j=-3;j<4;j++) part.drum(j*.1,.376,.097,color,0,.376,20);
      part.box(0,0,.374,.31,.36,.04,cream,0,0,.54);
      part.star(0,0,.414,.14,gold);
      mode="yaw";
      break;
    case "flower":
      base.drum(.39,.32,.47,color,0,.43,12);
      base.drum(.61,.47,.125,wood,0,.47,12);
      base.rod(v(0,.69,0),v(0,1.23,0),.044,"#519347",0);
      height=1.28;
      for(let i=0;i<8;i++){
        const a=i*TAU/8;
        part.oval(-.252*Math.sin(a),.252*Math.cos(a),0,.119,.225,.085,"#ffb536",0,a);
      }
      part.oval(0,0,.09,.195,.195,.117,wood);
      mode="bloom";
      break;
    case "clock":
      height=.83;
      base.circle(0,height,0,.61,.083);
      base.oval(0,height,0,.592,.592,.066,cream);
      for(let i=0;i<12;i++) base.box(.494*Math.cos(i*TAU/12),height+.494*Math.sin(i*TAU/12),.08,.042,.078,.04,navy);
      part.box(0,.209,.1,.061,.472,.056,navy);
      part.box(-.136,0,.101,.287,.084,.056,color);
      part.oval(0,0,.13,.093,.093,.045,gold);
      break;
    case "radio":
      base.round(0,.59,0,1.28,.88,.61,.119,color);
      base.rod(v(.37,.95,0),v(.63,1.52,0),.026);
      for(let i=0;i<5;i++)base.box(-.47+i*.107,.59,.315,.051,.541,.055,navy);
      base.box(.335,.768,.313,.376,.136,.049,cream,2);
      joint.position.set(.335,0,.355);height=.473;
      part.oval(0,0,0,.154,.154,.084,gold,1);
      part.box(0,.059,.079,.034,.108,.026,navy);
      break;
    case "boat":
      base.drum(.182,.55,.066,"#4ee5ed",2);
      part.box(0,0,0,1.11,.16,.429,color);
      part.rod(v(0,0,0),v(0,1.02,0),.032,wood);
      for(let j=0;j<7;j++)part.box(.235-j*.031,.195+j*.115,0,.408-j*.055,.12,.076,cream);
      part.box(-.168,.949,0,.327,.152,.083,"#ff4a66");
      height=.324; mode="sail";
      break;
    case "orbit":
      height=.871;
      part.circle(0,0,0,.629,.031);
      part.circle(0,0,0,.401,.021);
      part.oval(0,0,0,.235,.235,.235,"#ffb42f",2);
      part.oval(.628,0,0,.154,.154,.154,color);
      part.oval(-.305,.257,0,.109,.109,.109,"#32c4eb");
      break;
    case "cake":
      base.drum(.384,.544,.411,color,0,.544,24);
      base.drum(.596,.55,.143,cream,0,.55,24);
      for(let j=-1;j<=1;j++){
        base.box(j*.29,.832,0,.078,.362,.08,gold);
        part.oval(j*.29,0,0,.072,.131,.069,"#ffcb54",2);
      }
      height=1.142;mode="light";
      break;
    case "rotor":
      height=.945;
      for(let i=0;i<4;i++){
        const a=i*TAU/4;
        part.box(-.41*Math.sin(a),.41*Math.cos(a),0,.245,.651,.079,cream,0,0,a);
        part.box(-.48*Math.sin(a),.48*Math.cos(a),.053,.17,.39,.046,color,0,0,a);
      }
      part.star(0,0,.097,.224);
      break;
    case "gear":
      height=.875; wheel(.528,12);break;
    case "coil":
      height=1.309;
      base.drum(.676,.135,1.11,navy);
      for(let i=0;i<6;i++)base.ring(.324,.293+i*.15,.045,gold);
      part.add(new T.IcosahedronGeometry(.318,1),"#6fe8ff",2,0,0,0);
      mode="bloom";break;
    case "lens":
      height=.93;
      base.circle(0,height,0,.667,.062);
      part.add(new T.IcosahedronGeometry(.49,1),"#ffd466",2,0,0,0);
      for(let i=0;i<6;i++)part.box(0,0,0,.037,1.55,.037,gold,2,0,i*Math.PI/6);
      mode="bloom";break;
  }
  base.finish(root,"Instrument");
  part.finish(joint,"Mechanism");
  let elapsed=10;
  return {root, play(){elapsed=0;}, update(t,dt,lit,reduced){
    elapsed+=dt;
    const pulse=reduced?0:Math.max(0,1-elapsed/1.65);
    const angle=(lit?.63:0)-TAU*pulse*pulse;
    joint.position.y=height;
    if(mode==="bloom") joint.scale.setScalar(lit?1+.13*pulse:.32);
    if(mode==="yaw") joint.rotation.y=angle;
    else if(mode==="light") joint.visible=lit;
    else if(mode==="sail"){
      joint.position.y+=lit?.24+.12*Math.sin(3*t):0;
      joint.rotation.z=lit?.24*Math.sin(3*t):0;
    } else joint.rotation.z=angle+(lit && (toy==="orbit"||toy==="rotor"||toy==="gear")?t*.86:0);
  }};
}
