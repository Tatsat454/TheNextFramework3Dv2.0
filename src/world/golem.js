import { TorusGeometry } from "three";
import { kit, group, gold, navy, cream } from "./post/art.js";

// Sam is a little floating stone postmaster. The face, cap and palms pivot
// independently so he can watch a visitor and salute without sliding his feet.
export function createSam(parent,mat) {
  const root=group(parent,0,2.43,-2.4);
  const head=group(root,0,.72);
  const face=kit(mat), coat=kit(mat);
  const stone="#c6e1e4", ink="#182a43", red="#ed4832", blue="#214d87";
  face.round(0,0,0,1.66,1.26,1.24,.53,stone);
  face.round(0,-.055,.35,1.48,.93,.72,.35,ink);
  face.oval(0,.52,0,.94,.34,.74,blue);
  face.oval(0,.447,.287,.87,.094,.63,navy);
  face.oval(0,.515,.08,.882,.068,.702,gold,1);
  face.oval(0,.662,.685,.219,.213,.068,gold,1);
  face.envelope(0,.668,.763,.26);
  const eyes=group(head,0,.015,.724);
  const pupils=kit(mat);
  for(const s of [-1,1]){
    face.oval(s*.807,-.04,0,.127,.246,.246,gold,1);
    for(let j=0;j<3;j++) face.oval(s*(.97-.024*j),.08-j*.107,0,.233-j*.039,.076,.095,cream,0,s*(.56-.24*j));
    face.oval(s*.472,-.164,.686,.102,.045,.02,"#ff8d82",2);
    pupils.oval(s*.295,0,0,.081,.145,.024,"#89fcff",2);
    pupils.oval(s*.29-.02,.066,.023,.037,.045,.011,"#ffffff",2);
    coat.round(s*.233,-.266,.063,.397,.28,.534,.137,navy);
    coat.oval(s*.233,-.345,.089,.204,.069,.264,gold,1);
  }
  pupils.finish(eyes,"Starlight eyes");
  face.add(new TorusGeometry(.105,.019,6,16,Math.PI),cream,2,0,-.105,.72,0,0,Math.PI);
  face.finish(head,"Sam's postal cap and face");
  coat.round(0,.004,0,.997,.833,.816,.331,blue);
  coat.round(0,.28,0,1.1,.24,.94,.12,red);
  coat.round(.41,.123,-.4,.21,.7,.14,.053,red,0,.57);
  coat.box(0,.044,.401,.125,.944,.048,"#8d4330",0,0,-.985);
  coat.round(-.434,-.092,.32,.457,.377,.307,.087,"#c9753e");
  coat.envelope(-.439,-.066,.48,.29);
  coat.star(.188,.036,.428,.081,gold);
  coat.finish(root,"Mailbag and uniform");
  const arms=[-1,1].map(s=>{
    const arm=group(root,s*.503,.142);
    const a=kit(mat);
    a.oval(s*.14,-.046,0,.217,.179,.2,blue);
    a.oval(s*.245,-.082,.041,.09,.188,.2,gold,1,.97*s*.26);
    a.round(s*.405,-.132,.105,.388,.373,.407,.16,stone);
    a.oval(s*.335,-.018,.253,.085,.12,.098,stone);
    a.finish(arm,"Mittens");
    return arm;
  });
  let joy=0;
  return {
    root,
    greet(){joy=1.65;},
    update(t,dt,position,reduced){
      const wave=Math.min(1,joy*3);
      joy=Math.max(0,joy-dt);
      const beat=reduced?0:Math.sin(2.36*t);
      root.position.y=2.82+beat*.104+(reduced?0:wave*.17);
      const target=Math.atan2(position.x,position.z+2.4);
      const delta=target-root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*6);
      head.rotation.z=.065*beat+wave*.105;
      head.rotation.x=.095+beat*.044+.14*wave;
      eyes.scale.y=reduced?1:Math.min(1,.05+Math.abs(t%3.76-2.3)*11);
      arms[1].rotation.z=.22+.09*beat+wave*(.98+(reduced?0:.36*Math.sin(14*t)));
      arms[0].rotation.z=-.23-.11*beat-wave*.3;
    }
  };
}
