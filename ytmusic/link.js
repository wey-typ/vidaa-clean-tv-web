// Turn a pasted YouTube or YouTube Music link into what the embedded player can play.
// Returns { video, list } (either may be null) or null when nothing playable is found.
const ID = /^[A-Za-z0-9_-]{11}$/;
const LIST = /^[A-Za-z0-9_-]{10,64}$/;
const HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/;

export function parseLink(text) {
  const s = String(text || "").trim();
  if (ID.test(s)) return { video: s, list: null };
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return null; }
  const host = u.hostname.toLowerCase();
  let video = null, list = u.searchParams.get("list");
  if (host === "youtu.be") video = u.pathname.slice(1).split("/")[0];
  else if (HOSTS.test(host)) {
    const p = u.pathname.split("/").filter(Boolean);
    if (p[0] === "watch") video = u.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(p[0])) video = p[1];
    else if (p[0] !== "playlist") return null;
  } else return null;
  video = video && ID.test(video) ? video : null;
  list = list && LIST.test(list) ? list : null;
  return video || list ? { video, list } : null;
}
