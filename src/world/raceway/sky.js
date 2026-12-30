import * as T from "three";
import { air, shine, texture, dice, rough, GLOW } from "./air.js";

export const EYE=new T.Vector3(-150,440,-190); // the storm turns above the temple
const SEA=-118;

function dome(){
  const m=shine({add:false,haze:0,side:T.BackSide,uniforms:{},surface:`
    vec3 d=normalize(vW-cameraPosition);
    c=skyColor(d);
    float s=max(dot(d,uSun),0.),calm=1.-uStorm;
    c+=(vec3(1.9,.75,.25)*pow(s,14.)*.55+vec3(3.,1.7,.8)*pow(s,220.)+vec3(14.,9.,5.)*smoothstep(.99955,.9998,s))*mix(1.,.12,uStorm);
    // Two decks of cloud, each lit from the side the sun is on.
    float lift=max(d.y,0.)+.09;
    vec2 q=d.xz/lift*.85+vec2(uT*.006,uT*.002)*(1.+3.*uStorm);
    float n=fbm(q),t=fbm(q+normalize(uSun.xz)*.22),cover=mix(.50,.30,uStorm);
    float a1=smoothstep(cover,cover+.26,n)*smoothstep(-.02,.13,d.y);
    float light=clamp(.45+(n-t)*3.2,0.,1.);
    vec3 warm=mix(vec3(.42,.26,.52),mix(vec3(1.5,.95,.85),vec3(2.2,1.05,.45),pow(sunward(d),2.)),light);
    vec3 cold=mix(vec3(.028,.022,.075),vec3(.20,.13,.34),light)+vec3(.55,.18,.14)*pow(sunward(d),6.)*light*(1.-smoothstep(0.,.3,d.y));
    c=mix(c,mix(warm,cold,uStorm)+uFlash*vec3(.8,.7,1.4)*light,a1*mix(.72,.93,uStorm));
    // High streaks of ice cloud on the calm lap, a few early stars in the blue.
    float wisps=fbm(vec2(q.x*.5+q.y*.2,q.y*2.4)*1.7+9.);
    c+=calm*vec3(.5,.28,.32)*smoothstep(.55,.85,wisps)*smoothstep(.1,.4,d.y)*.7;
    vec2 g=floor(d.xz/lift*60.);float st=step(.992,hash1(g))*smoothstep(.45,.9,d.y)*calm;
    c+=st*vec3(.6,.7,1.)*(.5+.5*sin(uT*3.+hash1(g+7.)*40.));
    vW=vW;`.replace("vW=vW;","")});
  m.fragmentShader=m.fragmentShader.replace("airy(c,vW)","c");
  m.depthWrite=false;m.depthTest=false;
  const mesh=new T.Mesh(new T.SphereGeometry(3000,48,24),m);
  mesh.frustumCulled=false;mesh.renderOrder=-20;
  return mesh;
}

