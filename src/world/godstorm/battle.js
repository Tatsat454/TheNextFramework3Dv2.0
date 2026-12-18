export const TITANS = [
  { name:"Cinder", x:-21, z:-16, size:1.03, color:"#ff7951", max:7 },
  { name:"Atlas",  x:8, z:-42, size:1.46, color:"#ffbf50", max:11 },
  { name:"Rime",   x:36, z:-14, size:1.08, color:"#54edff", max:7 },
];
export const GATE = {x:8,y:34,z:-3};
export const REVEAL=5.6, FINALE=5.15, SMITE=2.08, FLIGHT=2.05;
export const CHARGE=.96, WIND=.24, DIVE=1.26, CONTACT=.69, REST=3.8;
export const inCloud = p => Math.hypot((p.x-GATE.x)/13,(p.y-GATE.y)/8.5,(p.z-GATE.z)/11.5) <= 1;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,u)=>a+(b-a)*u;
const ease=u=>u*u*(3-2*u);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

export function createBattle(heightAt,event=()=>{}) {
  const titans=TITANS.map(d=>({...d,y:heightAt(d.x,d.z)}));
  const player={};
  const b={player,titans};
  function reset(reveal=true) {
    Object.assign(player,{x:-3,y:23,z:19,hp:3,charged:false,vx:0,vy:0,vz:0});
    for(const t of titans) Object.assign(t,{hp:t.max,hit:0,fall:0});
    Object.assign(b,{phase:reveal?"reveal":"fight",elapsed:0,reveal:reveal?0:REVEAL,started:false,selected:1,
      incoming:null,nextShot:2.65,turn:0,flash:0,finish:0,combo:0,charge:0,attack:null,diveWait:0,last:null});
  }
  function select(i) {
    if(titans[i]?.hp && !b.attack && b.phase==="fight") b.selected=i;
  }
  function cycle() {
    for(let j=1;j<=titans.length;j++) {
      const i=(b.selected+j)%titans.length;
      if(titans[i].hp) { b.selected=i; return; }
    }
  }
  function hit(target,damage,point) {
    if(!target) {event("miss",point);return;}
    target.hp=Math.max(0,target.hp-damage);
    target.hit=.25;
    event("strike",target,damage,point);
    if(target.hp) return;
    if(titans.every(t=>!t.hp)) {
      Object.assign(b,{phase:"finale",last:target,attack:null,incoming:null,finish:0});
      event("finale",target);
    } else {
      event("break",target);
      if(b.selected===titans.indexOf(target)) cycle();
    }
  }
  function launch(aim) {
    if(b.phase!=="fight" || b.attack || !aim) return;
    const power=b.charge;
    b.attack={kind:"bolt",age:0,power,...aim,damage:(power>=1?3:1)+(aim.core?1:0)+(player.charged?1:0),
      travel:clamp(distance(player,aim.point)/125,.24,.61)};
    b.charge=0;
    player.charged=false;
  }
  function dive() {
    const target=titans[b.selected];
    const dx=player.x-target.x,dz=player.z-target.z;
    const ratio=(target.size*4.7+4)/Math.hypot(dx,dz);
    b.attack={kind:"dive",age:0,target,origin:{...player},
      end:{x:target.x+dx*ratio,y:target.y+target.size*11-3,z:target.z+dz*ratio}};
    b.diveWait=REST;
    b.charge=0;
    player.vx=player.vy=player.vz=0;
    event("dive");
  }
  function advanceAttack(dt) {
    const a=b.attack;
    const prev=a.age;
    a.age+=dt;
    if(a.kind==="bolt") {
      if(prev<WIND && a.age>=WIND) event("release",a);
      if(!a.landed && a.age>=WIND+a.travel) {
        a.landed=true;
        hit(a.target,a.damage,a.point);
      }
      if(a.age>=WIND+a.travel+.23) b.attack=null;
      return;
    }
    const down=a.age<CONTACT;
    const u=down?clamp(a.age/CONTACT,0,1):clamp((a.age-CONTACT)/(DIVE-CONTACT),0,1);
    const approach=down?u*u:1-.77*ease(u);
    for(const k of ["x","y","z"]) player[k]=mix(a.origin[k],a.end[k],approach);
    player.y+=Math.sin(Math.PI*u)*(down?9:4);
    if(prev<CONTACT && !down) {
      hit(a.target,4+(player.charged?1:0));
      player.charged=false;
    }
    if(a.age>=DIVE) b.attack=null;
  }
  function fly(dt,input) {
    const target=titans[b.selected];
    const angle=Math.atan2(target.x-player.x,target.z-player.z);
    const x=Math.sin(angle),z=Math.cos(angle);
    const forward=+!!input.forward-+!!input.backward, side=+!!input.right-+!!input.left;
    const blend=1-Math.exp(-10*dt),speed=25/Math.max(1,Math.hypot(forward,side));
    player.vx=mix(player.vx,(x*forward-z*side)*speed,blend);
    player.vz=mix(player.vz,(z*forward+x*side)*speed,blend);
    player.vy=mix(player.vy,(+!!input.up-+!!input.down)*18,blend);
    player.x=clamp(player.x+player.vx*dt,-58,68);
    player.z=clamp(player.z+player.vz*dt,-76,41);
    for(const t of titans) {
      if(!t.hp) continue;
      const dx=player.x-t.x,dz=player.z-t.z,r=Math.hypot(dx,dz),min=t.size*7+7;
      if(r<min) { player.x=t.x+dx*min/r;player.z=t.z+dz*min/r; }
    }
    player.y=clamp(player.y+player.vy*dt,Math.max(13,heightAt(player.x,player.z)+5),49);
  }
  function tick(dt,input={}) {
    if(b.phase==="reveal") {
      b.reveal+=dt;
      if(b.reveal>=REVEAL || input.skip) { b.reveal=REVEAL;b.phase="fight";event("fight"); }
      return;
    }
    b.flash=Math.max(0,b.flash-dt);
    if(b.phase==="finale") {
      const prev=b.finish;
      b.finish=input.skip?FINALE:b.finish+dt;
      if(prev<SMITE && b.finish>=SMITE) { b.last.hit=.25;event("break",b.last); }
      if(b.finish>=FINALE) { b.phase="victory";event("victory"); }
    }
    for(const t of titans) {
      t.hit=Math.max(0,t.hit-dt);
      if(!t.hp && (t!==b.last || b.finish>=SMITE)) t.fall=input.skip?1:Math.min(1,t.fall+dt*.82);
    }
    if(b.phase!=="fight") { if(b.phase==="defeat") b.finish+=dt;return; }
    if(!b.started) {
      if(!Object.values(input).some(Boolean)) return;
      b.started=true;
    }
    b.elapsed+=dt;
    b.diveWait=Math.max(0,b.diveWait-dt);
    if(b.attack?.kind!=="dive") fly(dt,input);
    if(!b.attack) {
      if(input.dive && !b.diveWait) dive();
      else if(input.aim) launch(input.aim);
      else if(input.fire) {
        const prev=b.charge;
        b.charge=Math.min(1,b.charge+dt/CHARGE);
        if(prev<1 && b.charge===1) event("charged");
      } else b.charge=0;
    }
    if(b.attack) advanceAttack(dt);
    if(b.phase!=="fight") return;
    if(!b.incoming && b.elapsed>=b.nextShot) {
      let index;
      do { index=[0,2,1][b.turn++%3]; } while(!titans[index].hp);
      b.incoming={from:titans[index],x:player.x,y:player.y,z:player.z,age:0};
      event("warn",b.incoming);
    }
    const shot=b.incoming;
    if(!shot) return;
    shot.age+=dt;
    if(shot.age<FLIGHT) return;
    if(distance(player,shot)<5.2) {
      player.hp--;
      b.flash=.34;
      event("hit",shot);
      if(!player.hp) { b.phase="defeat"; b.attack=null;b.charge=0;event("defeat"); }
    } else {
      player.charged=true;
      b.combo++;
      event("dodge",shot);
    }
    b.incoming=null;
    b.nextShot=b.elapsed+(titans.filter(t=>t.hp).length===1 ? .35 : .72);
  }
  reset();
  return Object.assign(b,{reset,tick,select,cycle:()=>{if(!b.attack && b.phase==="fight") cycle();}});
}
