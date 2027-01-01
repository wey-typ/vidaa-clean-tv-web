// PKJ Remote, the phone side of the PKJ home screen: trackpad, typing, shortcuts and the YouTube buttons.
// The TV answers with what it is showing ({screen, text, query, yt}), so this only ever draws the TV's own state.
const $ = (id) => document.getElementById(id);
const TAP_MS = 350, TAP_PX = 9, EVERY = 40; // one message per 40 ms at most while a finger slides

// Slow fingers place the arrow precisely, fast ones cross the screen in one swipe.
export const gain = (px, ms) => Math.min(6, 1.8 + 2.6 * (px / Math.max(8, ms)));

export function createPad(send) {
  let now = null, sent = null, typing = 0;
  const box = $("rtext"), say = (a, more) => send({ t: "r", a, ...more });

  // ---- trackpad ----
  const area = $("track"); let id = null, lx = 0, ly = 0, at = 0, t0 = 0, far = 0, dx = 0, dy = 0, timer = 0;
  const flush = () => { timer = 0; if (dx || dy) say("move", { x: Math.round(dx), y: Math.round(dy) }); dx = dy = 0; };
  area.addEventListener("pointerdown", (e) => { if (id !== null) return; id = e.pointerId; area.setPointerCapture(id); lx = e.clientX; ly = e.clientY; t0 = at = e.timeStamp; far = 0; area.classList.add("on"); });
  area.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const mx = e.clientX - lx, my = e.clientY - ly, d = Math.hypot(mx, my), g = gain(d, e.timeStamp - at);
    lx = e.clientX; ly = e.clientY; at = e.timeStamp; far += d;
    if (far < TAP_PX) return;
    dx += mx * g; dy += my * g;
    if (!timer) timer = setTimeout(flush, EVERY);
  });
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = null; area.classList.remove("on"); clearTimeout(timer); flush();
    if (e.type !== "pointerup" || far >= TAP_PX || e.timeStamp - t0 > TAP_MS) return;
    if (navigator.vibrate) navigator.vibrate(12);
    // The TV has already told us the arrow is on a text field, so the keyboard can open inside this touch: iPhones
    // refuse to open it any later.
    if (now && now.text) wantKeys = true; else say("tap");
  };
  let wantKeys = false;
  area.addEventListener("pointerup", up); area.addEventListener("pointercancel", up);
  area.addEventListener("click", () => { if (wantKeys) { wantKeys = false; box.focus(); } });

  // ---- typing ----
  box.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => { if (now && now.screen === "search") say("text", { v: sent = box.value }); }, 120); });
  $("rform").addEventListener("submit", (e) => {
    e.preventDefault(); clearTimeout(typing);
    const v = box.value.trim(); if (!v) return;
    box.blur();
    say("enter", { v });
  });

  for (const b of document.querySelectorAll("#vremote [data-go]")) b.addEventListener("click", () => say("go", { to: b.dataset.go }));
  for (const b of document.querySelectorAll("#vremote [data-yt]")) b.addEventListener("click", () => say("yt", { op: b.dataset.yt }));
  $("rback").addEventListener("click", () => say("back"));

  return {
    draw(r, boss, hostName) {
      const was = now; now = r;
      $("ronly").hidden = boss; $("rall").hidden = !boss;
      $("ronly").textContent = hostName ? hostName + " has the remote." : "";
      for (const b of document.querySelectorAll("#vremote [data-go]")) b.classList.toggle("on", b.dataset.go === (r.screen === "search" || r.screen === "youtube" ? "browser" : r.screen));
      const search = r.screen === "search", yt = r.screen === "youtube";
      $("rform").hidden = !search; $("ryt").hidden = !yt; $("track").hidden = yt;
      $("rback").disabled = r.screen === "home";
      $("rhint").textContent = r.text ? "Tap to type" : "Slide to move the arrow. Tap to choose.";
      if (yt) { $("rtitle").textContent = r.yt.note || r.yt.title || "YouTube"; $("rplay").textContent = r.yt.playing ? "Pause" : "Play"; for (const b of document.querySelectorAll("#ryt .list")) b.hidden = !r.yt.list; }
      // The TV's text field, unless this phone is typing in it right now.
      if (search && document.activeElement !== box && (r.query !== sent || !was || was.screen !== "search")) box.value = r.query;
      if (!search && document.activeElement === box) box.blur();
    },
  };
}
