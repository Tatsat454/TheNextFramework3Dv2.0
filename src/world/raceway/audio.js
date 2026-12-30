// Synthesised engine, wind and chimes. Holding the light climbs a pentatonic
// scale, so a good line literally sounds better.
const SCALE=[293.66,349.23,392,440,523.25,587.33,698.46,783.99,880,1046.5];

export function raceAudio(music){
  let ctx,master,engine,sub,tone,engineGain,wind,windGain,noise;
  let enabled=true,override=false,step=0,wait=0,running=false;
  const muted=()=>!enabled || (!override && (music.muted || music.paused));
  function unlock(){
    if(!window.AudioContext || muted()) return;
    if(!ctx){
      ctx=new AudioContext();
      master=ctx.createGain();master.gain.value=.3;
      const press=ctx.createDynamicsCompressor();
      master.connect(press).connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
      tone=ctx.createBiquadFilter();tone.type="lowpass";tone.Q.value=2;
      engineGain=ctx.createGain();engineGain.gain.value=0;
      engine=ctx.createOscillator();engine.type="sawtooth";
      sub=ctx.createOscillator();sub.type="triangle";
      engine.connect(tone);sub.connect(tone);tone.connect(engineGain).connect(master);
      wind=ctx.createBufferSource();wind.buffer=noise;wind.loop=true;
      const band=ctx.createBiquadFilter();band.type="bandpass";band.frequency.value=900;band.Q.value=.6;
      windGain=ctx.createGain();windGain.gain.value=0;
      wind.connect(band).connect(windGain).connect(master);
      engine.start();sub.start();wind.start();
    }
    if(ctx.state!=="running") ctx.resume().catch(()=>{});
  }
  function note(hz,to,time,volume,{delay=0,type="sine",noisy=false}={}){
    if(!ctx || ctx.state!=="running" || muted()) return;
    const at=ctx.currentTime+delay, env=ctx.createGain();
    const src=noisy?ctx.createBufferSource():ctx.createOscillator();
    let out=src;
    if(noisy){
      src.buffer=noise;
      out=ctx.createBiquadFilter();out.type="lowpass";
      out.frequency.setValueAtTime(hz,at);out.frequency.exponentialRampToValueAtTime(to,at+time);
      src.connect(out);
    }else{
      src.type=type;
      src.frequency.setValueAtTime(hz,at);src.frequency.exponentialRampToValueAtTime(to,at+time);
    }
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(volume,at+.012);
    env.gain.exponentialRampToValueAtTime(.0001,at+time);
    out.connect(env).connect(master);
    src.start(at);src.stop(at+time+.02);
    src.onended=()=>{src.disconnect();env.disconnect();};
  }
  return {
    unlock,
    get audible(){return !muted();},
    toggle(){
      if(muted()){enabled=true;override=true;unlock();}
      else enabled=false;
      if(!enabled) this.quiet();
      return !muted();
    },
    quiet(){
      running=false;
      if(ctx) for(const g of [engineGain,windGain]) g.gain.setTargetAtTime(0,ctx.currentTime,.05);
    },
    drive(r,dt){
      if(!ctx || muted()) return running && this.quiet();
      running=true;
      const at=ctx.currentTime, pace=r.v/70, hz=52+pace*86+(r.boosting?16:0)+(r.h>0?22:0);
      engine.frequency.setTargetAtTime(hz,at,.05);
      sub.frequency.setTargetAtTime(hz*.5,at,.05);
      tone.frequency.setTargetAtTime(240+pace*620+(r.boosting?700:0),at,.08);
      engineGain.gain.setTargetAtTime(.16+.05*pace,at,.08);
      windGain.gain.setTargetAtTime(Math.max(0,pace-.35)*.3,at,.15);
      wait-=dt;
      if(!r.on){ if(wait<-.35) step=0; }
      else if(wait<=0){
        note(SCALE[step%SCALE.length],SCALE[step%SCALE.length],.62,.13+.08*r.flow,{type:"triangle"});
        note(SCALE[step%SCALE.length]*2,SCALE[step%SCALE.length]*2,.3,.04);
        step=step<9?step+1:[7,9,8,6][Math.floor(Math.random()*4)];
        wait=.3-.13*r.flow;
      }
    },
    cue(id){
      if(id==="count") note(392,392,.34,.5,{type:"triangle"});
      if(id==="go") for(const hz of [587,784,1175]) note(hz,hz,.9,.32,{type:"triangle"});
      if(id==="boost"){ note(140,520,.5,.35,{type:"sawtooth"});note(500,6400,.6,.55,{noisy:true}); }
      if(id==="pad"){ note(330,1320,.32,.3,{type:"triangle"});note(900,5200,.34,.35,{noisy:true}); }
      if(id==="scrape") note(2600,240,.24,.5,{noisy:true});
      if(id==="jump") note(260,900,.85,.26);
      if(id==="land"){ note(110,46,.3,.7);note(1200,200,.2,.3,{noisy:true}); }
      if(id==="ready") [880,1175].forEach((hz,i)=>note(hz,hz,.5,.2,{delay:i*.08}));
      if(id==="gate") [587,880].forEach((hz,i)=>note(hz,hz,.7,.26,{delay:i*.09,type:"triangle"}));
      if(id==="finish") [294,440,587,784,880,1175].forEach((hz,i)=>note(hz,hz,1.9,.26,{delay:i*.1,type:"triangle"}));
    }
  };
}
