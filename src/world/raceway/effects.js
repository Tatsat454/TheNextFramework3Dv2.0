import * as T from "three";
import { shine, air, texture } from "./air.js";

// One pool of particles, flown by the graphics card. The page only writes a
// particle when it is born. Kinds: 0 streak, 1 puff, 2 shock ring, 3 star.
export function createSparks(scene,count=1100){
  const born=new Float32Array(count*4).fill(-99),go=new Float32Array(count*4),tone=new Float32Array(count*4),kind=new Float32Array(count*2);
  const g=new T.PlaneGeometry(1,1),A={born:new T.InstancedBufferAttribute(born,4),go:new T.InstancedBufferAttribute(go,4),tone:new T.InstancedBufferAttribute(tone,4),kind:new T.InstancedBufferAttribute(kind,2)};
  for(const [k,a] of Object.entries(A)){a.setUsage(T.DynamicDrawUsage);g.setAttribute(k,a);}
  const mat=shine({add:false,haze:.4,uniforms:{puff:{value:texture("cloud.jpg",{srgb:false,repeat:false})}},vertexPars:"attribute vec4 born,go,tone;attribute vec2 kind;varying vec4 vTone;varying vec2 vK;",
    vertexMain:`float age=uT-born.w,k=age/max(go.w,.001);vK=vec2(k,kind.x);vTone=tone;
      if(k<0.||k>1.){world=vec4(0.,-9999.,0.,1.);}else{
        float drag=kind.x>.5&&kind.x<1.5?2.2:.9,t=(1.-exp(-age*drag))/drag;
        vec3 p=born.xyz+go.xyz*t-vec3(0.,.5*kind.y*age*age,0.),look=normalize(cameraPosition-p),ax,ay;float s=tone.w,l=s;
        if(kind.x<.5){vec3 vel=go.xyz*exp(-age*drag)-vec3(0.,kind.y*age,0.);ay=normalize(vel+vec3(1e-4));ax=normalize(cross(ay,look));l=s*(1.+length(vel)*.16);s*=1.-k*.7;}
        else if(kind.x<1.5){float a=born.x*3.+k*.9;ax=normalize(cross(vec3(0.,1.,0.),look));ay=cross(look,ax);vec3 q=ax*cos(a)+ay*sin(a);ay=ay*cos(a)-ax*sin(a);ax=q;s*=.45+1.7*sqrt(k);l=s;}
        else if(kind.x<2.5){vec3 n=normalize(go.xyz);ax=normalize(cross(n,vec3(.3,.1,.9)));ay=cross(n,ax);p=born.xyz;s*=.15+sqrt(k);l=s;}
        else{ax=normalize(cross(vec3(0.,1.,0.),look));ay=cross(look,ax);float a=age*5.+born.z;vec3 q=ax*cos(a)+ay*sin(a);ay=ay*cos(a)-ax*sin(a);ax=q;s*=1.-k*k;l=s;}
        world=vec4(p+ax*position.x*s+ay*position.y*l,1.);}`,
    pars:"uniform sampler2D puff;varying vec4 vTone;varying vec2 vK;",
    surface:`vec2 q=vUv*2.-1.;float r=length(q),k=vK.x;c=vTone.rgb;a=0.;
      if(vK.y<.5){float e=(1.-abs(q.x))*(1.-abs(q.y));c*=e*(1.-k)*1.6;}
      else if(vK.y<1.5){float l=texture2D(puff,(vUv*.94+.03)*.5).r;a=smoothstep(.1,.75,l)*(1.-k)*(1.-k)*.5*(1.-smoothstep(.35,1.,r))*smoothstep(1.5,7.,length(vW-cameraPosition));c=mix(c,skyColor(vec3(0.,.4,.6))*1.2,.45)*(.6+.6*l)*a;}
      else if(vK.y<2.5){float w=(1.-smoothstep(.0,.30,abs(r-.82)-.02))*step(r,1.);c*=w*w*(1.-k)*(1.-k)*2.;}
      else{float e=max(0.,1.-r);float star=max(0.,1.-abs(q.x*q.y)*22.)*e;c*=(star+e*e*.8)*1.8;}
      if(max(c.r,max(c.g,c.b))<.004&&a<.004)discard;`});
  Object.assign(mat,{transparent:true,depthWrite:false,premultipliedAlpha:true});
  const mesh=new T.InstancedMesh(g,mat,count),one=new T.Matrix4();for(let i=0;i<count;i++) mesh.setMatrixAt(i,one);
  mesh.frustumCulled=false;mesh.renderOrder=7;scene.add(mesh);
  let next=0,dirty=false;const c=new T.Color(),v=new T.Vector3();
  const KIND={streak:0,puff:1,ring:2,star:3};
  const api={
    one(p,vel,color,{size=.2,life=.5,fall=0,as="streak",glow=1}={}){
      const i=next;next=(next+1)%count;c.set(color).multiplyScalar(glow);
      born.set([p.x,p.y,p.z,air.uT.value],i*4);go.set([vel.x,vel.y,vel.z,life],i*4);tone.set([c.r,c.g,c.b,size],i*4);kind.set([KIND[as],fall],i*2);dirty=true;
    },
    burst(p,color,n,power,{drift=null,spread=1,...rest}={}){
      for(let i=0;i<n;i++){v.randomDirection().multiplyScalar(power*(.35+.65*Math.random()));v.y=Math.abs(v.y)*spread;if(drift) v.add(drift);api.one(p,v,color,{...rest,life:(rest.life??.5)*(.6+.6*Math.random())});}
    },
    ring(p,up,color,size,life=.5,glow=2){api.one(p,up,color,{size,life,as:"ring",glow});},
    update(){if(dirty){for(const a of Object.values(A)) a.needsUpdate=true;dirty=false;}}
  };
  return api;
}

