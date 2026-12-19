import * as T from "three";
import { assembly, halo, radialLight, TAU } from "../observatory/surfaces.js";
import { group, kit, paint, gold, navy, cream, wood, print, textSign, insignia, v } from "./art.js";
import { mulberry32 } from "../noise.js";
import { createSam } from "../golem.js";
import { stations } from "../socials.js";

function sky(scene,mat,rng) {
  const sky=new T.Mesh(new T.SphereGeometry(66,48,24),new T.ShaderMaterial({
    side:T.BackSide,
    vertexShader:`varying vec3 p;
      void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;
      void main(){
        float h=p.y+.92*sin(p.x*.3);
        vec3 base=mix(vec3(1.,.34,.16),vec3(.29,.13,.49),smoothstep(-9.,5.,h));
        base=mix(base,vec3(.023,.083,.33),smoothstep(2.,15.,h));
        base=mix(base,vec3(.006,.01,.078),smoothstep(14.,37.,h));
        float mist=sin(p.x*.14+p.y*.17)+.34*sin(p.x*.27-p.y*.34);
        base+=vec3(.013,.12,.21)*exp(-abs(p.y-19.-mist*4.)*.3);
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }`
  }));
  scene.add(sky);
  const a=kit(mat);
  for(let i=0;i<1050;i++){
    const yaw=rng()*TAU, y=rng()*46-1, d=39;
    const x=Math.sin(yaw)*d,z=Math.cos(yaw)*d;
    if(i%12===0) a.star(x,y,z,.15+rng()*.33,i%2?"#ffcf77":cream);
    else a.add(new T.OctahedronGeometry(.025+rng()*.077),cream,2,x,y,z);
  }
  for(let j=0;j<36;j++){
    const yaw=j*TAU/36, d=24+rng()*6;
    for(let i=0;i<5;i++){
      const r=1.2+rng()*2.14;
      a.add(new T.SphereGeometry(1,10,8).scale(r*1.5,r*.82,r),["#ed99aa","#d085ab","#af79a8"][j%3],0,
        d*Math.sin(yaw)+rng()*4,-1.8+rng()*2,d*Math.cos(yaw)+rng()*4);
    }
  }
  // A luminous crescent seen through the northern arch.
  const moon=new T.Shape();
  moon.absarc(0,0,1.64,.95,5.37,false);
  moon.absarc(1.09,.03,1.335,4.60,1.69,true);
  a.add(new T.ExtrudeGeometry(moon,{depth:.15,bevelEnabled:false}),"#ffe398",2,-2.42,10.3,-23,0,0,-.45);
  halo(scene,-2.42,10.3,-22,14,"#ffc474",.8);
  a.finish(scene,"The evening mail sky");
}

function floor(scene,mat) {
  const a=assembly(mat);
  a.drum(-.115,11.03,.21,"#723d34",0,11.03,64);
  a.drum(.001,7.85,.019,"#132748",0);
  a.drum(.014,5.99,.018,"#24496a",0);
  a.drum(.026,3.49,.015,"#172c51",0);
  for(const r of [1.32,1.51,3.31,3.54,5.82,6.13,7.55,7.83,9.4]) a.ring(r,.025,.028,gold);
  for(let i=0;i<64;i++){
    const yaw=i*TAU/64;
    a.spoke(yaw,6.91,.02,.039,.029,i%4===0?1.37:.46,"#d29a58");
    a.spoke(yaw,8.825,0,.017,.018,1.83,navy,0);
    a.spoke(yaw,3.11,.038,.029,.017,i%4===0?.29:.1,gold);
    if(i%8===0){
      const h=i%16?1.91:2.76;
      const g=new T.OctahedronGeometry(1).scale(.36,.018,h/2);
      a.add(g,"#e5a55a",1,h*.5*Math.sin(yaw),.056,h*.5*Math.cos(yaw),yaw);
    }
    if(i%4===2){
      for(let j=0;j<2;j++){
        a.add(new T.OctahedronGeometry(1).scale(.1,.012,j?.21:.35),"#f8ce83",1,4.62*Math.sin(yaw),.04,4.62*Math.cos(yaw),yaw+j*Math.PI/2);
      }
    }
  }
  a.finish(scene,"Brass compass inlay");
}

