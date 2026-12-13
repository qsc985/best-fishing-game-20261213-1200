// Glasswater Ledger — a dawn-to-dusk fishing game in one file.
// Original art, names and synthesized sound. No libraries, no assets,
// no network: everything below is drawn on a canvas and every sound is
// made with WebAudio oscillators and filtered noise.
//
// The lake is a side-view cross-section: dock and angler above the water,
// the whole fish population visible below it. Cast, wait for the bite,
// strike, then fight the fish on a tension meter. Every catch is weighed,
// priced, counted in the creel and inked into the logbook; the shop turns
// the day's catch into better bait and rods before dusk closes the ledger.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const W = 1280;
const H = 720;
const WATER_Y = 330;          // surface line
const FLOOR_Y = 688;          // lake bed
const DOCK_Y = 318;           // top of the dock planks
const DAY_START = 360;        // 06:00 in minutes
const DAY_END = 1140;         // 19:00

// ------------------------------------------------------------------ rng
const params = new URLSearchParams(location.search);
let seed = Number.parseInt(params.get('seed') ?? '', 10);
if (!Number.isFinite(seed)) seed = (Math.random() * 1e9) | 0;
let rngState = seed >>> 0 || 1;
function rand() {
  // mulberry32 — tiny, deterministic, good enough for fish.
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + rand() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// -------------------------------------------------------------- species
// depth: 0 shallow .. 1 deep. hours: [from,to] minutes when it feeds best.
// shape: body plan used by the fish painter. pattern: markings.
const SPECIES = [
  { id: 'dace',    name: 'Pebble Dace',      rarity: 'common',    kg: [0.1, 0.6],  price: 4,   depth: 0.15, hours: [360, 1140], bait: [3, 1, 0.4], body: '#b8c7c9', belly: '#e8f0ee', fin: '#7e979c', pattern: 'speckle', shape: 'slim',  fight: 0.25 },
  { id: 'perch',   name: 'Ember Perch',      rarity: 'common',    kg: [0.3, 1.4],  price: 9,   depth: 0.35, hours: [360, 900],  bait: [1.4, 3, 0.6], body: '#d98a4b', belly: '#f6d9a8', fin: '#b85c2e', pattern: 'stripes', shape: 'deep',  fight: 0.45 },
  { id: 'minnow',  name: 'Copper Minnow',    rarity: 'common',    kg: [0.05, 0.3], price: 3,   depth: 0.08, hours: [360, 1140], bait: [4, 0.8, 0.3], body: '#c98d5a', belly: '#f2ddba', fin: '#9c6a3e', pattern: 'plain',   shape: 'slim',  fight: 0.15 },
  { id: 'bream',   name: 'Velvet Bream',     rarity: 'common',    kg: [0.5, 2.2],  price: 12,  depth: 0.55, hours: [480, 1080], bait: [2, 2, 0.8],   body: '#8fa3b8', belly: '#dfe8f2', fin: '#5f748c', pattern: 'plain',   shape: 'deep',  fight: 0.4 },
  { id: 'trout',   name: 'Glass Trout',      rarity: 'uncommon',  kg: [0.6, 3.0],  price: 26,  depth: 0.3,  hours: [360, 660],  bait: [0.7, 3.4, 1.2], body: '#7fb8a4', belly: '#eef6e9', fin: '#4d8a74', pattern: 'speckle', shape: 'slim',  fight: 0.7 },
  { id: 'pike',    name: 'Reed Pike',        rarity: 'uncommon',  kg: [1.2, 5.5],  price: 34,  depth: 0.45, hours: [600, 1140], bait: [0.4, 3, 1.6], body: '#6d8f57', belly: '#e3ecc9', fin: '#49663a', pattern: 'spots',   shape: 'long',  fight: 0.85 },
  { id: 'catfish', name: 'Mudwhisker',       rarity: 'uncommon',  kg: [1.5, 7.0],  price: 30,  depth: 0.9,  hours: [900, 1140], bait: [0.8, 3.2, 1], body: '#6b6478', belly: '#c9c2d4', fin: '#4a4358', pattern: 'plain',   shape: 'long',  fight: 0.8 },
  { id: 'koi',     name: 'Paper Koi',        rarity: 'rare',      kg: [0.8, 3.6],  price: 65,  depth: 0.25, hours: [360, 540],  bait: [1.2, 1, 3.4], body: '#f2ede2', belly: '#ffffff', fin: '#e0d4bc', pattern: 'patches', shape: 'deep',  fight: 0.65 },
  { id: 'eel',     name: 'Lantern Eel',      rarity: 'rare',      kg: [0.7, 2.8],  price: 58,  depth: 0.8,  hours: [1020, 1140], bait: [0.3, 1.2, 3.6], body: '#3e5a6b', belly: '#9fd8c9', fin: '#2a4250', pattern: 'glow',    shape: 'eel',   fight: 0.9 },
  { id: 'sturgeon', name: 'Ledger Sturgeon', rarity: 'rare',      kg: [4.0, 14.0], price: 95,  depth: 0.95, hours: [480, 1140], bait: [0.5, 2.4, 2.2], body: '#7a7f8a', belly: '#d8dbe0', fin: '#555a63', pattern: 'plates',  shape: 'long',  fight: 1.15 },
  { id: 'sunfish', name: 'Aurora Sunfish',   rarity: 'epic',      kg: [0.4, 1.6],  price: 140, depth: 0.2,  hours: [360, 480],  bait: [0.6, 0.8, 4], body: '#e8b34b', belly: '#fdeec2', fin: '#c97e2e', pattern: 'rainbow', shape: 'round', fight: 0.75 },
  { id: 'moonkoi', name: 'Moonledger Koi',   rarity: 'legendary', kg: [2.0, 6.5],  price: 320, depth: 0.5,  hours: [1020, 1140], bait: [0.2, 0.5, 5], body: '#dfe6f5', belly: '#ffffff', fin: '#aebfe0', pattern: 'moon',    shape: 'deep',  fight: 1.3 },
];
const RARITY_COLOR = {
  common: '#b9cdd6', uncommon: '#7fd8a4', rare: '#6fc3ff',
  epic: '#d99aff', legendary: '#ffd76a',
};
const BAITS = [
  { name: 'Crumb',     desc: 'cheap, small fish love it', price: 2 },
  { name: 'Grub',      desc: 'the honest all-rounder',    price: 6 },
  { name: 'Glow-moth', desc: 'rare fish cannot resist',   price: 16 },
];
const RODS = [
  { name: 'Willow Switch', price: 0,   green: 26, note: 'a bendy stick, honestly' },
  { name: 'Cane Rod',      price: 120, green: 36, note: 'wider safe tension zone' },
  { name: 'Ledger Rod',    price: 340, green: 48, note: 'forgiving, strong, smug' },
];

// ---------------------------------------------------------------- state
const G = {
  mode: 'title',        // title|idle|charging|flying|waiting|bite|fight|caught|log|shop|help|summary
  prevMode: 'idle',
  paused: false,
  muted: false,
  time: 0,              // seconds, for animation
  clock: DAY_START,     // minutes
  day: 1,
  coins: 40,
  earned: 0,            // lifetime sold value this day
  casts: 0,
  caughtCount: 0,
  escaped: 0,
  snapped: 0,
  anglerX: 300,
  facing: 1,
  bait: 1,
  baitStock: [6, 8, 2],
  rod: 0,
  power: 0,
  powerDir: 1,
  bobber: null,         // {x,y,vx,vy,landed}
  target: null,         // species chosen for this cast
  biteTimer: 0,
  nibbles: 0,
  fight: null,          // {species,kg,x,y,tension,progress,stamina,surge,surgeT}
  lastCatch: null,      // {species,kg,value,isNew,best}
  creel: [],            // [{species,kg,value}]
  log: {},              // species id -> {count,bestKg}
  message: '',
  messageT: 0,
  shake: 0,
  shot: params.get('shot'),
  shotFrames: 0,
};
for (const s of SPECIES) G.log[s.id] = { count: 0, bestKg: 0 };

// ambient fish that swim under the surface all day
const swimmers = [];
function spawnSwimmers() {
  swimmers.length = 0;
  for (let i = 0; i < 16; i++) {
    const sp = SPECIES[(rand() * SPECIES.length) | 0];
    swimmers.push({
      sp,
      x: rr(60, W - 60),
      y: WATER_Y + 40 + sp.depth * 280 + rr(-24, 24),
      dir: rand() < 0.5 ? -1 : 1,
      speed: rr(14, 42),
      size: rr(0.55, 1.15),
      phase: rr(0, TAU),
      interested: false,
    });
  }
}
spawnSwimmers();

// particles: splash droplets, sparkles, bubbles, floating text
const particles = [];
function burst(x, y, n, color, speed, life, grav, size) {
  for (let i = 0; i < n; i++) {
    const a = rr(0, TAU);
    const v = rr(0.25, 1) * speed;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
      life: rr(0.5, 1) * life, maxLife: life, color, grav, size: rr(0.6, 1.5) * size,
    });
  }
}
const floaters = [];
function floatText(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 1.6 });
}
const ripples = [];
function ripple(x, big) {
  ripples.push({ x, r: big ? 8 : 4, alpha: 0.75, speed: big ? 90 : 55 });
}

// ---------------------------------------------------------------- audio
let audio = null;
function ensureAudio() {
  if (audio || G.muted) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch { audio = null; }
}
function tone(freq, dur, type, gain, slideTo, delay = 0) {
  if (!audio || G.muted) return;
  const t0 = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}
function noiseBurst(dur, gain, filterFreq, delay = 0) {
  if (!audio || G.muted) return;
  const t0 = audio.currentTime + delay;
  const len = Math.max(1, (audio.sampleRate * dur) | 0);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.createBufferSource();
  src.buffer = buf;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(audio.destination);
  src.start(t0);
}
const sfx = {
  cast: () => noiseBurst(0.35, 0.12, 2400),
  splash: () => { noiseBurst(0.3, 0.2, 900); tone(320, 0.18, 'sine', 0.06, 140); },
  nibble: () => tone(880, 0.07, 'sine', 0.05, 660),
  bite: () => { tone(1175, 0.1, 'square', 0.05); tone(1568, 0.14, 'square', 0.05, null, 0.09); },
  hook: () => { tone(520, 0.12, 'triangle', 0.12, 940); noiseBurst(0.15, 0.1, 1400); },
  reel: () => tone(1900 + Math.random() * 500, 0.03, 'square', 0.015),
  snap: () => { noiseBurst(0.12, 0.25, 4000); tone(1400, 0.25, 'sawtooth', 0.06, 220); },
  escape: () => tone(700, 0.4, 'sine', 0.08, 240),
  catchJingle: (rare) => {
    const notes = rare ? [659, 880, 1175, 1568, 2093] : [659, 880, 1175];
    notes.forEach((n, i) => tone(n, 0.22, 'triangle', 0.11, null, i * 0.09));
  },
  coin: () => { tone(1568, 0.09, 'square', 0.05); tone(2093, 0.16, 'square', 0.05, null, 0.07); },
  ui: () => tone(660, 0.06, 'triangle', 0.05),
  denied: () => tone(220, 0.16, 'square', 0.05, 180),
};

