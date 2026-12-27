// Every word in Little World. `the` is how the word sits in "Where's …?", `ok` lists ways a phone may hear it.
export const CATS = [
  { id: "animals", label: "Animals", tint: "#8CCB5E" },
  { id: "colours", label: "Colours", tint: "#F58FB0" },
  { id: "numbers", label: "Numbers", tint: "#F7B733" },
  { id: "food", label: "Food", tint: "#F2795B" },
  { id: "go", label: "Things that go", tint: "#5AB4E5" },
  { id: "body", label: "My body", tint: "#B08BE0" },
  { id: "outside", label: "Outside", tint: "#4DBFA6" },
];

const w = (cat, id, ok = [], extra = {}) => ({ id, cat, label: id, the: "the " + id, meet: "Look! It's " + (/^[aeiou]/.test(id) ? "an " : "a ") + id + ".", ok, ...extra });
const colour = (id, hex, ok = []) => w("colours", id, ok, { the: id, meet: "This is " + id + ".", hex, art: true });
const num = (id, n, ok) => w("numbers", id, [String(n), ...ok], { the: id, meet: id[0].toUpperCase() + id.slice(1) + (n > 1 ? " ducks!" : " duck!"), n, art: true });
const body = (id, ok = []) => w("body", id, ok, { meet: "Look! My " + id + ".", art: true });
const sky = (id, ok = [], meet) => w("outside", id, ok, { meet: meet || "Look! The " + id + ".", art: true });

export const WORDS = [
  w("animals", "cow", ["kow", "cows"], { snd: 1 }), w("animals", "cat", ["cats", "kitty", "kat"], { snd: 1 }),
  w("animals", "dog", ["dogs", "doggy", "doggie"], { snd: 1 }), w("animals", "duck", ["ducks", "ducky", "duckie"], { snd: 1 }),
  w("animals", "sheep", ["ship"], { snd: 1 }), w("animals", "horse", ["horsey", "horsie", "hoarse"], { snd: 1 }),
  w("animals", "pig", ["pigs", "piggy", "big"], { snd: 1 }), w("animals", "chicken", ["chickens", "chick"], { snd: 1 }),
  w("animals", "elephant", ["elephants"], { snd: 1 }), w("animals", "lion", ["lions", "line", "lying"], { snd: 1 }),
  w("animals", "frog", ["frogs", "froggy"], { snd: 1 }), w("animals", "bird", ["birds", "birdie", "bert"], { snd: 1 }),
  w("animals", "monkey", ["monkeys"], { snd: 1 }), w("animals", "fish", ["fishy"], { snd: 1 }),

  colour("red", "#E8362F", ["read"]), colour("blue", "#2C7BE5", ["blew"]), colour("yellow", "#FFCB1F", ["jello"]),
  colour("green", "#3FA845"), colour("orange", "#FF8A1E"), colour("purple", "#8A4FCF"),
  colour("pink", "#FF7DB3", ["think"]), colour("brown", "#8B5630"),

  num("one", 1, ["won"]), num("two", 2, ["to", "too"]), num("three", 3, ["free", "tree"]), num("four", 4, ["for", "fore"]), num("five", 5, []),

  w("food", "apple", ["apples"]), w("food", "banana", ["bananas", "nana"], { meet: "Look! Bananas." }), w("food", "strawberry", ["strawberries"]),
  w("food", "bread", ["bred"], { meet: "Look! Some bread." }), w("food", "milk", [], { meet: "Look! Some milk." }), w("food", "egg", ["eggs", "leg"]),

  w("go", "car", ["cars", "kar"], { snd: 1 }), w("go", "bus", ["buses"], { snd: 1 }), w("go", "train", ["trains", "choo choo"], { snd: 1 }),
  w("go", "plane", ["airplane", "aeroplane", "plain", "planes"], { snd: 1 }), w("go", "boat", ["boats"], { snd: 1 }),
  w("go", "bike", ["bikes", "bicycle"], { snd: 1 }),

  body("eyes", ["eye", "ice", "i"]), body("nose", ["knows", "no"]), body("mouth", ["mouse"]),
  body("ears", ["ear", "years", "year"]), body("hands", ["hand"]), body("feet", ["foot", "feed"]),

  sky("sun", ["son"]), sky("moon"), sky("rain", ["rainy", "raining"], "Look! It's raining."), sky("star", ["stars"], "Look! It's a star."),
  w("outside", "tree", ["trees", "three"]), w("outside", "flower", ["flowers", "flour"]),
];
for (const x of WORDS) if (x.id === "rain") x.snd = 1;

export const byId = Object.fromEntries(WORDS.map((x) => [x.id, x]));
export const inCat = (cat) => WORDS.filter((x) => x.cat === cat);

// Spoken lines that belong to no single word.
export const LINES = {
  hello: "Hello! Let's play!", bye: "Bye bye! See you soon!", yay1: "Yay! You did it!", yay2: "Well done!", yay3: "Wow! Great job!",
  found: "Yes! You found it!", said1: "You said it! Hooray!", said2: "Wow! Good talking!", try1: "I heard you! Good try!",
  try2: "Nice talking! Listen.", quiet: "Let's say it together.", count: "Let's count!",
};
// Spoken lines per word: clip name -> text.
export const wordLines = (x) => ({
  ["n-" + x.id]: x.label + ".", ["m-" + x.id]: x.meet, ["f-" + x.id]: "Where's " + x.the + "?", ["t-" + x.id]: "That's " + x.the + ".",
  ["s-" + x.id]: "Can you say, " + x.label + "?",
});