function bay(scene,mat,index,rng){
  const angle=index*TAU/8;
  const wall=group(scene,-10*Math.sin(angle),0,-10*Math.cos(angle),angle);
  const a=kit(mat);
  a.box(0,.73,0,8.32,1.48,.45,wood);
  a.box(0,1.43,.15,8.35,.165,.55,gold,1);
  for(let i=-5;i<=5;i++) a.box(i*.744,.704,.245,.64,1.01,.09,"#572936");
  a.box(0,.145,.18,8.34,.22,.33,navy);
  for(const y of [8.57,8.96,9.34]) a.box(0,y,0,8.49,.16,.86,gold,1);
  a.box(0,9.04,0,8.34,1.14,.62,navy);
  a.add(new T.CylinderGeometry(.37,.46,9.65,12),navy,0,4.14,4.76,0);
  for(const y of [.26,.58,1.43,5.06,5.3,8.25,8.56,9.42]) a.add(new T.CylinderGeometry(.53,.53,.145,12),gold,1,4.14,y,0);
  for(const s of [-1,1]){
    a.box(s*3.66,3.29,.11,.147,3.66,.15,gold,1);
    a.box(s*3.84,3.29,.1,.183,3.66,.28,wood);
  }
  for(const r of [3.66,3.89]) a.add(new T.TorusGeometry(r,.083,8,40,Math.PI),gold,1,0,5,.103);
  for(let j=0;j<11;j++){
    const t=j*Math.PI/10;
    a.star(Math.cos(t)*3.79,5+Math.sin(t)*3.79,.26,.148);
  }
  // Alternating sorting shelves and open windows keep the hall readable from the back.
  if(index%2===1){
    a.box(0,3.45,0,6.98,4.94,.34,"#361b2b");
    for(let i=-4;i<=4;i++) a.box(i*.86,3.47,.36,.083,4.72,.53,wood);
    for(let row=0;row<7;row++){
      const y=1.22+.676*row;
      a.box(0,y,.345,7.09,.106,.68,"#ae643a");
      a.box(0,y+.05,.695,7.07,.026,.04,gold,1);
      for(let i=0;i<8;i++){
        const x=(i-3.5)*.86;
        if(rng()<.4){
          const n=1+Math.floor(rng()*4);
          for(let j=0;j<n;j++) a.box(x,y+.111+j*.1,.374,.598,.075,.355,j%2?cream:"#cd9b65",0,rng()*.32);
        } else {
          a.box(x,y+.328,.327,.764,.534,.438,rng()<.5?"#754031":"#914a36");
          a.box(x,y+.321,.566,.319,.142,.06,gold,1);
          a.box(x,y+.321,.6,.219,.081,.024,cream);
        }
      }
    }
    a.box(0,5.974,.341,7.17,.21,.686,wood);
    for(let i=-3;i<4;i++) {
      const h=.39+.87*rng();
      a.box(i*.796,6.08+h*.5,.153,.68,h,.66,i%2?"#d68d4f":"#e9b273");
      a.box(i*.796,6.08+h*.5,.153,.14,h+.033,.691,"#9e3535");
    }
  } else if(index===4){
    const doors=kit(mat);
    doors.round(0,2.7,.129,5.71,5.65,.667,.336,navy);
    for(const s of [-1,1]){
      doors.round(s*1.179,2.55,.425,2.28,4.86,.36,.156,wood);
      doors.box(s*1.184,3.52,.618,1.772,2.22,.045,"#ffcf7b",2);
      doors.oval(s*.28,2.04,.704,.124,.124,.149,gold,1);
    }
    doors.finish(wall,"Island door");
    textSign(wall,"Return to island",0,5.23,.662,4.66,.56);
  } else {
    for(const s of [-1,1]){
      a.box(s*2.85,4.39,0,.079,5.881,.1,gold,1);
      a.box(s*2.38,4.59,0,.043,6.23,.07,gold,1);
      a.star(s*2.617,4.376,.21,.319,"#ffd683");
    }
    a.box(0,1.86,0,7.45,.052,.11,gold,1);
    a.box(0,2.1,0,7.45,.06,.11,gold,1);
  }
  for(const s of [-1,1]){
    const x=s*3.36;
    a.rod(v(x,7.62,.73),v(x,4.73,.73),.027);
    a.oval(x,4.512,.73,.227,.403,.227,"#ffda81",2);
    for(const y of [4.167,4.864]) a.add(new T.CylinderGeometry(.199,.298,.122,8),gold,1,x,y,.73);
    a.star(x,3.986,.73,.222,gold);
    halo(wall,x,4.5,1,3.56,"#ff9236",1.03);
  }
  a.finish(wall,"Post room bay "+index);
  return wall;
}