// The great storm: stacked cloud discs that sink towards the middle, turning
// at their own speeds so the arms slide over each other.
function vortex(group){
  const g=new T.RingGeometry(6,1,120,30), p=g.attributes.position, uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){
    const ring=Math.floor(i/121)/30, a=(i%121)/120*Math.PI*2, r=ring**1.25;
    p.setXYZ(i,Math.cos(a)*r,-.16*Math.exp(-r*4.2)+.05*Math.sin(a*3+r*9)*r,Math.sin(a)*r);
    uv.setXY(i,.5+Math.cos(a)*r*.5,.5+Math.sin(a)*r*.5);
  }
  g.computeVertexNormals();
  const discs=[[760,0,.030,1,.95],[600,-26,.052,2.1,.8],[400,-54,.085,4.4,.75]].map(([size,y,speed,turn,power],i)=>{
    const m=shine({add:false,uniforms:{map:{value:texture("vortex.jpg",{repeat:false})},power:{value:power}},
      pars:"uniform sampler2D map;uniform float power;",
      surface:`vec2 q=vUv-.5;float r=length(q)*2.;vec3 x=texture2D(map,vUv).rgb;
        float l=dot(x,vec3(.3,.5,.4)),body=smoothstep(.0,.30,l);
        a=(1.-smoothstep(.62,.98,r))*mix(.15,.95,body)*power*mix(.55,1.,uStorm);
        vec3 lit=pow(x,vec3(1.15))*mix(vec3(2.3,1.5,2.),vec3(2.6,1.9,3.2),uStorm);
        // Sunset catches the rim of the storm while it is still far off.
        lit+=vec3(1.4,.55,.3)*l*smoothstep(.35,.9,r)*pow(sunward(vec3(q.x,0.,q.y)),2.)*(1.-.75*uStorm);
        float spark=step(.9,noise2(vec2(floor(uT*9.),float(${i})*7.)))*smoothstep(.55,.8,x.b);
        c=lit+x*x*vec3(6.,4.,9.)*(spark*uStorm+uFlash*1.6)+vec3(1.3,.75,2.1)*exp(-r*r*70.)*mix(.8,3.,uStorm);`});
    m.fragmentShader=m.fragmentShader.replace("airy(c,vW)","mix(c,airy(c,vW),.45)");
    m.depthWrite=false;m.transparent=true;
    const mesh=new T.Mesh(g,m);
    mesh.position.copy(EYE);mesh.position.y+=y;mesh.scale.set(size,size*.55,size);mesh.rotation.y=turn;mesh.renderOrder=-12+i;
    group.add(mesh);
    return {mesh,speed};
  });
  return discs;
}

function sea(){
  const rings=70, seg=150, g=new T.BufferGeometry(), pos=[], index=[];
  for(let i=0;i<=rings;i++) for(let j=0;j<seg;j++){
    const r=20+3000*(i/rings)**2.1, a=j/seg*Math.PI*2; pos.push(Math.cos(a)*r,0,Math.sin(a)*r);
  }
  for(let i=0;i<rings;i++) for(let j=0;j<seg;j++){const a=i*seg+j,b=i*seg+(j+1)%seg;index.push(a,b,a+seg,b,b+seg,a+seg);}
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(pos.map((_,i)=>i%3===1?1:0),3));
  g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  g.setIndex(index);
  const wave=`float swell(vec2 p){return 34.*sin(p.x*.006+uT*.05)*cos(p.y*.0047-uT*.04)+16.*sin(p.x*.017-p.y*.011+uT*.07);}`;
  const m=shine({add:false,vertexPars:wave,vertexMain:`world.y+=swell(world.xz);`,surface:`
    vec2 p=vW.xz*.0052+vec2(uT*.012,0.);
    float n=fbm(p)+.45*fbm(p*3.1+uT*.02),t=fbm(p+normalize(uSun.xz)*.13)+.45*fbm((p+normalize(uSun.xz)*.13)*3.1+uT*.02);
    float light=clamp(.42+(n-t)*2.6,0.,1.),deep=smoothstep(.45,.95,n);
    vec3 v=normalize(vW-cameraPosition);
    vec3 calm=mix(mix(vec3(.30,.20,.50),vec3(.62,.36,.62),deep),mix(vec3(1.35,.80,.80),vec3(2.1,1.05,.55),pow(sunward(v),2.)),light*(.4+.6*deep));
    vec3 dark=mix(vec3(.030,.024,.085),mix(vec3(.15,.11,.29),vec3(.5,.2,.26),pow(sunward(v),4.)),light*(.35+.65*deep));
    // Lightning wakes patches of the cloud from inside.
    float cell=noise2(vW.xz*.0021+floor(uT*2.3)*3.7);
    dark+=vec3(.5,.35,1.1)*smoothstep(.74,.95,cell)*step(.55,fract(uT*7.3))*.5;
    c=mix(calm,dark,uStorm)+uFlash*vec3(.45,.4,.85)*light;`});
  m.fragmentShader=m.fragmentShader.replace("airy(c,vW)","mix(c,skyColor(normalize(vec3(vW.x-cameraPosition.x,40.,vW.z-cameraPosition.z))),1.-exp(-pow(length(vW-cameraPosition)/1500.,1.6)))");
  const mesh=new T.Mesh(g,m);mesh.position.y=SEA;mesh.frustumCulled=false;mesh.renderOrder=-15;
  return mesh;
}

