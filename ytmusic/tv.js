// YouTube Music for our TV games: the TV side.
// Phones send {t:"music", op, link?}; the TV plays it in YouTube's own embedded player, shown small in a corner
// only while music is on (YouTube's rules: the player must stay visible, at least 200 × 200, and uncovered).
// Every phone gets {t:"music", st} back so its music panel shows what's playing.
import { parseLink } from "./link.js";

const SIZE = 200;
let apiPromise = null;

export function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { apiPromise = null; reject(new Error("api")); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

const CSS = `
#ytm-box{position:fixed;z-index:2147483000;display:flex;flex-direction:column;align-items:flex-end;gap:10px;pointer-events:none}
#ytm-box.br{right:28px;bottom:28px}#ytm-box.bl{left:28px;bottom:28px;align-items:flex-start}
#ytm-box.tr{right:28px;top:28px;flex-direction:column-reverse}#ytm-box.tl{left:28px;top:28px;flex-direction:column-reverse;align-items:flex-start}
#ytm-frame{width:${SIZE}px;height:${SIZE}px;border-radius:12px;overflow:hidden;background:#000;box-shadow:0 0 0 2px rgba(255,255,255,.14)}
#ytm-frame iframe{width:${SIZE}px;height:${SIZE}px;border:0;display:block}
#ytm-info{display:none;width:${SIZE}px;padding:8px 10px;box-sizing:border-box;border-radius:10px;background:rgba(0,0,0,.75);
  font:400 17px/1.3 system-ui,sans-serif;color:#ffd27a}
#ytm-box.blocked #ytm-info,#ytm-box.err #ytm-info{display:block}`;

// send(data): to every phone. onPlaying(bool): lets the game mute its own music while YouTube plays.
export function createTvMusic({ send, onPlaying = () => {}, corner = "br" } = {}) {
  let player = null, box = null, ready = false;
  let st = { on: false, playing: false, title: "", author: "", error: "", blocked: false, list: false };
  let pending = null, startTimer = null;

  function publish() {
    if (box) {
      box.classList.toggle("blocked", st.blocked && !st.error);
      box.classList.toggle("err", !!st.error);
      box.querySelector("#ytm-info").textContent = st.error || "An ad may be playing. If nothing plays, press OK on the remote.";
    }
    document.body.classList.toggle("ytm-on", st.on); // lets a game make room in its corner
    onPlaying(st.on && st.playing);
    send({ t: "music", st: { ...st } });
  }

  function build() {
    if (box) return;
    if (!document.getElementById("ytm-css")) {
      const c = document.createElement("style"); c.id = "ytm-css"; c.textContent = CSS; document.head.appendChild(c);
    }
    box = document.createElement("div");
    box.id = "ytm-box"; box.className = corner;
    // The song's name shows on the phones (and on YouTube's player as it starts); the TV only adds a note when stuck.
    box.innerHTML = `<div id="ytm-info"></div><div id="ytm-frame"><div id="ytm-player"></div></div>`;
    document.body.appendChild(box);
  }

  function readTitle() {
    try { const v = player.getVideoData(); st.title = v.title || ""; st.author = v.author || ""; } catch { /* not ready */ }
  }

  function onState(e) {
    const S = window.YT.PlayerState;
    if (e.data === S.PLAYING) { st.playing = true; st.blocked = false; st.error = ""; clearTimeout(startTimer); readTitle(); }
    else if (e.data === S.PAUSED || e.data === S.ENDED) st.playing = false;
    if (e.data === S.ENDED && !st.list) stop(); else publish();
  }

  function onError(e) {
    // 101/150: the owner doesn't allow embedding; 100: removed or private; 2/5: bad id or player error.
    const msg = e.data === 101 || e.data === 150 ? "This song can't play outside YouTube" : "This song can't be played";
    if (st.list) { try { player.nextVideo(); } catch { /* ignore */ } st.error = msg + ", skipping"; }
    else { st.error = msg; st.playing = false; }
    publish();
  }

  function cue(item) {
    clearTimeout(startTimer);
    st.list = !!item.list;
    // A song shared from inside a playlist plays the whole playlist from its start.
    if (item.list) player.loadPlaylist({ list: item.list, listType: "playlist", index: 0 });
    else player.loadVideoById(item.video);
    armStartCheck();
  }

  // Not playing a few seconds after a link: usually a YouTube ad (no ads with Premium), or the TV holding back sound
  // until someone presses the remote.
  function armStartCheck() {
    clearTimeout(startTimer);
    startTimer = setTimeout(() => { if (st.on && !st.playing) { st.blocked = true; publish(); } }, 4000);
  }

  async function play(link) {
    const item = parseLink(link);
    if (!item) { send({ t: "music", st: { ...st, error: "That isn't a YouTube or YouTube Music link" } }); return; }
    st = { ...st, on: true, playing: false, title: "", author: "", error: "", blocked: false };
    build(); publish();
    if (player && ready) { cue(item); return; }
    pending = item;
    if (player) return;
    try {
      const YT = await loadApi();
      // The first song or playlist goes in when the player is made: a playlist loaded into an empty player doesn't start.
      const first = pending; pending = null;
      const vars = { autoplay: 1, playsinline: 1, controls: 0, rel: 0, iv_load_policy: 3, fs: 0, disablekb: 1, origin: location.origin };
      if (first.list) Object.assign(vars, { listType: "playlist", list: first.list });
      st.list = !!first.list;
      armStartCheck();
      const opts = { width: SIZE, height: SIZE, playerVars: vars };
      if (!first.list) opts.videoId = first.video; // the key must be absent, not undefined, for a playlist
      player = new YT.Player("ytm-player", {
        ...opts,
        events: {
          onReady: () => {
            ready = true;
            try { player.setVolume(70); player.playVideo(); } catch { /* ignore */ }
            if (pending) { cue(pending); pending = null; } // a link pasted while the player was loading
          },
          onStateChange: onState, onError,
        },
      });
    } catch (e) { console.error("ytmusic:", e && e.message); st.error = "YouTube didn't load"; publish(); }
  }

  function stop() {
    clearTimeout(startTimer);
    try { if (player) player.destroy(); } catch { /* ignore */ }
    player = null; ready = false; pending = null;
    if (box) { box.remove(); box = null; }
    st = { on: false, playing: false, title: "", author: "", error: "", blocked: false, list: false };
    publish();
  }

  // A remote key press counts as permission to play sound: retry a start the TV held back.
  function unlock() {
    if (player && ready && st.on && !st.playing) { try { player.playVideo(); } catch { /* ignore */ } }
  }

  // A message from a phone. Returns true when it was a music message.
  function handle(d) {
    if (!d || d.t !== "music") return false;
    const ok = player && ready;
    if (d.op === "play") play(d.link);
    else if (d.op === "stop") stop();
    else if (d.op === "pause" && ok) player.pauseVideo();
    else if (d.op === "resume" && ok) player.playVideo();
    else if (d.op === "next" && ok && st.list) player.nextVideo();
    else if (d.op === "prev" && ok && st.list) player.previousVideo();
    // The small player only knows you through youtube.com's own sign-in (web cookies). YouTube's TV page signs in
    // with a phone code but keeps that to itself, so Premium didn't reach the player. Google's page may only send you
    // back to a Google or YouTube address (ours gave 400), so it returns to youtube.com; then reopen PKJ.
    else if (d.op === "signin") location.href = "https://accounts.google.com/ServiceLogin?service=youtube&continue=" +
      encodeURIComponent("https://www.youtube.com/");
    else if (d.op === "get") send({ t: "music", st: { ...st } });
    return true;
  }

  return { handle, unlock, stop, state: () => ({ ...st }), resend: () => send({ t: "music", st: { ...st } }) };
}
