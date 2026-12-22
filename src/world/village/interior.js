import * as T from "three";
import { group,kit,cream,gold,navy,wood,v } from "../post/art.js";
import { halo } from "../observatory/surfaces.js";

const dark="#482e36", oak="#bc7042", amber="#ffce84";

// Local Z runs from the workbench window to the island door. The side
// windows and pitched beams give the player something to see on a full orbit.
export function buildHouse(scene,mat,info,hood,timber,plaster) {
  const a=kit(mat);
  const night=hood==="harbor", c=info.color;
  a.box(0,-.22,2.76,10.45,.26,12.97,dark);
  for(let i=0;i<28;i++){
    const j=i-7.5;
    a.box(0,-.077,j*.461,10.25,.15,.453,[oak,"#d18a55","#cf8151"][i%3]);
  }
  a.box(0,2.73,9.06,10.38,5.6,.25,plaster);
  a.box(0,5.68,2.74,10.4,.22,13.2,timber);
  for(let x=-5;x<=5;x++) a.box(x,5.55,2.74,.964,.11,13,oak);
  for(const z of [-3.32,-.3,2.76,5.82,8.83]){
    a.box(0,5.287,z,10.21,.49,.26,dark);
    a.box(0,5.069,z,10.21,.075,.275,oak);
  }
  for(const s of [-1,1]){
    a.box(5*s,2.71,2.73,.239,5.5,12.95,plaster);
    for(let j=0;j<12;j++){
      a.box(4.847*s,.65,-3+j*1.004,.123,1.31,.981,timber);
    }
    for(const y of [.18,1.29,5.13]){
      a.box(s*4.8,y,2.72,.251,.152,12.65,timber);
      a.box(s*3.126,y,8.841,3.59,.152,.251,timber);
    }
    for(const z of [-3.38,-.27,2.76,5.81,8.78]){
      a.box(4.813*s,2.719,z,.265,5.45,.29,timber);
      a.box(4.317*s,4.671,z,1.522,.231,.201,timber,0,0,s*.785);
      a.box(4.668*s,4.147,z,.125,.22,.363,gold,1);
    }
    for(let j=0;j<7;j++)a.box(s*(1.65+j*.5),.66,8.87,.485,1.32,.138,timber);
    const alcove=group(scene,4.83*s,0,4.3,-s*Math.PI/2);
    const view=kit(mat);
    view.box(0,3.052,0,2.563,3.083,.149,timber);
    view.box(0,3.052,.09,2.272,2.82,.1,night?"#42518d":"#8edef1",2);
    view.oval(s*.43,3.76,.14,.264,.264,.053,"#fff1ac",2);
    view.box(0,2.173,.171,2.253,1.068,.045,night?"#236284":"#95c468",2);
    for(let j=0;j<7;j++){
      const x=j*.307-.931;
      if(night){
        view.star(x,3.34+.68*Math.sin(j*4.1),.191,.071);
        view.box(x,2.26+.27*Math.cos(j),.22,.199,.022,.045,"#6ea7e3",2);
      }else{
        view.add(new T.ConeGeometry(.221,.657+.299*Math.cos(j*2),6),j%2?"#438475":"#31685a",0,x,2.778,.194);
      }
    }
    for(let j=-1;j<=1;j++)view.box(j*1.12,3.05,.234,.092,2.899,.078,timber);
    view.box(0,3.273,.239,2.32,.095,.086,timber);
    view.box(0,1.579,.175,2.699,.135,.546,oak);
    view.box(0,4.543,.242,2.682,.127,.21,gold);
    view.finish(alcove,"Side window");
    // A coat hook, a padded bench, and colored rain boots by the front door.
    a.box(3.187*s,.446,8.041,2.446,.166,.921,timber);
    for(const dx of [-.89,.89]){
      a.box(3.187*s+dx,.238,8.041,.19,.45,.792,timber);
      a.rod(v(3.187*s+dx,3.127,8.79),v(3.187*s+dx,3.127,8.416),.053);
      a.oval(3.187*s+dx,3.14,8.419,.083,.083,.083,gold,1);
    }
    a.round(s*3.187,.622,8.036,2.305,.222,.869,.092,c);
    a.box(s*3.187,3.136,8.786,2.465,.37,.149,timber);
    for(const dx of [-.196,.196]){
      a.round(3.79*s+dx,.156,7.151,.347,.31,.621,.071,c);
      a.round(3.79*s+dx,.399,7.28,.337,.499,.335,.061,c);
      a.box(3.79*s+dx,.592,7.28,.356,.088,.346,amber);
    }
    // Repeated wall lamps retain their silhouettes even when viewed edge-on.
    for(const z of [1.25,7.18]){
      const x=4.351*s;
      a.rod(v(4.893*s,4.128,z),v(x,4.128,z),.064,timber,0);
      a.rod(v(x,4.129,z),v(x,3.664,z),.037);
      a.oval(x,3.366,z,.236,.38,.236,"#ffd07e",2);
      for(const y of [3.067,3.683])a.box(x,y,z,.411,.089,.411,gold);
      halo(scene,x,3.39,z,3.67,"#ffa53d",.64);
    }
  }
  a.finish(scene,"Floor, rafters and coat hooks");

  const entry=group(scene,0,0,8.86,Math.PI);
  const door=kit(mat);
  door.round(0,1.953,.074,2.898,4.057,.367,.157,dark);
  door.round(0,1.856,.247,2.526,3.717,.165,.081,night?navy:c);
  door.box(0,2.559,.362,1.724,1.462,.112,timber);
  door.box(0,2.559,.431,1.528,1.276,.056,"#ffd884",2);
  door.box(0,2.559,.484,.111,1.34,.079,timber);
  door.box(0,2.559,.484,1.574,.108,.089,timber);
  door.box(0,.785,.355,1.827,.987,.073,dark);
  door.box(0,.785,.399,1.699,.868,.053,c);
  door.oval(.881,1.556,.446,.137,.137,.137,gold,1);
  door.box(0,.035,1.029,2.687,.067,1.036,navy);
  for(let j=-1;j<=1;j++)door.box(j*.774,.074,1.026,.146,.012,.761,amber);
  door.finish(entry,"Island door");

  // A set of hanging pennants over the entrance.
  const flags=kit(mat);
  for(let i=-4;i<=4;i++){
    const y=4.69+.011*i*i;
    flags.box(i*.7,y,8.02,.576,.682,.043,i%2?c:navy);
    flags.star(i*.7,y,7.98,.166,i%2?cream:gold);
    if(i<4)flags.rod(v(i*.7,y+.29,8),v((i+1)*.7,4.98+.011*(i+1)**2,8),.028,wood,0);
  }
  flags.finish(scene,"Welcome flags");
  return entry;
}
