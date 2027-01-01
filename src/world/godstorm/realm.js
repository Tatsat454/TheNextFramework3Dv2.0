import * as T from "three";
import { assembly, TAU } from "../observatory/surfaces.js";
import { mulberry32 } from "../noise.js";
import { carvedMaterial } from "./sculpt.js";
import { TITANS } from "./battle.js";

// The three dimensions share the combat volume but never the scenery or targets.
export function realmHeight(x,z) {
  return Math.hypot(x,z+23)<19 ? 6 : -28;
}

function firmament() {
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{time:{value:0},clearSky:{value:0},realm:{value:1},rage:{value:0}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec3 ray;
      uniform float time,clearSky,realm,rage;
      float hash(vec2 v){return fract(sin(dot(v,vec2(43.31,73.74)))*31627.17);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)));
        vec2 q=vec2(d.x*3.+d.z*1.7+.018*time,uv.y*9.+d.z*1.3);
        float n=noise(q)*.54+noise(q*2.72)*.27+noise(q*6.1)*.14+noise(q*15.)*.05;
        float fog=exp(-abs(d.y+.13+(n-.5)*.32)*3.7);
        vec2 star=vec2(d.x+.48*d.z,uv.y+.31*d.z)*153.;
        float stars=step(.966,hash(floor(star)))*(1.-smoothstep(.0,.16,length(fract(star)-.5)));
        vec3 col;
        if(realm<.5){
          float r=length(normalize(vec3(-.48,.06,-1.))-d);
          col=mix(vec3(.033,.004,.049),vec3(1.,.135,.022),fog);
          col+=vec3(1.,.27,.03)*(.45*pow(fog,3.)+.035/(.032+abs(r-.18)));
          col=mix(col,vec3(.53,.026,.012),1.-smoothstep(.17,.18,r));
          col*=.52+.65*n;
          col+=vec3(1.,.19,.024)*smoothstep(.19,.95,-d.y);
        } else if(realm>1.5) {
          col=mix(vec3(.006,.013,.086),vec3(.14,.39,.62),fog)+stars*.95;
          float a=uv.y-.15-.14*sin(uv.x*3.+time*.21)-.047*sin(uv.x*11.+time*.26);
          float curtain=exp(-abs(a)*10.)*(.55+.45*noise(vec2(d.x*92.,time*.19)));
          col+=mix(vec3(.04,1.,.64),vec3(.46,.21,1.),.5+.5*sin(uv.x*5.))*curtain;
          float moon=length(d-normalize(vec3(.45,.09,-1.)));
          col+=vec3(.54,.89,1.)*(.018/(.03+moon)+1.-smoothstep(.1,.103,moon));
        } else {
          col=mix(vec3(.042,.065,.23),vec3(.69,.38,.23),fog)+.27*n*vec3(.53,.53,.91);
          col+=stars*.72+vec3(.74,.46,.31)*pow(fog,3.);
          vec3 axis=normalize(vec3(.37,.071,-1.));
          float r=length(axis-d);
          float corona=abs(r-.133);
          float a=atan(d.y-axis.y,d.x-axis.x);
          col+=vec3(1.,.57,.16)*(.008/(corona+.003)+.5*exp(-corona*13.)*(.7+.3*sin(a*21.+time*.4)));
          col=mix(col,vec3(.034,.015,.072),1.-smoothstep(.124,.132,r));
          col+=vec3(1.,.66,.29)*.72*(1.-smoothstep(.0005,.0018,abs(r-.17)));
        }
        // The second phase bruises the sky and makes the clouds churn.
        float churn=noise(q*1.7+vec2(time*.7,-time*.31));
        vec3 bruise=realm<.5?vec3(1.5,.42,.2):realm>1.5?vec3(.5,.75,1.6):vec3(1.25,.5,.72);
        col=mix(col,col*bruise*(.35+1.25*churn)+bruise*.1*pow(churn,4.),rage*.8);
        // Daybreak opens from the horizon and catches the cloud edges.
        float haze=smoothstep(.39,.62,n-d.y*.43);
        vec3 dawn=mix(vec3(1.,.54,.22),vec3(.06,.31,.76),smoothstep(-.26,.62,d.y));
        dawn=mix(dawn,vec3(1.,.91,.69),.76*haze);
        dawn+=vec3(1.,.76,.34)*.29*pow(max(0.,1.-abs(d.y-.08)),8.);
        gl_FragColor=vec4(mix(col,dawn,smoothstep(.0,1.,clearSky*1.4-.4*abs(d.y))),1.);
        #include <colorspace_fragment>
      }`
  });
  const dome=new T.Mesh(new T.SphereGeometry(800,48,24),material);
  dome.renderOrder=-2;
  dome.frustumCulled=false;
  return dome;
}

const palettes=[
  ["#291725","#542432","#a34028","#ff5622"],
  ["#37314f","#756987","#ffe1b1","#ffbf51"],
  ["#142f5c","#2e659e","#c3f4ff","#53e9ff"]
];

function altar(parent,t,i,mat,rng) {
  const root=new T.Group(),b=assembly(mat);
  root.position.set(t.x,realmHeight(t.x,t.z),t.z);
  root.scale.setScalar(t.size);
  parent.add(root);
  const [dark,rock,edge,light]=palettes[i];
  b.drum(-6,3,11,dark,0,11.3,12);
  b.drum(-.55,11.5,1.08,rock,0,11.5,36);
  for(let j=0;j<24;j++) {
    const a=TAU*j/24,x=Math.sin(a),z=Math.cos(a);
    const h=4+rng()*12;
    b.add(new T.CylinderGeometry(1.97,.45,h,5),j%3?dark:rock,0,10*x,-h*.5-1,10*z,a);
    b.spoke(a,10.83,-.36,2.68,.8,2.14,j%3?rock:edge,0);
    b.spoke(a,8,.027,i===0?.29:.09,.08,4.15,light,2);
    if(i===1) b.spoke(a,8.68,.1,.71,.09,.71,edge,1);
    if(i===2 || i===0) {
      const height=i===2?1.5+rng()*4:.45+rng();
      b.add(new T.ConeGeometry(1.2,height,5),j%3?edge:light,0,x*11.8,height*.35,z*11.8,a,.45);
    }
  }
  b.ring(10.16,.06,.114,light,2);
  b.ring(6.06,.07,.09,edge);
  b.ring(10.8,-1.31,.23,edge);
  b.ring(11.3,-1.78,.11,light,2);
  b.finish(root,t.name+" altar");
  return root;
}

function landscape(parent,i,mat,rng) {
  const b=assembly(mat);
  const [dark,rock,edge,light]=palettes[i];
  function pillar(x,y,z,h,r,c,top=r,sides=7) {
    b.add(new T.CylinderGeometry(top,r,h,sides),c,0,x,y+h/2,z);
  }
  // The nearest tall world geometry stays beyond the camera's flight bounds.
  for(let j=0;j<25;j++) {
    const a=(j+.5)*TAU/25,r=150+rng()*49;
    const x=Math.sin(a)*r,z=Math.cos(a)*r-23,y=-19+rng()*36;
    const rad=10+rng()*13;
    if(i===1) {
      pillar(x,y-46,z,46,1.4,dark,rad);
      for(let k=0;k<8;k++) {
        const u=k*2.4,depth=10+rng()*20;
        pillar(x+Math.cos(u)*rad*.81,y-depth-2,z+Math.sin(u)*rad*.81,depth,1.1,k%3?dark:rock,rad*.24,5);
      }
      pillar(x,y-2,z,2,rad,rock,rad);
      pillar(x,y,z,.9,rad*.96,"#60875e");
      const h=12+rng()*19;
      for(let k=-1;k<=1;k++){
        const px=x+Math.cos(a)*k*rad*.58,pz=z-Math.sin(a)*k*rad*.58;
        const ht=j%3?h:h*(.35+.64*rng());
        pillar(px,y,pz,ht,1.88,edge,1.5,10);
        for(const v of [0,ht-1,ht]) b.box(px,y+.8+v,pz,4.8,1.28,4.8,v===ht?edge:light,1,a);
      }
      if(j%3) {
        b.box(x,y+h+2,z,rad*1.6,2.1,6,edge,0,a);
        b.box(x,y+h+3,z,rad*1.7,.7,7,light,1,a);
        for(const side of [-1,1]) b.box(x+side*rad*.4*Math.cos(a),y+h+5,z-side*rad*.4*Math.sin(a),rad*.88,1.4,7,"#a55b46",0,a,-side*.29);
      }
      if(j%4===1) for(const v of [20,21.6])
        b.add(new T.TorusGeometry(v,v===20?.23:.77,6,60),light,v===20?2:1,x,y+19,z,a);
      for(let k=0;k<5;k++) {
        const u=k*1.6;
        pillar(x+Math.cos(u)*rad*.76,y,z+Math.sin(u)*rad*.76,4+rng()*9,1.68,"#204e51",.12,7);
      }
      if(j%3===0) b.box(x-Math.sin(a)*rad,y-33,z-Math.cos(a)*rad,3,67,1,"#76bdd3",0,a);
    } else if(i===2) {
      pillar(x,y-52,z,52,8,rock,rad);
      pillar(x,y-1,z,2,rad,edge);
      for(let k=0;k<9;k++) {
        const h=11+rng()*46,w=2+rng()*6;
        const px=x+(rng()-.5)*rad*1.7,pz=z+(rng()-.5)*rad*1.7;
        const c=["#285887","#78a8e6","#5bcde9","#bceafe"][k%4];
        b.add(new T.OctahedronGeometry(1).scale(w,h,w),c,0,px,y,pz,a,(rng()-.5)*.94);
        b.add(new T.ConeGeometry(w*.89,h*.42,5),edge,0,px,y-4,pz,0,Math.PI);
      }
    } else {
      const h=44+rng()*54;
      pillar(x,-69,z,h,rad*2,dark,rad*.49);
      pillar(x,h-69,z,1.42,rad*.51,light);
      for(let k=0;k<9;k++) {
        const angle=k*2.4;
        const px=x+Math.cos(angle)*rad,pz=z+Math.sin(angle)*rad;
        const height=h*(.41+rng()*.43);
        pillar(px,-69,pz,height,5,rock,4,6);
        if(k%3===0) pillar(px,height-70,pz,.9,4.04,light);
        const flow=new T.CylinderGeometry(.61,1.16,h*.92,5);
        b.add(flow,light,2,x+Math.sin(angle)*rad*1.19,h*.56-69,z+Math.cos(angle)*rad*1.19,angle,-Math.atan(rad*1.66/h));
      }
    }
  }
  // Break up downward sight lines with stepped basalt, drifting ruins or pack ice.
  for(let j=0;j<132;j++) {
    const a=j*2.4,r=22+rng()*118;
    const x=Math.sin(a)*r,z=Math.cos(a)*r-23,rad=3+rng()*10,h=9+rng()*29;
    pillar(x,-60,z,h,i===1?1:rad,dark,rad);
    pillar(x,h-60,z,i===2?1.7:.46,rad,i===0?rock:edge,rad*.98);
  }
  if(i!==1) pillar(0,-50,-23,1,320,i===0?"#bc301e":"#377db0",320,48);
  if(i===0) {
    // Jagged dark plates leave branching orange fissures over the lava lake.
    for(let j=0;j<380;j++) {
      const a=j*2.4,r=9*Math.sqrt(j);
      const x=Math.sin(a)*r,z=Math.cos(a)*r-23,w=4+rng()*6.1;
      pillar(x,-49,z,.9,w,"#ff7823");
      pillar(x,-48.1,z,.5,w*.88,j%3?dark:rock);
    }
  }
  b.finish(parent,TITANS[i].realm);
}

export function createRealm(stage) {
  const dome=firmament(),mat=carvedMaterial();
  stage.add(dome);
  const worlds=TITANS.map((t,i)=>{
    const root=new T.Group(),rng=mulberry32(71773+i);
    stage.add(root);
    root.name=t.realm;
    root.visible=false;
    const plinth=altar(root,t,i,mat,rng);
    landscape(root,i,mat,rng);
    return {root,plinth};
  });
  const rng=mulberry32(803);
  const motes=new T.InstancedMesh(new T.OctahedronGeometry(.13),new T.MeshBasicMaterial(),410);
  const scratch=new T.Object3D();
  motes.frustumCulled=false;
  stage.add(motes);
  const drift=Array.from({length:motes.count},()=>({x:rng()*156-78,y:rng()*90,z:rng()*126-87,s:rng()*1.3+.23}));
  let rage=0;
  return function update(time,camera,clear,titans,index=1,dt=1) {
    dome.position.copy(camera.position);
    dome.material.uniforms.time.value=time;
    dome.material.uniforms.clearSky.value=clear;
    dome.material.uniforms.realm.value=index;
    rage+=((titans[index].rage && titans[index].hp?1:0)-rage)*(1-Math.exp(-2.4*dt));
    dome.material.uniforms.rage.value=rage;
    worlds.forEach(({root,plinth},i)=>{
      root.visible=i===index;
      plinth.position.y=6-titans[i].fall**3*12;
    });
    motes.material.color.set(["#ffb145","#ffe399","#d8faff"][index]);
    drift.forEach(({x,y,z,s},i)=>{
      const speed=index===0?11:index===2?-7:1.6;
      scratch.position.set(x+Math.sin(i+time)*1.4,T.MathUtils.euclideanModulo(y+time*speed,90)-19,z);
      scratch.rotation.set(time+i,i,time*.37);
      scratch.scale.set(s,index===0?s*2.8:s,s);
      scratch.updateMatrix();
      motes.setMatrixAt(i,scratch.matrix);
    });
    motes.instanceMatrix.needsUpdate=true;
  };
}
