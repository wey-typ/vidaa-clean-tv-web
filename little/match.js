// Decides whether what the phone heard is the word a small child was trying to say.
import { WORDS, byId } from "./words.js?v=1227134055";

const clean = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// Squash the usual toddler sound swaps, so "wed" and "red", or "tat" and "cat", come out alike.
export function toddler(s) {
  return clean(s).replace(/ /g, "")
    .replace(/ph/g, "f").replace(/th/g, "f").replace(/ck/g, "k").replace(/sh|ch|z|x/g, "s").replace(/c(?=[eiy])/g, "s")
    .replace(/s(?=[ptkcmnlw])/g, "").replace(/[ckq]/g, "t").replace(/g/g, "d").replace(/v/g, "b")
    .replace(/([bdftp])[rlw]/g, "$1").replace(/[rly]/g, "w").replace(/(.)\1+/g, "$1");
}

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const accepted = (x) => [x.label, ...x.ok];
const known = new Set(WORDS.map((x) => x.label));

// heard: one text or a list of guesses. Returns "match", "tried" (something else was said) or "quiet".
export function judge(wordId, heard) {
  const x = byId[wordId];
  const guesses = (Array.isArray(heard) ? heard : [heard]).map(clean).filter(Boolean);
  if (!guesses.length) return "quiet";
  const want = accepted(x), key = toddler(x.label);
  for (const g of guesses) {
    const parts = g.split(" ");
    if (want.some((o) => (o.includes(" ") ? g.includes(o) : parts.includes(o)))) return "match";
  }
  for (const g of guesses) {
    for (const p of g.split(" ")) {
      if (known.has(p)) continue; // clearly a different word of ours
      const k = toddler(p);
      if (k.length > 1 && k === key) return "match";
      if (x.label.length >= 5 && k.length >= 3 && distance(k, key) <= (x.label.length >= 8 ? 3 : 1)) return "match";
    }
  }
  return "tried";
}
