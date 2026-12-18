import { mulberry32 } from "../noise.js";

// One short reusable noise buffer and a bounded set of envelopes. No network assets.
export function stormAudio(music) {
  let ctx,master,noise,enabled=true,override=false;
  const muted=()=>!enabled || (!override && (music.muted || music.paused));
  const voices=new Set();
  const rng=mulberry32(511);
  function unlock() {
    if(!window.AudioContext || muted()) return;
    if(!ctx) {
      ctx=new AudioContext();
      master=ctx.createGain();
      master.gain.value=.27;
      master.connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=2*rng()-1;
    }
    if(ctx.state==="suspended") ctx.resume().catch(()=>{});
  }
  function voice(freq,to,duration,volume,delay=0,noisy=false) {
    if(!ctx || muted() || voices.size>=14) return;
    const at=ctx.currentTime+delay;
    const src=noisy ? ctx.createBufferSource() : ctx.createOscillator();
    const env=ctx.createGain();
    if(noisy) {
      src.buffer=noise;
      const filter=ctx.createBiquadFilter();
      filter.type="lowpass";
      filter.frequency.setValueAtTime(freq,at);
      filter.frequency.exponentialRampToValueAtTime(to,at+duration);
      src.connect(filter).connect(env);
    } else {
      src.frequency.setValueAtTime(freq,at);
      src.frequency.exponentialRampToValueAtTime(to,at+duration);
      src.connect(env);
    }
    env.gain.setValueAtTime(.0001,at);
    env.gain.linearRampToValueAtTime(volume,at+.012);
    env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    env.connect(master);
    voices.add(src);
    src.onended=()=>{src.disconnect();env.disconnect();voices.delete(src);};
    src.start(at);
    src.stop(at+duration+.01);
  }
  function stop() {
    for(const src of voices) src.stop();
    voices.clear();
  }
  return {
    unlock,stop,
    restore(){ override=false; },
    toggle(){
      if(!override && (music.muted || music.paused)) {
        // Explicitly opt in to thunder alone during a silent preview.
        enabled=true;
        override=true;
      } else enabled=!enabled;
      if(enabled) unlock();
      else stop();
      return enabled;
    },
    get audible(){return !muted();},
    cue(id,kind) {
      if(id==="dash" || id==="perfect") voice(4600,140,.32,.58,0,true);
      if(id==="perfect") [660,990,1320].forEach((hz,i)=>voice(hz,hz*1.06,.69,.28,.061*i));
      if(id==="arrive") [440,554,659,880].forEach((hz,i)=>voice(hz,hz,.62,.26,.106*i));
      if(id==="ultimate") { voice(99,590,.86,.41);voice(190,5800,.83,.52,0,true); }
      if(id==="cast") {
        if(kind==="ice" || kind==="blizzard") voice(2110,460,.87,.34);
        else voice(kind==="quake"?69:173,31,.94,.61);
        voice(2300,160,.86,.48,0,true);
      }
      if(id==="guard" || id==="armor") voice(315,93,.25,.29);
      if(id==="rupture") {
        if(kind==="Rime") [991,1470,2010,2600].forEach((hz,i)=>voice(hz,hz*.87,.77,.24,.063*i));
        else voice(kind==="Atlas"?73:138,22,1.14,.72);
        voice(kind==="Cinder"?3600:890,80,1.31,.85,.03,true);
      }
      if(id==="release") { voice(1100,7600,.23,.47,0,true);voice(870,140,.31,.29); }
      if(id==="charged") { voice(440,880,.35,.3);voice(660,1320,.4,.23,.05); }
      if(id==="dive") { voice(95,1600,.72,.68,0,true);voice(170,54,.71,.32); }
      if(id==="finale") { voice(55,110,1.6,.48);voice(123,492,1.6,.32,.2); }
      if(id==="warn") { voice(189,92,.56,.38); voice(132,82,.66,.35,.18); }
      if(id==="strike") { voice(7900,660,.24,.63,0,true);voice(322,52,.45,.57);voice(950,90,.74,.44,.083,true); }
      if(["break","hit","reveal","defeat"].includes(id)) {
        voice(110,32,1.58,.65);voice(2100,86,1.95,.84,.02,true);
      }
      if(id==="victory" || id==="dodge") (id==="victory"?[293,370,440,587,880]:[587,880]).forEach((hz,i)=>voice(hz,hz,.93,.27,.12*i));
    },
  };
}
