import "./style.css";
import { ROADS, SECTIONS, LAPS, LENGTH, main } from "./track.js";
import { clock } from "./sim.js";
import { asset } from "./air.js";

export const ordinal=n=>n+(n%100>10&&n%100<14?"th":["th","st","nd","rd"][n%10]||"th");
const path=(road,a,b)=>{let d="";for(let s=a;s<=b;s+=7){const i=Math.min(road.n-1,Math.round(s))%road.n;d+=(d?"L":"M")+road.px[i].toFixed(0)+" "+road.pz[i].toFixed(0);}const i=Math.min(road.n-1,Math.round(b))%road.n;return d+"L"+road.px[i].toFixed(0)+" "+road.pz[i].toFixed(0);};
function mapMarkup(){
  const X=[...main.px],Z=[...main.pz],x0=Math.min(...X)-40,z0=Math.min(...Z)-40,box=[x0,z0,Math.max(...X)-x0+40,Math.max(...Z)-z0+40].map(Math.round).join(" ");
  const parts=SECTIONS.map((q,i)=>`<path stroke="${q.color}" d="${path(main,q.from,i<5?SECTIONS[i+1].from:LENGTH-2)}"/>`).join("");
  return `<svg class="race-map" viewBox="${box}" aria-hidden="true"><g class="race-cuts">${ROADS.slice(1).map(r=>`<path d="${path(r,0,r.n-1)}"/>`).join("")}</g><path class="race-under" d="${path(main,0,LENGTH-1)}Z"/><g class="race-line">${parts}</g><g class="race-dots"></g></svg>`;
}
const KEYS=[["W","Accelerate"],["A D","Steer"],["Space","Hold to drift, tap to hop"],["E or Shift","Boost"],["S","Brake"]];
const TOUCH=[["Left thumb","Steer"],["Drift","Hold through a bend"],["Boost","Spend your charge"]];

