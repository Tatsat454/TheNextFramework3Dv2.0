import * as T from "three";

export const RED="#f0432c", GOLD="#ffd27a", INK="#141433", PAPER="#fff3da", SPIRIT="#7fe9ff";

const NOISE=`
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return .53*noise(p)+.29*noise(p*2.13+4.7)+.18*noise(p*4.31+9.2);}
`;
// The afterglow sits beyond the start straight (-Z). Haze takes its colour from the view direction.
const AIR=`
  vec3 horizon(vec3 d){
    float west=.5-.5*normalize(d.xz+vec2(1e-4)).y;
    return mix(vec3(.052,.045,.15),vec3(.64,.12,.115),pow(max(west,0.),2.2));
  }
  vec3 haze(vec3 color,vec3 p,float near,float far){
    vec3 d=p-cameraPosition;
    return mix(color,horizon(d),.86*smoothstep(near,far,length(d)));
  }
`;
const PLACE=`
  #ifdef USE_INSTANCING
    mat4 world=modelMatrix*instanceMatrix;
  #else
    mat4 world=modelMatrix;
  #endif
`;

export function skyMaterial(clock){
  return new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{clock},
    vertexShader:`varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 d;uniform float clock;${NOISE}${AIR}
      void main(){
        vec3 v=normalize(d);
        float west=.5-.5*normalize(v.xz+vec2(1e-4)).y;west*=west;
        vec3 c=horizon(v);
        c=mix(c,vec3(.95,.31,.12),west*exp(-(v.y-.035)*(v.y-.035)*169.)*.85);
        c=mix(c,vec3(.105,.045,.2),smoothstep(.03,.24,v.y));
        c=mix(c,vec3(.012,.02,.085),smoothstep(.18,.62,v.y));
        // Long lit strata over the afterglow.
        float strata=fbm(vec2(atan(v.x,-v.z)*3.2,v.y*31.)+vec2(clock*.004,0.));
        c+=west*vec3(.75,.2,.1)*smoothstep(.55,.8,strata)*smoothstep(.0,.07,v.y)*(1.-smoothstep(.1,.32,v.y))*.65;
        // The river of stars crosses overhead.
        float river=dot(v,normalize(vec3(.62,.32,.55)))*3.6;float band=exp(-river*river);
        c+=band*smoothstep(.12,.5,v.y)*vec3(.055,.06,.15)*(.4+1.3*fbm(v.xz*5.));
        vec3 q=v*165.,cell=floor(q);
        float seed=hash(cell.xy+cell.z*17.3);
        float star=step(.9845-.012*band,seed)*smoothstep(.36,.0,length(fract(q)-.5));
        c+=star*smoothstep(.06,.3,v.y)*mix(vec3(.7,.85,1.3),vec3(1.4,1.,.7),hash(cell.zx))*(.75+.4*sin(clock*2.+seed*900.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
}

export function seaMaterial(clock){
  // Faceted clouds: displacement in the vertex shader, one normal per triangle.
  return new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`varying vec3 p;uniform float clock;${NOISE}
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        vec2 q=p.xz*.0062+vec2(clock*.006,clock*.003);
        float puff=abs(noise(q*2.6)*2.-1.);
        p.y+=30.*fbm(q)+20.*(1.-puff*puff)-34.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 p;${AIR}
      void main(){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        if(n.y<0.) n=-n;
        float glow=pow(clamp(dot(n,normalize(vec3(-.1,.3,-1.)))*.5+.5,0.,1.),2.4);
        float height=smoothstep(-34.,16.,p.y);
        vec3 c=mix(vec3(.035,.038,.135),vec3(.17,.135,.36),height);
        c+=glow*height*vec3(.74,.2,.19);
        // Warm pool under the moon.
        c+=vec3(.62,.35,.13)*exp(-length(p.xz-vec2(580.,178.))*.0085)*(.35+height);
        gl_FragColor=vec4(haze(c,p,420.,1850.),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function paintMaterial(clock){
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock},
    vertexShader:`attribute vec4 pigment;varying vec4 ink;varying vec3 p,n;varying vec3 seat;
      void main(){${PLACE}
        ink=pigment;
        vec4 q=world*vec4(position,1.);
        p=q.xyz;n=mat3(world)*(normal/vec3(dot(world[0].xyz,world[0].xyz),dot(world[1].xyz,world[1].xyz),dot(world[2].xyz,world[2].xyz)));
        seat=world[3].xyz;
        gl_Position=projectionMatrix*viewMatrix*q;
      }`,
    fragmentShader:`varying vec4 ink;varying vec3 p,n,seat;uniform float clock;${NOISE}${AIR}
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.), V=normalize(cameraPosition-p);
        float west=pow(clamp(dot(N,normalize(vec3(-.15,.25,-1.)))*.5+.5,0.,1.),2.);
        float sky=.5+.5*N.y;
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        vec3 light=vec3(.33,.31,.66)*(.45+.75*sky)+west*vec3(1.15,.46,.33);
        vec3 moon=vec3(580.,160.,178.)-p;
        light+=vec3(1.5,.92,.46)*max(0.,dot(N,normalize(moon)))*1./(1.+dot(moon,moon)*.00042);
        vec3 c=ink.rgb*light+rim*vec3(.2,.13,.34)*.55;
        if(ink.a>2.5){
          c=ink.rgb*light*.55;
          vec2 g=abs(N.x)>abs(N.z)?p.zy:p.xy;
          vec2 cell=g/vec2(3.1,3.7), id=floor(cell)+floor(seat.xz);
          vec2 w=fract(cell);
          float detail=1.-smoothstep(.2,.8,max(fwidth(cell.x),fwidth(cell.y)));
          float pane=step(.16,w.x)*step(w.x,.84)*step(.2,w.y)*step(w.y,.8);
          float on=step(.56,hash(id));
          vec3 lamp=mix(vec3(1.35,.72,.3),mix(vec3(.4,.8,1.35),vec3(1.4,.3,.36),step(.5,hash(id+3.))),step(.76,hash(id+7.)));
          c+=mix(lamp*.16,lamp*on*pane*(.35+.75*hash(id+11.)),detail)*step(abs(N.y),.5)*smoothstep(-24.,26.,p.y);
        }else if(ink.a>1.5) c=ink.rgb*1.7;
        c=haze(c,p,240.,2300.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
}

export function roadMaterial({clock,glow,kart,pads,gap}){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{clock,glow,kart,pads:{value:pads},gap:{value:new T.Vector2(...gap)}},
    vertexShader:`attribute vec4 lane;varying vec4 at;varying vec3 p,n;
      void main(){at=lane;p=(modelMatrix*vec4(position,1.)).xyz;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec4 at;varying vec3 p,n;uniform float clock,glow,kart;uniform float pads[${pads.length}];uniform vec2 gap;${NOISE}${AIR}
      void main(){
        float x=at.x,s=at.y,d=abs(x-at.z),far=length(cameraPosition-p);
        vec3 N=normalize(n), V=normalize(cameraPosition-p);
        if(dot(N,V)<0.) N=-N;
        vec3 c;
        if(at.w>1.5){
          // Lacquered hull with a hot rail that ticks past at speed.
          c=vec3(.03,.03,.085)+pow(max(0.,1.-abs(dot(N,V))),3.)*vec3(.16,.08,.22);
          if(at.w<2.2){
            float dash=smoothstep(.06,.12,fract(s/12.))*mix(1.,.85,step(.5,fract(s/24.)));
            c=mix(vec3(.25,.03,.03),vec3(1.65,.34,.17),dash);
          }else{
            // Ribs and a thin seam of light dress the underside of the loop.
            float rib=1.-smoothstep(.1,.22,abs(fract(s/10.)-.5)*2.);
            c+=rib*vec3(.42,.07,.05)+vec3(1.,.5,.2)*(1.-smoothstep(.1,.3,abs(abs(x)-3.4)))*.55;
          }
        }else if(at.w>.5){
          c=vec3(.075,.025,.06)+vec3(.5,.08,.05)*.16;
        }else{
          float slab=hash(vec2(floor(s/5.),floor((x+8.)/4.)));
          c=vec3(.021,.026,.078)*(.82+.4*slab);
          float px=fwidth(s)+.001;
          c+=vec3(.05,.045,.13)*(1.-smoothstep(.05,.05+px*1.4,abs(fract(s/5.+.5)-.5)*5.))*clamp(1.-px*.5,0.,1.);
          // Wet lacquer: the sky and the moon smear along the surface.
          vec3 R=reflect(-V,N);
          float graze=pow(1.-clamp(dot(N,V),0.,1.),3.);
          c+=graze*horizon(R)*.5;
          vec3 M=normalize(vec3(580.,160.,178.)-p);
          c+=vec3(1.,.62,.3)*pow(max(0.,dot(R,M)),24.)*.7;
          // Gold hairlines, then warm spill from the rails.
          // Antialiased samples at a crest can land past the road's edge, where the spill would explode.
          float edge=max(0.,8.-abs(x)), aa=fwidth(x)+.01;
          c+=vec3(1.,.68,.28)*(1.-smoothstep(.055,.055+aa,abs(edge-.62)))*.95;
          c+=vec3(.95,.15,.07)*exp(-edge*1.7)*.42;
          // The ribbon of light. It brightens around a kart that holds it.
          float ahead=(s-kart-9.)/26.;float near=exp(-ahead*ahead)*glow;
          float pulse=pow(max(0.,.5+.5*sin(s*.11-clock*9.)),6.);
          float core=1.-smoothstep(.17+near*.12,.17+near*.12+aa,d);
          float body=exp(-d*d*1.35);
          vec3 warm=mix(vec3(1.35,.62,.2),vec3(1.5,1.02,.5),near);
          c+=warm*(core*(.95+.6*pulse+.35*near)+body*(.32+.2*pulse+.2*near));
          for(int i=0;i<${pads.length};i++){
            float q=s-pads[i];
            if(q>-9. && q<5.){
              float wide=i==4?7.2:2.9, side=i==4?abs(x):d;
              float chevron=fract((q+side*.62)/3.5-clock*2.6);
              float inside=(1.-smoothstep(wide-.12,wide,side))*smoothstep(-9.,-7.5,q)*(1.-smoothstep(3.5,5.,q));
              c=mix(c,vec3(.02,.09,.16),inside*.8);
              c+=vec3(.36,1.25,1.6)*inside*smoothstep(.48,.62,chevron);
            }
          }
          // Lips of the gap burn so the jump reads from far away.
          float lip=min(abs(s-gap.x),abs(s-gap.y));
          c+=vec3(1.7,.35,.15)*(1.-smoothstep(.5,1.6,lip));
        }
        gl_FragColor=vec4(haze(c,p,320.,1700.),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function ringMaterial(clock,count){
  return new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`attribute float phase;varying float k,arc;varying vec3 p;
      void main(){k=phase;arc=atan(position.y,position.x);vec4 q=modelMatrix*instanceMatrix*vec4(position,1.);p=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader:`varying float k,arc;varying vec3 p;uniform float clock;${AIR}
      void main(){
        float t=k/${count.toFixed(1)};
        vec3 c=mix(vec3(.3,1.05,1.5),vec3(1.6,.32,.46),smoothstep(.15,.9,t));
        float wave=pow(max(0.,.5+.5*sin(k*.72-clock*7.)),4.);
        float seg=smoothstep(.04,.08,abs(fract(arc*1.9099)-.5));
        gl_FragColor=vec4(haze(c*(.2+.8*seg)*(.34+1.1*wave),p,260.,1100.),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function koiMaterial(clock){
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{clock},
    vertexShader:`varying vec3 o,p,n;uniform float clock;
      void main(){
        o=position;vec3 q=position;
        float sway=(13.-q.z)/26.;
        q.x+=sin(clock*3.4+q.z*.22)*sway*sway*3.6;
        vec4 w=modelMatrix*vec4(q,1.);p=w.xyz;n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`varying vec3 o,p,n;${NOISE}${AIR}
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.),V=normalize(cameraPosition-p);
        float body=1.-smoothstep(3.4,4.4,length(o.xy));
        float patchy=smoothstep(.5,.56,fbm(o.xz*.24+vec2(o.y*.12,7.)));
        vec3 c=mix(vec3(1.02,.9,.8),vec3(1.4,.27,.09),patchy);
        vec2 g=vec2(atan(o.y,o.x)*2.6,o.z*.95);g.x+=.5*mod(floor(g.y),2.);
        float scale=smoothstep(.32,.5,length(fract(g)-vec2(.5,.35)));
        c*=1.-.3*scale*body;
        c=mix(vec3(1.35,.5,.25),c,body);
        float eye=smoothstep(.62,.5,length(vec3(abs(o.x)-1.45,o.y-.75,o.z-10.2)));
        c=mix(c,vec3(.02,.02,.05),eye);
        c*=.5+.5*max(0.,N.y*.5+.5);
        c+=pow(max(0.,1.-abs(dot(N,V))),2.5)*vec3(1.1,.52,.3)*.85;
        gl_FragColor=vec4(haze(c,p,300.,1700.),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function lanternMaterial(clock){
  return new T.ShaderMaterial({
    uniforms:{clock},
    vertexShader:`attribute float seed;varying float h,k;varying vec3 p;uniform float clock;
      void main(){
        h=position.y;k=seed;
        vec4 q=modelMatrix*instanceMatrix*vec4(position,1.);
        q.y+=mod(clock*(.5+seed)+seed*30.,30.)-15.;
        q.x+=sin(clock*.5+seed*40.)*1.6;
        p=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;
      }`,
    fragmentShader:`varying float h,k;varying vec3 p;uniform float clock;${AIR}
      void main(){
        float flame=.85+.15*sin(clock*5.+k*50.);
        vec3 c=mix(vec3(1.9,.98,.34),vec3(1.05,.26,.09),smoothstep(-.6,.75,h))*flame;
        gl_FragColor=vec4(haze(c,p,260.,1400.),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function ghostMaterial(color){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{tint:{value:new T.Color(color)},alpha:{value:1}},
    vertexShader:`varying vec3 p,n;void main(){vec4 q=modelMatrix*vec4(position,1.);p=q.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader:`varying vec3 p,n;uniform vec3 tint;uniform float alpha;
      void main(){
        float rim=pow(max(0.,1.-abs(dot(normalize(n),normalize(cameraPosition-p)))),1.6);
        gl_FragColor=vec4(tint*(.3+1.25*rim),alpha*(.2+.7*rim));
        #include <colorspace_fragment>
      }`
  });
}
