import * as T from "three";

// One atmosphere for everything in the race world. Every surface asks the same
// functions for haze, sky colour and storm light, so distance, dusk and weather
// always agree. `storm` runs from 0 (calm, lap one) to 1 (the last lap).
export const air={
  uT:{value:0}, uStorm:{value:0}, uFlash:{value:0}, uRain:{value:0}, uGust:{value:0},
  uSun:{value:new T.Vector3(-.80,.30,.42).normalize()}
};
export const GLOW={cyan:"#46e8ff",violet:"#a55cff",gold:"#ffc25a",mint:"#58ffc0",rose:"#ff5fa8",red:"#ff3b30"};

export const NOISE=`
  float hash1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash1(i),hash1(i+vec2(1,0)),f.x),mix(hash1(i+vec2(0,1)),hash1(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return v;}
`;
export const AIR=`
  uniform float uT,uStorm,uFlash;uniform vec3 uSun;
  float sunward(vec3 d){return clamp(.5+.5*dot(normalize(d.xz+vec2(1e-4)),normalize(uSun.xz)),0.,1.);}
  vec3 skyColor(vec3 d){
    float w=sunward(d),h=max(d.y,0.),w3=w*w*w;
    vec3 calm=mix(vec3(.50,.27,.60),vec3(1.62,.68,.28),w3);
    calm=mix(calm,mix(vec3(.27,.21,.62),vec3(.80,.33,.44),w*w),smoothstep(0.,.26,h));
    calm=mix(calm,vec3(.07,.10,.42),smoothstep(.1,.72,h));
    vec3 dark=mix(vec3(.115,.085,.24),vec3(.72,.24,.27),w3*w);
    dark=mix(dark,vec3(.085,.055,.19),smoothstep(0.,.2,h));
    dark=mix(dark,vec3(.022,.02,.075),smoothstep(.15,.8,h));
    return mix(calm,dark,uStorm)+uFlash*vec3(.30,.26,.52)*(1.-.5*h);
  }
  vec3 airy(vec3 c,vec3 p){
    vec3 v=p-cameraPosition;float d=length(v);v/=max(d,.001);
    float thick=mix(1750.,900.,uStorm),f=1.-exp(-pow(d/thick,1.35));
    f=max(f,.85*(1.-smoothstep(-105.,20.,p.y))*smoothstep(20.,260.,d)); // the cloud sea swallows whatever sinks into it
    vec3 h=skyColor(vec3(v.x,.03+max(v.y,0.)*.4,v.z));
    return mix(c,h,min(f,.97));
  }
`;

