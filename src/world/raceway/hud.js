import "./style.css";
import { course } from "./course.js";
import { clock } from "./sim.js";

const ORDINAL=["","1st","2nd","3rd","4th","5th","6th"];

function mapPath(){
  // Seen from above, start straight pointing up the screen.
  const xs=course.pos.map(p=>p[0]), zs=course.pos.map(p=>p[2]);
  const x0=Math.min(...xs)-34,z0=Math.min(...zs)-34;
  const box=[x0,z0,Math.max(...xs)-x0+34,Math.max(...zs)-z0+34];
  const d=course.pos.filter((_,i)=>i%4===0).map((p,i)=>(i?"L":"M")+p[0].toFixed(0)+" "+p[2].toFixed(0)).join("")+"Z";
  return {box:box.map(Math.round).join(" "),d};
}

export function raceHUD(on){
  const root=document.createElement("section");
  root.className="race";
  root.hidden=true;
  root.setAttribute("aria-label","Thousand Gates race");
  const map=mapPath();
  root.innerHTML=`
    <div class="race-steer" aria-hidden="true"><i data-steer="-1"></i><i data-steer="1"></i></div>
    <div class="race-time" aria-hidden="true"><b>0:00.00</b><span class="race-place"></span><span class="race-gap"></span></div>
    <svg class="race-map" viewBox="${map.box}" aria-hidden="true"><path d="${map.d}"/><path class="edge" d="${map.d}"/><g></g></svg>
    <div class="race-charge" role="img" aria-label="Boost charge"><div>${"<i></i>".repeat(10)}</div><p>Hold the light to fill the lanterns</p></div>
    <div class="race-speed" aria-hidden="true"><b>0</b> km/h</div>
    <p class="race-call" role="status" aria-live="polite"></p>
    <button class="race-boost" type="button" aria-label="Boost">Boost</button>
    <nav class="race-tools"><button type="button" data-do="sound"></button><button type="button" data-do="pause">Pause</button><button type="button" data-do="leave">Leave</button></nav>
    <div class="race-start">
      <div class="race-intro">
        <h2>Thousand Gates</h2>
        <p class="race-pitch"></p>
        <button type="button" class="race-go" data-do="race">Start race</button>
        <ul class="race-keys"></ul>
      </div>
      <div class="race-ema race-standings"><h3></h3><ol></ol><p></p></div>
    </div>
    <div class="race-pause" hidden><h2>Paused</h2>
      <button type="button" class="race-go" data-do="pause">Resume</button><button type="button" data-do="race">Restart</button><button type="button" data-do="leave">Back to the island</button></div>
    <div class="race-result" hidden>
      <div class="race-ema race-wish">
        <h3></h3><strong class="race-final"></strong><p class="race-verdict"></p>
        <form><label>Name on your plaque<input name="name" maxlength="14" autocomplete="nickname" required></label><button type="submit">Hang it on the board</button></form>
        <p class="race-note" role="status"></p>
      </div>
      <div class="race-next">
        <button type="button" class="race-go" data-do="race">Race again</button>
        <button type="button" data-do="share">Copy challenge link</button>
        <button type="button" data-do="leave">Back to the island</button>
      </div>
      <div class="race-ema race-standings"><h3></h3><ol></ol><p></p></div>
    </div>`;
  document.body.append(root);
  const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
  const lanterns=$$(".race-charge i"), dots=$(".race-map g"), call=$(".race-call"), time=$(".race-time b");
  const placeText=$(".race-place"), gap=$(".race-gap"), speed=$(".race-speed b"), form=$(".race-wish form"), note=$(".race-note");
  let callTimer=0, lit=-1;
  const put=(node,text)=>{if(node.textContent!==text) node.textContent=text;};
  root.addEventListener("click",e=>{
    const action=e.target.closest("[data-do]")?.dataset.do;
    if(action) on[action]();
  });
  form.onsubmit=e=>{e.preventDefault();on.submit(form.elements.name.value);};

  return {
    root,form,
    boost:$(".race-boost"), steer:$(".race-steer"),
    phase(name){
      root.dataset.phase=name;
      $(".race-start").hidden=name!=="menu";
      $(".race-result").hidden=name!=="finish";
      if(name==="menu"||name==="finish") (name==="menu"?$(".race-start"):$(".race-result")).querySelector(".race-go").focus({preventScroll:true});
    },
    paused(value){$(".race-pause").hidden=!value;if(value) $(".race-pause .race-go").focus({preventScroll:true});},
    sound(value){const b=$('[data-do="sound"]');put(b,value?"Sound on":"Sound off");b.setAttribute("aria-pressed",String(value));},
    menu({touch,friend,best}){
      put($(".race-pitch"),friend?`${friend.name} drove ${clock(friend.time)} and wants you to beat it.`:
        best?`Your best is ${clock(best.time)}. Hold the ribbon of light and beat it.`:
        "Hold the ribbon of light to charge your boost. Beat Sam to the last gate.");
      const keys=touch?[["Left or right side","Steer"],["Boost button","Hold to boost"]]:
        [["A D","Steer"],["Space","Hold to boost"],["S","Brake"]];
      $(".race-keys").replaceChildren(...keys.map(([k,v])=>{
        const li=document.createElement("li"),b=document.createElement("kbd");b.textContent=k;li.append(b,v);return li;}));
    },
    standings(rows,{title,note:text="",mark=-1}){
      for(const panel of $$(".race-standings")){
        panel.querySelector("h3").textContent=title;
        panel.querySelector("p").textContent=text;
        panel.querySelector("ol").replaceChildren(...rows.slice(0,8).map((r,i)=>{
          const li=document.createElement("li"),n=document.createElement("span"),t=document.createElement("b");
          n.textContent=r.name;t.textContent=clock(r.time);li.append(n,t);
          li.classList.toggle("mine",i===mark);return li;}));
      }
    },
    result({title,time:ms,verdict,name,canPost}){
      put($(".race-wish h3"),title);
      put($(".race-final"),clock(ms));
      put($(".race-verdict"),verdict);
      form.hidden=!canPost;
      form.elements.name.value=name;
      form.querySelector("button").disabled=false;
      note.textContent="";
    },
    note(text,done=false){note.textContent=text;if(done) form.hidden=true;form.querySelector("button").disabled=false;},
    busy(){form.querySelector("button").disabled=true;note.textContent="Checking your run…";},
    call(text,seconds=1,tone=""){
      call.textContent=text;call.dataset.tone=tone;
      call.classList.remove("show");void call.offsetWidth;call.classList.add("show");
      callTimer=seconds;
    },
    clear(){call.classList.remove("show");callTimer=0;},
    update(dt,{ms,place,field,delta,rival,pose,karts}){
      if(callTimer>0 && (callTimer-=dt)<=0) call.classList.remove("show");
      put(time,clock(ms));
      put(placeText,`${ORDINAL[place]} of ${field}`);
      put(gap,delta===null?"":`${delta<=0?"−":"+"}${(Math.abs(delta)/1000).toFixed(2)} ${rival}`);
      gap.classList.toggle("ahead",delta!==null && delta<=0);
      put(speed,String(Math.round(pose.v*3.6)));
      const count=Math.ceil(pose.charge*10-.05);
      if(count!==lit){lit=count;lanterns.forEach((l,i)=>l.classList.toggle("lit",i<count));}
      root.classList.toggle("holding",pose.on);
      root.classList.toggle("boosting",pose.boosting);
      root.classList.toggle("charged",pose.charge>.98);
      while(dots.childElementCount<karts.length) dots.append(document.createElementNS("http://www.w3.org/2000/svg","circle"));
      while(dots.childElementCount>karts.length) dots.lastChild.remove();
      karts.forEach(({s,color,me},i)=>{
        const c=dots.children[i],p=course.pos[Math.floor(s/2)%course.count];
        c.setAttribute("cx",p[0].toFixed(0));c.setAttribute("cy",p[2].toFixed(0));
        c.setAttribute("r",me?26:18);c.setAttribute("fill",color);
      });
    }
  };
}