function say(text) {
  G.message = text;
  G.messageT = 3.2;
  statusEl.textContent = text;
}
function clockText() {
  const h = Math.floor(G.clock / 60);
  const m = Math.floor(G.clock % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function creelValue() {
  return G.creel.reduce((sum, c) => sum + c.value, 0);
}

// ------------------------------------------------------------- gameplay
function pickSpecies(castX) {
  // Odds from bait affinity, feeding hours, and how far out the bobber
  // landed (farther = deeper water = deeper species).
  const depthHere = clamp((castX - 430) / 760, 0, 1);
  let total = 0;
  const weights = SPECIES.map((sp) => {
    let w = sp.bait[G.bait];
    const inHours = G.clock >= sp.hours[0] && G.clock <= sp.hours[1];
    w *= inHours ? 2.2 : 0.25;
    w *= 1.25 - Math.abs(sp.depth - depthHere);
    if (sp.rarity === 'epic') w *= 0.35;
    if (sp.rarity === 'legendary') w *= 0.16;
    if (sp.rarity === 'rare') w *= 0.55;
    total += w;
    return w;
  });
  let roll = rand() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[0];
}

function startCharge() {
  if (G.baitStock[G.bait] <= 0) {
    say(`No ${BAITS[G.bait].name} left — press S for the shop, or pick another bait (1/2/3).`);
    sfx.denied();
    return;
  }
  G.mode = 'charging';
  G.power = 0;
  G.powerDir = 1;
}

function releaseCast() {
  G.baitStock[G.bait] -= 1;
  G.casts += 1;
  G.clock += 22; // rigging, casting, settling: time passes
  const tip = rodTip();
  const power = G.power / 100;
  G.bobber = {
    x: tip.x, y: tip.y,
    vx: 260 + power * 560,
    vy: -(300 + power * 260),
    landed: false,
  };
  G.mode = 'flying';
  sfx.cast();
}

function bobberLands() {
  const b = G.bobber;
  b.landed = true;
  b.y = WATER_Y;
  G.target = pickSpecies(b.x);
  // the nearest matching swimmer (or a fresh one) becomes the interested fish
  let best = null;
  let bestDist = 1e9;
  for (const s of swimmers) {
    const d = Math.abs(s.x - b.x) + (s.sp === G.target ? -260 : 0);
    if (d < bestDist) { bestDist = d; best = s; }
  }
  if (best) {
    best.sp = G.target;
    best.interested = true;
    best.size = Math.max(best.size, 0.85);
  }
  G.biteTimer = rr(2.2, 5.2) * (G.bait === 2 ? 0.75 : 1);
  G.nibbles = 0;
  G.mode = 'waiting';
  ripple(b.x, true);
  burst(b.x, WATER_Y, 26, '#dff4ff', 130, 0.7, 420, 2.4);
  sfx.splash();
  say('The bobber settles. Watch it… strike on the “!”');
}

function strike() {
  // pressed during the bite window: hook the fish and start the fight
  const sp = G.target;
  const kg = rr(sp.kg[0], sp.kg[1]) * (0.75 + rand() * 0.55);
  const value = Math.max(1, Math.round(sp.price * (0.6 + kg / sp.kg[1])));
  G.fight = {
    species: sp,
    kg,
    value,
    x: G.bobber.x,
    y: WATER_Y + 60 + sp.depth * 200,
    tension: 42,
    progress: 8,
    stamina: 55 + sp.fight * 65,
    surge: 0,
    surgeT: rr(0.8, 1.6),
    reelClickT: 0,
  };
  G.mode = 'fight';
  G.shake = 5;
  burst(G.bobber.x, WATER_Y, 34, '#ffffff', 170, 0.8, 460, 2.6);
  ripple(G.bobber.x, true);
  sfx.hook();
  say(`Hooked! A ${sp.name} — hold to reel, ease off in the surges!`);
}

function endFight(outcome) {
  const f = G.fight;
  G.fight = null;
  G.bobber = null;
  for (const s of swimmers) s.interested = false;
  if (outcome === 'caught') {
    const entry = { species: f.species, kg: f.kg, value: f.value };
    G.creel.push(entry);
    G.caughtCount += 1;
    const rec = G.log[f.species.id];
    const isNew = rec.count === 0;
    rec.count += 1;
    const isBest = f.kg > rec.bestKg;
    rec.bestKg = Math.max(rec.bestKg, f.kg);
    G.lastCatch = { ...entry, isNew, isBest };
    G.mode = 'caught';
    G.clock += 14;
    burst(G.anglerX + 90, DOCK_Y - 120, 46, RARITY_COLOR[f.species.rarity], 190, 1.1, 260, 3);
    sfx.catchJingle(f.species.rarity === 'rare' || f.species.rarity === 'epic' || f.species.rarity === 'legendary');
    say(`Caught a ${f.species.name}, ${f.kg.toFixed(2)} kg — worth ${f.value} coins. Creel: ${G.creel.length}.`);
  } else if (outcome === 'snapped') {
    G.snapped += 1;
    G.mode = 'idle';
    G.clock += 8;
    sfx.snap();
    say('SNAP! The line parted. Ease off when the needle runs red.');
    checkDayEnd();
  } else {
    G.escaped += 1;
    G.mode = 'idle';
    G.clock += 8;
    sfx.escape();
    say('It shook free in the slack. Keep some tension on, always.');
    checkDayEnd();
  }
}

function checkDayEnd() {
  if (G.clock >= DAY_END && G.mode !== 'summary') {
    G.clock = DAY_END;
    G.mode = 'summary';
    say('Dusk. The ledger closes — here is what the day was worth.');
  }
}

function sellCreel() {
  if (G.creel.length === 0) {
    say('The creel is empty. The shopkeeper shrugs kindly.');
    sfx.denied();
    return;
  }
  const value = creelValue();
  G.coins += value;
  G.earned += value;
  floatText(W / 2, 210, `+${value} coins`, '#ffd76a');
  say(`Sold ${G.creel.length} fish for ${value} coins.`);
  G.creel = [];
  sfx.coin();
}

function buyBait(i) {
  const bait = BAITS[i];
  if (G.coins < bait.price * 5) { say('Not enough coins for a pack of five.'); sfx.denied(); return; }
  G.coins -= bait.price * 5;
  G.baitStock[i] += 5;
  say(`Bought 5 × ${bait.name}. Stock: ${G.baitStock[i]}.`);
  sfx.coin();
}

function buyRod(i) {
  if (i <= G.rod) { say('You already own that rod or better.'); return; }
  if (G.coins < RODS[i].price) { say(`${RODS[i].name} costs ${RODS[i].price} coins.`); sfx.denied(); return; }
  G.coins -= RODS[i].price;
  G.rod = i;
  say(`The ${RODS[i].name} is yours — a wider green zone on the tension meter.`);
  sfx.coin();
}

function newDay() {
  G.day += 1;
  G.clock = DAY_START;
  G.casts = 0;
  G.caughtCount = 0;
  G.escaped = 0;
  G.snapped = 0;
  G.earned = 0;
  G.creel = [];
  G.bobber = null;
  G.fight = null;
  G.mode = 'idle';
  spawnSwimmers();
  say(`Day ${G.day}. Dawn on the glass water. The ledger opens again.`);
}

// ---------------------------------------------------------------- input
const keys = new Set();
let pointerHeld = false;
let pointerX = 0;
let pointerY = 0;

function pressAction() {
  ensureAudio();
  if (G.paused) return;
  switch (G.mode) {
    case 'title': G.mode = 'idle'; say('Hold Space or mouse to charge a cast. Release to throw.'); sfx.ui(); break;
    case 'idle': startCharge(); break;
    case 'waiting':
      // struck too early: the fish bolts, bait is gone
      G.mode = 'idle';
      G.bobber = null;
      for (const s of swimmers) s.interested = false;
      G.clock += 6;
      sfx.escape();
      say('Too soon! The shadow under the bobber melts away.');
      checkDayEnd();
      break;
    case 'bite': strike(); break;
    case 'caught': G.mode = 'idle'; checkDayEnd(); break;
    case 'summary': newDay(); break;
    default: break;
  }
}
function releaseAction() {
  if (G.mode === 'charging' && !G.paused) releaseCast();
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  ensureAudio();
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (k === 'enter' && (G.mode === 'log' || G.mode === 'shop' || G.mode === 'help')) {
      G.mode = G.prevMode === 'title' ? 'title' : 'idle';
      return;
    }
    pressAction();
  } else if (k === '1' || k === '2' || k === '3') {
    const i = Number(k) - 1;
    if (G.mode === 'shop') buyBait(i);
    else if (G.mode === 'idle' || G.mode === 'title') {
      G.bait = i;
      say(`Bait: ${BAITS[i].name} — ${BAITS[i].desc}. Stock ${G.baitStock[i]}.`);
      sfx.ui();
    }
  } else if (k === '4' || k === '5') {
    if (G.mode === 'shop') buyRod(Number(k) - 3);
  } else if (k === 'l') {
    if (G.mode === 'log') G.mode = 'idle';
    else if (G.mode === 'idle' || G.mode === 'title' || G.mode === 'caught') { G.prevMode = G.mode; G.mode = 'log'; }
    sfx.ui();
  } else if (k === 's') {
    if (G.mode === 'shop') G.mode = 'idle';
    else if (G.mode === 'idle' || G.mode === 'title' || G.mode === 'caught') { G.prevMode = G.mode; G.mode = 'shop'; }
    sfx.ui();
  } else if (k === 'h') {
    if (G.mode === 'help') G.mode = G.prevMode;
    else { G.prevMode = G.mode; G.mode = 'help'; }
    sfx.ui();
  } else if (k === 'p') {
    G.paused = !G.paused;
    say(G.paused ? 'Paused. The lake waits.' : 'Back to it.');
  } else if (k === 'm') {
    G.muted = !G.muted;
    say(G.muted ? 'Sound off.' : 'Sound on.');
  } else if (k === 'r') {
    if (G.mode === 'summary' || G.mode === 'idle') newDay();
  } else if (k === 'escape') {
    if (G.mode === 'log' || G.mode === 'shop' || G.mode === 'help') G.mode = 'idle';
    else if (G.paused) G.paused = false;
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') releaseAction();
});

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  const p = canvasPos(e);
  pointerX = p.x; pointerY = p.y;
  pointerHeld = true;
  ensureAudio();
  // shop / log / title buttons are handled by click regions
  if (handleClick(p.x, p.y)) return;
  pressAction();
});
canvas.addEventListener('pointerup', () => {
  pointerHeld = false;
  releaseAction();
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  pointerX = p.x; pointerY = p.y;
});

const clickRegions = []; // rebuilt each frame by the painters: {x,y,w,h,fn}
function handleClick(x, y) {
  for (const r of clickRegions) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      r.fn();
      return true;
    }
  }
  return false;
}
function region(x, y, w, h, fn) {
  clickRegions.push({ x, y, w, h, fn });
}

