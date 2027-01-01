// The games inside the Games app. `keeps`: what is still there after leaving in the middle of a match.
export const GAMES = [
  { id: "five", name: "Five Alight", line: "Light five lanterns in a row", min: 2, max: 12, keeps: "game",
    tv: "../five/tv.html?hub=1", phone: "../five/p.html?hub=1" },
  { id: "unfindable", name: "Unfindable", line: "Hide in a crowd of look-alikes", min: 1, max: 10, keeps: "scores",
    tv: "../unfindable/?hub=1&tv", phone: "../unfindable/pad.html?hub=1" },
  { id: "deepsea", name: "Deep Sea Crew", line: "Finish the mission together", min: 2, max: 5, keeps: "game",
    tv: "/dsc-p2p/hub/?tv=1&hub=1", phone: "/dsc-p2p/hub/?tv=0&hub=1" },
];
export const gameById = (id) => GAMES.find((g) => g.id === id) || null;
