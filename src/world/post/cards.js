import { SOCIALS } from "../socials.js";
import { insignia } from "./art.js";

function stamp(route) {
  const c=document.createElement("canvas");
  c.height=c.width=128;
  const ctx=c.getContext("2d");
  ctx.translate(64,64);
  ctx.scale(128,128);
  insignia(ctx,route.id,route.color);
  c.setAttribute("aria-hidden","true");
  return c;
}

export function postUI(choose,leave) {
  const root=document.createElement("section");
  root.className="post-room";
  root.hidden=true;
  root.setAttribute("aria-label","Celestial Post Office");
  root.innerHTML=`
    <header><div class="post-title"><svg aria-hidden="true" width="47" height="44" viewBox="0 0 56 48" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2">
      <path d="M13 15h30v21H13z M13 16l15 11 15-11 M13 35l11-11M43 35L32 24 M13 19L1 14l5 9 7 3 M43 19l12-5-5 9-7 3 M8 27l5 3 M48 27l-5 3"/>
      <path fill="currentColor" d="M28 0l1.6 5L34 7l-4.4 1.5L28 13l-1.6-4.5L22 7l4.4-2z" stroke="none"/></svg>
      <div><small>ISLAND POST &nbsp; / &nbsp; 01</small>Celestial Post Office</div></div>
      <button class="post-exit">Exit <span aria-hidden="true">↗</span></button></header>
    <button class="post-near" hidden></button>
    <div class="post-stick" aria-hidden="true"><i></i></div>
    <footer><p class="post-hint">WASD to walk &nbsp; · &nbsp; Drag to look &nbsp; · &nbsp; Select a mailbox</p>
      <nav aria-label="Connect with Tatsat"></nav></footer>
    <dialog aria-labelledby="post-heading">
      <button class="post-close" aria-label="Close postcard">×</button>
      <div class="post-stamp"></div>
      <small class="post-mark">CELESTIAL POST &nbsp; ✦ &nbsp; 01</small>
      <h2 id="post-heading"></h2>
      <p class="post-address"></p>
      <a class="post-open" rel="noopener noreferrer" target="_blank"></a>
      <form hidden>
        <label>Your name<input name="name" autocomplete="name" maxlength="80" required pattern=".*\\S.*"></label>
        <label>Reply email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
        <label hidden>Website<input name="website" tabindex="-1" autocomplete="off"></label>
        <label>Message<textarea name="message" maxlength="2000" rows="4" required></textarea></label>
        <button class="post-send" type="submit" disabled>Send postcard</button>
        <p role="status"></p>
        <div class="post-backup" hidden><a>Open email app ↗</a><button type="button">Copy message</button></div>
      </form>
      <div class="post-sam" hidden><p>Welcome! I’m Sam, the postmaster. Pick a mailbox and I’ll help you reach Tatsat.</p>
        <button>Write a message</button></div>
    </dialog>`;
  document.body.append(root);
  const $=s=>root.querySelector(s);
  const dialog=$("dialog"), form=$("form"), external=$(".post-open"), status=$('[role="status"]');
  const backup=$(".post-backup"), send=$(".post-send");
  const email=SOCIALS.find(r=>r.id==="email");
  const buttons=SOCIALS.map((r,i)=>{
    const btn=document.createElement("button");
    const label=document.createElement("span");
    label.textContent=r.label;
    btn.append(stamp(r),label);
    btn.onclick=()=>choose(i);
    $("nav").append(btn);
    return btn;
  });
  const draft=()=>`${form.elements.message.value}\n\n${form.elements.name.value}\n${form.elements.email.value}`.trim();
  function mailto(){
    $(".post-backup a").href=email.url+"?subject=Celestial%20Post%20Office&body="+encodeURIComponent(draft());
  }
  function fallback(message){
    status.textContent=message;
    backup.hidden=false;
    mailto();
  }
  form.oninput=()=>{
    form.elements.message.setCustomValidity("");
    if(ready && !busy) status.textContent="";
    mailto();
  };
  $(".post-backup button").onclick=async()=>{
    try{
      await navigator.clipboard.writeText(draft());
      status.textContent="Message copied. Paste it into your email to Tatsat.";
    }catch{
      form.elements.message.select();
      status.textContent="Select Copy to save your message.";
    }
  };
  let ready=false, busy=false;
  async function checkMail(){
    if(ready || busy) return;
    try{
      const response=await fetch("/api/contact",{signal:AbortSignal.timeout(5000)});
      if(response.ok && (await response.json()).ready===true){
        ready=true;
        send.disabled=false;
        send.hidden=false;
        backup.hidden=true;
        status.textContent="";
        return;
      }
    }catch{/* Static previews have no Pages Function. */}
    send.hidden=true;
    fallback("Direct delivery is offline. You can finish this draft in your email app.");
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!ready || busy) return;
    const data=Object.fromEntries(new FormData(form));
    if(!data.message.trim()){
      form.elements.message.setCustomValidity("Write a message before sending.");
      form.reportValidity();
      return;
    }
    busy=true;
    send.disabled=true;
    for(const field of form.querySelectorAll("input,textarea")) field.readOnly=true;
    status.textContent="Sending your postcard…";
    backup.hidden=true;
    try{
      const response=await fetch("/api/contact",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
        signal:AbortSignal.timeout(15000)
      });
      if(response.ok && (await response.json()).sent===true){
        status.textContent="Postcard sent. Thanks for writing to Tatsat!";
        form.reset();
      }else if(response.status===429) fallback("Too many requests. Wait a minute or use your email app.");
      else fallback("Sending failed. Your draft is still here.");
    }catch{
      fallback("Delivery couldn’t be confirmed. Your draft is still here.");
    }finally{
      for(const field of form.querySelectorAll("input,textarea")) field.readOnly=false;
      busy=send.disabled=false;
    }
  };
  const close=()=>dialog.close();
  $(".post-close").onclick=close;
  $(".post-exit").onclick=leave;
  $(".post-sam button").onclick=()=>choose(SOCIALS.indexOf(email));
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) close();
  };
  return {
    root, dialog, close, stick:$(".post-stick"), near:$(".post-near"), hint:$(".post-hint"),
    open(i){
      const r=SOCIALS[i];
      const isMail=r===email;
      $(".post-sam").hidden=!!r;
      form.hidden=!isMail;
      external.hidden=!r||isMail;
      $(".post-stamp").replaceChildren(stamp(r||email));
      $("#post-heading").textContent=r?.name||"Sam";
      $(".post-address").textContent=r?.address||"Postmaster · Island Station";
      if(isMail) checkMail();
      else if(r){
        external.textContent=r.action+" ↗";
        external.href=r.url;
      }
      dialog.classList.toggle("writing",isMail);
      if(!dialog.open) dialog.showModal();
      (isMail?form.elements.name:r?external:$(".post-sam button")).focus({preventScroll:true});
    },
    highlight(i){
      buttons.forEach((btn,k)=>btn.classList.toggle("lit",i===k));
    }
  };
}