// ---------------------------------------------------------------- update
function rodTip() {
  const bend = G.mode === 'charging' ? G.power * 0.35
    : G.mode === 'fight' ? 26 + G.fight.tension * 0.35
    : G.mode === 'waiting' || G.mode === 'bite' ? 12 : 4;
  return {
    x: G.anglerX + 118 - bend * 0.5,
    y: DOCK_Y - 168 + bend,
  };
}

function update(dt) {
  G.time += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 14);

  // walk the dock
  if (G.mode === 'idle' || G.mode === 'title') {
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    if (left) { G.anglerX = clamp(G.anglerX - 190 * dt, 150, 430); G.facing = -1; }
    if (right) { G.anglerX = clamp(G.anglerX + 190 * dt, 150, 430); G.facing = 1; }
  }

  // ambient swimmers
  for (const s of swimmers) {
    s.phase += dt * 6;
    if (s.interested && G.bobber && (G.mode === 'waiting' || G.mode === 'bite')) {
      const tx = G.bobber.x + Math.sin(G.time * 1.7) * 26;
      const ty = WATER_Y + 46 + Math.sin(G.time * 2.3) * 10;
      s.x += clamp(tx - s.x, -70 * dt, 70 * dt);
      s.y += clamp(ty - s.y, -50 * dt, 50 * dt);
      s.dir = tx >= s.x ? 1 : -1;
    } else if (G.mode === 'fight' && s.interested) {
      s.x = G.fight.x;
      s.y = G.fight.y;
      s.dir = G.fight.surge > 0 ? 1 : -1;
    } else {
      s.x += s.dir * s.speed * dt;
      s.y += Math.sin(s.phase * 0.6) * 7 * dt;
      if (s.x < 50) { s.x = 50; s.dir = 1; }
      if (s.x > W - 50) { s.x = W - 50; s.dir = -1; }
      const homeY = WATER_Y + 40 + s.sp.depth * 280;
      s.y += clamp(homeY - s.y, -12 * dt, 12 * dt);
    }
  }

  // particles, ripples, floaters
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.r += r.speed * dt;
    r.alpha -= dt * 0.55;
    if (r.alpha <= 0) ripples.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 34 * dt;
    f.life -= dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  if (rand() < dt * 2.2) ripple(rr(480, W - 60), false); // rising fish rings

  switch (G.mode) {
    case 'charging': {
      G.power += G.powerDir * 115 * dt;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      break;
    }
    case 'flying': {
      const b = G.bobber;
      b.vy += 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y >= WATER_Y && b.vy > 0) bobberLands();
      if (b.x > W - 30) { b.x = W - 30; bobberLands(); }
      break;
    }
    case 'waiting': {
      G.biteTimer -= dt;
      if (G.biteTimer < 1.1 && G.nibbles === 0) {
        G.nibbles = 1;
        ripple(G.bobber.x, false);
        sfx.nibble();
      }
      if (G.biteTimer < 0.45 && G.nibbles === 1) {
        G.nibbles = 2;
        ripple(G.bobber.x, false);
        burst(G.bobber.x, WATER_Y, 6, '#dff4ff', 60, 0.4, 380, 1.8);
        sfx.nibble();
      }
      if (G.biteTimer <= 0) {
        G.mode = 'bite';
        G.biteTimer = 0.95; // the strike window
        ripple(G.bobber.x, true);
        burst(G.bobber.x, WATER_Y, 18, '#ffffff', 120, 0.6, 440, 2.2);
        sfx.bite();
      }
      break;
    }
    case 'bite': {
      G.biteTimer -= dt;
      if (G.biteTimer <= 0) {
        G.mode = 'idle';
        G.bobber = null;
        for (const s of swimmers) s.interested = false;
        G.clock += 6;
        sfx.escape();
        say('The bobber pops back up, baitless. A beat too slow.');
        checkDayEnd();
      }
      break;
    }
    case 'fight': {
      const f = G.fight;
      const reeling = keys.has(' ') || pointerHeld;
      f.surgeT -= dt;
      if (f.surgeT <= 0) {
        f.surge = rand() < 0.62 ? rr(0.7, 1.5) * f.species.fight : -rr(0.2, 0.7);
        f.surgeT = rr(0.9, 2.0);
        if (f.surge > 0.9) burst(f.x, WATER_Y, 12, '#dff4ff', 110, 0.5, 420, 2);
      }
      f.surge = lerp(f.surge, 0, dt * 1.4);
      const green = RODS[G.rod].green;
      if (reeling) {
        f.tension += (30 + f.surge * 46) * dt;
        f.progress += (f.tension > 18 && f.tension < 92 ? 15 : 5) * dt;
        f.reelClickT -= dt;
        if (f.reelClickT <= 0) { sfx.reel(); f.reelClickT = 0.09; }
      } else {
        f.tension -= 34 * dt;
        f.progress -= 2.2 * dt;
      }
      f.tension += f.surge * 20 * dt;
      f.tension = clamp(f.tension, 0, 118);
      // stamina drains while tension sits in the green band
      if (f.tension >= 50 - green / 2 && f.tension <= 50 + green / 2) {
        f.stamina -= 13 * dt;
      }
      if (f.stamina <= 0) f.progress += 26 * dt; // spent fish comes easy
      f.progress = clamp(f.progress, 0, 100);
      const homeX = G.anglerX + 150;
      f.x = lerp(homeX + 560, homeX + 40, f.progress / 100) + Math.sin(G.time * 3.1) * 22 * (0.4 + Math.abs(f.surge));
      f.y = WATER_Y + 56 + f.species.depth * 150 + Math.sin(G.time * 2.2) * 18 - f.progress * 0.35;
      if (rand() < dt * 6) burst(f.x, f.y, 2, '#cfeeff', 26, 0.7, -60, 1.6); // bubbles
      // a nearly-landed fish breaks the surface and thrashes spray
      if (f.progress > 72 && rand() < dt * 9) {
        burst(f.x, WATER_Y + 2, 7, '#eafaff', 130, 0.55, 460, 2.1);
        ripple(f.x, false);
      }
      // dragonflies stitch the air over the lily pads at golden hour
      if (G.clock > 960 && rand() < dt * 1.4) {
        burst(rr(520, 940), WATER_Y - rr(26, 70), 1, '#a8e6ff', 12, 0.9, -14, 2.2);
      }
      if (f.tension >= 112) endFight('snapped');
      else if (f.tension <= 1 && f.progress < 96) endFight('escaped');
      else if (f.progress >= 100) endFight('caught');
      break;
    }
    default: break;
  }
}

// -------------------------------------------------------------- painting
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(x, y, w, h, fill = 'rgba(8,30,44,0.82)', stroke = 'rgba(150,220,240,0.35)') {
  rrPath(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(str, x, y, size, color, align = 'left', weight = 600, font = 'Georgia, "Times New Roman", serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';

// sky palette keyed by clock: dawn gold -> morning blue -> dusk ember
function skyColors() {
  const t = clamp((G.clock - DAY_START) / (DAY_END - DAY_START), 0, 1);
  const stops = [
    [0.0, ['#2b3a6b', '#c96f4a', '#f7c873']],
    [0.18, ['#4a7fb5', '#a8c8dd', '#f2dcae']],
    [0.5, ['#3d7fc4', '#9fd0e8', '#e8f4f2']],
    [0.82, ['#46689e', '#d99a6c', '#f7c873']],
    [1.0, ['#2e2a55', '#a34a5e', '#e8875a']],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return c0.map((c, j) => mixColor(c, c1[j], k));
    }
  }
  return stops[stops.length - 1][1];
}
function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

function drawSky() {
  const [top, mid, low] = skyColors();
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, top);
  g.addColorStop(0.62, mid);
  g.addColorStop(1, low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // sun travels an arc; low and huge at dawn and dusk
  const t = clamp((G.clock - DAY_START) / (DAY_END - DAY_START), 0, 1);
  const sunX = lerp(180, W - 180, t);
  const sunY = WATER_Y - 26 - Math.sin(t * Math.PI) * 215;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,236,180,0.95)');
  glow.addColorStop(0.25, 'rgba(255,205,120,0.45)');
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, TAU);
  ctx.fillStyle = '#fff3cf';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sunX, sunY, 27, 0, TAU);
  ctx.fillStyle = '#ffe9a8';
  ctx.fill();

  // drifting clouds, lit from below
  ctx.fillStyle = 'rgba(255,244,224,0.75)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.time * (4 + i)) % (W + 320)) - 160;
    const cy = 46 + (i % 3) * 44 + Math.sin(i * 7.3) * 12;
    cloud(cx, cy, 0.75 + (i % 3) * 0.3);
  }
  // birds
  ctx.strokeStyle = 'rgba(30,45,70,0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 331 + G.time * 17) % (W + 120)) - 60;
    const by = 74 + Math.sin(i * 3.1 + G.time * 0.9) * 16 + i * 13;
    const flap = Math.sin(G.time * 7 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by + flap);
    ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 4, bx + 9, by + flap);
    ctx.stroke();
  }
}
function cloud(x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 17 * s, 0, 0, TAU);
  ctx.ellipse(x - 34 * s, y + 5 * s, 38 * s, 13 * s, 0, 0, TAU);
  ctx.ellipse(x + 36 * s, y + 6 * s, 42 * s, 14 * s, 0, 0, TAU);
  ctx.ellipse(x + 2 * s, y - 11 * s, 36 * s, 15 * s, 0, 0, TAU);
  ctx.fill();
}

function pine(x, baseY, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2.5, baseY - h * 0.16, 5, h * 0.16);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.42 - i * 0.1);
    const y = baseY - h * (0.14 + i * 0.27);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x, y - h * 0.38);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHills() {
  // far ridge
  ctx.fillStyle = 'rgba(70,105,140,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, WATER_Y - 96 - Math.sin(x * 0.004 + 1.7) * 42 - Math.sin(x * 0.011) * 14);
  }
  ctx.lineTo(W, WATER_Y);
  ctx.closePath();
  ctx.fill();
  // near wooded shore
  ctx.fillStyle = '#2c4f4a';
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= W; x += 32) {
    ctx.lineTo(x, WATER_Y - 34 - Math.sin(x * 0.006 + 0.4) * 20 - Math.sin(x * 0.017 + 2) * 6);
  }
  ctx.lineTo(W, WATER_Y);
  ctx.closePath();
  ctx.fill();
  // pine silhouettes along the shore (deterministic positions)
  for (let i = 0; i < 34; i++) {
    const x = (i * 397) % W + ((i * 61) % 23);
    const baseY = WATER_Y - 26 - Math.sin(x * 0.006 + 0.4) * 20;
    pine(x, baseY + 4, 44 + ((i * 53) % 46), i % 3 ? '#23423e' : '#1b3633');
  }
  // a tiny cabin with a lit window on the far shore
  const cx = 1052;
  const cy = WATER_Y - 44;
  ctx.fillStyle = '#3a2c22';
  ctx.fillRect(cx, cy, 52, 34);
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy);
  ctx.lineTo(cx + 26, cy - 20);
  ctx.lineTo(cx + 58, cy);
  ctx.closePath();
  ctx.fillStyle = '#2a1f18';
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(cx + 9, cy + 11, 11, 12);
  ctx.fillRect(cx + 33, cy + 11, 11, 12);
  ctx.strokeStyle = 'rgba(58,44,34,0.9)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx + 9, cy + 11, 11, 12);
  ctx.strokeRect(cx + 33, cy + 11, 11, 12);
}

