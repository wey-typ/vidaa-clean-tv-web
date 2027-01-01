// hostOnly(d): a phone message that runs the game for everybody (start, settings), so only the host's phone may send it.
// The games inside the Games app. `keeps`: what is still there after leaving in the middle of a match.
export const GAMES = [
  { id: "five", name: "Five Alight", line: "Light five lanterns in a row", min: 2, max: 12, keeps: "game",
    hostOnly: (d) => d.t === "key" || (d.t === "lobby" && d.act !== "team"), // anyone may change their own team
    tv: "../five/tv.html?hub=1", phone: "../five/p.html?hub=1" },
  { id: "unfindable", name: "Unfindable", line: "Hide in a crowd of look-alikes", min: 1, max: 10, keeps: "scores",
    hostOnly: (d) => ["set", "start", "lobby", "end"].includes(d.t),
    tv: "../unfindable/?hub=1&tv", phone: "../unfindable/pad.html?hub=1" },
  { id: "deepsea", name: "Deep Sea Crew", line: "Finish the mission together", min: 2, max: 5, keeps: "game",
    hostOnly: (d) => d.t === "lobby",
    tv: "/dsc-p2p/hub/?tv=1&hub=1", phone: "/dsc-p2p/hub/?tv=0&hub=1" },
];
export const gameById = (id) => GAMES.find((g) => g.id === id) || null;
