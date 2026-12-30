import { asset } from "./air.js";

// Engine, tyres, wind, rain and chimes are synthesised. The theme, the thunder
// and the crowd are recordings, and the race carries on without any of them.
export function createAudio(music){
  let ctx,master,engine,sub,tone,engineGain,squeal,squealGain,squealBand,wind,windGain,rainGain,noise,crowdGain;
  let enabled=true,theme=null,themeOk=false,held=false,active=false,rev=0;
  const clips={};
  const live=()=>ctx&&ctx.state==="running"&&enabled;
  async function clip(name){
    try{const r=await fetch(asset(name+".mp3"));if(!r.ok) return;clips[name]=await ctx.decodeAudioData(await r.arrayBuffer());
      if(name==="crowd"){const s=ctx.createBufferSource();s.buffer=clips.crowd;s.loop=true;s.connect(crowdGain);s.start();}
    }catch{/* silent without it */}
  }
  const loop=(type,hz,q)=>{const s=ctx.createBufferSource();s.buffer=noise;s.loop=true;const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=hz;b.Q.value=q;const g=ctx.createGain();g.gain.value=0;s.connect(b).connect(g).connect(master);s.start(0,Math.random());return [g,b];};
  function build(){
    ctx=new AudioContext();master=ctx.createGain();master.gain.value=.34;
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    tone=ctx.createBiquadFilter();tone.type="lowpass";tone.Q.value=3;engineGain=ctx.createGain();engineGain.gain.value=0;
    engine=ctx.createOscillator();engine.type="sawtooth";sub=ctx.createOscillator();sub.type="square";const half=ctx.createGain();half.gain.value=.45;
    engine.connect(tone);sub.connect(half).connect(tone);tone.connect(engineGain).connect(master);engine.start();sub.start();
    [windGain]=loop("bandpass",780,.6);[rainGain]=loop("highpass",3600,.3);[squealGain,squealBand]=loop("bandpass",1500,7);
    crowdGain=ctx.createGain();crowdGain.gain.value=0;crowdGain.connect(master);clip("thunder");clip("crowd");
  }
  function note(hz,to,time,volume,{delay=0,type="sine",noisy=false,attack=.01}={}){
    if(!live()) return;
    const at=ctx.currentTime+delay,env=ctx.createGain(),src=noisy?ctx.createBufferSource():ctx.createOscillator();let out=src;
    if(noisy){src.buffer=noise;src.loop=true;out=ctx.createBiquadFilter();out.type="lowpass";out.frequency.setValueAtTime(hz,at);out.frequency.exponentialRampToValueAtTime(to,at+time);src.connect(out);}
    else{src.type=type;src.frequency.setValueAtTime(hz,at);src.frequency.exponentialRampToValueAtTime(to,at+time);}
    env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(volume,at+attack);env.gain.exponentialRampToValueAtTime(.0001,at+time);
    out.connect(env).connect(master);src.start(at);src.stop(at+time+.02);src.onended=()=>{src.disconnect();env.disconnect();};
  }
  const chord=(list,time,volume,gap=.07,type="triangle")=>list.forEach((hz,i)=>note(hz,hz,time,volume,{delay:i*gap,type}));
  // The island's own music steps aside only once the race theme can take over.
  function swap(){
    if(!theme) return;
    if(active&&enabled&&themeOk){if(music.playing){music.pause();held=true;}theme.volume=.42;theme.play().catch(()=>{});}
    else theme.pause();
  }
  const api={
    get audible(){return enabled;},
    enter(){
      active=true;enabled=!(music.muted||music.paused);
      if(!theme){theme=new Audio();theme.loop=true;theme.preload="auto";theme.addEventListener("canplaythrough",()=>{themeOk=true;swap();},{once:true});theme.src=asset("theme.mp3");}
      else swap();
    },
    unlock(){if(!window.AudioContext||!enabled) return;if(!ctx) build();if(ctx.state!=="running") ctx.resume().catch(()=>{});swap();},
    toggle(){enabled=!enabled;if(enabled) api.unlock();else{api.quiet();swap();}return enabled;},
    leave(){active=false;api.quiet();swap();if(held){held=false;music.resume();}},
    pause(on){if(theme) theme.volume=on?.14:.42;if(on) api.quiet();},
    hurry(on){if(theme) theme.playbackRate=on?1.07:1;}, // the last lap runs a little faster
    quiet(){if(ctx) for(const g of [engineGain,windGain,rainGain,squealGain,crowdGain]) g.gain.setTargetAtTime(0,ctx.currentTime,.06);},
    drive(r,{rain=0,gust=0,crowd=0}={}){
      if(!live()) return;
      const at=ctx.currentTime,set=(p,v,k=.06)=>p.setTargetAtTime(v,at,k);
      // Four short gears, so the pitch keeps climbing.
      const pace=Math.min(1.35,r.v/41),gear=Math.min(3,Math.floor(pace*3.4)),inGear=pace*3.4-gear;
      rev+=((r.tick<0?(r.revs>0?.9:.12):.35+.5*inGear+gear*.10)-rev)*.2;
      const hz=46+rev*92+gear*9+(r.boost>0?22:0)+(r.h>.3?16:0);
      set(engine.frequency,hz);set(sub.frequency,hz*.5);set(tone.frequency,260+rev*620+(r.boost>0?900:0));set(engineGain.gain,r.fall?0:.13+.05*pace);
      set(windGain.gain,Math.max(0,pace-.5)*.16+Math.abs(gust)*.045+(r.h>.3?.08:0),.15);set(rainGain.gain,rain*.07,.4);set(crowdGain.gain,crowd,.5);
      const slip=r.drift&&r.h<=0?1:r.scrape>0?.7:0;set(squealGain.gain,slip*.20*Math.min(1,pace+.2),.05);set(squealBand.frequency,1250+pace*500+Math.min(600,r.slide*5),.08);
    },
    thunder(metres,volume=1){
      if(!live()) return;const delay=Math.min(1.6,metres/900),near=T01(1-metres/1500);
      if(clips.thunder){const s=ctx.createBufferSource(),g=ctx.createGain(),b=ctx.createBiquadFilter();s.buffer=clips.thunder;s.playbackRate.value=.8+Math.random()*.4;b.type="lowpass";b.frequency.value=700+near*7000;g.gain.value=(.25+.7*near)*volume;s.connect(b).connect(g).connect(master);s.start(ctx.currentTime+delay);s.onended=()=>{s.disconnect();g.disconnect();};}
      else{note(300+near*2600,60,2.2,(.4+.6*near)*volume,{delay,noisy:true,attack:.02});note(62,34,1.8,.5*volume,{delay});}
    },
    cue(id){
      if(id==="count") note(392,392,.34,.5,{type:"triangle"});
      if(id==="go") chord([587,784,1175],.9,.32,0);
      if(id==="start"||id==="turbo3") {note(160,720,.6,.35,{type:"sawtooth"});note(600,7000,.7,.5,{noisy:true});}
      if(id==="turbo1") {note(240,620,.3,.22,{type:"sawtooth"});note(900,4200,.3,.3,{noisy:true});}
      if(id==="turbo2") {note(200,680,.42,.28,{type:"sawtooth"});note(700,5600,.45,.4,{noisy:true});}
      if(id==="burn") {note(120,460,.5,.3,{type:"sawtooth"});note(420,5200,.7,.45,{noisy:true});}
      if(id==="pad"){note(330,1320,.32,.3,{type:"triangle"});note(900,5200,.34,.35,{noisy:true});}
      if(id==="tier") chord([1175,1568],.18,.12,.04);
      if(id==="crystal"){note(1318,1318,.22,.13,{type:"triangle"});note(1976,1976,.3,.10,{delay:.05,type:"triangle"});}
      if(id==="hop") note(180,300,.12,.2);
      if(id==="jump") note(260,900,.85,.24);
      if(id==="trick"){note(500,1500,.3,.2,{type:"triangle"});}
      if(id==="flair") chord([784,988,1318],.4,.2,.05);
      if(id==="land"){note(110,46,.3,.7);note(1200,200,.2,.3,{noisy:true});}
      if(id==="bump"){note(150,60,.18,.6);note(2600,240,.24,.45,{noisy:true});}
      if(id==="smash"||id==="crush"){note(90,34,.5,.9);note(3200,120,.7,.8,{noisy:true});}
      if(id==="crumble"){note(70,32,1.4,.8);note(700,90,1.6,.6,{noisy:true});}
      if(id==="zap"){note(2400,120,.35,.4,{type:"square"});note(6000,300,.5,.6,{noisy:true});}
      if(id==="fall") note(700,90,1.0,.3,{type:"triangle"});
      if(id==="rescue") chord([523,784],.4,.2,.08);
      if(id==="warn"){note(880,880,.12,.2,{type:"square"});note(880,880,.12,.2,{type:"square",delay:.18});}
      if(id==="gate") chord([587,880],.6,.16,.08);
      if(id==="lap") chord([587,784,988,1175],.8,.24,.08);
      if(id==="final") chord([587,587,587,784,988,1175],.6,.28,.11,"sawtooth");
      if(id==="finish") chord([294,440,587,784,880,1175],1.9,.26,.1);
    }
  };
  return api;
}
const T01=v=>Math.max(0,Math.min(1,v));
