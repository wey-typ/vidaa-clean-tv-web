// PKJ's own full-screen YouTube player (YouTube's embedded player). The phone and the TV remote both work it.
import { loadApi } from "./ytmusic/tv.js?v=2";

export function createPlayer(box, onChange) {
  let player = null, ready = false, token = 0, check = 0;
  let st = { title: "", playing: false, note: "", list: false };
  const set = (x) => { st = { ...st, ...x }; onChange(); };
  const safe = (f) => { if (player && ready) try { f(player); } catch (e) { /* between videos */ } };

  function stop() {
    token++; clearTimeout(check);
    if (player) try { player.destroy(); } catch (e) { /* already gone */ }
    player = null; ready = false; box.innerHTML = ""; st = { title: "", playing: false, note: "", list: false };
  }
  async function open(item) {
    stop(); const mine = token;
    set({ note: "Opening YouTube…", list: !!item.list });
    let YT; try { YT = await loadApi(); } catch (e) { if (mine === token) set({ note: "YouTube didn't load" }); return; }
    if (mine !== token) return;
    const slot = document.createElement("div"); box.append(slot);
    const playerVars = { autoplay: 1, playsinline: 1, controls: 0, rel: 0, fs: 0, disablekb: 1, origin: location.origin };
    const o = { width: 1920, height: 1080, playerVars };
    if (item.list && !item.video) Object.assign(playerVars, { listType: "playlist", list: item.list }); else { o.videoId = item.video; if (item.list) playerVars.list = item.list; }
    check = setTimeout(() => { if (mine === token && !st.playing) set({ note: "An ad may be playing. If nothing plays, press Play." }); }, 6000);
    player = new YT.Player(slot, { ...o, events: {
      onReady: () => { if (mine !== token) return; ready = true; safe((p) => p.playVideo()); window.focus(); },
      onStateChange: (e) => {
        if (mine !== token) return;
        const S = YT.PlayerState;
        if (e.data === S.PLAYING) { let title = ""; safe((p) => (title = p.getVideoData().title || "")); set({ playing: true, note: "", title }); }
        else if (e.data === S.PAUSED || e.data === S.ENDED) set({ playing: false });
      },
      onError: (e) => { if (mine === token) set({ playing: false, note: e.data === 101 || e.data === 150 ? "This video can only play on YouTube itself" : "This video can't be played" }); },
    } });
  }
  return {
    open, stop, state: () => ({ ...st }),
    act(op) {
      if (op === "toggle") safe((p) => (st.playing ? p.pauseVideo() : p.playVideo()));
      else if (op === "back10" || op === "fwd10") safe((p) => p.seekTo(Math.max(0, p.getCurrentTime() + (op === "back10" ? -10 : 10)), true));
      else if (op === "louder" || op === "quieter") safe((p) => p.setVolume(Math.max(0, Math.min(100, p.getVolume() + (op === "louder" ? 10 : -10)))));
      else if (op === "next") safe((p) => p.nextVideo());
      else if (op === "prev") safe((p) => p.previousVideo());
    },
  };
}