function clouds(keepOut){
  const r=dice(41), list=[];
  // Banks along the horizon, drifts below the islands, and a few close ones to fly past.
  for(let i=0;i<80;i++){const a=r()*6.283,d=r.between(850,2100);list.push([Math.cos(a)*d,r.between(-70,150)+d*.03,Math.sin(a)*d,r.between(260,620)]);}
  for(let i=0;i<120;i++){const a=r()*6.283,d=r.between(60,900);list.push([Math.cos(a)*d+20,SEA+r.between(4,34),Math.sin(a)*d+40,r.between(110,260)]);}
  for(let i=0;i<34;i++){const a=r()*6.283,d=r.between(260,760);list.push([Math.cos(a)*d,r.between(-30,230),Math.sin(a)*d,r.between(70,150)]);}
  const kept=list.filter(([x,y,z,s])=>s>255||!keepOut(x,y,z,s*.42)).sort((a,b)=>Math.hypot(b[0],b[2])-Math.hypot(a[0],a[2]));
  const g=new T.PlaneGeometry(1,1), at=new Float32Array(kept.length*4), kind=new Float32Array(kept.length*2);
  kept.forEach((c,i)=>{at.set(c,i*4);kind.set([Math.floor(r()*4),r()],i*2);});
  g.setAttribute("spot",new T.InstancedBufferAttribute(at,4));g.setAttribute("kind",new T.InstancedBufferAttribute(kind,2));
  const m=shine({add:false,uniforms:{map:{value:texture("cloud.jpg",{srgb:false,repeat:false})}},pars:"uniform sampler2D map;varying float seed;varying vec2 raw;varying vec2 sunSide;",
    vertexPars:"attribute vec4 spot;attribute vec2 kind;varying float seed;varying vec2 raw;varying vec2 sunSide;uniform vec3 uSun;",
    vertexMain:`vec3 mid=spot.xyz;mid.x+=mod(uT*(1.5+kind.y*2.)*(1.+2.*uStorm)+mid.x+2200.,4400.)-2200.-mid.x;
      vec3 look=normalize(cameraPosition-mid),side=normalize(cross(vec3(0,1,0),look)),rise=normalize(mix(vec3(0,1,0),cross(look,side),.55));
      float flip=kind.y>.5?-1.:1.;
      world=vec4(mid+(side*position.x*flip+rise*position.y*.82)*spot.w,1.);
      vec2 cell=vec2(mod(kind.x,2.),floor(kind.x*.5));raw=uv;vUv=(uv*.94+.03+cell)*.5;seed=kind.y;
      sunSide=vec2(dot(uSun,side)*flip,dot(uSun,rise));`,
    surface:`float l=texture2D(map,vUv).r,d=length(vW-cameraPosition);
      a=smoothstep(.05,.42,l)*smoothstep(12.,70.,d)*mix(.92,.97,uStorm);if(a<.01)discard;
      vec3 v=normalize(vW-cameraPosition);
      float side=clamp(.5+dot(raw-.5,normalize(sunSide+1e-3))*1.3*(.6+.4*abs(dot(v,uSun))),0.,1.);
      float light=clamp(l*1.25-.35,0.,1.)*side+.25*side*side;
      float back=pow(max(dot(v,uSun),0.),5.);
      vec3 calm=mix(vec3(.40,.27,.56),mix(vec3(1.75,1.12,1.0),vec3(2.4,1.25,.6),pow(sunward(v),2.)),light)+vec3(2.2,1.,.4)*back*(1.-smoothstep(.2,.75,l))*.8;
      vec3 dark=mix(vec3(.034,.028,.088),vec3(.26,.19,.43),light)+vec3(.7,.24,.16)*back*light;
      float wake=step(.86,noise2(vec2(floor(uT*8.),seed*91.)))*uStorm;
      c=mix(calm,dark,uStorm)+(uFlash+wake*.5)*vec3(.75,.6,1.4)*light;`});
  m.depthWrite=false;m.transparent=true;
  const mesh=new T.InstancedMesh(g,m,kept.length);
  const one=new T.Matrix4();for(let i=0;i<kept.length;i++) mesh.setMatrixAt(i,one);
  mesh.frustumCulled=false;mesh.renderOrder=4;
  return mesh;
}

