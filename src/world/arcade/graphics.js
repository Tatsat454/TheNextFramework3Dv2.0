import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

// Reuse the island's batched geometry format. Paint, anodized metal and tubes share one shader.
export function lacquer() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 pigment;
      varying vec4 paint;
      varying vec3 world, n;
      void main() {
        paint = pigment;
        n = mat3(modelMatrix) * normal;
        vec4 p = modelMatrix * vec4(position, 1.);
        world = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 paint;
      varying vec3 world, n;
      void main() {
        vec3 N = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        vec3 V = normalize(cameraPosition-world);
        vec3 R = reflect(-V, N);
        float rim = pow(1.-clamp(dot(N,V),0.,1.),3.);
        float key = .5+.5*dot(N,normalize(vec3(.5,.8,-.55)));
        float side = smoothstep(-8.,8.,world.x);
        vec3 spill = mix(vec3(.9,.06,.36),vec3(.03,.54,1.),side);
        vec3 metal = paint.rgb * (vec3(.29,.24,.54) + vec3(.62,.69,.91)*key);
        metal += (.012+.08*rim)*spill*(.4+.6*key);
        metal += paint.a*(.055*rim+.054*pow(max(R.y,0.),14.))*vec3(.35,.7,1.);
        metal *= .58+.42*smoothstep(0.,.85,world.y);
        vec3 rgb = paint.a > 1.5 ? paint.rgb : metal;
        gl_FragColor = vec4(rgb,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

// One small planar reflection for the entire polished tile floor, even on HiDPI displays.
export function tileFloor(parent) {
  const floor = new Reflector(new T.PlaneGeometry(30,22), {
    textureWidth:512, textureHeight:320, multisample:0, clipBias:.001,
    shader:{
      ...Reflector.ReflectorShader,
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 project;
        varying vec3 point;
        void main() {
          project = textureMatrix*vec4(position,1.);
          point = (modelMatrix*vec4(position,1.)).xyz;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        varying vec4 project;
        varying vec3 point;
        void main(){
          vec2 cell = point.xz / 1.22;
          vec2 edge = abs(fract(cell+.5)-.5);
          vec2 aa = max(fwidth(cell),vec2(.0001));
          vec2 line = 1.-smoothstep(vec2(.002),.006+aa,edge);
          float grout = max(line.x,line.y);
          float tile = fract(sin(dot(floor(cell),vec2(7.1,39.7)))*121.7);
          vec2 uv = project.xy/project.w;
          float noise = fract(sin(dot(floor(point.xz*vec2(280.,90.)),vec2(11.,83.)))*931.43);
          uv.y += (noise-.5)*.009;
          vec2 d = vec2(.002,.004);
          vec3 reflected = texture2D(tDiffuse,uv).rgb * .32;
          reflected += .17*(texture2D(tDiffuse,uv+d).rgb+texture2D(tDiffuse,uv-d).rgb+
                         texture2D(tDiffuse,uv+vec2(-d.x,d.y)).rgb+texture2D(tDiffuse,uv+vec2(d.x,-d.y)).rgb);
          float fresnel = pow(1.-max(0.,normalize(cameraPosition-point).y),3.);
          vec3 base = vec3(.013,.011,.042) * (.8 + tile*.3);
          base += vec3(.014,.035,.09)*exp(-.09*length(point.xz-vec2(5.,0.)));
          vec3 rgb = base + reflected*(.13+.26*fresnel);
          rgb = mix(rgb, vec3(.004,.004,.018),grout*.83);
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }
      `,
    },
  });
  floor.position.z = -3.5;
  floor.rotation.x = -Math.PI/2;
  floor.name = "Glazed porcelain";
  parent.add(floor);
}

export function artwork(w,h,draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw?.(ctx,w,h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function panel(parent, map, x,y,z,w,h, yaw = 0, alpha = false) {
  const mat = new T.MeshBasicMaterial({map, transparent:alpha, depthWrite:!alpha, toneMapped:false});
  const mesh = new T.Mesh(new T.PlaneGeometry(w,h),mat);
  mesh.position.set(x,y,z);
  mesh.rotation.y = yaw;
  parent.add(mesh);
  return mesh;
}

export function glowText(ctx, text, x, y, width, color, blur=18) {
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.fillText(text,x,y,width);
  ctx.shadowBlur = blur*.36;
  ctx.fillStyle = "#fff9fe";
  ctx.fillText(text,x,y,width);
  ctx.restore();
}

export function lightbox(text,color,width=512,height=128) {
  return artwork(width,height,(ctx,w,h)=>{
    ctx.fillStyle = "#100c2c";
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(5,5,w-10,h-10);
    ctx.font = `900 ${Math.round(h*.65)}px "Hiragino Sans", "Noto Sans CJK JP", sans-serif`;
    glowText(ctx,text,w/2,h*.54,w*.89,color);
  });
}
// A single lit backdrop gives the shallow exterior shell a view down the
// neon aisle without loading the full hall or its reflection pass outside.
export function neonPassage(parent) {
  const map = artwork(384,384,(ctx,w,h) => {
    const glow = ctx.createRadialGradient(192,190,0,192,190,236);
    glow.addColorStop(0,"#763886");
    glow.addColorStop(1,"#0b0d2e");
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,w,h);
    ctx.translate(192,190);
    for (let i=-5; i<=5; i++) {
      const top = -24 - ((i+6)*37)%65;
      ctx.fillStyle = "#171944";
      ctx.fillRect(i*16,top,15,104-top);
      ctx.fillStyle = i%2 ? "#ff76bd" : "#61e6eb";
      for (let k=0; k<6; k++) ctx.fillRect(i*16+3,top+4+k*8,5,2);
    }
    ctx.fillStyle="#181639";
    ctx.fillRect(-192,64,384,135);
    for(const r of [78,103,139,184]){
      ctx.strokeStyle=ctx.shadowColor=r%2 ? "#fa368e" : "#28dafc";
      ctx.shadowBlur=14;
      ctx.lineWidth=4;
      ctx.strokeRect(-r,-r,r*2,r*2);
      ctx.lineWidth=1.3;
      ctx.strokeStyle="#edfaff";
      ctx.strokeRect(-r,-r,r*2,r*2);
    }
  });
  const entry = panel(parent,map,0,1.93,2.378,2.65,2.67);
  entry.visible=false;
  return entry;
}
