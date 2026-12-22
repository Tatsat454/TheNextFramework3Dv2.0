import { group, kit, navy, wood, gold, cream } from "./art.js";

// Recess a lit star field behind the moving leaves. Flatten the relief so the
// stars sit between the solid building shell and the closed doors.
export function postalDoors(parent, mat, inside = false) {
  const frame = group(parent);
  frame.name = inside ? "Island door" : "Post office entrance";
  const back = kit(mat);
  if (inside) back.round(0,2.7,.129,5.71,5.65,.667,.336,navy);
  else back.round(0,2.5,5.81,4.22,5.08,1.15,.49,navy);
  back.finish(frame,"Transom");

  const z = inside ? .75 : 6.63;
  const y = inside ? 2.55 : 2.18;
  const w = inside ? 2.28 : 1.69;
  const h = inside ? 4.86 : 4.03;
  const sky = group(frame,0,y,inside ? .49 : 6.41);
  sky.scale.set(w,h/2,.08);
  const stars = kit(mat);
  stars.box(0,0,0,2,2,.1,"#263e77",2);
  for (const side of [-1,1]) {
    stars.box(side*.975,0,.12,.035,2,.1,gold,2);
    stars.star(side*.64,side*.27,.2,.09);
    stars.star(side*.46,-side*.63,.2,.14,"#ffcb58");
  }
  stars.circle(0,0,.24,.39,.018,gold,2);
  stars.star(0,0,.27,.31,cream);
  stars.finish(sky,"North star");

  const leaves = [-1,1].map(side => {
    const hinge = group(frame,side*(w+.04),0,z);
    const leaf = kit(mat);
    leaf.round(-side*w/2,y,0,w,h,inside ? .36 : .233,.1,inside ? wood : "#b73e39");
    leaf.box(-side*w/2,inside ? 3.52 : 2.87,inside ? .19 : .136,w*.78,h*.46,.08,"#ffd78c",2);
    leaf.oval(-side*(w-.22),inside ? 2.04 : 1.57,inside ? .29 : .22,.129,.129,.134,gold,1);
    leaf.finish(hinge,"Door panel").castShadow=true;
    return hinge;
  });
  return {
    frame,
    move(amount) {
      leaves[0].rotation.y = -amount * 1.46;
      leaves[1].rotation.y = amount * 1.46;
    }
  };
}