// Bolts are full columns of painted lightning, reused from a small pool.
function bolts(scene){
  const N=10, g=new T.PlaneGeometry(1,1,1,1).translate(0,.5,0), at=new T.InstancedBufferAttribute(new Float32Array(N*4).fill(-1e4),4), life=new T.InstancedBufferAttribute(new Float32Array(N*3),3);
  g.setAttribute("spot",at);g.setAttribute("life",life);
  const m=shine({haze:.35,uniforms:{map:{value:texture("bolts.jpg",{repeat:false})}},pars:"uniform sampler2D map;varying float age;",
    vertexPars:"attribute vec4 spot;attribute vec3 life;varying float age;",
    vertexMain:`vec3 look=cameraPosition-spot.xyz;look.y=0.;look=normalize(look);vec3 side=vec3(look.z,0.,-look.x);
      age=(uT-life.x)/life.y;world=vec4(spot.xyz+side*position.x*spot.w*.25+vec3(0,1,0)*position.y*spot.w,1.);
      vUv=vec2((uv.x+life.z)*.25,uv.y);`,
    surface:`if(age<0.||age>1.)discard;vec3 x=texture2D(map,vUv).rgb;
      float flick=(.55+.45*step(.35,fract(age*6.3)))*(1.-age)*(1.-age),crawl=smoothstep(0.,.06,age+vUv.y*.06-.02);
      c=x*x*vec3(7.,7.,9.)*flick*crawl;`});
  const mesh=new T.InstancedMesh(g,m,N), one=new T.Matrix4();
  for(let i=0;i<N;i++) mesh.setMatrixAt(i,one);
  mesh.frustumCulled=false;mesh.renderOrder=8;scene.add(mesh);
  let next=0;
  return (x,y,z,tall,seconds)=>{
    at.setXYZW(next,x,y,z,tall);life.setXYZ(next,air.uT.value,seconds,Math.floor(Math.random()*4));
    at.needsUpdate=life.needsUpdate=true;next=(next+1)%N;
  };
}