function drawWater() {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, '#3f8fa8');
  g.addColorStop(0.18, '#2c7292');
  g.addColorStop(0.55, '#1c5578');
  g.addColorStop(1, '#0e3352');
  ctx.fillStyle = g;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // sun glitter path
  const t = clamp((G.clock - DAY_START) / (DAY_END - DAY_START), 0, 1);
  const sunX = lerp(180, W - 180, t);
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 6 + i * 7.5;
    const spread = 26 + i * 3.4;
    const x = sunX + Math.sin(i * 12.9898) * spread + Math.sin(G.time * 1.6 + i) * 9;
    const w = 12 + ((i * 37) % 30);
    ctx.fillStyle = `rgba(255,226,160,${0.34 - i * 0.006})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, 2.1, 0, 0, TAU);
    ctx.fill();
  }
  // god rays under the surface
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = 520 + i * 165 + Math.sin(G.time * 0.24 + i * 2.1) * 26;
    const grad = ctx.createLinearGradient(x, WATER_Y, x + 130, FLOOR_Y);
    grad.addColorStop(0, 'rgba(170,230,240,0.13)');
    grad.addColorStop(1, 'rgba(170,230,240,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, WATER_Y);
    ctx.lineTo(x + 54, WATER_Y);
    ctx.lineTo(x + 190, FLOOR_Y);
    ctx.lineTo(x + 96, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // surface wavelets
  ctx.strokeStyle = 'rgba(220,248,255,0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173 + G.time * (12 + (i % 5) * 4)) % (W + 80)) - 40;
    const y = WATER_Y + 3 + (i % 4) * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 14, y - 2.6, x + 28, y);
    ctx.stroke();
  }
  // ripples
  for (const r of ripples) {
    ctx.strokeStyle = `rgba(225,250,255,${Math.max(0, r.alpha)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, WATER_Y + 3, r.r, r.r * 0.22, 0, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r.x, WATER_Y + 3, r.r * 0.62, r.r * 0.14, 0, 0, TAU);
    ctx.stroke();
  }

  // lake bed: sand, rocks, weed, a sunken rowboat silhouette
  const bed = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, H);
  bed.addColorStop(0, 'rgba(94,116,104,0)');
  bed.addColorStop(1, '#33504c');
  ctx.fillStyle = bed;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, FLOOR_Y - 12 - Math.sin(x * 0.008 + 2) * 16);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#27423f';
  for (let i = 0; i < 13; i++) {
    const x = (i * 211 + 70) % W;
    const y = FLOOR_Y + 8 + ((i * 29) % 18);
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + ((i * 41) % 30), 11 + ((i * 17) % 8), 0, 0, TAU);
    ctx.fill();
  }
  // weed fronds swaying
  ctx.strokeStyle = 'rgba(64,150,110,0.8)';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = (i * 157 + 44) % W;
    const hgt = 52 + ((i * 67) % 78);
    const sway = Math.sin(G.time * 0.9 + i * 1.7) * 11;
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y + 14);
    ctx.quadraticCurveTo(x + sway * 0.4, FLOOR_Y + 14 - hgt * 0.55, x + sway, FLOOR_Y + 14 - hgt);
    ctx.stroke();
  }
  // lily pads with one pink bloom, near the dock
  for (let i = 0; i < 6; i++) {
    const x = 492 + i * 74 + Math.sin(G.time * 0.7 + i * 2.4) * 4;
    const y = WATER_Y + 8 + (i % 2) * 9;
    ctx.fillStyle = i % 2 ? '#3d8262' : '#47936e';
    ctx.beginPath();
    ctx.ellipse(x, y, 27, 7.5, 0, 0.35, TAU - 0.35);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  const bloomX = 640 + Math.sin(G.time * 0.7 + 4.8) * 4;
  ctx.fillStyle = '#f4a9c4';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(bloomX + i * 6, WATER_Y + 4 - (2 - Math.abs(i)) * 3, 5.5, 8, i * 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(bloomX, WATER_Y + 4, 3.4, 0, TAU);
  ctx.fill();
  // reeds at the left bank
  ctx.strokeStyle = '#3d6b4e';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const x = 14 + i * 11;
    const hgt = 66 + ((i * 43) % 52);
    const sway = Math.sin(G.time * 1.1 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(x, WATER_Y + 16);
    ctx.quadraticCurveTo(x + sway * 0.5, WATER_Y - hgt * 0.5, x + sway, WATER_Y - hgt);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath();
      ctx.ellipse(x + sway, WATER_Y - hgt - 7, 4, 13, sway * 0.02, 0, TAU);
      ctx.fill();
    }
  }
}

