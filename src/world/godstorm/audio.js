import { mulberry32 } from "../noise.js";

// Pitch and rhythm identify a wind-up before the weapon moves. All finish
// before even the fastest second cast. Low stone, high ice, rising fire.
const warnings={
  boulder:[110,82], fist:[164,110,82], quake:[65,65,65],
  ice:[988,1480,1976], blizzard:[1318,988],
  salvo:[220,294,440], eruption:[147,392], rush:[165,330,660]
};

export function stormAudio(music) {
  let ctx,master,noise,enabled=true,override=false;
  const muted=()=>!enabled || (!override && (music.muted || music.paused));
  const voices=new Map();
  const rng=mulberry32(511);
  function unlock() {
    if(!window.AudioContext || muted()) return;
    if(!ctx) {
      ctx=new window.AudioContext();
      master=ctx.createGain();
      master.gain.value=.28;
      // Leave headroom for the island soundtrack even when a cast, hit
      // and armor break coincide. No look-ahead latency on the transient.
      const limiter=ctx.createWaveShaper();
      limiter.curve=Float32Array.from({length:1025},(_,i)=>.68*Math.tanh((i/512-1)/.68));
      master.connect(limiter).connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=2*rng()-1;
      ctx.onstatechange=()=>{if(ctx.state!=="running") stop();};
    }
    if(ctx.state==="suspended" || ctx.state==="interrupted") ctx.resume().catch(()=>{});
  }
  function voice(freq,to,duration,volume,delay=0,noisy=false,pan=0,attack=.012) {
    if(voices.size>=16) return;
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
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(volume,at+attack);
    env.gain.exponentialRampToValueAtTime(.0001,at+duration);
    const out=pan && ctx.createStereoPanner ? ctx.createStereoPanner() : env;
    if(out!==env) {
      out.pan.value=pan;
      env.connect(out);
    }
    out.connect(master);
    voices.set(src,{env,at});
    src.onended=()=>{src.disconnect();out.disconnect();voices.delete(src);};
    if(noisy) src.start(at,rng()*(noise.duration-duration));
    else src.start(at);
    src.stop(at+duration+.01);
  }
  function stop() {
    for(const [src,{env,at}] of voices) {
      const now=ctx.currentTime;
      if(ctx.state!=="running" || at>=now) {
        src.stop();
        src.disconnect();
      } else {
        const gain=env.gain,value=gain.value;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(value,now);
        gain.linearRampToValueAtTime(0,now+.012);
        src.stop(now+.014);
      }
    }
    voices.clear();
  }
  function cast(kind) {
    if(kind==="ice" || kind==="blizzard") {
      // A brittle three-way split or a broad, slower frost sweep.
      const spear=kind==="ice";
      for(let i=-1;i<=1;i++) voice(1840+i*217,spear?550:1080,.78,.17,.045*(i+1),false,i*.57);
      voice(spear?6700:900,340,1.05,.44,0,true,0,spear?.005:.19);
    } else if(kind==="salvo" || kind==="eruption" || kind==="rush") {
      const count=kind==="salvo"?3:1;
      for(let i=0;i<count;i++) {
        const side=count===1?0:(i-1)*.49;
        voice(kind==="rush"?390:162,49,.72,count===1?.47:.32,.08*i,false,side);
        voice(kind==="eruption"?5400:3100,260,.92,.53,.08*i,true,side);
      }
    } else {
      voice(kind==="quake"?86:171,36,1.14,.63);
      voice(2300,145,.77,.51,0,true);
      voice(101,52,.76,.27,kind==="fist"?.065:.17,false,-.28);
    }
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
      // These events also fire on skip. Retire any scheduled reveal or
      // build-up before playing the next scene's first note.
      if(id==="fight" || id==="victory" || id==="arrive") stop();
      if(!ctx || ctx.state!=="running" || muted()) return;
      if(id==="dash" || id==="perfect") voice(4600,140,.32,.58,0,true);
      if(id==="perfect") [660,990,1320].forEach((hz,i)=>voice(hz,hz*1.06,.69,.28,.061*i));
      if(id==="arrive") [440,554,659,880].forEach((hz,i)=>voice(hz,hz,.62,.26,.106*i));
      if(id==="ultimate") { voice(99,590,.86,.41);voice(190,5800,.83,.52,0,true); }
      if(id==="warn") {
        const notes=warnings[kind] || warnings.boulder;
        const ice=kind==="ice" || kind==="blizzard";
        notes.forEach((hz,i)=>voice(hz,hz*(ice?1.018:.73),.52,ice?.16:.38,i*.21));
        voice(220,ice?5700:1340,.82,.32,0,true,0,.51);
      }
      if(id==="cast") cast(kind);
      if(id==="guard" || id==="armor") voice(315,93,.25,.29);
      if(id==="rupture") {
        if(kind==="Rime") [991,1470,2010,2600].forEach((hz,i)=>voice(hz,hz*.87,.77,.24,.063*i,false,i%2?.59:-.59));
        else voice(kind==="Atlas"?91:138,35,1.14,.65);
        for(const side of [-1,1]) voice(kind==="Cinder"?3600:890,80,1.31,.64,side<0?.03:.15,true,.63*side);
      }
      if(id==="release") { voice(1100,7600,.23,.47,0,true);voice(870,140,.31,.29); }
      if(id==="charged") { voice(440,880,.35,.3);voice(660,1320,.4,.23,.05); }
      if(id==="dive") { voice(95,1600,.72,.68,0,true);voice(170,54,.71,.32); }
      if(id==="finale") {
        // Crescendo through Zeus's wind-up, then drop out before contact.
        // The release and thunderclap are driven by actual animation events.
        voice(55,110,1.57,.36,0,false,0,1.08);
        voice(110,440,1.48,.24,.13,false,.22,1.18);
        voice(130,6400,1.38,.55,.21,true,-.22,1.16);
      }
      if(id==="strike") { voice(7900,660,.24,.63,0,true);voice(322,52,.45,.57);voice(950,90,.74,.44,.083,true); }
      if(id==="break") {
        const final=kind==="Cinder";
        if(final) voice(8800,800,.28,.82,0,true,0,.004);
        voice(132,33,1.54,.67,final?.022:.09);
        voice(2200,95,1.72,.73,.08,true);
        voice(78,39,1.38,.45,.25);
      }
      if(["hit","reveal","defeat"].includes(id)) {
        voice(110,32,1.58,.65);voice(2100,86,1.95,.84,.02,true);
      }
      if(id==="dodge") [587,880].forEach((hz,i)=>voice(hz,hz,.93,.27,.12*i));
      if(id==="victory") {
        voice(147,147,2.44,.32);
        [294,370,440,587,880].forEach((hz,i)=>voice(hz,hz,1.67,.24,.126*i,false,(i-2)*.2,.048));
      }
    },
  };
}