// Things that fill the air around the camera: rain, wind, petals and embers.
function weather(scene){
  const make=(count,geometry,material)=>{
    const seed=new Float32Array(count*4);for(let i=0;i<seed.length;i++) seed[i]=Math.random();
    geometry.setAttribute("seed",new T.InstancedBufferAttribute(seed,4));
    const mesh=new T.InstancedMesh(geometry,material,count), one=new T.Matrix4();
    for(let i=0;i<count;i++) mesh.setMatrixAt(i,one);
    mesh.frustumCulled=false;mesh.renderOrder=9;scene.add(mesh);return mesh;
  };
  const drift={value:new T.Vector3()}, side={value:new T.Vector3(1,0,0)};
  const rain=make(1500,new T.PlaneGeometry(1,1),shine({haze:.2,uniforms:{uRain:air.uRain,drift,side},pars:"varying float fade;",
    vertexPars:"attribute vec4 seed;uniform vec3 drift,side;uniform float uRain;varying float fade;",
    vertexMain:`vec3 box=vec3(56.,34.,56.),fall=normalize(vec3(0.,-46.-seed.w*14.,0.)+side*uGust*2.4);
      vec3 q=mod(seed.xyz*box+drift*vec3(1.)-cameraPosition+fall*uT*50.,box)-box*.5;
      vec3 look=normalize(q),wide=normalize(cross(fall,look));
      world=vec4(cameraPosition+q+fall*position.y*(1.5+seed.w)+wide*position.x*.022,1.);
      fade=step(seed.w,uRain)*smoothstep(2.,7.,length(q));`,
    surface:`c=(vec3(.36,.42,.62)+uFlash*vec3(1.,1.,1.4))*fade*(1.-abs(vUv.y*2.-1.))*.75;`}));
  const wind=make(46,new T.PlaneGeometry(1,1,18,1),shine({haze:.2,uniforms:{side},pars:"varying float fade;",
    vertexPars:"attribute vec4 seed;uniform vec3 side;varying float fade;",
    vertexMain:`float run=fract(seed.w+uT*(.45+seed.x*.3)),k=position.x+.5;
      vec3 up=vec3(0,1,0),ahead=normalize(cross(up,side));float dir=sign(uGust+1e-4);
      vec3 q=side*dir*((run-.5)*70.+position.x*13.)+up*((seed.y-.3)*15.+sin(k*5.+seed.z*9.+uT*2.)*.7)+ahead*(seed.z*60.-12.);
      world=vec4(cameraPosition+q+up*position.y*.07*sin(k*3.1416),1.);
      fade=sin(run*3.1416)*sin(k*3.1416)*min(abs(uGust)/4.,1.);`,
    surface:`c=vec3(.75,.85,1.1)*fade*(1.-abs(vUv.y*2.-1.))*.55;`}));
  const bits=make(320,new T.PlaneGeometry(1,1),shine({add:false,haze:.4,
    vertexPars:"attribute vec4 seed;uniform vec3 side;varying float kind;",pars:"varying float kind;",uniforms:{side},
    vertexMain:`vec3 box=vec3(70.,26.,70.);kind=seed.w;
      vec3 go=vec3(1.4,-.9,.7)*uT*(1.+3.*uStorm)+side*uGust*uT*.0+vec3(sin(uT*.9+seed.x*30.),sin(uT*1.3+seed.y*20.),cos(uT*.8+seed.z*30.))*.9;
      vec3 q=mod(seed.xyz*box-cameraPosition+go,box)-box*.5;
      float s=sin(uT*(2.+seed.x*3.)+seed.y*30.),k=cos(uT*(1.7+seed.z*3.)+seed.x*20.);
      vec3 ax=normalize(vec3(k,s,.4)),ay=normalize(cross(ax,vec3(s,.5,k)));
      world=vec4(cameraPosition+q+(ax*position.x+ay*position.y*.62)*(.11+.09*seed.y)*step(3.,length(q)),1.);`,
    surface:`vec2 q=vUv*2.-1.;if(dot(q,q)>1.)discard;
      vec3 petal=mix(vec3(1.25,.55,.72),vec3(1.5,1.0,1.05),kind),leaf=mix(vec3(.10,.13,.16),vec3(.7,.5,1.6),step(.8,kind));
      c=mix(petal,leaf,uStorm)*(.7+.3*q.y);a=.95;`}));
  return {drift,side,rain,wind,bits};
}

export function createSky(scene,keepOut){
  const far=new T.Group();scene.add(far);
  const roof=dome();far.add(roof);
  const discs=vortex(far), floor=sea();far.add(floor);
  const drifts=clouds(keepOut);far.add(drifts);
  const bolt=bolts(scene), near=weather(scene);
  let wait=3,flash=0;
  const api={
    bolt,near,drifts,
    flash(power=1){flash=Math.max(flash,power);},
    // Lightning with a target: used where a strike lands on the road.
    strike(p,tall=210){bolt(p.x,p.y-1,p.z,tall,.55);flash=Math.max(flash,.75);},
    update(dt,camera,{reduced=false}={}){
      roof.position.copy(camera.position);floor.position.x=camera.position.x*.0;
      for(const d of discs) d.mesh.rotation.y+=dt*d.speed*(1+1.6*air.uStorm.value);
      const s=air.uStorm.value;
      wait-=dt*(s>.15?1:.0);
      let heard=null;
      if(wait<0){
        wait=T.MathUtils.lerp(6.5,1.9,s)*(.45+Math.random());
        const a=Math.random()*6.283,r=420+Math.random()*900,x=EYE.x+Math.cos(a)*r,z=EYE.z+Math.sin(a)*r;
        bolt(x,SEA-10,z,520+Math.random()*160,.6);
        if(Math.random()<.5) bolt(x+60,SEA,z+90,430,.4);
        flash=Math.max(flash,.35+.45*s*Math.random());
        heard=Math.hypot(x-camera.position.x,z-camera.position.z);
      }
      flash*=Math.exp(-dt*7.5);
      const flicker=.75+.25*Math.sin(air.uT.value*70);
      air.uFlash.value=(reduced?.25:1)*flash*flicker;
      near.rain.visible=air.uRain.value>.02;near.wind.visible=Math.abs(air.uGust.value)>.15;
      return heard;
    }
  };
  return api;
}
