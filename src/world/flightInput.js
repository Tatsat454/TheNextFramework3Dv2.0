// Drag from anywhere in a zone. Each finger owns its gesture until release,
// so crossing the middle of the screen never swaps flight axes mid-move.
export function createFlightInput(canvas, enabled, openMenu) {
  const pointers = new Map();
  const axis = pixels => Math.sign(pixels) * Math.min(1, Math.max(0, Math.abs(pixels)-7)/48);
  canvas.addEventListener("pointerdown", event => {
    if (!enabled() || event.button !== 0) return;
    const x = event.clientX, y = event.clientY;
    const fraction = x / canvas.clientWidth;
    const zone = event.pointerType !== "touch" ? "look" :
      fraction < .42 ? "move" : fraction > .82 ? "altitude" : "look";
    if (zone !== "look") event.stopImmediatePropagation();
    for (const other of pointers.values()) other.tap = false;
    pointers.set(event.pointerId, {x,y,zone,dx:0,dy:0,tap:!pointers.size});
    canvas.setPointerCapture(event.pointerId);
  }, true);
  canvas.addEventListener("pointermove", event => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    p.dx = event.clientX-p.x;
    p.dy = p.y-event.clientY;
    if (Math.hypot(p.dx,p.dy)>7) p.tap = false;
  });
  function release(event) {
    const p = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (p?.tap && enabled() && event.type === "pointerup" &&
        Math.hypot(event.clientX-p.x,event.clientY-p.y)<=7) openMenu();
  }
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(type,release);
  return {
    reset() { pointers.clear(); },
    applyTo(input) {
      for (const p of pointers.values()) {
        if (p.zone === "move") {
          input.steerAxis = axis(p.dx);
          input.throttleAxis = axis(p.dy);
        } else if (p.zone === "altitude") {
          input.jump ||= p.dy > 7;
          input.down ||= p.dy < -7;
        }
      }
    },
  };
}
