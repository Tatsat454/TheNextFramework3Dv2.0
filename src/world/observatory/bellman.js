import * as T from "three";

// The GLB combines the luminous taxi trim and the original overlapping
// glyphs in one mesh. Retain the trim below the gap above the taxi roof.
export function keepTaxiTrim(flat) {
  const p=flat.attributes.position;
  const indices=[];
  for(let i=0;i<p.count;i+=3){
    if(Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))<2.35) indices.push(i,i+1,i+2);
  }
  flat.setIndex(indices);
}

// Typeset once, with the action and successor state under their operators.
// A camera-facing plaque stays readable from either side of the aisle.
export function makeBellmanPlaque(){
  const canvas=document.createElement("canvas");
  canvas.width=1536;
  canvas.height=384;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#101830";
  ctx.strokeStyle="#edc577";
  ctx.lineWidth=8;
  ctx.beginPath();
  ctx.roundRect(10,10,1516,364,58);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign="center";
  ctx.fillStyle="#ffda88";
  ctx.font="bold 44px Georgia, serif";
  ctx.fillText("B E L L M A N   E Q U A T I O N",768,85);
  ctx.beginPath();
  ctx.moveTo(80,68);ctx.lineTo(402,68);
  ctx.moveTo(1134,68);ctx.lineTo(1456,68);
  ctx.lineWidth=3;
  ctx.stroke();
  const terms=[["V(s) = "],["max","a"],[" [ R(s,a) + γ "],["Σ","s′"],[" P(s′|s,a) V(s′) ]"]];
  ctx.font="86px Georgia, serif";
  const widths=terms.map(([term])=>ctx.measureText(term).width);
  const scale=Math.min(1,1410/widths.reduce((a,b)=>a+b));
  ctx.translate(768,0);
  ctx.scale(scale,1);
  let x=-widths.reduce((a,b)=>a+b)/2;
  terms.forEach(([term,sub],i)=>{
    const center=x+widths[i]/2;
    ctx.fillStyle="#fff5dc";
    ctx.font="86px Georgia, serif";
    ctx.fillText(term,center,239);
    if(sub){
      ctx.fillStyle="#ffdf9b";
      ctx.font="italic 55px Georgia, serif";
      ctx.fillText(sub,center,306);
    }
    x+=widths[i];
  });
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const plaque=new T.Sprite(new T.SpriteMaterial({map:texture,toneMapped:false,depthWrite:false}));
  plaque.name="Bellman equation";
  plaque.scale.set(4.4,1.1,1);
  plaque.position.y=3.08;
  return plaque;
}
