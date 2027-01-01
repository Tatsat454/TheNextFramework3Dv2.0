import { mulberry32 } from "../noise.js";

// Pitch and rhythm identify a wind-up before the weapon moves. All finish
// before even the fastest second cast. Low stone, high ice, rising fire.
const warnings={
  boulder:[110,82], fist:[164,110,82], quake:[65,65,65],
  ice:[988,1480,1976], blizzard:[1318,988], ray:[740,880], wisps:[1760,1480,1760], zero:[494,494,494],
  salvo:[220,294,440], eruption:[147,392], rush:[165,330,660], breath:[196,262], embers:[330,294,330], nova:[123,123,123]
};
// Which recording each attack leaves the Titan with, and how fast to play it.
const casts={boulder:["hurl",1],quake:["slam",1],fist:["slam",1.25],ice:["frost",1],blizzard:["frost",.8],wisps:["frost",1.3],
  zero:["frost",.55],salvo:["fire",1.15],eruption:["fire",.9],rush:["fire",.75],embers:["fire",1.4],nova:["fire",.5],
  ray:["beam",1.1],breath:["beam",.85]};
const EFFECTS=["strike","throw","shatter","hurl","slam","frost","fire","beam","smite","hurt","parry","fall"];
// Seconds of music between the two matching bars. Each file carries a
// quarter second either side, so the encoder's padding never reaches the join.
const THEMES={Atlas:59.221,Rime:58.504,Cinder:50.221}, LEAD=.25;
export const LINES={
  Atlas:{intro:"Little god of storms. I have carried the whole sky. You, I will simply drop.",
    rage:"Enough! Now YOU carry the mountain!",win:"Down you go."},
  Rime:{intro:"Hush now, little thunder. Everything here is still. Everything here is mine.",
    rage:"I will freeze the thunder in your throat!",win:"Sleep."},
  Cinder:{intro:"Ha! I asked for a storm, and they sent me a candle!",
    rage:"Yes! Burn! Burn the sky with me!",win:"Ashes. Every time."},
};