function drawFish(sp, x, y, dir, size, phase, alpha = 1) {
  // one painter, many body plans. size 1 ≈ 74px long.
  const L = 74 * size;
  const tall = sp.shape === 'deep' ? 0.46 : sp.shape === 'round' ? 0.58
    : sp.shape === 'long' ? 0.26 : sp.shape === 'eel' ? 0.17 : 0.34;
  const Hh = L * tall;
  const wig = Math.sin(phase) * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;
  if (sp.pattern === 'glow' || sp.pattern === 'moon') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, L * 0.85);
    glow.addColorStop(0, sp.pattern === 'glow' ? 'rgba(140,255,220,0.4)' : 'rgba(210,225,255,0.42)');
    glow.addColorStop(1, 'rgba(160,220,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-L, -L * 0.7, L * 2, L * 1.4);
  }
  // tail (capped so round-bodied fish do not grow a sail)
  const tailH = Math.min(Hh, L * 0.36);
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.66, -tailH * 0.78 + wig * L * 0.3, -L * 0.7, -tailH * 0.92 + wig * L * 0.42);
  ctx.quadraticCurveTo(-L * 0.58, 0, -L * 0.7, tailH * 0.92 + wig * L * 0.42);
  ctx.quadraticCurveTo(-L * 0.66, tailH * 0.78 + wig * L * 0.3, -L * 0.42, 0);
  ctx.fill();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -Hh * 0.42);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.95, L * 0.22, -Hh * 0.4);
  ctx.quadraticCurveTo(0, -Hh * 0.28, -L * 0.18, -Hh * 0.42);
  ctx.fill();
  // body
  const bodyGrad = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  bodyGrad.addColorStop(0, sp.body);
  bodyGrad.addColorStop(0.72, sp.body);
  bodyGrad.addColorStop(1, sp.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.46, wig * L * 0.18);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 0.62, L * 0.3, -Hh * 0.34);
  ctx.quadraticCurveTo(L * 0.52, -Hh * 0.12, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, Hh * 0.16, L * 0.28, Hh * 0.38);
  ctx.quadraticCurveTo(-L * 0.12, Hh * 0.6, -L * 0.46, wig * L * 0.18);
  ctx.fill();
  // markings, clipped to the body
  ctx.save();
  ctx.clip();
  if (sp.pattern === 'stripes') {
    ctx.fillStyle = 'rgba(90,45,20,0.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-L * 0.3 + i * L * 0.17, -Hh * 0.6, L * 0.07, Hh * 1.2);
  } else if (sp.pattern === 'speckle' || sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(30,50,45,0.5)';
    for (let i = 0; i < 16; i++) {
      const px = -L * 0.4 + ((i * 53) % 80) / 100 * L;
      const py = -Hh * 0.4 + ((i * 31) % 70) / 100 * Hh;
      ctx.beginPath();
      ctx.arc(px, py, sp.pattern === 'spots' ? 3.6 * size : 2.1 * size, 0, TAU);
      ctx.fill();
    }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = '#d96a4a';
    ctx.beginPath(); ctx.ellipse(-L * 0.12, -Hh * 0.16, L * 0.17, Hh * 0.34, 0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(L * 0.24, Hh * 0.14, L * 0.12, Hh * 0.26, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3c3c44';
    ctx.beginPath(); ctx.ellipse(L * 0.02, Hh * 0.22, L * 0.09, Hh * 0.2, 0.2, 0, TAU); ctx.fill();
  } else if (sp.pattern === 'plates') {
    ctx.strokeStyle = 'rgba(50,54,62,0.65)';
    ctx.lineWidth = 2.4 * size;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(-L * 0.34 + i * L * 0.16, -Hh * 0.34);
      ctx.lineTo(-L * 0.28 + i * L * 0.16, 0);
      ctx.lineTo(-L * 0.34 + i * L * 0.16, Hh * 0.34);
      ctx.stroke();
    }
  } else if (sp.pattern === 'rainbow') {
    const cols = ['rgba(232,90,90,0.55)', 'rgba(240,160,70,0.55)', 'rgba(90,190,140,0.5)', 'rgba(90,150,230,0.5)'];
    cols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-L * 0.5, -Hh * 0.5 + i * Hh * 0.26, L, Hh * 0.26);
    });
  } else if (sp.pattern === 'glow') {
    ctx.fillStyle = 'rgba(170,255,230,0.95)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.36 + i * L * 0.15, Math.sin(i * 1.4) * Hh * 0.16, 3.2 * size, 0, TAU);
      ctx.fill();
    }
  } else if (sp.pattern === 'moon') {
    ctx.fillStyle = 'rgba(240,246,255,0.95)';
    ctx.beginPath();
    ctx.arc(L * 0.05, -Hh * 0.05, Hh * 0.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = sp.body;
    ctx.beginPath();
    ctx.arc(L * 0.05 + Hh * 0.14, -Hh * 0.12, Hh * 0.26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.34 + i * L * 0.13, Hh * 0.26 - (i % 2) * Hh * 0.4, 2.2 * size, 0, TAU);
      ctx.fill();
    }
  }
  // scale sheen
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.ellipse(L * 0.05, -Hh * 0.24, L * 0.34, Hh * 0.16, -0.08, 0, TAU);
  ctx.fill();
  ctx.restore();
  // pectoral fin + gill + eye + whiskers for the catfish
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.ellipse(L * 0.16, Hh * 0.22, L * 0.13, Hh * 0.16, 0.7 + wig, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,35,40,0.4)';
  ctx.lineWidth = 1.8 * size;
  ctx.beginPath();
  ctx.arc(L * 0.3, 0, Hh * 0.34, -1.1, 1.1);
  ctx.stroke();
  if (sp.id === 'catfish') {
    ctx.strokeStyle = 'rgba(230,225,240,0.85)';
    ctx.lineWidth = 1.6 * size;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.5, sgn * Hh * 0.1);
      ctx.quadraticCurveTo(L * 0.72, sgn * Hh * 0.3, L * 0.86, sgn * Hh * 0.18 + wig * L * 0.2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.38, -Hh * 0.14, 4.6 * size, 0, TAU); ctx.fill();
  ctx.fillStyle = '#16222a';
  ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.14, 2.6 * size, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(L * 0.41, -Hh * 0.19, 1 * size, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawDockAndAngler() {
  // dock posts down into the water
  ctx.fillStyle = '#4c3826';
  for (const px of [96, 210, 324, 438]) {
    ctx.fillRect(px, DOCK_Y + 6, 15, 96);
    ctx.fillStyle = 'rgba(20,50,60,0.45)';
    ctx.fillRect(px, WATER_Y + 8, 15, 70);
    ctx.fillStyle = '#4c3826';
  }
  // planks
  for (let i = 0; i < 9; i++) {
    const x = 52 + i * 50;
    ctx.fillStyle = i % 2 ? '#8a6844' : '#7d5f3e';
    rrPath(x, DOCK_Y, 47, 15, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,22,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 5, DOCK_Y + 5);
    ctx.lineTo(x + 42, DOCK_Y + 5 + (i % 3));
    ctx.moveTo(x + 5, DOCK_Y + 11);
    ctx.lineTo(x + 42, DOCK_Y + 10);
    ctx.stroke();
    ctx.fillStyle = '#5a4230';
    ctx.beginPath(); ctx.arc(x + 7, DOCK_Y + 7, 1.8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 40, DOCK_Y + 7, 1.8, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#6b4e33';
  ctx.fillRect(46, DOCK_Y + 15, 462, 9);
  // reflection shimmer under the dock
  ctx.fillStyle = 'rgba(120,90,60,0.22)';
  for (let i = 0; i < 8; i++) {
    const x = 66 + i * 56 + Math.sin(G.time * 1.8 + i * 2) * 5;
    ctx.beginPath();
    ctx.ellipse(x, WATER_Y + 26 + (i % 3) * 12, 30, 3.4, 0, 0, TAU);
    ctx.fill();
  }
  // creel basket + tackle box + lantern on the dock
  const bx = 104;
  ctx.fillStyle = '#a87e4f';
  ctx.beginPath();
  ctx.moveTo(bx - 27, DOCK_Y - 30);
  ctx.lineTo(bx + 27, DOCK_Y - 30);
  ctx.lineTo(bx + 20, DOCK_Y);
  ctx.lineTo(bx - 20, DOCK_Y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,62,34,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(bx - 26 + i * 2, DOCK_Y - 24 + i * 7);
    ctx.lineTo(bx + 26 - i * 2, DOCK_Y - 24 + i * 7);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(bx, DOCK_Y - 30, 22, Math.PI, TAU);
  ctx.stroke();
  if (G.creel.length > 0) {
    // a tail sticking out of the creel: the catch, counted and visible
    const top = G.creel[G.creel.length - 1];
    drawFish(top.species, bx + 4, DOCK_Y - 34, -1, 0.52, G.time * 5);
  }
  text(`creel ${G.creel.length}`, bx, DOCK_Y - 66, 14, '#ffe9bb', 'center', 700, SANS);
  // tackle box
  ctx.fillStyle = '#3e6b5e';
  rrPath(150, DOCK_Y - 22, 46, 22, 4);
  ctx.fill();
  ctx.fillStyle = '#2f5247';
  ctx.fillRect(150, DOCK_Y - 22, 46, 7);
  ctx.strokeStyle = '#c9a959';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(173, DOCK_Y - 22, 10, Math.PI, TAU);
  ctx.stroke();
  // lantern, lit at the dim ends of the day
  const lx = 470;
  const dim = G.clock < 480 || G.clock > 1020;
  if (dim) {
    const glow = ctx.createRadialGradient(lx, DOCK_Y - 26, 2, lx, DOCK_Y - 26, 86);
    glow.addColorStop(0, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 90, DOCK_Y - 116, 180, 180);
  }
  ctx.fillStyle = '#33302c';
  ctx.fillRect(lx - 3, DOCK_Y - 52, 6, 52);
  rrPath(lx - 11, DOCK_Y - 44, 22, 30, 5);
  ctx.fillStyle = dim ? '#ffd98a' : '#c8d4d2';
  ctx.fill();
  ctx.strokeStyle = '#33302c';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(lx - 13, DOCK_Y - 44);
  ctx.lineTo(lx, DOCK_Y - 56);
  ctx.lineTo(lx + 13, DOCK_Y - 44);
  ctx.closePath();
  ctx.fillStyle = '#33302c';
  ctx.fill();

  drawAngler();
}

function drawAngler() {
  const x = G.anglerX;
  const feet = DOCK_Y;
  const bob = Math.sin(G.time * 2) * 1.6;
  const hipY = feet - 58 + bob;
  const shoulderY = feet - 104 + bob;
  const lean = G.mode === 'charging' ? -G.power * 0.07
    : G.mode === 'fight' ? 7 + Math.sin(G.time * 6) * 2.4
    : G.mode === 'bite' ? 9 : 2;
  // shadow
  ctx.fillStyle = 'rgba(40,26,14,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 8, feet + 3, 40, 6, 0, 0, TAU);
  ctx.fill();
  // legs + boots
  ctx.strokeStyle = '#4a5a68';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(x - 17, feet - 26);
  ctx.lineTo(x - 19, feet - 4);
  ctx.moveTo(x, hipY);
  ctx.lineTo(x + 19, feet - 28);
  ctx.lineTo(x + 24, feet - 4);
  ctx.stroke();
  ctx.fillStyle = '#3a2c20';
  rrPath(x - 30, feet - 9, 24, 9, 3); ctx.fill();
  rrPath(x + 14, feet - 9, 26, 9, 3); ctx.fill();
  // coat (mustard oilskin)
  const coat = ctx.createLinearGradient(x - 24, shoulderY, x + 26, hipY + 16);
  coat.addColorStop(0, '#e0a83c');
  coat.addColorStop(1, '#c07f24');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 21 + lean * 0.4, shoulderY);
  ctx.quadraticCurveTo(x + 2 + lean, shoulderY - 9, x + 23 + lean * 0.5, shoulderY + 3);
  ctx.lineTo(x + 19, hipY + 20);
  ctx.quadraticCurveTo(x, hipY + 27, x - 19, hipY + 20);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,74,18,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 3 + lean * 0.6, shoulderY - 4);
  ctx.lineTo(x + 2, hipY + 22);
  ctx.stroke();
  ctx.fillStyle = '#7a4d14';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + 9 + lean * 0.5, shoulderY + 14 + i * 15, 2.4, 0, TAU);
    ctx.fill();
  }
  // scarf
  ctx.fillStyle = '#b84a3c';
  ctx.beginPath();
  ctx.ellipse(x + 4 + lean * 0.7, shoulderY - 4, 15, 7, 0.15, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 8 + lean * 0.7, shoulderY);
  ctx.quadraticCurveTo(x - 22 + Math.sin(G.time * 2.6) * 4, shoulderY + 26, x - 14, shoulderY + 42);
  ctx.lineTo(x - 2, shoulderY + 38);
  ctx.quadraticCurveTo(x - 6, shoulderY + 18, x + 2, shoulderY + 4);
  ctx.closePath();
  ctx.fill();
  // head + sou'wester hat
  const headX = x + 7 + lean * 0.8;
  const headY = shoulderY - 24;
  ctx.fillStyle = '#eec39a';
  ctx.beginPath();
  ctx.arc(headX, headY, 15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#d99a6c';
  ctx.beginPath();
  ctx.arc(headX + 13, headY + 3, 4, 0, TAU); // nose
  ctx.fill();
  ctx.fillStyle = '#2c2c34';
  ctx.beginPath();
  ctx.arc(headX + 7, headY - 2, 2.2, 0, TAU); // eye
  ctx.fill();
  ctx.strokeStyle = '#8a5a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(headX + 7, headY + 6, 5, 0.3, 2.2); // smile
  ctx.stroke();
  ctx.fillStyle = '#c98d2e';
  ctx.beginPath();
  ctx.ellipse(headX - 2, headY - 11, 27, 7, -0.12, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(headX - 1, headY - 12, 16, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = '#a8741f';
  ctx.fillRect(headX - 17, headY - 15, 32, 5);

  // arms to the rod grip, then the rod itself
  const tip = rodTip();
  const gripX = x + 34 + lean;
  const gripY = shoulderY + 26;
  const buttX = x + 6 + lean * 0.5;
  const buttY = gripY + 34;
  ctx.strokeStyle = '#c07f24';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(x + 14 + lean * 0.6, shoulderY + 8);
  ctx.quadraticCurveTo(x + 34, shoulderY + 20, gripX, gripY);
  ctx.moveTo(x - 8 + lean * 0.4, shoulderY + 10);
  ctx.quadraticCurveTo(x + 8, shoulderY + 38, buttX + 8, buttY - 6);
  ctx.stroke();
  ctx.fillStyle = '#eec39a';
  ctx.beginPath(); ctx.arc(gripX, gripY, 6.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(buttX + 8, buttY - 6, 6, 0, TAU); ctx.fill();
  // rod: a bending quadratic from butt through grip to tip
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(buttX, buttY);
  ctx.quadraticCurveTo(gripX + (tip.x - gripX) * 0.34, gripY + (tip.y - gripY) * 0.34 - 16, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#8a6844';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(gripX + (tip.x - gripX) * 0.45, gripY + (tip.y - gripY) * 0.45 - 11);
  ctx.quadraticCurveTo(gripX + (tip.x - gripX) * 0.75, gripY + (tip.y - gripY) * 0.75 - 6, tip.x, tip.y);
  ctx.stroke();
  // reel
  ctx.fillStyle = '#3c4652';
  ctx.beginPath();
  ctx.arc(gripX - 4, gripY + 13, 9, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#c9a959';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(gripX - 4, gripY + 13, 5.6, 0, TAU);
  ctx.stroke();
  const crankA = G.mode === 'fight' && (keys.has(' ') || pointerHeld) ? G.time * 14 : 0.8;
  ctx.beginPath();
  ctx.moveTo(gripX - 4, gripY + 13);
  ctx.lineTo(gripX - 4 + Math.cos(crankA) * 13, gripY + 13 + Math.sin(crankA) * 13);
  ctx.stroke();
}

function drawLineAndBobber() {
  const tip = rodTip();
  let end = null;
  if (G.mode === 'fight' && G.fight) end = { x: G.fight.x + 26, y: G.fight.y - 6 };
  else if (G.bobber) end = { x: G.bobber.x, y: G.bobber.y };
  if (!end) {
    // idle: a short dangling line with the baited hook
    const sway = Math.sin(G.time * 1.8) * 7;
    ctx.strokeStyle = 'rgba(240,248,255,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + 12 + sway, tip.y + 52, tip.x + 8 + sway, tip.y + 96);
    ctx.stroke();
    drawBobber(tip.x + 8 + sway, tip.y + 82, 0.8);
    return;
  }
  const taut = G.mode === 'fight';
  const sag = taut ? 8 : 46;
  ctx.strokeStyle = taut && G.fight.tension > 86 ? 'rgba(255,120,100,0.95)' : 'rgba(240,248,255,0.85)';
  ctx.lineWidth = taut ? 2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.min(tip.y, end.y) + sag, end.x, end.y);
  ctx.stroke();
  if (G.bobber && G.mode !== 'fight') {
    const dip = G.mode === 'bite' ? 7 + Math.sin(G.time * 26) * 3
      : G.mode === 'waiting' && G.nibbles > 0 ? Math.sin(G.time * 9) * 2.4 : Math.sin(G.time * 2.4) * 1.8;
    drawBobber(G.bobber.x, G.bobber.y - 4 + dip, 1);
    if (G.mode === 'bite') {
      // the strike cue: a big bouncing exclamation in a gold bubble
      const by = WATER_Y - 74 + Math.sin(G.time * 10) * 7;
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(G.bobber.x, by, 24, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(G.bobber.x - 8, by + 20);
      ctx.lineTo(G.bobber.x, by + 36);
      ctx.lineTo(G.bobber.x + 8, by + 20);
      ctx.closePath();
      ctx.fillStyle = '#ffd76a';
      ctx.fill();
      text('!', G.bobber.x, by + 2, 34, '#7a4d00', 'center', 900, SANS);
      text('STRIKE!', G.bobber.x, by - 42, 21, '#ffffff', 'center', 900, SANS);
    }
  }
}
function drawBobber(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#f4f1e8';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#d84a3c';
  ctx.beginPath();
  ctx.arc(0, 0, 9, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = '#33302c';
  ctx.fillRect(-1.4, -17, 2.8, 9);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(0, -18, 3.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawHUD() {
  // top ledger bar
  panel(14, 12, W - 28, 52, 'rgba(7,28,42,0.78)');
  text('Glasswater Ledger', 32, 39, 24, '#ffe9bb', 'left', 700);
  text(`Day ${G.day}`, 262, 39, 17, '#a8d8e8', 'left', 700, SANS);
  // clock with a little sun-arc
  const t = clamp((G.clock - DAY_START) / (DAY_END - DAY_START), 0, 1);
  ctx.strokeStyle = 'rgba(168,216,232,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(430, 52, 30, Math.PI, TAU);
  ctx.stroke();
  const sa = Math.PI + t * Math.PI;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(430 + Math.cos(sa) * 30, 52 + Math.sin(sa) * 30, 6, 0, TAU);
  ctx.fill();
  text(clockText(), 478, 39, 22, '#ffffff', 'left', 800, SANS);
  text(G.clock < 540 ? 'dawn' : G.clock < 780 ? 'morning' : G.clock < 1020 ? 'afternoon' : 'golden hour',
    478, 58, 12.5, '#a8d8e8', 'left', 600, SANS);
  // coins, creel, caught
  coinIcon(640, 38, 11);
  text(`${G.coins}`, 660, 39, 22, '#ffd76a', 'left', 800, SANS);
  text('coins', 660, 58, 12.5, '#a8d8e8', 'left', 600, SANS);
  text(`🧺 creel ${G.creel.length}  (${creelValue()}c)`, 762, 32, 18, '#eaf6ff', 'left', 700, SANS);
  text(`caught today ${G.caughtCount} · casts ${G.casts}`, 762, 55, 14, '#a8d8e8', 'left', 600, SANS);
  const speciesKnown = SPECIES.filter((s) => G.log[s.id].count > 0).length;
  text(`logbook ${speciesKnown}/12 species`, 1078, 32, 16, '#eaf6ff', 'left', 700, SANS);
  text(G.muted ? 'M sound off' : 'M sound on', 1078, 55, 13, '#a8d8e8', 'left', 600, SANS);

  // bottom-left: bait + rod card
  panel(14, H - 104, 356, 90, 'rgba(7,28,42,0.78)');
  text('BAIT  (1/2/3)', 30, H - 86, 13, '#a8d8e8', 'left', 800, SANS);
  BAITS.forEach((b, i) => {
    const x = 30 + i * 112;
    const active = G.bait === i;
    rrPath(x, H - 74, 104, 52, 10);
    ctx.fillStyle = active ? 'rgba(255,215,106,0.92)' : 'rgba(255,255,255,0.1)';
    ctx.fill();
    if (active) { ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 2; ctx.stroke(); }
    text(`${i + 1} ${b.name}`, x + 52, H - 58, 15.5, active ? '#5a3d00' : '#eaf6ff', 'center', 800, SANS);
    text(`× ${G.baitStock[i]}`, x + 52, H - 36, 15, active ? '#7a4d00' : '#a8d8e8', 'center', 700, SANS);
    region(x, H - 74, 104, 52, () => { G.bait = i; sfx.ui(); });
  });
  // bottom-right: rod + keys
  panel(W - 370, H - 104, 356, 90, 'rgba(7,28,42,0.78)');
  text('ROD', W - 354, H - 86, 13, '#a8d8e8', 'left', 800, SANS);
  text(RODS[G.rod].name, W - 354, H - 60, 19, '#ffe9bb', 'left', 700);
  text(RODS[G.rod].note, W - 354, H - 38, 13.5, '#a8d8e8', 'left', 600, SANS);
  text('L log · S shop · H help · P pause', W - 30, H - 86, 13, '#a8d8e8', 'right', 700, SANS);

  // context prompt, bottom centre
  const prompt = {
    idle: 'Hold SPACE / mouse — charge the cast, release to throw   ·   A/D walk the dock',
    charging: 'Release to cast!',
    flying: '…',
    waiting: 'Wait for the “!” — striking early scares it off',
    bite: 'STRIKE!  Space / click, now!',
    fight: 'HOLD to reel · release in the surges · keep the needle green',
    caught: 'Enter / click to fish on',
  }[G.mode];
  if (prompt && G.mode !== 'title') {
    ctx.font = `700 17px ${SANS}`;
    const w = ctx.measureText(prompt).width + 44;
    panel(W / 2 - w / 2, H - 58, w, 40, 'rgba(7,28,42,0.82)', 'rgba(255,215,106,0.45)');
    text(prompt, W / 2, H - 37, 17, '#fff3cf', 'center', 700, SANS);
  }
  if (G.messageT > 0 && G.mode !== 'title' && G.mode !== 'fight') {
    ctx.font = `600 16.5px ${SANS}`;
    const w = Math.min(W - 120, ctx.measureText(G.message).width + 40);
    panel(W / 2 - w / 2, 76, w, 38, 'rgba(7,28,42,0.85)');
    text(G.message, W / 2, 96, 16.5, '#eaf6ff', 'center', 600, SANS);
  }
  // cast power meter
  if (G.mode === 'charging') {
    const x = G.anglerX + 60;
    const y = DOCK_Y - 236;
    panel(x - 14, y - 34, 238, 66, 'rgba(7,28,42,0.85)', 'rgba(255,215,106,0.5)');
    text('CAST POWER', x + 105, y - 18, 13, '#a8d8e8', 'center', 800, SANS);
    rrPath(x, y - 4, 210, 18, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + 210, 0);
    grad.addColorStop(0, '#7fd8a4');
    grad.addColorStop(0.65, '#ffd76a');
    grad.addColorStop(1, '#ff8a5a');
    rrPath(x, y - 4, 210 * (G.power / 100), 18, 9);
    ctx.fillStyle = grad;
    ctx.fill();
    // predicted landing marker on the water
    const landX = G.anglerX + 118 + (260 + G.power * 5.6) * 1.15;
    ctx.strokeStyle = 'rgba(255,215,106,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(clamp(landX, 470, W - 40), WATER_Y + 4, 26 + Math.sin(G.time * 6) * 4, 6, 0, 0, TAU);
    ctx.stroke();
  }
  // fight meter
  if (G.mode === 'fight' && G.fight) drawFightMeter();
  // floaters
  for (const f of floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    text(f.text, f.x, f.y, 26, f.color, 'center', 900, SANS);
    ctx.globalAlpha = 1;
  }
}
function coinIcon(x, y, r) {
  ctx.fillStyle = '#f4c542';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r - 2.4, 0, TAU); ctx.stroke();
  text('c', x, y + 1, r * 1.15, '#8a5f00', 'center', 900, SANS);
}

function drawFightMeter() {
  const f = G.fight;
  const x = W / 2 - 300;
  const y = 128;
  panel(x - 22, y - 52, 644, 132, 'rgba(7,28,42,0.88)', 'rgba(255,150,110,0.5)');
  text(`${f.species.name} on the line!`, x, y - 30, 23, RARITY_COLOR[f.species.rarity], 'left', 700);
  text(`${f.kg.toFixed(2)} kg · ${f.value}c`, x + 600, y - 30, 17, '#ffe9bb', 'right', 700, SANS);
  // tension bar with the green band
  const green = RODS[G.rod].green;
  rrPath(x, y - 8, 600, 24, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  const gx = x + 600 * ((50 - green / 2) / 100);
  const gw = 600 * (green / 100);
  rrPath(gx, y - 8, gw, 24, 8);
  ctx.fillStyle = 'rgba(90,220,140,0.75)';
  ctx.fill();
  rrPath(x + 600 * 0.86, y - 8, 600 * 0.14, 24, 8);
  ctx.fillStyle = 'rgba(255,80,60,0.65)';
  ctx.fill();
  text('slack', x + 8, y + 30, 12.5, '#a8d8e8', 'left', 700, SANS);
  text('GREEN — reel here', x + 300, y + 30, 12.5, '#7fd8a4', 'center', 800, SANS);
  text('SNAP!', x + 592, y + 30, 12.5, '#ff9a8a', 'right', 800, SANS);
  const nx = x + 600 * clamp(f.tension, 0, 100) / 100;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(nx - 9, y - 16);
  ctx.lineTo(nx + 9, y - 16);
  ctx.lineTo(nx, y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(nx - 2, y - 8, 4, 24);
  // progress + stamina
  text('landed', x, y + 52, 13, '#a8d8e8', 'left', 700, SANS);
  rrPath(x + 62, y + 44, 330, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  rrPath(x + 62, y + 44, 330 * (f.progress / 100), 14, 7);
  ctx.fillStyle = '#ffd76a';
  ctx.fill();
  text('fish stamina', x + 414, y + 52, 13, '#a8d8e8', 'left', 700, SANS);
  rrPath(x + 502, y + 44, 98, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  rrPath(x + 502, y + 44, 98 * clamp(f.stamina / 130, 0, 1), 14, 7);
  ctx.fillStyle = '#6fc3ff';
  ctx.fill();
  if (f.surge > 0.75) {
    text('⚠ SURGE — ease off!', W / 2, y + 82, 19, '#ff9a8a', 'center', 900, SANS);
  }
}

function dimScene(alpha = 0.45) {
  ctx.fillStyle = `rgba(4,18,30,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawTitle() {
  // title card over the living lake
  const x = W / 2 - 400;
  const y = 108;
  panel(x, y, 800, 356, 'rgba(6,26,40,0.72)', 'rgba(255,215,106,0.55)');
  text('✦  G L A S S W A T E R  ✦', W / 2, y + 52, 21, '#a8d8e8', 'center', 700, SANS);
  text('The Ledger', W / 2, y + 112, 76, '#ffe9bb', 'center', 700);
  text('One dawn, one dock, twelve kinds of fish —', W / 2, y + 168, 21, '#eaf6ff', 'center', 600);
  text('and a ledger that decides what the day was worth.', W / 2, y + 198, 21, '#eaf6ff', 'center', 600);
  // three promise chips
  const chips = ['🎣 cast · strike · fight the tension', '🧺 every catch counted & weighed', '📖 logbook · shop · dusk verdict'];
  chips.forEach((chip, i) => {
    const cx = W / 2 - 366 + i * 252;
    rrPath(cx, y + 228, 240, 40, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(168,216,232,0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(chip, cx + 120, y + 249, 14.5, '#dff2fb', 'center', 700, SANS);
  });
  const pulse = 0.75 + Math.sin(G.time * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  text('▶  Press ENTER or click to start the day', W / 2, y + 312, 23, '#ffd76a', 'center', 800, SANS);
  ctx.globalAlpha = 1;
  text('Hold/release Space to cast · strike on “!” · hold to reel, ease off in surges · H for help',
    W / 2, y + 392, 16.5, '#ffffff', 'center', 700, SANS);
  region(x, y, 800, 356, () => pressAction());
}

function drawCaught() {
  const c = G.lastCatch;
  if (!c) return;
  dimScene(0.32);
  const x = W / 2 - 300;
  const y = 132;
  panel(x, y, 600, 372, 'rgba(6,26,40,0.92)', RARITY_COLOR[c.species.rarity]);
  text(c.isNew ? '★ NEW SPECIES FOR THE LOGBOOK ★' : 'CAUGHT!', W / 2, y + 42, 21,
    c.isNew ? '#ffd76a' : '#a8d8e8', 'center', 900, SANS);
  text(c.species.name, W / 2, y + 88, 44, RARITY_COLOR[c.species.rarity], 'center', 700);
  // the fish, big, still dripping
  const drip = Math.sin(G.time * 7) * 3;
  drawFish(c.species, W / 2, y + 172 + drip, 1, 2.5, G.time * 9);
  for (let i = 0; i < 7; i++) {
    const dx = W / 2 - 90 + i * 30;
    const dy = y + 212 + ((G.time * 130 + i * 37) % 44);
    ctx.fillStyle = 'rgba(190,235,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(dx, dy, 2.6, 4.4, 0, 0, TAU);
    ctx.fill();
  }
  const rows = [
    ['rarity', c.species.rarity.toUpperCase()],
    ['weight', `${c.kg.toFixed(2)} kg${c.isBest ? '  ★ personal best' : ''}`],
    ['value', `${c.value} coins`],
    ['creel', `${G.creel.length} fish · ${creelValue()}c unsold`],
  ];
  rows.forEach(([k, v], i) => {
    const rx = x + 56 + (i % 2) * 292;
    const ry = y + 282 + Math.floor(i / 2) * 44;
    text(k, rx, ry - 10, 13, '#a8d8e8', 'left', 800, SANS);
    text(v, rx, ry + 12, v.length > 22 ? 16.5 : 19, '#ffffff', 'left', 800, SANS);
  });
  text('Enter / click — fish on    ·    L logbook    ·    S sell at the shop', W / 2, y + 402, 17, '#ffe9bb', 'center', 700, SANS);
  region(x, y, 600, 372, () => pressAction());
}

function drawLog() {
  dimScene(0.5);
  const x = 120;
  const y = 84;
  const w = W - 240;
  const h = 552;
  panel(x, y, w, h, 'rgba(250,244,226,0.97)', '#b89a5e');
  // ruled ledger lines
  ctx.strokeStyle = 'rgba(150,170,200,0.5)';
  ctx.lineWidth = 1;
  for (let ly = y + 118; ly < y + h - 70; ly += 62) {
    ctx.beginPath();
    ctx.moveTo(x + 30, ly);
    ctx.lineTo(x + w - 30, ly);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(210,120,110,0.55)';
  ctx.beginPath();
  ctx.moveTo(x + 92, y + 24);
  ctx.lineTo(x + 92, y + h - 24);
  ctx.stroke();
  text('📖 The Logbook', x + 118, y + 46, 36, '#4a3a22', 'left', 700);
  const known = SPECIES.filter((s) => G.log[s.id].count > 0).length;
  text(`${known} of 12 species inked in · day ${G.day}`, x + w - 36, y + 46, 17, '#7a6440', 'right', 700, SANS);
  text('species', x + 210, y + 88, 14, '#9a8258', 'left', 800, SANS);
  text('rarity', x + 470, y + 88, 14, '#9a8258', 'left', 800, SANS);
  text('caught', x + 620, y + 88, 14, '#9a8258', 'center', 800, SANS);
  text('best', x + 730, y + 88, 14, '#9a8258', 'center', 800, SANS);
  text('base price', x + w - 70, y + 88, 14, '#9a8258', 'right', 800, SANS);
  // two columns of six, like an open ledger
  SPECIES.forEach((sp, i) => {
    const col = i < 6 ? 0 : 1;
    const row = i % 6;
    const cx = x + 118 + col * 512;
    const cy = y + 146 + row * 62;
    const rec = G.log[sp.id];
    if (rec.count > 0) {
      drawFish(sp, cx + 42, cy, 1, 0.82, G.time * 5 + i);
      text(sp.name, cx + 96, cy - 11, 19, '#3c2f1c', 'left', 700);
      text(sp.rarity, cx + 96, cy + 14, 14, '#8a6f45', 'left', 700, SANS);
      text(`× ${rec.count}`, cx + 330, cy, 20, '#3c2f1c', 'center', 800, SANS);
      text(`${rec.bestKg.toFixed(2)} kg`, cx + 430, cy, 17, '#3c2f1c', 'center', 700, SANS);
    } else {
      // an uncaught silhouette and a question
      drawFish(sp, cx + 42, cy, 1, 0.82, G.time * 3 + i, 0.22);
      text('? ? ?', cx + 96, cy - 11, 19, '#a08c64', 'left', 700);
      text(`${sp.rarity} · ${sp.depth < 0.35 ? 'shallow' : sp.depth < 0.65 ? 'mid-water' : 'deep'} · ${Math.floor(sp.hours[0] / 60)}:00–${Math.floor(sp.hours[1] / 60)}:00`,
        cx + 96, cy + 14, 13.5, '#a08c64', 'left', 600, SANS);
      text('—', cx + 330, cy, 18, '#b8a67e', 'center', 700, SANS);
    }
  });
  const dayWorth = G.earned + creelValue();
  text(`Day so far: ${G.caughtCount} caught · creel ${G.creel.length} fish (${creelValue()}c) · sold ${G.earned}c · the day is worth ${dayWorth}c`,
    W / 2, y + h - 34, 17.5, '#4a3a22', 'center', 800, SANS);
  text('L / Esc / click to close', W / 2, y + h + 30, 16, '#ffe9bb', 'center', 700, SANS);
  region(x, y, w, h, () => { G.mode = 'idle'; });
}

function drawShop() {
  dimScene(0.5);
  const x = 150;
  const y = 72;
  const w = W - 300;
  const h = 580;
  panel(x, y, w, h, 'rgba(24,38,34,0.96)', '#c9a959');
  text('🛒 The Tackle Shop', x + 40, y + 48, 36, '#ffe9bb', 'left', 700);
  coinIcon(x + w - 150, y + 46, 13);
  text(`${G.coins} coins`, x + w - 128, y + 47, 22, '#ffd76a', 'left', 800, SANS);
  text('“Sell me the day, and I’ll sell you tomorrow.” — the shopkeeper', x + 40, y + 84, 16, '#a8c8b8', 'left', 600);

  // sell row: the creel, itemised — what the day was worth
  const sy = y + 112;
  panel(x + 32, sy, w - 64, 128, 'rgba(255,244,214,0.1)', 'rgba(201,169,89,0.55)');
  text(`SELL THE CREEL — ${G.creel.length} fish`, x + 56, sy + 28, 17, '#ffe9bb', 'left', 900, SANS);
  if (G.creel.length === 0) {
    text('Empty. The lake is still holding your wages.', x + 56, sy + 66, 16.5, '#cfe0d4', 'left', 600, SANS);
  } else {
    const sorted = [...G.creel].sort((a, b) => b.value - a.value).slice(0, 4);
    sorted.forEach((c, i) => {
      const cx = x + 86 + i * 196;
      drawFish(c.species, cx, sy + 66, 1, 0.95, G.time * 5 + i * 2);
      text(c.species.name, cx, sy + 98, 13.5, '#eaf6ff', 'center', 700, SANS);
      text(`${c.kg.toFixed(2)} kg · ${c.value}c`, cx, sy + 116, 13, '#ffd76a', 'center', 700, SANS);
    });
    if (G.creel.length > 4) text(`+${G.creel.length - 4} more…`, x + 86 + 4 * 196, sy + 72, 15, '#cfe0d4', 'left', 700, SANS);
  }
  const sellW = 210;
  rrPath(x + w - 32 - sellW, sy + 38, sellW, 56, 12);
  ctx.fillStyle = G.creel.length ? '#f4c542' : 'rgba(255,255,255,0.14)';
  ctx.fill();
  text(`SELL ALL · ${creelValue()}c`, x + w - 32 - sellW / 2, sy + 67, 19,
    G.creel.length ? '#5a3d00' : '#8aa294', 'center', 900, SANS);
  region(x + w - 32 - sellW, sy + 38, sellW, 56, sellCreel);

  // bait shelf
  const by = sy + 160;
  text('BAIT — packs of five   (keys 1/2/3)', x + 40, by, 16, '#a8c8b8', 'left', 900, SANS);
  BAITS.forEach((b, i) => {
    const bx = x + 32 + i * 308;
    const afford = G.coins >= b.price * 5;
    panel(bx, by + 16, 292, 104, 'rgba(255,255,255,0.06)', afford ? 'rgba(168,216,232,0.4)' : 'rgba(255,255,255,0.14)');
    text(`${i + 1} · ${b.name}`, bx + 20, by + 44, 20, '#ffffff', 'left', 800, SANS);
    text(b.desc, bx + 20, by + 70, 14.5, '#a8c8b8', 'left', 600, SANS);
    text(`stock × ${G.baitStock[i]}`, bx + 20, by + 96, 15, '#dff2fb', 'left', 700, SANS);
    coinIcon(bx + 212, by + 92, 10);
    text(`${b.price * 5}`, bx + 230, by + 93, 19, afford ? '#ffd76a' : '#ff9a8a', 'left', 900, SANS);
    region(bx, by + 16, 292, 104, () => buyBait(i));
  });

  // rod rack
  const ry = by + 152;
  text('RODS — a wider green zone forgives a heavy hand   (keys 4/5)', x + 40, ry, 16, '#a8c8b8', 'left', 900, SANS);
  RODS.forEach((rod, i) => {
    const bx = x + 32 + i * 308;
    const owned = i <= G.rod;
    const afford = G.coins >= rod.price;
    panel(bx, ry + 16, 292, 104, owned ? 'rgba(255,215,106,0.14)' : 'rgba(255,255,255,0.06)',
      owned ? 'rgba(255,215,106,0.7)' : 'rgba(168,216,232,0.4)');
    // rod sketch under the name, greener band = better rod
    ctx.strokeStyle = '#c9a959';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(bx + 18, ry + 78);
    ctx.quadraticCurveTo(bx + 130, ry + 52, bx + 262, ry + 66);
    ctx.stroke();
    rrPath(bx + 18, ry + 92, 256, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();
    const gw = 256 * (rod.green / 100);
    rrPath(bx + 18 + (256 - gw) / 2, ry + 92, gw, 12, 6);
    ctx.fillStyle = 'rgba(90,220,140,0.85)';
    ctx.fill();
    text(rod.name, bx + 20, ry + 42, 19, '#ffffff', 'left', 800, SANS);
    text(owned ? (i === G.rod ? '✓ in your hands' : '✓ owned') : `${rod.price} coins`,
      bx + 272, ry + 42, 16, owned ? '#7fd8a4' : afford ? '#ffd76a' : '#ff9a8a', 'right', 800, SANS);
    if (!owned) region(bx, ry + 16, 292, 104, () => buyRod(i));
  });
  text('S / Esc / click outside to close · selling is free, dusk is not negotiable', W / 2, y + h - 26, 15.5, '#a8c8b8', 'center', 600, SANS);
}

function drawHelp() {
  dimScene(0.55);
  const x = W / 2 - 380;
  const y = 92;
  panel(x, y, 760, 536, 'rgba(6,26,40,0.95)', 'rgba(168,216,232,0.5)');
  text('How the ledger works', W / 2, y + 48, 34, '#ffe9bb', 'center', 700);
  const lines = [
    ['🎣 Cast', 'Hold Space / mouse to charge, release to throw. Farther casts reach deeper fish. A/D walks the dock.'],
    ['❗ Strike', 'Nibbles tease; the gold “!” is the bite. Strike inside the window — early scares it, late loses the bait.'],
    ['🧵 Fight', 'Hold to reel. Tension in the GREEN drains the fish; red snaps the line, slack lets it shake free. Ease off in surges.'],
    ['🧺 Creel', 'Every catch is weighed, priced and counted. Sell at the shop (S) before dusk or the day pays nothing.'],
    ['🪱 Bait', 'Crumb for small fish, grub for all-rounders, glow-moth for the rare ones. Keys 1/2/3.'],
    ['🌅 Hours', 'Dawn and golden hour bring the shy species close. The clock runs 06:00–19:00; every cast spends time.'],
    ['📖 Logbook', 'L opens the ledger: twelve species to ink in, with counts and personal bests.'],
    ['⌨ Keys', 'L log · S shop · H help · P pause · M mute · R new day · Enter start/continue'],
  ];
  lines.forEach(([head, body], i) => {
    const ly = y + 104 + i * 54;
    text(head, x + 44, ly, 19, '#ffd76a', 'left', 800, SANS);
    // wrap the body to two lines max
    const words = body.split(' ');
    let line = '';
    let ly2 = ly - 10;
    for (const word of words) {
      if (ctx.measureText(`${line} ${word}`).width > 470 && line) {
        text(line, x + 196, ly2, 15.5, '#eaf6ff', 'left', 600, SANS);
        line = word;
        ly2 += 21;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) text(line, x + 196, ly2, 15.5, '#eaf6ff', 'left', 600, SANS);
  });
  text('H / Esc to close', W / 2, y + 508, 16, '#a8d8e8', 'center', 700, SANS);
  region(x, y, 760, 536, () => { G.mode = G.prevMode; });
}

function drawSummary() {
  dimScene(0.42);
  const x = W / 2 - 360;
  const y = 96;
  panel(x, y, 720, 528, 'rgba(250,244,226,0.97)', '#b89a5e');
  text(`Day ${G.day} — the ledger closes`, W / 2, y + 52, 36, '#4a3a22', 'center', 700);
  const unsold = creelValue();
  const total = G.earned + unsold;
  const best = G.creel.reduce((a, c) => (c.value > (a?.value ?? -1) ? c : a), null);
  const known = SPECIES.filter((s) => G.log[s.id].count > 0).length;
  const grade = total >= 700 ? 'S — a legend of the dock'
    : total >= 450 ? 'A — the shopkeeper bows'
    : total >= 280 ? 'B — a fine day’s fishing'
    : total >= 150 ? 'C — supper, at least'
    : total >= 60 ? 'D — the fish tell stories about you'
    : 'E — the ledger weeps quietly';
  const rows = [
    ['casts made', `${G.casts}`],
    ['fish caught & counted', `${G.caughtCount}`],
    ['escaped / line snapped', `${G.escaped} / ${G.snapped}`],
    ['sold during the day', `${G.earned} coins`],
    ['still in the creel', `${G.creel.length} fish · ${unsold} coins${unsold ? ' (unsold!)' : ''}`],
    ['best fish in creel', best ? `${best.species.name}, ${best.kg.toFixed(2)} kg` : '—'],
    ['species in the logbook', `${known} / 12`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 116 + i * 42;
    text(k, x + 70, ry, 18, '#7a6440', 'left', 600, SANS);
    text(v, x + 650, ry, 19, '#3c2f1c', 'right', 800, SANS);
    ctx.strokeStyle = 'rgba(150,170,200,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 60, ry + 20);
    ctx.lineTo(x + 660, ry + 20);
    ctx.stroke();
  });
  text(`THE DAY WAS WORTH ${total} COINS`, W / 2, y + 446, 27, '#4a3a22', 'center', 900, SANS);
  text(grade, W / 2, y + 484, 21, '#8a6f45', 'center', 700);
  text('Enter / click — a new dawn (coins, bait, rod and logbook carry over)', W / 2, y + 562, 17, '#ffe9bb', 'center', 700, SANS);
  region(x, y, 720, 528, () => pressAction());
}

function drawScene() {
  clickRegions.length = 0;
  ctx.save();
  if (G.shake > 0) {
    ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  }
  drawSky();
  drawHills();
  drawWater();
  // swimmers, dimmer with depth
  for (const s of swimmers) {
    const depthDim = clamp(1 - (s.y - WATER_Y) / 520, 0.45, 1);
    if (!(G.mode === 'caught' && s.interested)) {
      drawFish(s.sp, s.x, s.y, s.dir, s.size, s.phase, depthDim);
    }
  }
  drawDockAndAngler();
  drawLineAndBobber();
  // particles
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (G.mode !== 'title') drawHUD();
  if (G.mode === 'title') {
    drawHUDTitleStrip();
    drawTitle();
  } else if (G.mode === 'caught') drawCaught();
  else if (G.mode === 'log') drawLog();
  else if (G.mode === 'shop') drawShop();
  else if (G.mode === 'help') drawHelp();
  else if (G.mode === 'summary') drawSummary();
  if (G.paused) {
    dimScene(0.5);
    text('⏸ PAUSED', W / 2, H / 2 - 16, 46, '#ffe9bb', 'center', 900, SANS);
    text('P to resume · the fish are holding their breath', W / 2, H / 2 + 30, 18, '#eaf6ff', 'center', 600, SANS);
  }
}
function drawHUDTitleStrip() {
  // a slim strip on the title so the systems show even before starting
  panel(14, 12, W - 28, 46, 'rgba(7,28,42,0.66)');
  text('🎣 12 species · 3 baits · 3 rods · one day, 06:00–19:00', 32, 36, 17, '#eaf6ff', 'left', 700, SANS);
  text('L logbook · S shop · H help', W - 32, 36, 16, '#a8d8e8', 'right', 700, SANS);
}

// -------------------------------------------------------- shot staging
function stageShot(name) {
  // deterministic, rich scenes for screenshots: real gameplay states,
  // pre-populated the way a good morning would leave them.
  const give = (id, kg) => {
    const sp = SPECIES.find((s) => s.id === id);
    const value = Math.max(1, Math.round(sp.price * (0.6 + kg / sp.kg[1])));
    G.creel.push({ species: sp, kg, value });
    G.log[id].count += 1;
    G.log[id].bestKg = Math.max(G.log[id].bestKg, kg);
    G.caughtCount += 1;
    return { species: sp, kg, value };
  };
  if (name === 'start') {
    G.mode = 'title';
    G.clock = 392; // 06:32, first gold
  } else if (name === 'cast') {
    G.clock = 512;
    G.coins = 86;
    give('perch', 1.1);
    give('dace', 0.42);
    G.casts = 5;
    G.bait = 1;
    G.baitStock = [6, 5, 2];
    G.anglerX = 330;
    G.mode = 'waiting';
    G.bobber = { x: 856, y: WATER_Y, vx: 0, vy: 0, landed: true };
    G.target = SPECIES.find((s) => s.id === 'trout');
    const s = swimmers[0];
    s.sp = G.target;
    s.interested = true;
    s.size = 1.15;
    s.x = 806;
    s.y = WATER_Y + 52;
    G.biteTimer = 2.4;
    G.nibbles = 1;
    ripple(856, true);
    ripple(856, false);
    say('Something glassy is circling the grub…');
  } else if (name === 'catch') {
    G.clock = 1018; // golden hour
    G.coins = 214;
    G.rod = 1;
    give('trout', 2.3);
    give('perch', 1.2);
    give('bream', 1.8);
    give('koi', 2.6);
    const c = give('sunfish', 1.24);
    G.lastCatch = { ...c, isNew: true, isBest: true };
    G.casts = 11;
    G.bait = 2;
    G.baitStock = [4, 3, 1];
    G.anglerX = 318;
    G.mode = 'caught';
  } else if (name === 'log') {
    G.clock = 1096; // 18:16, shop before dusk
    G.coins = 327;
    G.rod = 1;
    G.earned = 186;
    give('dace', 0.5); give('dace', 0.34);
    give('perch', 1.3); give('perch', 0.9); give('perch', 1.05);
    give('minnow', 0.22);
    give('bream', 2.0);
    give('trout', 2.7); give('trout', 1.9);
    give('pike', 4.4);
    give('koi', 3.1);
    give('eel', 2.2);
    G.casts = 17;
    G.bait = 2;
    G.baitStock = [2, 4, 3];
    G.mode = 'shop';
  }
}
if (G.shot) stageShot(G.shot);

// ---------------------------------------------------------------- loop
function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = Math.round(W * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(H * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(W * scale)}px`;
  canvas.style.height = `${Math.round(H * scale)}px`;
  canvas.style.left = `${Math.round((window.innerWidth - W * scale) / 2)}px`;
  canvas.style.top = `${Math.round((window.innerHeight - H * scale) / 2)}px`;
  canvas.style.position = 'fixed';
}
window.addEventListener('resize', resize);
resize();

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (!G.paused) update(dt);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  drawScene();
  if (G.shot) {
    G.shotFrames += 1;
    if (G.shotFrames >= 12) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
