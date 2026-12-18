// Wait only on short taps. A held charge or an aimed drag releases immediately.
// Capture the raycast now so camera motion can't redirect a pending single tap.
export function tapGesture() {
  let down=null,waiting=null;
  function start(e) {
    const {timeStamp:time,clientX:x,clientY:y,pointerType:type}=e;
    if(waiting && time<=waiting.until && type===waiting.type &&
        Math.hypot(x-waiting.x,y-waiting.y)<(type==="touch"?52:26)) {
      waiting=down=null;
      return true;
    }
    down={time,x,y,type};
    return false;
  }
  function finish(e,aim) {
    const first=down;
    down=null;
    if(!first || e.timeStamp-first.time>=170 ||
      Math.hypot(e.clientX-first.x,e.clientY-first.y)>14) return aim;
    waiting={...first,until:e.timeStamp+245,aim};
    return null;
  }
  function flush(now) {
    if(!waiting || now<waiting.until) return null;
    const result=waiting.aim;
    waiting=null;
    return result;
  }
  return {start,finish,flush,reset(){waiting=down=null;}};
}