export function stormAudio(music) {
  let ctx,master,noise,samples,band,tone,speech,enabled=true,inside=false,held=false;
  // Outside, follow the island's music. Inside, the fight has its own switch.
  const muted=()=>inside?!enabled:music.muted || music.paused;
  const clips={},loading={},playing=new Set();
  let theme=null,wanted=null,fierce=false,hushed=0,late=null;
  const voices=new Map();
  const rng=mulberry32(511);
  function unlock() {
    if(!window.AudioContext || muted()) return;
    if(!ctx) {
      // Browsers only allow sound after a press. Every press tries again.
      if(navigator.userActivation?.hasBeenActive===false) return;
      ctx=new window.AudioContext();
      // Everything passes one soft ceiling. Ordinary levels go through untouched,
      // and a roar, a line and a hit in the same moment round off below full scale.
      const mix=ctx.createGain(),ceiling=ctx.createWaveShaper();
      mix.gain.value=.5;
      ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
        const x=i/1024-2,over=Math.abs(x)-.7;
        return over>0?Math.sign(x)*(.7+.27*Math.tanh(over/.27)):x;
      });
      mix.connect(ceiling).connect(ctx.destination);
      master=ctx.createGain();
      master.gain.value=.28;
      // Leave headroom for the island soundtrack even when a cast, hit
      // and armor break coincide. No look-ahead latency on the transient.
      const limiter=ctx.createWaveShaper();
      limiter.curve=Float32Array.from({length:1025},(_,i)=>.68*Math.tanh((i/512-1)/.68));
      master.connect(limiter).connect(mix);
      samples=ctx.createGain();
      samples.gain.value=.62;
      samples.connect(limiter);
      speech=ctx.createGain();
      speech.gain.value=.95;
      speech.connect(mix);
      tone=ctx.createBiquadFilter();
      tone.type="lowpass";
      tone.frequency.value=18000;
      band=ctx.createGain();
      band.gain.value=.5;
      tone.connect(band).connect(mix);
      noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=2*rng()-1;
      ctx.onstatechange=()=>{if(ctx.state!=="running") stop();};
    }
    if(ctx.state==="suspended" || ctx.state==="interrupted") ctx.resume().catch(()=>{});
    // Nothing is downloaded until the player is actually in the fight.
    if(inside) load();
  }
  function fetchClip(name) {
    return loading[name]??=fetch(`/storm/${name}.mp3`).then(r=>{
      if(!r.ok) throw Error(name);
      return r.arrayBuffer();
    }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
      clips[name]=buffer;
      if(THEMES[wanted] && name===wanted.toLowerCase()) score(wanted);
      // The first press came partway through the entrance.
      if(late && name===`say-${late.toLowerCase()}-intro`) { say(late,"intro",.2);late=null; }
    }).catch(()=>{ /* The synthesized effects still play without it. */ });
  }
  // The opening Titan first. The rest arrives while the player is busy.
  async function load() {
    await Promise.all([...EFFECTS,"atlas","roar-atlas","say-atlas-intro"].map(fetchClip));
    for(const name of ["atlas","rime","cinder"]) {
      await Promise.all(["rage","win","intro"].map(k=>fetchClip(`say-${name}-${k}`)));
      await fetchClip("roar-"+name);
      await fetchClip(name);
    }
  }
  function sample(name,volume=1,rate=1,delay=0,out=samples) {
    if(!clips[name]) return false;
    if(out===samples && playing.size>=18) return true;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=clips[name];
    src.playbackRate.value=rate;
    gain.gain.value=volume;
    src.connect(gain).connect(out);
    playing.add(src);
    src.onended=()=>{ playing.delete(src);gain.disconnect(); };
    src.start(ctx.currentTime+delay);
    return true;
  }
  const loose=()=>.92+rng()*.18;
  function level(time=.25) {
    if(!ctx) return;
    const quiet=hushed>ctx.currentTime;
    band.gain.setTargetAtTime(quiet?.2:fierce?.6:.5,ctx.currentTime,time);
  }
  let line=null,lines=0;
  function say(name,key,delay=0) {
    const id=`say-${name.toLowerCase()}-${key}`;
    const due=ctx.currentTime+delay;
    hush();
    if(!sample(id,1,1,delay,speech)) {
      // Still downloading. Speak late rather than never, but not out of place.
      const turn=++lines;
      loading[id]?.then(()=>{ if(inside && turn===lines && clips[id] && ctx.currentTime<due+1.5) say(name,key,Math.max(0,due-ctx.currentTime)); });
      return;
    }
    line=[...playing].at(-1);
    // Duck the band under the voice, then bring it back.
    const length=clips[id].duration+delay;
    hushed=ctx.currentTime+length;
    band.gain.setTargetAtTime(.2,ctx.currentTime+delay,.12);
    band.gain.setTargetAtTime(fierce?.6:.5,ctx.currentTime+length-.4,.3);
  }
  function hush() {
    if(line && playing.has(line)) line.stop();
    line=null;
    lines++;
    hushed=0;
  }
  function silence(time=.5) {
    if(!theme) return;
    const {src,gain}=theme;
    gain.gain.setTargetAtTime(0,ctx.currentTime,time/3);
    src.stop(ctx.currentTime+time*2);
    theme=null;
  }
  function score(name) {
    wanted=name;
    if(!ctx || ctx.state!=="running" || muted() || theme?.name===name) return;
    silence();
    const buffer=clips[name?.toLowerCase()];
    if(!buffer) return;
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=buffer;
    src.loop=true;
    src.loopStart=LEAD;
    src.loopEnd=LEAD+THEMES[name];
    gain.gain.setValueAtTime(0,ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1,ctx.currentTime+.4);
    src.connect(gain).connect(tone);
    src.start(0,LEAD);
    theme={name,src,gain};
    fierce=false;
    level();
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
    for(const src of playing) src.stop();
    playing.clear();
  }
  function cast(kind) {
    const [name,rate]=casts[kind]||[];
    const played=name && sample(name,["wisps","embers"].includes(kind)?.55:.95,rate*loose());
    if(played && !["quake","fist","eruption"].includes(kind)) return;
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
    unlock,stop,score,
    // The fight has its own music, so the island's steps aside until it ends.
    // A link straight to the fight skips the island's start button, so it can't
    // be read as muted.
    enter(direct=false) {
      enabled=direct || !muted();
      inside=true;
      held=!!music.playing;
      if(held) music.pause();
      wanted="Atlas";
      unlock();
    },
    leave() {
      silence(.3);
      stop();
      wanted=null;
      inside=false;
      if(held) music.resume();
      held=false;
    },
    toggle() {
      enabled=!enabled;
      if(enabled) { unlock();score(wanted); }
      else { stop();silence(.2); }
      return enabled;
    },
    // Muffle the band while paused, in slow motion or down to the last heart.
    mood(value) {
      if(!ctx || !tone) return;
      if(theme?.name!==wanted && wanted) score(wanted);
      if(value===tone.mood) return;
      tone.mood=value;
      const hz={paused:420,slow:900,weak:5200,hidden:60}[value]||18000;
      tone.frequency.setTargetAtTime(hz,ctx.currentTime,.07);
    },
    get audible(){return !muted();},
    cue(id,kind,force=0) {
      // Retire a scheduled reveal or build-up before playing the next scene's first note.
      if(id==="victory" || id==="arrive") stop();
      if(id==="arrive") { fierce=false;wanted=kind; }
      late=null;
      if(!ctx || ctx.state!=="running" || muted()) { if(id==="reveal") late=kind;return; }
      if(id==="reveal") { score(kind);say(kind,"intro",2.7); }
      if(id==="arrive") { score(kind);say(kind,"intro",.35);[440,554,659,880].forEach((hz,i)=>voice(hz,hz,.62,.2,.106*i)); }
      if(id==="fight") score(kind);
      if(id==="dash" || id==="perfect") voice(4600,140,.32,.5,0,true);
      if(id==="perfect") { sample("parry",.55,.8);[660,990,1320].forEach((hz,i)=>voice(hz,hz*1.06,.69,.28,.061*i)); }
      if(id==="ready") [660,880,1320].forEach((hz,i)=>voice(hz,hz,.5,.2,.07*i));
      if(id==="ultimate") { voice(99,590,.86,.41);voice(190,5800,.83,.52,0,true);sample("smite",1.3,1,.8); }
      if(id==="warn") {
        const notes=warnings[kind] || warnings.boulder;
        const ice=["ice","blizzard","ray","wisps","zero"].includes(kind);
        notes.forEach((hz,i)=>voice(hz,hz*(ice?1.018:.73),.42,ice?.11:.3,i*.16));
      }
      if(id==="lock") voice(1245,1245,.09,.2,0,false,0,.004);
      if(id==="cast") cast(kind);
      if(id==="guard") voice(315,93,.25,.2);
      if(id==="crack") { sample("strike",.5,1.5);voice(900,300,.16,.25); }
      if(id==="reflect") { sample("parry",1.1);voice(180,760,.4,.4); }
      if(id==="returned") { sample("shatter",.8,1.15);voice(90,38,.7,.6); }
      if(id==="pop") { sample("parry",.3,1.7*loose());voice(1400,500,.16,.16); }
      if(id==="stagger") {
        sample("shatter",1.25,.9);
        voice(74,34,1.2,.66);
        [392,523,659,784].forEach((hz,i)=>voice(hz,hz,.8,.2,.1+.07*i));
      }
      if(id==="recover") voice(330,110,.4,.24);
      if(id==="enrage") { fierce=true;level();theme?.src.playbackRate.setTargetAtTime(1.035,ctx.currentTime,.6);
        sample("roar-"+kind.toLowerCase(),1.2);say(kind,"rage",.75); }
      if(id==="rupture") {
        if(kind==="Rime") [991,1470,2010,2600].forEach((hz,i)=>voice(hz,hz*.87,.77,.24,.063*i,false,i%2?.59:-.59));
        else voice(kind==="Atlas"?91:138,35,1.14,.65);
        sample("shatter",1,kind==="Rime"?1.35:.8);
      }
      if(id==="release") { if(!sample("throw",.34,loose()*1.1)) voice(1100,7600,.2,.2,0,true); }
      if(id==="dive") { voice(95,1600,.72,.68,0,true);voice(170,54,.71,.32); }
      if(id==="finale") {
        // Crescendo through Zeus's wind-up, then drop out before contact.
        // The release and thunderclap are driven by actual animation events.
        voice(55,110,1.57,.36,0,false,0,1.08);
        voice(110,440,1.48,.24,.13,false,.22,1.18);
        voice(130,6400,1.38,.55,.21,true,-.22,1.16);
      }
      if(id==="strike") {
        // Quiet on armour, full on the core, and never twice at the same pitch.
        if(!sample("strike",.28+Math.min(.75,force*.07),loose())) voice(7900,660,.2,.3,0,true);
        if(force>=5) voice(240,48,.3,Math.min(.5,.2+force*.01));
      }
      if(id==="break") {
        hush();
        sample("fall",1.1,kind==="Rime"?1.25:1);
        const final=kind==="Cinder";
        if(final) voice(8800,800,.28,.82,0,true,0,.004);
        voice(132,33,1.54,.67,final?.022:.09);
        voice(78,39,1.38,.45,.25);
      }
      if(id==="hit") { sample("hurt",1.1,loose());voice(110,40,.6,.5); }
      if(id==="reveal") { voice(110,32,1.58,.5);sample("smite",.7,.8,.1); }
      if(id==="defeat") { voice(110,32,1.58,.6);silence(1.6);wanted=null;say(kind,"win",.5); }
      if(id==="dodge") [587,880].forEach((hz,i)=>voice(hz,hz,.4,.13,.08*i));
      if(id==="victory") {
        silence(3);
        wanted=null;
        voice(147,147,2.44,.32);
        [294,370,440,587,880].forEach((hz,i)=>voice(hz,hz,1.67,.24,.126*i,false,(i-2)*.2,.048));
      }
    },
  };
}
