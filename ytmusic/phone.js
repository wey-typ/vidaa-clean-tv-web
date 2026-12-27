// YouTube Music for our TV games: the phone side. A small music button opens a panel where you paste a
// YouTube Music (or YouTube) link; the TV plays it. send(data) goes to the TV; call onState(st) with the TV's replies.
const CSS = `
#ytmp-btn{position:fixed;z-index:9000;top:calc(8px + env(safe-area-inset-top));right:8px;width:40px;height:40px;border-radius:50%;
  border:1px solid rgba(255,255,255,.2);background:rgba(20,18,40,.85);color:#fff;font-size:20px;line-height:1;padding:0;display:flex;align-items:center;justify-content:center}
#ytmp-btn.on{background:#c4302b;border-color:#c4302b}
#ytmp-sheet{position:fixed;z-index:9001;inset:0;background:rgba(0,0,0,.6);display:none;align-items:flex-end;justify-content:center}
#ytmp-sheet.show{display:flex}
#ytmp-card{width:100%;max-width:480px;background:#1d1a33;color:#fff;border-radius:18px 18px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom));
  font:16px/1.4 system-ui,sans-serif;box-sizing:border-box}
#ytmp-card h2{margin:0 0 4px;font-size:19px;font-weight:600}
#ytmp-card p{margin:0 0 12px;color:#bdb8e0;font-size:14px}
#ytmp-card input{width:100%;box-sizing:border-box;font-size:16px;padding:12px;border-radius:10px;border:1px solid #4a4570;background:#110f22;color:#fff}
#ytmp-now{margin:12px 0;padding:10px 12px;border-radius:10px;background:#110f22;min-height:22px}
#ytmp-now small{display:block;color:#bdb8e0}
#ytmp-err{color:#ff9b8f;font-size:14px;min-height:18px;margin-top:6px}
.ytmp-row{display:flex;gap:8px;margin-top:10px}
.ytmp-row button{flex:1;font-size:16px;padding:12px 6px;border-radius:10px;border:1px solid #4a4570;background:#2a2650;color:#fff}
.ytmp-row button.main{background:#c4302b;border-color:#c4302b}
.ytmp-row button:disabled{opacity:.4}
#ytmp-signin{background:none;border:0;color:#bdb8e0;text-decoration:underline;font-size:14px;padding:10px 0 0}`;

const NOTE = "\u266B";

export function createPhoneMusic({ send }) {
  let st = null, heard = false;
  const style = document.createElement("style"); style.textContent = CSS; document.head.appendChild(style);
  const btn = document.createElement("button");
  btn.id = "ytmp-btn"; btn.type = "button"; btn.setAttribute("aria-label", "Music"); btn.textContent = NOTE;
  const sheet = document.createElement("div");
  sheet.id = "ytmp-sheet";
  sheet.innerHTML = `<div id="ytmp-card" role="dialog" aria-label="Music on the TV">
    <h2>Music on the TV</h2>
    <p>In YouTube Music, tap Share, then Copy link, and paste it here. A song or a playlist both work.</p>
    <input id="ytmp-link" type="url" inputmode="url" placeholder="Paste a YouTube Music link" autocomplete="off" spellcheck="false">
    <div class="ytmp-row"><button id="ytmp-play" class="main" type="button">Play on TV</button></div>
    <div id="ytmp-err" aria-live="polite"></div>
    <div id="ytmp-now">Nothing playing</div>
    <div class="ytmp-row"><button id="ytmp-prev" type="button">Back</button><button id="ytmp-pause" type="button">Pause</button>
      <button id="ytmp-next" type="button">Next</button><button id="ytmp-stop" type="button">Stop</button></div>
    <div class="ytmp-row"><button id="ytmp-close" type="button">Close</button></div>
    <button id="ytmp-signin" type="button">Sign in to YouTube on the TV</button>
  </div>`;
  document.body.append(btn, sheet);
  const $ = (id) => sheet.querySelector("#" + id);

  function render() {
    const on = !!(st && st.on);
    btn.classList.toggle("on", on && st.playing);
    $("ytmp-now").innerHTML = "";
    const line = document.createElement("span"), sub = document.createElement("small");
    if (!heard) line.textContent = "Waiting for the TV…";
    else if (!on) line.textContent = "Nothing playing";
    else {
      line.textContent = st.title || (st.playing ? "Playing" : "Starting…");
      sub.textContent = st.blocked ? "A YouTube ad may be playing first. If nothing plays, press OK on the TV remote." : st.author || "";
    }
    $("ytmp-now").append(line, sub);
    $("ytmp-err").textContent = (st && st.error) || "";
    $("ytmp-pause").textContent = on && st.playing ? "Pause" : "Resume";
    for (const id of ["ytmp-pause", "ytmp-stop"]) $(id).disabled = !on;
    for (const id of ["ytmp-prev", "ytmp-next"]) $(id).disabled = !(on && st.list);
  }

  const op = (o, extra) => send({ t: "music", op: o, ...extra });
  btn.addEventListener("click", () => { sheet.classList.add("show"); op("get"); render(); });
  $("ytmp-close").addEventListener("click", () => sheet.classList.remove("show"));
  sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.classList.remove("show"); });
  $("ytmp-play").addEventListener("click", () => {
    const link = $("ytmp-link").value.trim();
    if (!link) { $("ytmp-err").textContent = "Paste a link first."; return; }
    op("play", { link }); $("ytmp-link").value = "";
  });
  $("ytmp-link").addEventListener("input", () => { $("ytmp-err").textContent = ""; });
  $("ytmp-pause").addEventListener("click", () => op(st && st.playing ? "pause" : "resume"));
  $("ytmp-next").addEventListener("click", () => op("next"));
  $("ytmp-prev").addEventListener("click", () => op("prev"));
  $("ytmp-stop").addEventListener("click", () => op("stop"));
  $("ytmp-signin").addEventListener("click", () => {
    if (confirm("The TV will leave the game and open Google's sign-in page. Sign in with the remote (email, password, then approve on your phone if Google asks). When YouTube opens, press Home and open PKJ and the game again; the game is saved.")) op("signin");
  });
  render();

  return {
    onState(s) { st = s; heard = true; render(); },
    show(v) { btn.style.display = v ? "" : "none"; if (!v) sheet.classList.remove("show"); },
  };
}