export function createHud(on){
  const root=document.createElement("section");
  root.className="race";root.hidden=true;root.setAttribute("aria-label","Stormbreak Speedway race");
  const logo=`<img class="race-logo" src="${asset("logo.webp")}" alt="Stormbreak Speedway" draggable="false">`;
  root.innerHTML=`
    <div class="race-live" aria-hidden="true">
      <div class="race-place"><b></b><i></i></div>
      <div class="race-lap"></div>
      <div class="race-time"><b></b><span></span></div>
      ${mapMarkup()}
      <div class="race-power"><p class="race-speed"><b>0</b> km/h</p><div class="race-tank"><i></i></div></div>
      <div class="race-alert" data-kind=""><i></i><i></i><i></i><span></span></div>
    </div>
    <p class="race-section" aria-hidden="true"></p>
    <p class="race-call" role="status" aria-live="polite"></p>
    <div class="race-steer" aria-hidden="true"><i data-steer="-1"></i><i data-steer="1"></i></div>
    <button class="race-drift" type="button">Drift</button>
    <button class="race-boost" type="button">Boost</button>
    <nav class="race-tools"><button type="button" data-do="sound"></button><button type="button" data-do="pause">Pause</button><button type="button" data-do="leave">Leave</button></nav>
    <div class="race-start" hidden>
      <div class="race-intro"><h2>${logo}</h2>
        <p class="race-pitch"></p>
        <button type="button" class="race-go" data-do="race">Start race</button>
        <ul class="race-keys"></ul></div>
      <div class="race-board"><h3></h3><ol></ol><p></p></div>
    </div>
    <div class="race-pause" hidden><h2>Paused</h2>
      <button type="button" class="race-go" data-do="pause">Resume</button><button type="button" data-do="race">Restart <kbd>R</kbd></button><button type="button" data-do="leave">Back to the island</button></div>
    <div class="race-result" hidden>
      <div class="race-mine"><strong class="race-final"></strong><p class="race-clock"></p><p class="race-verdict"></p>
        <form><label>Name for the board<input name="name" maxlength="14" autocomplete="nickname" required></label><button type="submit">Post time</button></form>
        <p class="race-note" role="status"></p>
        <div class="race-next"><button type="button" class="race-go" data-do="race">Race again</button><button type="button" data-do="share">Copy challenge link</button><button type="button" data-do="leave">Back to the island</button></div></div>
      <div class="race-board race-order"><h3>Finishing order</h3><ol></ol></div>
      <div class="race-board race-fast"><h3></h3><ol></ol><p></p></div>
    </div>
    <div class="race-load" hidden><div class="race-eye" style="background-image:url('${asset("vortex.jpg")}')"></div>${logo}<div class="race-progress" role="progressbar" aria-label="Loading the course" aria-valuemin="0" aria-valuemax="100"><i></i></div><p></p></div>`;
  document.body.append(root);
  const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)],put=(n,t)=>{if(n.textContent!==t) n.textContent=t;};
  const el={place:$(".race-place b"),th:$(".race-place i"),lap:$(".race-lap"),time:$(".race-time b"),gap:$(".race-time span"),speed:$(".race-speed b"),tank:$(".race-tank i"),alert:$(".race-alert"),word:$(".race-alert span"),call:$(".race-call"),section:$(".race-section"),dots:$(".race-dots"),load:$(".race-load"),form:$("form"),note:$(".race-note")};
  let callTimer=0,sectionTimer=0,rank=0;
  root.addEventListener("click",e=>{const b=e.target.closest("[data-do]");if(!b) return;on[b.dataset.do]();if(root.dataset.phase==="race"&&$(".race-pause").hidden) b.blur();}); // or the next hop would press it again
  el.form.onsubmit=e=>{e.preventDefault();on.submit(el.form.elements.name.value);};
  const list=(node,rows)=>node.replaceChildren(...rows.map(({name,value,color,mine,place})=>{const li=document.createElement("li"),n=document.createElement("span"),t=document.createElement("b");n.textContent=name;t.textContent=value;if(color) li.style.setProperty("--kart",color);li.append(n,t);li.classList.toggle("mine",!!mine);if(place) li.value=place;return li;}));
  return {
    root,steer:$(".race-steer"),boost:$(".race-boost"),drift:$(".race-drift"),
    phase(name){root.dataset.phase=name;$(".race-start").hidden=name!=="menu";$(".race-result").hidden=name!=="finish";if(name==="menu"||name==="finish") $(name==="menu"?".race-start .race-go":".race-result .race-go").focus({preventScroll:true});},
    loading(k,text){el.load.hidden=false;el.load.classList.remove("done");el.load.querySelector("i").style.transform=`scaleX(${k})`;$(".race-progress").setAttribute("aria-valuenow",String(Math.round(k*100)));put(el.load.querySelector("p"),text);},
    loaded(){el.load.classList.add("done");setTimeout(()=>{if(el.load.classList.contains("done")) el.load.hidden=true;},700);},
    paused(v){$(".race-pause").hidden=!v;if(v) $(".race-pause .race-go").focus({preventScroll:true});},
    sound(v){const b=$('[data-do="sound"]');put(b,v?"Sound on":"Sound off");b.setAttribute("aria-pressed",String(v));},
    menu({touch,friend,best}){
      put($(".race-pitch"),friend?`${friend.name} finished in ${clock(friend.time)} and wants you to beat it.`:best?`Your best is ${clock(best.time)}. The storm hasn't got any kinder.`:"Three laps on islands above the clouds. Every lap the storm gets worse, and by the last one the road is falling away.");
      $(".race-keys").replaceChildren(...(touch?TOUCH:KEYS).map(([k,t])=>{const li=document.createElement("li"),b=document.createElement("kbd");b.textContent=k;li.append(b,t);return li;}));
    },
    standings(rows,{title,note="",mark=-1}){for(const p of [$(".race-start .race-board"),$(".race-fast")]){p.querySelector("h3").textContent=title;p.querySelector("p").textContent=note;list(p.querySelector("ol"),rows.slice(0,8).map((r,i)=>({name:r.name,value:clock(r.time),color:r.color,mine:i===mark})));}},
    order(rows){list($(".race-order ol"),rows);},
    result({place,time,verdict,name,canPost}){put($(".race-final"),ordinal(place));put($(".race-clock"),clock(time));put($(".race-verdict"),verdict);el.form.hidden=!canPost;el.form.elements.name.value=name;el.form.querySelector("button").disabled=false;el.note.textContent="";},
    note(text,done=false){el.note.textContent=text;if(done) el.form.hidden=true;el.form.querySelector("button").disabled=false;},
    busy(){el.form.querySelector("button").disabled=true;el.note.textContent="Checking your run…";},
    call(text,seconds=1,tone=""){el.call.textContent=text;el.call.dataset.tone=tone;el.call.classList.remove("show");void el.call.offsetWidth;el.call.classList.add("show");callTimer=seconds;},
    section(i){const q=SECTIONS[i];el.section.textContent=q.name;el.section.style.setProperty("--here",q.color);el.section.classList.remove("show");void el.section.offsetWidth;el.section.classList.add("show");sectionTimer=2.6;},
    alert(kind,text="",dir=0){if(el.alert.dataset.kind!==kind) el.alert.dataset.kind=kind;if(kind){put(el.word,text);el.alert.dataset.dir=dir<0?"left":dir>0?"right":"";}},
    clear(){el.call.classList.remove("show");el.section.classList.remove("show");callTimer=sectionTimer=0;el.alert.dataset.kind="";},
    update(dt,{ms,place,lap,gap,r,karts}){
      if(callTimer>0&&(callTimer-=dt)<=0) el.call.classList.remove("show");
      if(sectionTimer>0&&(sectionTimer-=dt)<=0) el.section.classList.remove("show");
      if(place!==rank){const o=ordinal(place);put(el.place,o.slice(0,-2));put(el.th,o.slice(-2));root.classList.toggle("leading",place===1);if(rank){const up=place<rank?"up":"down";$(".race-place").dataset.move="";void root.offsetWidth;$(".race-place").dataset.move=up;}rank=place;}
      put(el.lap,lap>=LAPS?"Final lap":`Lap ${lap} of ${LAPS}`);put(el.time,clock(ms));put(el.gap,gap||"");put(el.speed,String(Math.round(r.v*3.6)));
      el.tank.style.transform=`scaleX(${r.tank.toFixed(3)})`;root.classList.toggle("boosting",r.boost>0);root.classList.toggle("ready",r.tank>.98);
      while(el.dots.childElementCount<karts.length) el.dots.append(document.createElementNS("http://www.w3.org/2000/svg","circle"));
      while(el.dots.childElementCount>karts.length) el.dots.lastChild.remove();
      karts.forEach(({r:k,color,me},i)=>{const c=el.dots.children[i],road=ROADS[k.road],j=Math.min(road.n-1,Math.max(0,Math.floor(k.s)));c.setAttribute("cx",road.px[j].toFixed(0));c.setAttribute("cy",road.pz[j].toFixed(0));c.setAttribute("r",me?22:13);c.setAttribute("fill",color);if(me) c.setAttribute("class","me");});
    }
  };
}