function mailbox(scene,mat,station) {
  const {x,z,yaw,route}=station;
  const g=group(scene,x,.053,z,yaw), a=kit(mat);
  const shade=new T.Mesh(new T.PlaneGeometry(4.86,3.65),new T.MeshBasicMaterial({
    map:radialLight(),transparent:true,color:0x020415,opacity:1.58,depthWrite:false
  }));
  shade.rotation.x=-Math.PI/2;
  g.add(shade);
  a.drum(.085,.879,.151,navy,0);
  a.drum(.183,.81,.092,gold);
  a.drum(.335,.647,.26,route.color,0,.493);
  a.round(0,1.127,0,1.42,1.759,1.173,.182,route.color);
  a.add(new T.CylinderGeometry(.71,.71,1.173,32),route.color,0,0,1.513,0,0,Math.PI/2);
  a.round(0,.375,0,1.5,.113,1.24,.049,gold,1);
  a.round(0,1.52,0,1.492,.067,1.226,.031,gold,1);
  a.round(0,1.768,.573,1.136,.269,.133,.064,gold,1);
  a.round(0,1.768,.634,.992,.137,.055,.026,"#0d0d21");
  a.circle(0,1.061,.604,.389,.041);
  a.oval(0,1.058,.595,.391,.391,.043,cream,2);
  print(g,.787,.787,0,1.06,.647,ctx=>{ctx.scale(.66,.66);insignia(ctx,route.id,route.color);});
  a.round(0,.555,.621,1.316,.31,.133,.064,navy);
  textSign(g,route.label,0,.555,.692,1.188,.287);
  a.box(.748,1.711,0,.052,.618,.054,gold,1);
  a.box(.864,1.939,0,.258,.164,.061,"#ffaf56",2);
  a.oval(.748,1.425,0,.096,.096,.096,gold,1);
  a.star(0,2.043,.599,.123,"#ffe89a");
  a.envelope(0,1.076,-.639,.784);
  const solid=a.finish(g,route.label);
  const hover=halo(g,0,1.933,.761,2.78,"#ffd478",0);
  return {g,solid,hover,route};
}

function courier(scene,mat,index){
  const g=group(scene);
  const a=kit(mat);
  if(index%3===0) {
    a.oval(0,.151,0,.372,.343,.334,gold,1);
    a.oval(0,.161,.203,.321,.225,.17,navy);
    for(const s of [-1,1]) a.oval(.126*s,.188,.364,.042,.069,.026,"#93fff9",2);
    a.star(0,.598,0,.162);
    a.envelope(0,-.22,.124,.491);
  } else a.envelope(0,0,0,.856);
  a.finish(g,"Special delivery");
  const wings=[-1,1].map(s=>{
    const wing=group(g,s*.333,.04,0);
    const a=kit(mat);
    for(let j=0;j<3;j++) a.oval(s*(.188-j*.039),.176-j*.106,0,.285-j*.043,.071,.061,cream,0,s*(.49-.21*j));
    a.finish(wing,"Wing");
    return wing;
  });
  return t=>{
    const p=index*TAU/9+t*.137;
    g.position.set(6.76*Math.cos(p),5.44+.61*Math.cos(3*p)+.254*Math.sin(t*2+index),6.76*Math.sin(p));
    g.rotation.y=-p-Math.PI/2;
    g.rotation.z=.177*Math.cos(t*1.9+index);
    wings[0].rotation.z=Math.sin(t*7+index)*.58;
    wings[1].rotation.z=-wings[0].rotation.z;
  };
}

export function hall(){
  const scene=new T.Scene(), mat=paint(), rng=mulberry32(1872);
  sky(scene,mat,rng);
  floor(scene,mat);
  let door;
  for(let i=0;i<8;i++) {
    const wall=bay(scene,mat,i,rng);
    if(i===4) door=wall.getObjectByName("Island door");
  }
  const dome=kit(mat);
  dome.ring(10,9.4,.119);
  for(const r of [2.3,4.5,6.6,8.43]) dome.ring(r,14.4-r*r*.05,.092);
  for(let i=0;i<16;i++){
    const angle=i*TAU/16;
    const pt=r=>v(Math.cos(angle)*r,14.4-r*r*.05,Math.sin(angle)*r);
    const radius=10/Math.cos(TAU/16);
    for(let j=0;j<10;j++) dome.rod(pt(j),pt(j+1),.084);
    if(i%2) dome.rod(pt(10),v(Math.cos(angle)*radius,9.38,Math.sin(angle)*radius),.084);
    const d=7.4;
    const x=d*Math.cos(angle),z=d*Math.sin(angle);
    const y=6.88+.92*Math.sin(angle*3);
    dome.rod(pt(d),v(x,y,z),.019);
    dome.star(x,y,z,.36,"#ffdf8b");
    halo(scene,x,y,z,2.966,"#ffb23c",.68);
  }
  dome.rod(v(0,14.4,0),v(0,9.5,0),.062);
  dome.oval(0,9,0,1,1,1,"#ffcc68",2);
  dome.ring(1.66,9,.065);
  dome.add(new T.TorusGeometry(1.9,.056,6,64),gold,1,0,9,0,.79,0,.47);
  dome.finish(scene,"Celestial orrery");
  halo(scene,0,8.13,0,8,"#ffca67",.87);
  const boxes=stations.map(m=>mailbox(scene,mat,m));
  const sam=createSam(scene,mat);
  const couriers=Array.from({length:9},(_,i)=>courier(scene,mat,i));
  const targets=boxes.map(b=>b.solid);
  targets.push(sam.root,door);
  return {
    scene, sam, targets,
    update(t,dt,p,focused,reduced){
      sam.update(t,dt,p,reduced);
      for(const move of couriers) move(t);
      boxes.forEach(({hover},i)=>{hover.material.opacity=i===focused?.74:0;});
    }
  };
}
