// Keeps the phone app on the newest version by itself. There is no offline copy to go stale: on opening, on coming back
// to the app and on returning to the menu we ask the site which version is current, and reload if ours is older.
// Never in the middle of a game: canReload() says when it is safe, and an update found earlier waits until then.
// opts: { current, latest() -> Promise<string>, canReload(), reload(), now(), get(), set(text) }
const RETRY = 60000; // the site can take a minute to hand out the new page: do not reload over and over meanwhile

export function createUpdater(opts) {
  let found = "", busy = false;
  function apply() {
    if (!found || found === opts.current || !opts.canReload()) return false;
    const [v, at] = String(opts.get() || "").split("@");
    if (v === found && opts.now() - Number(at) < RETRY) return false;
    opts.set(found + "@" + opts.now());
    opts.reload();
    return true;
  }
  return {
    apply,
    async check() {
      if (busy) return;
      busy = true;
      try { found = String((await opts.latest()) || ""); } catch (e) { /* offline: next time */ }
      busy = false;
      apply();
    },
  };
}