// Ribbons of light drawn behind the rear wheels.
export function createRibbons(scene,length=34){
  const pos=new Float32Array(length*4*3),tint=new Float32Array(length*4*3),uv=new Float32Array(length*4*2),ix=[];
  for(let i=1;i<length;i++) for(const o of [0,2]){const p=(i-1)*4+o,q=i*4+o;ix.push(p,p+1,q,p+1,q+1,q);}
  for(let i=0;i<length;i++) for(let j=0;j<4;j++) uv.set([j%2,i/length],(i*4+j)*2);
  const g=new T.BufferGeometry();for(const [k,a,n] of [["position",pos,3],["normal",new Float32Array(pos.length),3],["color",tint,3],["uv",uv,2]]) g.setAttribute(k,new T.BufferAttribute(a,n));
  g.setIndex(ix);
  const mesh=new T.Mesh(g,shine({vertexColors:true,haze:.3,surface:"float e=1.-abs(vUv.x*2.-1.),k=1.-vUv.y;c=vTint*(e*e*1.3+pow(e,8.)*1.5)*k*k;"}));
  mesh.frustumCulled=false;mesh.renderOrder=4;scene.add(mesh);
  let trail=[],wait=0;const c=new T.Color(),black=new T.Color(0,0,0);
  return {
    clear(){trail=[];mesh.visible=false;},
    update(dt,k,color){
      wait-=dt;const w=.95,h=.10,at=s=>new T.Vector3().copy(k.at).addScaledVector(k.right,s*w).addScaledVector(k.ahead,-1.0).addScaledVector(k.up,h);
      const node={l:at(-1),r:at(1),side:k.right.clone(),c:color?c.set(color).clone():black};
      if(!trail.length||trail[0].l.distanceToSquared(node.l)>1.1||wait<0){trail.unshift(node);wait=.05;if(trail.length>1&&trail[1].l.distanceToSquared(node.l)>400) trail=[node];}else trail[0]=node;
      trail.length=Math.min(trail.length,length);
      mesh.visible=trail.some(t=>t.c!==black);if(!mesh.visible) return;
      for(let i=0;i<length;i++){const t=trail[Math.min(i,trail.length-1)],half=.17*(1-i/length*.5);
        [[t.l,-half],[t.l,half],[t.r,-half],[t.r,half]].forEach(([p,o],j)=>{const q=(i*4+j)*3;pos[q]=p.x+t.side.x*o;pos[q+1]=p.y+t.side.y*o;pos[q+2]=p.z+t.side.z*o;tint[q]=t.c.r;tint[q+1]=t.c.g;tint[q+2]=t.c.b;});}
      g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
    }
  };
}

// Streaks fixed to the camera. They only show at boost pace.
export function createRush(camera,count=80){
  const g=new T.PlaneGeometry(.016,1).rotateX(-Math.PI/2),seed=new Float32Array(count*3).map(()=>Math.random());
  g.setAttribute("seed",new T.InstancedBufferAttribute(seed,3));
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{t:{value:0},power:{value:0}},
    vertexShader:`attribute vec3 seed;uniform float t,power;varying float a;void main(){
      float ang=seed.x*6.2832,r=2.8+seed.y*3.6,z=fract(seed.z+t*(1.5+seed.y));
      vec3 q=vec3(cos(ang)*r+position.x*(1.+2.*power),sin(ang)*r*.8+position.y,mix(-34.,2.,z)+position.z*(3.+8.*power));
      a=smoothstep(0.,.3,z)*(1.-smoothstep(.8,1.,z));gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}`,
    fragmentShader:"uniform float power;varying float a;void main(){gl_FragColor=vec4(vec3(.8,1.05,1.5)*a*power*.22,1.);}"});
  const mesh=new T.InstancedMesh(g,mat,count);mesh.frustumCulled=false;mesh.renderOrder=9;camera.add(mesh);
  return {update(dt,power){mat.uniforms.t.value+=dt;mat.uniforms.power.value+=(power-mat.uniforms.power.value)*Math.min(1,dt*7);mesh.visible=mat.uniforms.power.value>.02;}};
}