// A lit, shadowed surface with the shared air on top. `surface` may change
// diffuseColor and add to `glow`; it sees vW (world position) and vN (world normal).
export function lit({surface="",pars="",vertexPars="",vertexMain="",uniforms={},rim=.35,bump="",...rest}={}){
  const m=new T.MeshLambertMaterial(rest);
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,air,uniforms);
    s.vertexShader=s.vertexShader
      .replace("#include <common>",`#include <common>\nvarying vec3 vW,vN;uniform float uT,uStorm,uGust;${vertexPars}`)
      .replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>\nvec3 moved=position;${vertexMain}`)
      .replace("#include <begin_vertex>","vec3 transformed=moved;")
      .replace("#include <project_vertex>",`#include <project_vertex>
        #ifdef USE_INSTANCING
          mat4 wm=modelMatrix*instanceMatrix;
        #else
          mat4 wm=modelMatrix;
        #endif
        vW=(wm*vec4(transformed,1.)).xyz;vN=normalize(mat3(wm)*objectNormal);`);
    s.fragmentShader=s.fragmentShader
      .replace("#include <common>",`#include <common>\nvarying vec3 vW,vN;${NOISE}${AIR}${pars}
        vec3 relief(vec3 n,float h,float k){
          vec3 at_=(viewMatrix*vec4(vW,1.)).xyz,sx=dFdx(at_),sy=dFdy(at_),r1=cross(sy,n),r2=cross(n,sx);
          float det=dot(sx,r1);vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
          return normalize(abs(det)*n-k*g);
        }`)
      .replace("#include <color_fragment>","#include <color_fragment>\nvec3 glow=vec3(0.);float height=0.,wet=0.;")
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>\n${surface}\n${bump?`normal=relief(normal,height,${bump});`:""}`)
      .replace("#include <opaque_fragment>",`
        vec3 eye=normalize(cameraPosition-vW);vec3 wn=inverseTransformDirection(normal,viewMatrix);
        float edge=pow(1.-clamp(dot(eye,wn),0.,1.),3.);
        outgoingLight+=edge*${rim.toFixed(2)}*skyColor(reflect(-eye,wn))*(.35+diffuseColor.rgb);
        outgoingLight+=wet*mix(.08,.75,edge)*skyColor(reflect(-eye,wn));
        outgoingLight+=diffuseColor.rgb*uFlash*vec3(1.1,1.,1.7)*(.4+.6*max(wn.y,0.))+glow;
        #include <opaque_fragment>`)
      .replace("#include <fog_fragment>","gl_FragColor.rgb=airy(gl_FragColor.rgb,vW);");
  };
  const key=[surface,vertexMain,rim,bump,pars.length].join("|");
  m.customProgramCacheKey=()=>key;
  return m;
}
// Unlit light: neon, crystals, signs. Colours above 1 bloom.
// Added light is never negative: on a shape thinner than a pixel the smoothed edges can read past its
// sides, and that would draw black dots along it.
export function shine({vertexPars="",vertexMain="",pars="",surface,uniforms={},add=true,haze=.75,side=T.DoubleSide,...rest}){
  return new T.ShaderMaterial({
    uniforms:{...air,...uniforms},transparent:add,depthWrite:!add,side,blending:add?T.AdditiveBlending:T.NormalBlending,...rest,
    vertexShader:`varying vec2 vUv;varying vec3 vW,vN;varying vec3 vTint;uniform float uT,uStorm,uFlash,uGust;${vertexPars}
      #ifdef USE_COLOR
        #define TINT color
      #else
        #define TINT vec3(1.)
      #endif
      void main(){vUv=uv;vTint=TINT;vec3 moved=position,turned=normal;
        #ifdef USE_INSTANCING_COLOR
          vTint*=instanceColor;
        #endif
        #ifdef USE_INSTANCING
          mat4 wm=modelMatrix*instanceMatrix;
        #else
          mat4 wm=modelMatrix;
        #endif
        vec4 world=wm*vec4(moved,1.);
        ${vertexMain}
        vW=world.xyz;vN=normalize(mat3(wm)*turned);gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`varying vec2 vUv;varying vec3 vW,vN,vTint;${NOISE}${AIR}${pars}
      void main(){vec3 c=vTint;float a=1.;${surface}
        float far=1.-exp(-pow(length(vW-cameraPosition)/1700.,1.3));
        ${add?`gl_FragColor=vec4(max(c*a*(1.-far*${haze.toFixed(2)}),0.),1.);`:`gl_FragColor=vec4(airy(c,vW),a);`}}`
  });
}

const textures=new Map();
let base="/race/";
export const setBase=url=>{base=url;};
export const asset=name=>base+name;
export function texture(name,{srgb=true,repeat=true,flip=true}={}){
  if(textures.has(name)) return textures.get(name);
  const t=new T.TextureLoader().load(asset(name));
  if(srgb) t.colorSpace=T.SRGBColorSpace;
  if(repeat) t.wrapS=t.wrapT=T.RepeatWrapping;
  t.anisotropy=8;t.flipY=flip;
  textures.set(name,t);
  return t;
}
export const texturesReady=()=>Promise.all([...textures.values()].map(t=>new Promise(done=>{
  const look=()=>t.image?.complete&&t.image.naturalWidth?done():t.image&&t.image.complete===false?(t.image.addEventListener("load",done,{once:true}),t.image.addEventListener("error",done,{once:true})):setTimeout(look,40);
  look();
})));

// Repeatable randomness, so the world is the same place every visit.
export function dice(seed){
  let a=seed>>>0;
  const f=()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  f.between=(p,q)=>p+(q-p)*f(); f.pick=list=>list[Math.floor(f()*list.length)];
  return f;
}
const cell=(x,y,z)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
const ease=t=>t*t*(3-2*t);
export function noise3(x,y,z=0){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),u=ease(x-i),v=ease(y-j),w=ease(z-k);
  const l=(a,b,t)=>a+(b-a)*t, p=dz=>l(l(cell(i,j,k+dz),cell(i+1,j,k+dz),u),l(cell(i,j+1,k+dz),cell(i+1,j+1,k+dz),u),v);
  return l(p(0),p(1),w)*2-1;
}
export const rough=(x,y,z=0)=>noise3(x,y,z)*.55+noise3(x*2.1+7,y*2.1,z*2.1)*.29+noise3(x*4.3,y*4.3+5,z*4.3)*.16;
