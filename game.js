/* Schlangen-Mampf – Web-App-Spiel, angelehnt an Snake-Clash-Spiele.
   3D-Grafik mit three.js (MIT-Lizenz, liegt als Datei three.min.js bei).
   Kein Tracking, keine Werbung, keine fremden Dienste.
   Gesichter werden nur lokal auf dem Gerät gespeichert (localStorage). */

// three.js laden – wenn das nicht klappt, läuft das Spiel in 2D weiter
let THREE = null;
try { THREE = await import('./three.min.js'); } catch (e) { THREE = null; }

// ---------- kleine Helfer ----------
const $ = s => document.querySelector(s);
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const pick = a => a[(Math.random() * a.length) | 0];
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const imgOk = im => !!im && (im instanceof HTMLCanvasElement || (im.complete && im.naturalWidth > 0));
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';

// ---------- Speicher (nur auf diesem Gerät) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('sm_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sm_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('sm_' + k); } catch (e) { /* egal */ } }
};
const DEF = { level: 1, coins: 0, upLen: 0, upSpeed: 0, upCoin: 0, skin: 0, owned: [0], sound: true, music: true, vibe: true, best: 0, musVol: 30, gfx: 'auto' };
const save = Object.assign({}, DEF, store.get('save', {}));
if (!Array.isArray(save.owned)) save.owned = [0];
const persist = () => store.set('save', save);

// ---------- Inhalte ----------
const ARENA_R = 1800;
const CHOMP = 0.22;
const SKINS = [
  { n: 'Minze', c: ['#2ee6a6', '#fff3b0'], pat: 'stripes', p: 0 },
  { n: 'Lava', c: ['#ff4d4d', '#ffd166'], pat: 'scales', lum: .3, p: 150 },
  { n: 'Ozean', c: ['#3fa7ff', '#e8f6ff'], pat: 'dots', p: 250 },
  { n: 'Traube', c: ['#9b5de5', '#f15bb5'], pat: 'stripes', p: 400 },
  { n: 'Tiger', c: ['#ff9f1c', '#2b2d42'], pat: 'stripes', p: 600 },
  { n: 'Gift', c: ['#a7f432', '#1b4332'], pat: 'scales', lum: .25, p: 850 },
  { n: 'Zucker', c: ['#ff8fab', '#ffffff'], pat: 'dots', p: 1100 },
  { n: 'Gold', c: ['#ffc21a', '#fff1b0'], pat: 'scales', metal: .4, lum: .3, p: 1600 },
  { n: 'Regenbogen', c: ['#ff4fd8', '#ffffff'], pat: 'rainbow', lum: .22, p: 2200 },
  { n: 'Drache', c: ['#2b6cff', '#7ff3ff'], pat: 'scales', spikes: true, lum: .28, metal: .3, p: 3000 }
];
if (!(save.skin >= 0 && save.skin < SKINS.length)) save.skin = 0;
const PAL = [['#ff5a5f', '#ffd166'], ['#4cc9f0', '#ffffff'], ['#9b5de5', '#f15bb5'], ['#ff9f1c', '#ffffff'], ['#06d6a0', '#118ab2'],
  ['#ef476f', '#ffd1dc'], ['#8ac926', '#1982c4'], ['#f72585', '#7209b7'], ['#ffbe0b', '#fb5607'], ['#3a86ff', '#8338ec'],
  ['#00bbf9', '#fee440'], ['#e76f51', '#264653'], ['#43aa8b', '#f9c74f'], ['#577590', '#f94144']];
const BOT_PATS = ['stripes', 'scales', 'dots', 'stripes', 'scales'];
const BOSS_SKIN = { c: ['#3a0d1a', '#ff2d55'], pat: 'scales', spikes: true, lum: .4 };
const PEL_COL = ['#ffd21f', '#3df0c0', '#ff5fc8'];   // Futter: klein, mittel, groß
const NAMES = ['Zischi', 'Kobra Karl', 'Slinky', 'Nudel', 'Brezel', 'Wurmi', 'Hissy', 'Lakritz', 'Spaghetti', 'Bandwurm', 'Turbo',
  'Glibber', 'Zickzack', 'Schlängel', 'Mampfi', 'Krümel', 'Gummi', 'Kringel', 'Fridolin', 'Twister', 'Würstchen', 'Kaktus',
  'Blitz', 'Schnecki', 'Pudding', 'Ringel', 'Socke', 'Brummi', 'Keks', 'Flitzer', 'Strudel', 'Knoten'];
const UPS = [
  { id: 'len', key: 'upLen', name: 'Startlänge', ef: '+6 Länge', base: 60, f: 1.55, max: 12 },
  { id: 'speed', key: 'upSpeed', name: 'Tempo', ef: '+3,5 %', base: 90, f: 1.7, max: 8 },
  { id: 'coin', key: 'upCoin', name: 'Münz-Bonus', ef: '+25 %', base: 80, f: 1.6, max: 10 }
];
const upCost = (u, lv) => Math.round(u.base * Math.pow(u.f, lv) / 5) * 5;

// ---------- Canvas: 3D-Bühne unten, 2D-Ebene (Beschriftungen) oben ----------
const cv = $('#game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, dprCap = 2, safeB = 0;
const sabEl = document.createElement('div');
sabEl.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:env(safe-area-inset-bottom);pointer-events:none;visibility:hidden';
document.body.appendChild(sabEl);
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(devicePixelRatio || 1, dprCap);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  safeB = sabEl.getBoundingClientRect().height || 0;
  if (R3) { R3.renderer.setPixelRatio(DPR); R3.renderer.setSize(W, H, false); R3.camera.aspect = W / H; R3.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

// ---------- 2D-Grafik-Bausteine (Vorschau, Ersatz-Darstellung) ----------
function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
function shade(h, a) {
  const c = hexRgb(h).map(v => a >= 0 ? v + (255 - v) * a : v * (1 + a));
  return 'rgb(' + c.map(v => Math.round(v)).join(',') + ')';
}
const sprCache = new Map();
function ball(col) {
  let c = sprCache.get(col);
  if (c) return c;
  const s = 96;
  c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(s * .36, s * .3, s * .04, s * .5, s * .52, s * .5);
  gr.addColorStop(0, shade(col, .6)); gr.addColorStop(.45, col); gr.addColorStop(.9, shade(col, -.28)); gr.addColorStop(1, shade(col, -.45));
  g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - .5, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.ellipse(s * .37, s * .27, s * .17, s * .09, -.55, 0, TAU); g.fill();
  sprCache.set(col, c);
  return c;
}
const shadowSpr = (() => {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(.55, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  return c;
})();
const pelSpr = PEL_COL.map(ball);
function tile(base, dot) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  g.fillStyle = dot;
  for (const [x, y] of [[32, 32], [96, 96], [96, 32], [32, 96]]) { g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }
  return ctx.createPattern(c, 'repeat');
}
let groundPat = null, outPat = null;

// Schuppen-Haut der Schlangen: jede Schuppe wird einzeln gefärbt und schattiert
const skinCache = new Map();
function skinCanvas(sk, S = 256) {
  const key = sk.c[0] + sk.c[1] + sk.pat + S;
  let c = skinCache.get(key);
  if (c) return c;
  const [c1, c2] = sk.c, CX = 16, CY = 20, cw = S / CX, ch = S / CY, seed = { v: 7 };
  const rnd = () => { seed.v = (seed.v * 16807) % 2147483647; return seed.v / 2147483647; };
  const A = hexRgb(c1), B = hexRgb(c2), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (a, k) => 'rgb(' + a.map(v => Math.round(clamp(v * k + (k > 1 ? (k - 1) * 60 : 0), 0, 255))).join(',') + ')';
  const hsl = h => { const f = n => { const k = (n + h * 12) % 12; return 255 * (.6 - .38 * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
  const cream = [255, 244, 214], dark = A.map(v => v * .38);
  c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = css(A, .32); g.fillRect(0, 0, S, S);
  // u = Längsrichtung (wiederholt sich), d = Abstand vom Rücken (0) zum Bauch (1)
  const colorAt = (u, d) => {
    const ad = Math.abs(d); let q = A;
    if (sk.pat === 'rainbow') { q = hsl((u + .06 * Math.sin(d * 6)) % 1); if (ad < .1) q = mix(q, [255, 255, 255], .75); }
    else if (sk.pat === 'stripes') { const v = (u + .05 * Math.cos(d * 6.28) + 1) % 1, e = Math.min(Math.abs(v - .5), v, 1 - v); q = v > .5 ? B : A; if (e < .05) q = mix(q, dark, .7); }
    else if (sk.pat === 'scales') { const m = Math.abs(u - .5) * 2.1 + ad * 2.6, m2 = Math.min(u, 1 - u) * 3.6 + Math.abs(ad - .46) * 5; q = m < .34 ? mix(B, [255, 255, 255], .25) : m < .72 ? B : m < 1.02 ? dark : m2 < .62 ? B : m2 < .95 ? mix(A, dark, .6) : A; }
    else { let m = 9; for (const [x, y, r] of [[.25, 0, 1], [.75, 0, 1], [0, .34, .75], [.5, .34, .75], [1, .34, .75]]) m = Math.min(m, Math.hypot((u - x) * 4, (ad - y) * 6.3) / r); q = m < .62 ? B : m < .92 ? dark : A; }
    if (ad > .66) q = mix(q, cream, smooth01((ad - .66) / .2) * .8);
    return q;
  };
  for (let j = -1; j <= CY * 2; j++) for (let i = -1; i <= CX * 2; i++) {
    if ((i + j) & 1) continue;
    const x = i * cw / 2, y = j * ch / 2, u = ((x / S) % 1 + 1) % 1, v = ((y / S) % 1 + 1) % 1;
    let d = (v - .75); if (d > .5) d -= 1; if (d < -.5) d += 1; d *= 2;   // Rücken liegt bei 75 % der Bildhöhe
    const q = colorAt(u, d), k = .92 + .16 * ((((i % 32 + 32) % 32) * 7 + ((j % 40 + 40) % 40) * 13) % 11) / 11, a = cw * .5, b = ch * .5;
    const path = f => { g.beginPath(); g.moveTo(x - a * f, y); g.quadraticCurveTo(x - a * f * .3, y - b * f, x + a * f * .1, y - b * f); g.quadraticCurveTo(x + a * f * .8, y - b * f * .6, x + a * f, y); g.quadraticCurveTo(x + a * f * .8, y + b * f * .6, x + a * f * .1, y + b * f); g.quadraticCurveTo(x - a * f * .3, y + b * f, x - a * f, y); g.fill(); };
    g.fillStyle = css(q, .74 * k); path(.99); g.fillStyle = css(q, k); path(.82);
    g.fillStyle = css(q, 1.22 * k); g.globalAlpha = .55; g.beginPath(); g.ellipse(x + a * .18, y - b * .14, a * .4, b * .26, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  }
  skinCache.set(key, c);
  return c;
}
const smooth01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Skin-Vorschau im Shop: Haut als glänzende Kugel
const swatchCache = new Map();
function skinSwatch(sk) {
  const k = sk.c[0] + sk.c[1] + sk.pat;
  if (!swatchCache.has(k)) {
    const src = skinCanvas(sk), S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); g.beginPath(); g.arc(64, 64, 64, 0, TAU); g.clip();
    for (let y = 0; y < S; y++) { const t = Math.asin((y - 63.5) / 64) / Math.PI, w = Math.sqrt(1 - ((y - 63.5) / 64) ** 2); g.drawImage(src, 20, 192 + t * 120, 216, 1.5, 64 - 64 * w, y, 128 * w, 1.6); }
    let q = g.createRadialGradient(46, 36, 6, 64, 64, 66); q.addColorStop(0, 'rgba(255,255,255,.45)'); q.addColorStop(.35, 'rgba(255,255,255,0)'); q.addColorStop(.7, 'rgba(0,10,10,.1)'); q.addColorStop(1, 'rgba(0,10,14,.75)');
    g.fillStyle = q; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(44, 26, 17, 8, -.5, 0, TAU); g.fill();
    swatchCache.set(k, c.toDataURL());
  }
  return swatchCache.get(k);
}

// ---------- Sound-Effekte (selbst erzeugt, keine Dateien) ----------
const SND = {
  ac: null, last: {}, nb: null,
  init() {
    if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ac = null; } }
    if (this.ac && this.ac.state === 'suspended') this.ac.resume().catch(() => {});
    MUS.sync();
    this.loadClip();
  },
  // Sprach-Clip, wenn du eine Schlange komplett vernichtet hast (Datei vernichtet.wav)
  clipBuf: null, clipLoading: false,
  loadClip() {
    if (!this.ac || this.clipBuf || this.clipLoading) return;
    this.clipLoading = true;
    fetch('vernichtet.wav').then(r => r.arrayBuffer())
      .then(b => new Promise((ok, no) => this.ac.decodeAudioData(b, ok, no)))
      .then(buf => { this.clipBuf = buf; })
      .catch(() => { this.clipLoading = false; });
  },
  clip() {
    if (!this.clipBuf || !this.ok('clip', 600)) return;
    const s = this.ac.createBufferSource(), g = this.ac.createGain();
    g.gain.value = 1.6; s.buffer = this.clipBuf; s.connect(g); g.connect(this.ac.destination); s.start();
  },
  noiseBuf() {
    if (!this.nb) {
      const a = this.ac, n = (a.sampleRate * .5) | 0;
      this.nb = a.createBuffer(1, n, a.sampleRate);
      const ch = this.nb.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    }
    return this.nb;
  },
  ok(name, gap) {
    if (!save.sound || !this.ac) return false;
    const t = performance.now();
    if (gap && this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t; return true;
  },
  tone(f, d, type, vol, slide, delay) {
    const a = this.ac, t = a.currentTime + (delay || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .15, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03);
  },
  noise(d, vol, freq, delay) {
    const a = this.ac, t = a.currentTime + (delay || 0);
    const s = a.createBufferSource(); s.buffer = this.noiseBuf();
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 1.3;
    const g = a.createGain(); g.gain.setValueAtTime(vol || .2, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + d + .02);
  },
  pop(n) { if (this.ok('pop', 35)) this.tone(520 + Math.min(n, 20) * 30, .07, 'sine', .07, 1.5); },
  chomp(n) { if (!this.ok('chomp', 55)) return; this.noise(.08, .25, 450 + Math.min(n, 30) * 30); this.tone(130 + Math.min(n, 30) * 7, .08, 'square', .045, .5); },
  clash() { if (!this.ok('clash', 200)) return; this.noise(.3, .32, 260); this.tone(95, .3, 'sawtooth', .09, .4); },
  ouch() { if (!this.ok('ouch', 200)) return; this.tone(520, .18, 'sawtooth', .08, .45); this.noise(.12, .25, 700); },
  bump() { if (this.ok('bump', 150)) this.tone(210, .13, 'triangle', .12, .6); },
  big() { if (!this.ok('big', 100)) return; [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(440 * m, .2, 'triangle', .1, 1, i * .07)); },
  win() { if (!this.ok('win')) return; [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, .32, 'triangle', .13, 1, i * .11)); },
  lose() { if (!this.ok('lose')) return; [392, 330, 262, 196].forEach((f, i) => this.tone(f, .35, 'sawtooth', .06, .98, i * .16)); },
  beep(hi) { if (this.ok('beep' + hi)) this.tone(hi ? 1046 : 660, hi ? .35 : .15, 'square', .06); },
  tick() { if (this.ok('tick', 400)) this.tone(1400, .035, 'square', .04); },
  click() { if (this.ok('click', 40)) this.tone(700, .06, 'triangle', .1, 1.4); },
  coin() { if (!this.ok('coin', 45)) return; this.tone(988, .07, 'square', .045); this.tone(1319, .12, 'square', .045, 1, .06); }
};
const vib = p => { if (save.vibe && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) { /* egal */ } } };
document.addEventListener('pointerdown', () => SND.init(), true);

// ---------- Musik: "Main Theme (Overture)" von Alexander Nakarada (CC BY 4.0), Datei musik.mp3 ----------
// Läuft in Dauerschleife. Pause oder App verlassen hält sie an, danach geht es an derselben Stelle weiter.
const MUS = {
  on: false, el: null,
  start() {
    if (this.on) return;
    if (!this.el) { this.el = new Audio('musik.mp3'); this.el.loop = true; this.el.preload = 'auto'; }
    this.on = true; this.level();
    const p = this.el.play();
    if (p && p.catch) p.catch(() => { this.on = false; });   // Browser erlaubt Ton erst nach dem ersten Tippen
  },
  stop() {
    if (!this.on) return;
    this.on = false; this.el.pause();
  },
  level() { if (this.el) this.el.volume = Math.max(0, Math.min(1, (save.musVol ?? 30) / 100)); },   // Regler im Menü und in der Pause
  sync() { if (save.music && SND.ac && state !== 'pause' && !document.hidden) this.start(); else this.stop(); }
};

// ---------- Gesicht ----------
let face = null; // {type:'pack', imgs:[zu, auf, seite-zu, seite-auf]} oder {type:'photo', imgs:[bild], my, mw}
let faceVer = 0;
function setFace(f) {
  face = null; faceVer++;
  if (!f) return;
  const mk = src => { const im = new Image(); im.src = src; return im; };
  if (f.type === 'pack' && Array.isArray(f.frames) && f.frames.length >= 2) face = { type: 'pack', imgs: f.frames.map(mk), ver: faceVer };
  else if (f.type === 'photo' && f.src) face = { type: 'photo', imgs: [mk(f.src)], my: f.my ?? .36, mw: f.mw ?? .42, ver: faceVer };
}
setFace(store.get('face', null));

// ---------- Welt ----------
let state = 'menu'; // menu | play | pause | end | result
let snakes = [], pieces = [], pellets = [], clashes = [], bites = [], parts = [], floats = [], rings = [], respawnQ = [];
let player = null, boss = null, focus = null;
let timeLeft = 0, cd = 0, endT = 0, endKind = '', deathBy = '', clock = 0, slow = 1;
let pelTarget = 560, lvl = 1, bossLevel = false, nameBag = [], menuFocusT = 0;
const cam = { x: 0, y: 0, z: 1, shake: 0 };
const view = { x0: 0, y0: 0, x1: 0, y1: 0 };

// Länge wächst proportional zur Zahl – so kostet ein abgebissenes Drittel auch etwa ein Drittel der Zahl
const segCount = m => Math.round(Math.min(260, 8 + .42 * Math.max(0, m)));

class Snake {
  constructor(o) {
    this.name = o.name; this.isPlayer = !!o.isPlayer; this.isBoss = !!o.isBoss;
    this.skin = o.skin;
    this.c1 = o.skin.c[0]; this.c2 = o.skin.c[1];
    this.head = o.skin.pat === 'rainbow' ? '#ff4fd8' : this.c1;
    this.s1 = ball(this.c1); this.s2 = ball(this.c2); this.dark = shade(this.c1, -.5);
    this.mass = o.mass; this.maxMass = o.mass;
    this.dir = o.dir ?? rand(0, TAU); this.tdir = this.dir;
    this.alive = true; this.clash = null; this.kills = 0;
    this.chompT = 0; this.hungry = 0; this.lastChomp = -9; this.pc = 0; this.lastPop = -9; this.hurt = 0;
    this.protect = o.protect || 0; this.cool = 0;
    this.lack = 0; this.ignore = null; this.ignoreT = 0; this.bumpT = 0; this.bites = 0; this.bitVictim = null; this.bitT = 0;
    this.speedF = o.speedF || 1;
    this.turn = this.isPlayer ? 6.2 : rand(3.0, 4.2);
    this.aggr = o.aggr ?? rand(.35, .9);
    this.ai = { t: rand(0, .2), p: null };
    this.view = 0; this.flip = 1; this.vt = 1;
    this.segs = [];
    const n = segCount(this.mass), sp = this.sp;
    for (let i = 0; i < n; i++) this.segs.push({ x: o.x - Math.cos(this.dir) * sp * i, y: o.y - Math.sin(this.dir) * sp * i });
  }
  get r() { return Math.min(62, 14 + Math.sqrt(this.mass) * 1.25); }
  get headR() { return this.r * 1.55; }
  get sp() { return this.r * .36; }
  get x() { return this.segs[0].x; }
  get y() { return this.segs[0].y; }
  get jaw() { return this.chompT > 0 ? Math.sin(Math.PI * (1 - this.chompT / CHOMP)) : 0; }
  chomp() { if (this.chompT < .06) this.chompT = CHOMP; }
  move(dt) {
    this.chompT = Math.max(0, this.chompT - dt);
    this.protect = Math.max(0, this.protect - dt);
    this.cool = Math.max(0, this.cool - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.ignoreT = Math.max(0, this.ignoreT - dt);
    this.bitT = Math.max(0, this.bitT - dt);
    this.bumpT = Math.max(0, this.bumpT - dt);
    if (this.mass > this.maxMass) this.maxMass = this.mass;
    if (this.clash) return;
    const d = angDiff(this.tdir, this.dir), mt = this.turn * dt;
    this.dir += clamp(d, -mt, mt);
    const spd = 228 * this.speedF * (1 - Math.min(.22, this.mass / 3000));
    const h = this.segs[0];
    h.x += Math.cos(this.dir) * spd * dt; h.y += Math.sin(this.dir) * spd * dt;
    const dc = Math.hypot(h.x, h.y), lim = ARENA_R - this.headR * .6;
    if (dc > lim) {
      h.x *= lim / dc; h.y *= lim / dc;
      const out = Math.atan2(h.y, h.x), t1 = out + Math.PI / 2, t2 = out - Math.PI / 2;
      this.dir = Math.abs(angDiff(t1, this.dir)) < Math.abs(angDiff(t2, this.dir)) ? t1 : t2;
      if (!this.isPlayer) this.tdir = out + Math.PI + rand(-.6, .6);
    }
    this.follow();
    const tgt = Math.max(3, segCount(this.mass) - Math.round(this.lack)), sg = this.segs;
    if (sg.length < tgt) { const l = sg[sg.length - 1]; sg.push({ x: l.x, y: l.y }); if (sg.length < tgt) sg.push({ x: l.x, y: l.y }); }
    else if (sg.length > tgt + 2) sg.pop();
  }
  follow() {
    const s = this.segs, sp = this.sp;
    for (let i = 1; i < s.length; i++) {
      const a = s[i - 1], b = s[i], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
      if (d > sp) { const k = (d - sp) / d; b.x += dx * k; b.y += dy * k; }
    }
  }
}

function nextName() {
  if (!nameBag.length) nameBag = NAMES.slice().sort(() => Math.random() - .5);
  return nameBag.pop();
}
function newPellet(x, y) {
  if (x === undefined) { const a = rand(0, TAU), d = Math.sqrt(Math.random()) * (ARENA_R - 40); x = Math.cos(a) * d; y = Math.sin(a) * d; }
  const q = Math.random(), v = q < .05 ? 5 : q < .2 ? 2 : 1;
  return { x, y, v, r: v === 5 ? 14 : v === 2 ? 10 : 7.5, ci: v === 5 ? 2 : v === 2 ? 1 : 0, ph: rand(0, TAU), dead: false };
}
function scatterPellets(n) {
  let i = 0;
  while (i < n) {
    if (Math.random() < .35) {
      const a = rand(0, TAU), d = Math.sqrt(Math.random()) * (ARENA_R - 160), cx = Math.cos(a) * d, cy = Math.sin(a) * d, k = 6 + ((Math.random() * 8) | 0);
      for (let j = 0; j < k && i < n; j++, i++) { const aa = rand(0, TAU), dd = rand(0, 75); pellets.push(newPellet(cx + Math.cos(aa) * dd, cy + Math.sin(aa) * dd)); }
    } else { pellets.push(newPellet()); i++; }
  }
}
function freeSpot(minPlayerDist) {
  let best = { x: 0, y: 0 }, bestD = -1e9;
  for (let t = 0; t < 40; t++) {
    const a = rand(0, TAU), d = Math.sqrt(Math.random()) * (ARENA_R - 220), x = Math.cos(a) * d, y = Math.sin(a) * d;
    let md = 1e9;
    for (const s of snakes) {
      if (!s.alive || !s.segs.length) continue;
      const dd = Math.hypot(s.x - x, s.y - y) - (s.isPlayer ? minPlayerDist : 160);
      if (dd < md) md = dd;
    }
    if (md > 0) return { x, y };
    if (md > bestD) { bestD = md; best = { x, y }; }
  }
  return best;
}
function botSkin() { return { c: pick(PAL), pat: pick(BOT_PATS) }; }
function spawnBot(mass, protect, opts) {
  const p = freeSpot(player ? 650 : 0);
  const o = Object.assign({
    name: nextName(), skin: botSkin(), mass: Math.max(3, mass), x: p.x, y: p.y, protect,
    speedF: rand(.92, 1.03), aggr: rand(.3, Math.min(.95, .55 + lvl * .05))
  }, opts || {});
  const s = new Snake(o); snakes.push(s); return s;
}
function botMass(P) {
  const q = Math.random();
  if (q < .5) return rand(3, P * .9);
  if (q < .82) return rand(P * .8, P * 1.7);
  return rand(P * 1.6, P * 1.6 + 12 + lvl * 9);
}
function respawnMass() {
  if (!player) return rand(4, 90);
  const m = player.alive ? player.mass : 20;
  return Math.random() < .22 ? rand(m * 1.1, m * 1.7) : rand(3, Math.max(8, m * .7));
}
function startWorld(play) {
  snakes = []; pieces = []; pellets = []; clashes = []; bites = []; parts = []; floats = []; rings = []; respawnQ = [];
  player = null; boss = null; focus = null; slow = 1;
  lvl = save.level; bossLevel = play && lvl % 5 === 0;
  pelTarget = play ? 560 : 420;
  scatterPellets(pelTarget);
  if (play) {
    const P = 10 + save.upLen * 6;
    player = new Snake({ name: 'Du', isPlayer: true, skin: SKINS[save.skin], mass: P, x: rand(-150, 150), y: rand(-150, 150), protect: 3, speedF: 1 + save.upSpeed * .035 });
    snakes.push(player);
    const nb = Math.min(8 + lvl * 2, 22);
    for (let i = 0; i < nb; i++) spawnBot(botMass(P), .5);
    if (bossLevel) boss = spawnBot(Math.round(P * 3.2 + lvl * 9), 1, { name: 'BOSS', isBoss: true, skin: BOSS_SKIN, speedF: .86, aggr: 1 });
    timeLeft = bossLevel ? 120 : 90; cd = 3.2;
    cam.x = player.x; cam.y = player.y; cam.z = baseZoom();
  } else {
    for (let i = 0; i < 16; i++) spawnBot(rand(4, 90), 0);
    focus = snakes[0]; cam.x = focus.x; cam.y = focus.y; cam.z = baseZoom() * .8;
  }
}

// ---------- Steuerung ----------
const input = { on: false, id: null, sx: 0, sy: 0, x: 0, y: 0, keys: {} };
cv.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  input.on = true; input.id = e.pointerId; input.sx = input.x = e.clientX; input.sy = input.y = e.clientY;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
});
cv.addEventListener('pointermove', e => {
  if (!input.on || e.pointerId !== input.id) return;
  input.x = e.clientX; input.y = e.clientY;
  const dx = input.x - input.sx, dy = input.y - input.sy, d = Math.hypot(dx, dy), R = 60;
  if (d > R) { input.sx = input.x - dx / d * R; input.sy = input.y - dy / d * R; }
});
const endPtr = e => { if (e.pointerId === input.id) input.on = false; };
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); input.keys[k] = true;
  if (k === 'escape' || k === 'p') togglePause();
});
addEventListener('keyup', e => { input.keys[e.key.toLowerCase()] = false; });
function applyInput() {
  const k = input.keys; let kx = 0, ky = 0;
  if (k.arrowleft || k.a) kx--; if (k.arrowright || k.d) kx++;
  if (k.arrowup || k.w) ky--; if (k.arrowdown || k.s) ky++;
  if (kx || ky) { player.tdir = Math.atan2(ky, kx); return; }
  if (input.on) { const dx = input.x - input.sx, dy = input.y - input.sy; if (dx * dx + dy * dy > 49) player.tdir = Math.atan2(dy, dx); }
}

// ---------- Kollisions-Gitter ----------
const CELL = 110, GN = Math.ceil(ARENA_R * 2 / CELL) + 2;
const grid = Array.from({ length: GN * GN }, () => []);
const usedCells = [];
const cellX = x => clamp(((x + ARENA_R) / CELL) | 0, 0, GN - 1);
function buildGrid() {
  for (const i of usedCells) grid[i].length = 0;
  usedCells.length = 0;
  for (const s of snakes) {
    if (!s.alive) continue;
    const sg = s.segs;
    for (let i = 0; i < sg.length; i += (i < 3 ? 1 : 2)) {
      const c = cellX(sg[i].y) * GN + cellX(sg[i].x);
      if (!grid[c].length) usedCells.push(c);
      grid[c].push(s, i);
    }
  }
}
function queryNear(x, y, fn) {
  const cx = cellX(x), cy = cellX(y);
  for (let yy = Math.max(0, cy - 1); yy <= Math.min(GN - 1, cy + 1); yy++) {
    for (let xx = Math.max(0, cx - 1); xx <= Math.min(GN - 1, cx + 1); xx++) {
      const c = grid[yy * GN + xx];
      for (let k = 0; k < c.length; k += 2) if (fn(c[k], c[k + 1]) === true) return true;
    }
  }
  return false;
}

// ---------- Computer-Schlangen ----------
function botThink(b, dt) {
  if (b.clash) return;
  b.ai.t -= dt;
  if (b.ai.t > 0) return;
  b.ai.t = rand(.1, .22);
  const hx = b.x, hy = b.y, R = b.headR;
  let threat = null, td = 1e9, prey = null, ps = 0;
  for (const o of snakes) {
    if (o === b || !o.alive || o.clash) continue;
    const d = Math.hypot(o.x - hx, o.y - hy);
    if (o.mass > b.mass + 1) { if (d < 260 + o.headR + R && d < td) { td = d; threat = o; } }
    else if (o.mass < b.mass - 1 && o.protect <= 0 && d < 480) {
      if (b.isBoss && !o.isPlayer) continue;
      const sc = (o.mass + 5) / (d + 80) * (o.isPlayer ? 1.15 : 1);
      if (sc > ps) { ps = sc; prey = o; }
    }
  }
  let tx, ty;
  if (threat && Math.random() < .55 + b.aggr * .4) { tx = hx - (threat.x - hx); ty = hy - (threat.y - hy); }
  else if (prey && (b.isBoss || Math.random() < b.aggr)) {
    // meist in den Körper beißen, nur manchmal auf den Kopf zielen
    if (b.ai.prey !== prey || Math.random() < .12) { b.ai.prey = prey; b.ai.head = Math.random() < (b.isBoss ? .35 : b.aggr > .6 ? Math.min(.3, .04 + lvl * .02) : 0); b.ai.f = rand(.35, .85); }
    if (b.ai.head) { // auf den Hals zielen
      const q = prey.segs[Math.min(2, prey.segs.length - 1)], lead = Math.min(60, Math.hypot(q.x - hx, q.y - hy) * .2);
      tx = q.x + Math.cos(prey.dir) * lead; ty = q.y + Math.sin(prey.dir) * lead;
    } else {
      const sg = prey.segs, q = sg[Math.min(sg.length - 1, Math.max(3, Math.floor(sg.length * b.ai.f)))];
      tx = q.x; ty = q.y;
    }
  } else {
    let p = b.ai.p;
    if (!p || p.dead || Math.random() < .08) {
      p = null; let bd = 1e18;
      for (let k = 0; k < 40; k++) {
        const q = pellets[(Math.random() * pellets.length) | 0]; if (!q) break;
        const d = (q.x - hx) ** 2 + (q.y - hy) ** 2 - q.v * 4000;
        if (d < bd) { bd = d; p = q; }
      }
      b.ai.p = p;
    }
    if (p) { tx = p.x; ty = p.y; } else { tx = hx + Math.cos(b.dir) * 100; ty = hy + Math.sin(b.dir) * 100; }
  }
  let want = Math.atan2(ty - hy, tx - hx);
  // Körpern größerer Schlangen ausweichen (mit dem Kopf reinfahren = abprallen und Zeit verlieren)
  const ax = hx + Math.cos(b.dir) * R * 2.6, ay = hy + Math.sin(b.dir) * R * 2.6;
  let danger = null;
  queryNear(ax, ay, (s, i) => {
    if (s === b || !s.alive || s.mass <= b.mass + 1) return;
    const p = s.segs[i]; if (!p) return;
    const rr = R * 1.6 + s.r;
    if ((p.x - ax) ** 2 + (p.y - ay) ** 2 < rr * rr) { danger = p; return true; }
  });
  if (danger) { const side = angDiff(Math.atan2(danger.y - hy, danger.x - hx), b.dir) > 0 ? -1 : 1; want = b.dir + side * 1.6; }
  const dc = Math.hypot(hx, hy);
  if (dc > ARENA_R - 260) { const inward = Math.atan2(-hy, -hx), k = clamp((dc - (ARENA_R - 260)) / 200, 0, 1); want += angDiff(inward, want) * k; }
  b.tdir = want + rand(-.12, .12);
}

// ---------- Zusammenstöße ----------
// Regeln (für alle Schlangen gleich):
//  1. Eine kleinere (oder gleich große) fährt selbst in eine andere Schlange: Sie prallt ab.
//  2. Eine größere beißt in den Körper einer kleineren: Nur das Ende ab der Bissstelle verschwindet.
//     Die gebissene behält Zahl und Dicke und wird nur kürzer (Futter lässt den Schwanz nachwachsen).
//     Die beißende schwimmt einfach weiter und bekommt die Punkte sofort.
//  3. Köpfe prallen voneinander ab. Erwischt eine größere die kleinere gezielt von hinten am Kopf,
//     ist der Kopf ab und die kleinere ganz gefressen.
function collisions() {
  for (const a of snakes) {
    if (!a.alive || a.clash || a.protect > 0) continue;
    const hx = a.x, hy = a.y, hr = a.headR * .8;
    let hit = null, hi = 0, best = 1e18;
    queryNear(hx, hy, (s, i) => {
      if (s === a || !s.alive || s.clash || s.protect > 0 || (a.ignoreT > 0 && a.ignore === s)) return;
      const p = s.segs[i]; if (!p) return;
      const rr = hr + (i === 0 ? s.headR * .8 : s.r * .9), dx = p.x - hx, dy = p.y - hy, d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 < best) { best = d2; hit = s; hi = i; }
    });
    if (hit) contact(a, hit, hi);
  }
}
// Wie stark schaut Schlange s in Richtung Schlange t? (1 = genau hin, -1 = genau weg)
function facing(s, t) { const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1; return (Math.cos(s.dir) * dx + Math.sin(s.dir) * dy) / d; }
function contact(a, b, idx) {
  const diff = a.mass - b.mass;
  if (Math.abs(diff) < 1) { bounce(a, b, idx); if (idx === 0) bounce(b, a, 0); return; } // gleich groß: beide prallen ab
  if (diff < 0) {                                       // a ist kleiner und berührt die größere b
    if (idx === 0) ambush(b, a); else bounce(a, b, idx);
    return;
  }
  if (idx < 2) { ambush(a, b); return; }                // größere trifft Kopf oder Hals der kleineren
  bite(a, b, idx);                                      // größere beißt in den Körper: nur das Ende
}
// Kopf an Kopf: Wer der größeren entgegenschaut oder selbst hineinfährt, prallt ab.
// Ganz gefressen wird nur, wer gezielt am Kopf erwischt wird: vom Spieler von der Seite oder von hinten,
// von Computer-Schlangen nur im seltenen Kopfjäger-Modus und nur von hinten.
function ambush(big, small) {
  const f = facing(small, big), aimed = facing(big, small) >= .5;
  const hunter = big.isPlayer || big.ai.head;
  const fresh = !big.isPlayer && big.bitVictim === small && big.bitT > 0;   // gerade erst gebissen: kein Nachschnappen
  const allowed = !small.isBoss || big.isPlayer;   // den Boss darf nur der Spieler fressen, sonst wäre das Level nicht mehr zu schaffen
  if (hunter && aimed && !fresh && allowed && (big.isPlayer ? f <= .3 : f <= -.2)) kill(big, small);
  else bounce(small, big, 0);
}
function bounce(a, b, idx) {
  const h = a.segs[0], p = b.segs[idx] || b.segs[0];
  let nx = h.x - p.x, ny = h.y - p.y;
  const d = Math.hypot(nx, ny);
  if (d < 1e-3) { nx = -Math.cos(a.dir); ny = -Math.sin(a.dir); } else { nx /= d; ny /= d; }
  const need = a.headR * .8 + (idx === 0 ? b.headR * .8 : b.r * .9) + 1;
  h.x = p.x + nx * need; h.y = p.y + ny * need;
  const dc = Math.hypot(h.x, h.y), lim = ARENA_R - a.headR * .6;
  if (dc > lim) { h.x *= lim / dc; h.y *= lim / dc; }
  const vx = Math.cos(a.dir), vy = Math.sin(a.dir), dot = vx * nx + vy * ny;
  if (dot < 0) a.dir = Math.atan2(vy - 2 * dot * ny, vx - 2 * dot * nx);
  if (!a.isPlayer) { a.tdir = a.dir + rand(-.3, .3); a.ai.t = .3; }
  a.follow();
  if ((a.isPlayer || b.isPlayer) && a.bumpT <= 0) {
    a.bumpT = .45; SND.bump(); vib(25); shake(4);
    if (a.isPlayer && clock - (a.bumpTxt || -9) > 1.6) { a.bumpTxt = clock; addFloat(h.x, h.y - 40, a.mass < b.mass - 1 ? 'Zu groß!' : 'Gleich groß!', '#ffffff', 1); }
  }
}
function growTail(s, gain) { if (s.lack > 0) s.lack = Math.max(0, s.lack - gain * 2); }   // abgebissenes Ende wächst beim Fressen nach
function kill(w, l) {
  const n = l.segs.length, gain = l.mass * .85;
  w.mass += gain; growTail(w, gain); w.kills++; w.chomp();
  const dur = clamp(.4 + n * .006, .4, .9), tick = .05;
  const c = { w, l, t: 0, tick, k: Math.max(1, Math.ceil(n / (dur / tick))), loss: l.mass / Math.max(1, n), kill: true, combo: 0 };
  l.clash = c; clashes.push(c);
  const pi = w.isPlayer || l.isPlayer;
  rings.push({ x: l.x, y: l.y, t: 0, c: pi ? '#ffffff' : '#7fe8c8' });
  if (pi) { SND.clash(); shake(12); vib(45); }
  if (w.isPlayer) {
    addFloat(w.x, w.y - w.headR * (usesPack(w) ? 3 : 2.3), '+' + Math.round(gain), '#ffd23f', 1.7);
    addFloat(l.x, l.y - 40, pick(['MAMPF!', 'HAPPS!', 'LECKER!', 'JAMM!']), '#ffd23f', 1.4);
  }
  if (l.isPlayer) { focus = w; slow = .45; addFloat(l.x, l.y - 40, 'OH NEIN!', '#ff5a5f', 1.4); }
}
function makePiece(src, segs) {
  return {
    isPiece: true, name: src.name, segs, mass: 0, skin: src.skin, c1: src.c1, c2: src.c2, s1: src.s1, s2: src.s2, dark: src.dark,
    rr: src.r, alive: true, clash: null, protect: 0, hurt: 0, isPlayer: false, isBoss: src.isBoss,
    get r() { return this.rr; }
  };
}
function bite(a, b, idx) {
  const T = Math.max(segCount(b.mass), b.segs.length);
  const tail = b.segs.splice(idx), n = tail.length;
  const per = Math.min(b.mass / T, 2.4);          // Wert pro Stück gedeckelt, sonst schaukeln sich die Zahlen endlos hoch
  // Du bekommst 80 % des Werts. Gegner etwas weniger (steigt mit dem Level), damit sie dir nicht davonwachsen; der Boss bekommt 70 %.
  const fac = a.isPlayer ? .8 : a.isBoss ? .7 : Math.min(.7, .35 + lvl * .03);
  const gain = Math.max(.5, per * n * fac);
  b.lack += n; b.hurt = .6;                     // Zahl und Dicke bleiben, nur die Länge fehlt
  a.mass += gain; growTail(a, gain); a.bites++; a.chomp();
  a.ignore = b; a.ignoreT = .7;                  // einfach durchschwimmen
  a.bitVictim = b; a.bitT = 2.5;                 // wer gerade gebissen hat, kann den Kopf nicht gleich hinterher fressen
  const pc = makePiece(b, tail);
  pieces.push(pc);
  const dur = clamp(.25 + n * .006, .25, .6), tick = .04;
  const c = { w: a, l: pc, t: 0, tick, k: Math.max(1, Math.ceil(n / (dur / tick))), loss: 0, kill: false, combo: 0 };
  pc.clash = c; clashes.push(c);
  const cp = tail[0], pi = a.isPlayer || b.isPlayer;
  rings.push({ x: cp.x, y: cp.y, t: 0, c: pi ? '#ffffff' : '#7fe8c8' });
  if (a.isPlayer) { SND.clash(); shake(7); vib(35); addFloat(cp.x, cp.y - 40, '+' + Math.round(gain), '#ffd23f', 1.4); }
  if (b.isPlayer) { SND.ouch(); shake(9); vib([40, 30, 40]); addFloat(cp.x, cp.y - 30, 'AUA!', '#ff5a5f', 1.3); }
}
// Gefressenes (ganze Schlange oder abgebissenes Ende) fliegt Stück für Stück ins Maul – der Fresser schwimmt dabei weiter
function updateClashes(dt) {
  for (let ci = clashes.length - 1; ci >= 0; ci--) {
    const c = clashes[ci], w = c.w, l = c.l;
    if (!w.alive) {
      clashes.splice(ci, 1); l.clash = null;
      if (l.isPiece) { const k = pieces.indexOf(l); if (k >= 0) pieces.splice(k, 1); }
      continue;
    }
    c.t -= dt;
    while (c.t <= 0 && l.segs.length) {
      c.t += c.tick;
      for (let j = 0; j < c.k && l.segs.length; j++) {
        const s = l.segs.shift();
        bites.push({ x: s.x, y: s.y, w, ti: 0, spr: (j & 1) ? l.s2 : l.s1, col: (j & 1) ? l.c2 : l.c1, r: l.r, t: 0 });
        if (c.kill) l.mass = Math.max(0, l.mass - c.loss);
      }
      w.chomp(); c.combo++;
      if (w.isPlayer) { SND.chomp(c.combo); if (c.combo % 2) vib(10); }
      else if (l.isPlayer) { SND.chomp(4); vib(20); }
    }
    if (!l.segs.length) {
      clashes.splice(ci, 1); l.clash = null;
      if (l.isPiece) { const k = pieces.indexOf(l); if (k >= 0) pieces.splice(k, 1); continue; }
      l.alive = false;
      burst(w.x, w.y, l.c1, 22); burst(w.x, w.y, l.c2, 14); rings.push({ x: w.x, y: w.y, t: .12, c: l.c1 });
      if (w.isPlayer) { SND.big(); SND.clip(); vib([20, 40, 30]); }
      onDeath(l, w);
    }
  }
}
function onDeath(l, w) {
  if (l.isPlayer) {
    deathBy = w.name; state = 'end'; endKind = 'dead'; endT = 1.7; SND.lose(); input.on = false;
    return;
  }
  if (l === boss) {
    boss = null;
    if (state === 'play' && w.isPlayer) { addFloat(w.x, w.y - w.headR * 3.6, 'BOSS BESIEGT!', '#ffffff', 2); state = 'end'; endKind = 'boss'; endT = 1.6; }
    return;
  }
  respawnQ.push(rand(2, 4));
}

// ---------- Futter ----------
function updatePellets(dt) {
  const k = Math.min(1, dt * 10) * .5;
  for (const s of snakes) {
    if (!s.alive || s.clash) continue;
    const hx = s.x, hy = s.y, hr = s.headR, mag = hr + (s.isPlayer ? 60 : 28), mag2 = mag * mag, eat = hr * .8, eat2 = eat * eat;
    for (let i = pellets.length - 1; i >= 0; i--) {
      const p = pellets[i], dx = hx - p.x, dy = hy - p.y;
      if (dx > mag || dx < -mag || dy > mag || dy < -mag) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < eat2) {
        s.mass += p.v; growTail(s, p.v); p.dead = true;
        pellets[i] = pellets[pellets.length - 1]; pellets.pop();
        if (clock - s.lastChomp > .28) { s.chomp(); s.lastChomp = clock; }
        if (s.isPlayer) {
          s.pc = clock - s.lastPop < .5 ? s.pc + 1 : 0; s.lastPop = clock; SND.pop(s.pc);
          if (p.v >= 5) { burst(p.x, p.y, PEL_COL[p.ci], 7); rings.push({ x: p.x, y: p.y, t: .3, c: PEL_COL[p.ci] }); } else sparks(p.x, p.y, PEL_COL[p.ci], 3);
        }
      } else if (d2 < mag2) { p.x += dx * k; p.y += dy * k; }
    }
  }
  let add = 0;
  while (pellets.length < pelTarget && add++ < 4) pellets.push(newPellet());
}
function updateHungry(s, dt) {
  let h = 0;
  if (!s.clash) {
    const ax = s.x + Math.cos(s.dir) * s.headR * 2.2, ay = s.y + Math.sin(s.dir) * s.headR * 2.2;
    for (const o of snakes) {
      if (o === s || !o.alive || o.mass >= s.mass - 1 || o.protect > 0) continue;
      if (Math.hypot(o.x - ax, o.y - ay) < s.headR * 2.6 + o.headR) { h = 1; break; }
    }
  }
  s.hungry += (h - s.hungry) * Math.min(1, dt * 10);
}
function updateView(s, dt) {
  const cx = Math.cos(s.dir);
  let want = s.view, wf = s.flip;
  if (s.view === 0 && Math.abs(cx) > .8) want = 1;
  else if (s.view === 1 && Math.abs(cx) < .45) want = 0;
  if (want === 1) wf = cx >= 0 ? 1 : -1;
  if (want !== s.view || (want === 1 && wf !== s.flip)) {
    s.vt -= dt * 14;
    if (s.vt <= 0) { s.vt = 0; s.view = want; s.flip = wf; }
  } else if (s.vt < 1) s.vt = Math.min(1, s.vt + dt * 14);
}

// ---------- Effekte ----------
function burst(x, y, col, n) {
  const spr = ball(col);
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(80, 340); parts.push({ x, y, h: rand(10, 40), vh: rand(80, 260), vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(.4, .8), r: rand(4, 10), spr, col }); }
  sparks(x, y, col, n);
}
// Leucht-Funken: klein, hell, fliegen weiter
function sparks(x, y, col, n) {
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(60, 460); parts.push({ x, y, h: rand(14, 40), vh: rand(60, 340), vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rand(.35, .95), r: rand(3, 6), spr: ball(col), col, spark: true }); }
}
function addFloat(x, y, txt, col, size) { floats.push({ x, y, txt, col, size: size || 1, t: 0 }); }
function shake(v) { cam.shake = Math.max(cam.shake, v); }
function updateFx(dt) {
  const damp = Math.pow(.03, dt);
  for (let i = bites.length - 1; i >= 0; i--) { const b = bites[i]; b.t += dt / .2; if (b.t >= 1) bites.splice(i, 1); }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= damp; p.vy *= damp;
    p.vh -= 900 * dt; p.h = Math.max(p.r, p.h + p.vh * dt);
    if (p.t >= p.life) parts.splice(i, 1);
  }
  for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; f.y -= 40 * dt; if (f.t > 1.3) floats.splice(i, 1); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt / .45; if (r.t >= 1) rings.splice(i, 1); }
}
const biteTarget = b => b.w.segs[b.ti] || b.w.segs[0] || b;

// ---------- Kamera ----------
const baseZoom = () => Math.min(W, H) / 430;
function updateCam(dt) {
  let t = player && player.alive ? player : (focus && focus.alive ? focus : null);
  if (state === 'menu') {
    menuFocusT -= dt;
    if (!t || menuFocusT <= 0) { menuFocusT = 9; let m = -1; for (const s of snakes) if (s.alive && s.mass > m) { m = s.mass; t = s; } focus = t; }
  } else if (!t) { let m = -1; for (const s of snakes) if (s.alive && s.mass > m) { m = s.mass; t = s; } focus = t; }
  if (t && t.alive) {
    const look = t.clash ? 0 : 50, tx = t.x + Math.cos(t.dir) * look, ty = t.y + Math.sin(t.dir) * look, k = Math.min(1, dt * 5);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    let z = baseZoom() * clamp(1.28 - t.r / 70, .46, 1);
    if (state === 'menu') z *= .8;
    if (t.clash && (t.isPlayer || t.clash.l.isPlayer)) z *= 1.12;
    cam.z += (z - cam.z) * Math.min(1, dt * 2.5);
  }
  cam.shake = Math.max(0, cam.shake - dt * 40);
}

// ---------- Spielablauf ----------
function step(rdt) {
  const dt = rdt * slow;
  if (state === 'play' && cd > 0) {
    const prev = Math.ceil(cd); cd -= rdt; const now = Math.ceil(cd);
    if (now !== prev) {
      if (now > 0) { bigMsg(String(now)); SND.beep(false); }
      else { bigMsg('LOS!', ''); SND.beep(true); setTimeout(() => { if (state === 'play' && cd <= 0) bigMsg(''); }, 700); }
    }
    updateCam(rdt); updateFx(rdt);
    return;
  }
  if (state === 'play') {
    const before = Math.ceil(timeLeft);
    timeLeft -= dt;
    if (timeLeft <= 10 && timeLeft > 0 && Math.ceil(timeLeft) !== before) SND.tick();
    if (timeLeft <= 0) { timeLeft = 0; endRound('time'); return; }
  }
  if (state === 'end') { endT -= rdt; if (endT <= 0) { endRound(endKind); return; } }
  if (player && player.alive && !player.clash && (state === 'play' || state === 'end')) applyInput();
  for (const s of snakes) if (s.alive && !s.isPlayer) botThink(s, dt);
  for (const s of snakes) if (s.alive) s.move(dt);
  if (player && player.alive) { updateHungry(player, dt); updateView(player, dt); }
  buildGrid(); collisions(); updateClashes(dt);
  updatePellets(dt);
  for (let i = snakes.length - 1; i >= 0; i--) if (!snakes[i].alive) snakes.splice(i, 1);
  for (let i = respawnQ.length - 1; i >= 0; i--) { respawnQ[i] -= dt; if (respawnQ[i] <= 0) { respawnQ.splice(i, 1); spawnBot(respawnMass(), 1.5); } }
  updateFx(dt);
  if (slow < 1) slow = Math.min(1, slow + rdt * .5);
  updateCam(rdt);
}

// ---------- Gemeinsame Zeichen-Helfer ----------
const usesPack = s => s.isPlayer && face && face.type === 'pack' && imgOk(face.imgs[0]);
const usesPhoto = s => s.isPlayer && face && face.type === 'photo' && imgOk(face.imgs[0]);
function segR(s, i, n) { const tl = n - 1 - i; return tl < 7 ? s.r * (.5 + .5 * tl / 7) : s.r; }
function rrect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// Foto-Kopf aus dem Gesichtspaket (2D): Mund zu / Mund auf, vorne / seitlich
function drawSticker(g, s, x, y) {
  const imgs = (s.face || face).imgs, hasSide = imgs.length >= 4 && imgOk(imgs[2]);
  const side = hasSide && s.view === 1;
  const open = clamp(Math.max(s.jaw, s.hungry) * 2.2 - .5, 0, 1);
  const R = s.headR, S = R * 4.2, bounce = 1 + .07 * s.jaw;
  if (!s.noBall) g.drawImage(s.s1, x - R * .95, y - R * .95, R * 1.9, R * 1.9);
  g.save(); g.translate(x, y);
  g.scale((side ? s.flip : 1) * Math.max(.06, s.vt) * bounce, bounce);
  const a = side ? 2 : 0, ic = imgs[a], io = imgs[a + 1], ga = g.globalAlpha;
  if (open < 1 && imgOk(ic)) g.drawImage(ic, -S / 2, -S * .42, S, S);
  if (open > 0 && imgOk(io)) { g.globalAlpha = ga * (imgOk(ic) ? open : 1); g.drawImage(io, -S / 2, -S * .42, S, S); g.globalAlpha = ga; }
  g.restore();
}
// Normales Foto: Kinn klappt wie bei einer Bauchrednerpuppe
function drawPhotoFace(g, img, R, jaw, my, mw) {
  const jy = my * R, jx = mw * R, drop = jaw * R * .42;
  if (drop > .5) {
    g.fillStyle = '#3a0d12'; rrect(g, -jx, jy - 2, jx * 2, drop + R * .1, jx * .35); g.fill();
    g.fillStyle = '#e8576b'; g.beginPath(); g.ellipse(0, jy + drop + R * .02, jx * .55, Math.min(drop * .5, R * .14), 0, Math.PI, TAU); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-jx * .8, jy - 1, jx * 1.6, Math.min(drop * .3, R * .07));
  }
  g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
  g.beginPath(); g.rect(-R * 2, -R * 2, R * 4, R * 4); g.rect(-jx, jy, jx * 2, R * 3); g.clip('evenodd');
  g.drawImage(img, -R, -R, R * 2, R * 2); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = R * .06; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
  g.save(); g.translate(0, drop);
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
  g.beginPath(); g.rect(-jx, jy, jx * 2, R * 3); g.clip();
  g.drawImage(img, -R, -R, R * 2, R * 2);
  const gr = g.createLinearGradient(0, jy, 0, jy + R * .12);
  gr.addColorStop(0, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(-jx, jy, jx * 2, R * .12);
  g.restore();
}
function drawCartoon(g, R, jaw, dir, isBoss) {
  const ex = R * .38, ey = -R * .14, er = R * .27, px = Math.cos(dir) * er * .38, py = Math.sin(dir) * er * .38;
  for (const sd of [-1, 1]) {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(sd * ex, ey, er, 0, TAU); g.fill();
    g.fillStyle = '#1b1b2f'; g.beginPath(); g.arc(sd * ex + px, ey + py, er * .56, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(sd * ex + px - er * .2, ey + py - er * .22, er * .18, 0, TAU); g.fill();
  }
  if (isBoss) {
    g.strokeStyle = '#1b1b2f'; g.lineWidth = R * .1; g.lineCap = 'round'; g.beginPath();
    g.moveTo(-ex - er, ey - er * 1.3); g.lineTo(-ex + er * .7, ey - er * .8);
    g.moveTo(ex + er, ey - er * 1.3); g.lineTo(ex - er * .7, ey - er * .8); g.stroke();
  }
  g.fillStyle = 'rgba(255,110,150,.35)';
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * R * .6, R * .24, R * .15, R * .09, 0, 0, TAU); g.fill(); }
  const my = R * .4;
  if (jaw > .05) {
    const h = R * (.06 + jaw * .34), w = R * (.27 + jaw * .08);
    g.save(); g.fillStyle = '#4a0d1a'; g.beginPath(); g.ellipse(0, my, w, h, 0, 0, TAU); g.fill(); g.clip();
    g.fillStyle = '#ff6b8a'; g.beginPath(); g.ellipse(0, my + h * .75, w * .7, h * .55, 0, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-w * .55, my - h - 1, w * .32, h * .4); g.fillRect(w * .23, my - h - 1, w * .32, h * .4);
    g.restore();
  } else {
    g.strokeStyle = '#4a0d1a'; g.lineWidth = R * .08; g.lineCap = 'round';
    g.beginPath(); g.arc(0, my - R * .14, R * .2, .2 * Math.PI, .8 * Math.PI); g.stroke();
  }
}
function drawHeadAt(g, s, x, y) {
  const R = s.headR;
  if (usesPack(s)) { drawSticker(g, s, x, y); return; }
  g.drawImage(s.s1, x - R, y - R, R * 2, R * 2);
  if (s.dark) { g.strokeStyle = s.dark; g.lineWidth = Math.max(2, R * .09); g.beginPath(); g.arc(x, y, R * .97, 0, TAU); g.stroke(); }
  g.save(); g.translate(x, y);
  const fc = s.face || face;
  if (s.isPlayer && fc && fc.type === 'photo' && imgOk(fc.imgs[0])) drawPhotoFace(g, fc.imgs[0], R * .86, s.jaw, fc.my, fc.mw);
  else drawCartoon(g, R, Math.max(s.jaw, s.hungry * .6), s.dir, s.isBoss);
  g.restore();
}

// ---------- 3D-Darstellung (three.js): Dschungel-Insel bei Nacht ----------
let R3 = null;
const RS = 16, MAXR = 268, MAXS = 64, MAXP = 700, MAXFX = 600;
const COSK = [], SINK = [];
for (let k = 0; k <= RS; k++) { COSK.push(Math.cos(k / RS * TAU)); SINK.push(Math.sin(k / RS * TAU)); }
// Grafik-Stufen: wird es zu langsam, schaltet das Spiel selbst eine Stufe herunter
const GFX = [{ dpr: 1, sh: 0 }, { dpr: 1.25, sh: 0 }, { dpr: 1.5, sh: 1024 }, { dpr: 2, sh: 2048 }];
let gfxQ = 3;
function setGfx(q) {
  gfxQ = clamp(q, 0, 3); dprCap = GFX[gfxQ].dpr;
  if (R3) {
    const sh = GFX[gfxQ].sh;
    for (const l of [R3.sun, R3.hero.sun]) {
      l.castShadow = sh > 0;
      if (sh && l.shadow.mapSize.x !== sh) { l.shadow.mapSize.set(sh, sh); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
    }
    R3.shadowMat.opacity = sh ? .4 : .62; R3.blobMat.opacity = sh ? .45 : .85;
  }
  resize();
}
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));
function rng32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function canvasTex(c, rep) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function radialCanvas(stops, s = 128) {
  const c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  return c;
}
// Lichtkante: Ränder leuchten leicht, dadurch heben sich die Figuren vom dunklen Boden ab
function rimPatch(mat, strength, col) {
  const fl = { value: new THREE.Vector3() }, st = { value: strength }, rc = { value: new THREE.Color(col || '#9fe8ff') };
  mat.userData.flash = fl.value; mat.userData.rim = rc.value;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uFlash = fl; sh.uniforms.uRim = st; sh.uniforms.uRimC = rc;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFlash; uniform float uRim; uniform vec3 uRimC;')
      .replace('#include <opaque_fragment>', 'float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);\noutgoingLight += uRimC * rimF * uRim + uFlash;\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'rim';
  return mat;
}
// Relief der Schuppen (Normal-Map), passend zum Schuppen-Raster der Haut
function scaleNormals() {
  const n = 128, cx = 4, cy = 4, H = (px, py) => {
    const a = px / n * cx * 2, b = py / n * cy * 2; let best = 0;
    for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 2; i++) for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 2; j++) {
      if ((i + j) & 1) continue;
      const dx = a - i, dy = b - j, m = Math.pow(Math.pow(Math.abs(dx), 1.25) + Math.pow(Math.abs(dy), 1.25), .8);
      if (m < 1.02) best = Math.max(best, (1 - m * m) * (1 + dx * .35) + .15 * gauss(dy, .16));
    }
    return best;
  };
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), im = g.createImageData(n, n), D = im.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * 3.2, ny = (H(x, y + 1) - H(x, y - 1)) * 3.2, l = Math.hypot(nx, ny, 1), o = (y * n + x) * 4;
    D[o] = (nx / l * .5 + .5) * 255; D[o + 1] = (ny / l * .5 + .5) * 255; D[o + 2] = (1 / l * .5 + .5) * 255; D[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function envTexture(renderer) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#5fa9c4'); gr.addColorStop(.42, '#1f5560'); gr.addColorStop(.55, '#123a30'); gr.addColorStop(1, '#0a1f14');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  const spot = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(.55, col); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  spot(60, 22, 20, 'rgba(255,255,255,1)'); spot(180, 34, 16, 'rgba(255,226,170,.9)'); spot(120, 40, 10, 'rgba(120,255,225,.8)'); spot(225, 60, 14, 'rgba(255,120,220,.35)');
  const t = canvasTex(c); t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(t);
  t.dispose(); pm.dispose();
  return rt.texture;
}

// ----- Pflanzen, Pilze und Felsen: alles selbst berechnet, in Kacheln zusammengefasst -----
class Flora {
  constructor(cell) { this.cell = cell; this.map = new Map(); this.col = new THREE.Color(); }
  at(x, z) {
    const k = Math.floor(x / this.cell) + '|' + Math.floor(z / this.cell);
    let b = this.map.get(k);
    if (!b) { b = { p: [], n: [], c: [], e: [], i: [] }; this.map.set(k, b); }
    this.b = b; return b;
  }
  v(x, y, z, nx, ny, nz, r, g, bl, sway, glow) { const b = this.b; b.p.push(x, y, z); b.n.push(nx, ny, nz); b.c.push(r, g, bl); b.e.push(sway, glow); return b.p.length / 3 - 1; }
  rgb(h) { this.col.set(h); return [this.col.r, this.col.g, this.col.b]; }
  // gebogenes Blatt mit Mittelrippe
  leaf(x, y, z, ang, len, wid, rise, droop, c0, c1, segs, glow) {
    const ca = Math.cos(ang), sa = Math.sin(ang), I = this.b.i, a = this.rgb(c0), b = this.rgb(c1); let prev = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, d = len * t, w = wid * Math.pow(Math.sin(Math.PI * Math.min(.995, .08 + t * .92)), .8), yy = y + rise * Math.sin(t * 1.9) - droop * t * t;
      const px = x + ca * d, pz = z + sa * d, m = .25 + .75 * t, cr = a.map((q, j) => q + (b[j] - q) * m), sw = t * .9;
      const row = [this.v(px - sa * w, yy + w * .28, pz + ca * w, sa * .45, .9, -ca * .45, cr[0] * 1.08, cr[1] * 1.08, cr[2] * 1.08, sw, glow || 0),
        this.v(px, yy, pz, 0, 1, 0, cr[0] * .72, cr[1] * .72, cr[2] * .72, sw, glow || 0),
        this.v(px + sa * w, yy + w * .28, pz - ca * w, -sa * .45, .9, ca * .45, cr[0] * .9, cr[1] * .9, cr[2] * .9, sw, glow || 0)];
      if (prev) for (const q of [0, 1]) I.push(prev[q], prev[q + 1], row[q], prev[q + 1], row[q + 1], row[q]);
      prev = row;
    }
  }
  grass(R, x, z, s) {
    this.at(x, z); const n = 5 + (R() * 4 | 0), hue = R();
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, l = s * (.6 + R() * .7), lean = l * (.35 + R() * .5), w = 1.5 + R() * 1.1, bx = x + Math.cos(a) * 3, bz = z + Math.sin(a) * 3, ca = Math.cos(a), sa = Math.sin(a);
      const c = hue < .7 ? [.10 + .06 * R(), .34 + .14 * R(), .09] : [.22, .40 + .1 * R(), .10], d = .3;
      const q = (t, sd) => { const ww = w * (1 - t * .75) * sd; return this.v(bx + ca * lean * t * t - sa * ww, l * t, bz + sa * lean * t * t + ca * ww, ca * .2, 1, sa * .2, c[0] * (d + t), c[1] * (d + t), c[2] * (d + t), t, 0); };
      const a0 = q(0, -1), a1 = q(0, 1), b0 = q(.55, -1), b1 = q(.55, 1), tp = q(1, 0);
      this.b.i.push(a0, a1, b0, a1, b1, b0, b0, b1, tp);
    }
  }
  fern(R, x, z, s) {
    this.at(x, z); const n = 6 + (R() * 3 | 0), o = R() * TAU, cols = [['#0d3b22', '#3f9a47'], ['#0c3a34', '#2f9b86'], ['#1b3d14', '#7fae3a']][R() * 3 | 0];
    for (let i = 0; i < n; i++) this.leaf(x, 2, z, o + i / n * TAU + R() * .3, s * (.75 + R() * .4), s * .15, s * .42, s * .3, cols[0], cols[1], 5);
  }
  shroom(R, x, z, s, col) {
    this.at(x, z); const c = this.rgb(col), h = s * (1 + R() * .6), r = s * (.62 + R() * .25), I = this.b.i, S = 9;
    let p = null;
    for (let j = 0; j < 3; j++) { const t = j / 2, rr = s * (.2 - .06 * t), row = []; for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU; row.push(this.v(x + Math.cos(a) * rr, h * t, z + Math.sin(a) * rr, Math.cos(a), .3, Math.sin(a), .75, .82, .75, t * .2, .25 * t)); }
      if (p) for (let k = 0; k < 6; k++) I.push(p[k], row[k], p[k + 1], p[k + 1], row[k], row[k + 1]); p = row; }
    p = null;
    for (let j = 0; j <= 4; j++) { const f = j / 4 * Math.PI * .56, row = [], spot = j === 2 ? 1.5 : 1; for (let k = 0; k <= S; k++) { const a = k / S * TAU, rr = Math.sin(f) * r, y = h - r * .1 + Math.cos(f) * r * .72, w = (j === 0 ? 1.7 : 1.15 - j * .12) * (k & 1 ? 1 : spot); row.push(this.v(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, Math.cos(a) * Math.sin(f), Math.cos(f), Math.sin(a) * Math.sin(f), c[0] * w, c[1] * w, c[2] * w, .2, .85)); }
      if (p) for (let k = 0; k < S; k++) I.push(p[k], p[k + 1], row[k], p[k + 1], row[k + 1], row[k]); p = row; }
  }
  flower(R, x, z, s, col) {
    this.at(x, z); const o = R() * TAU;
    this.leaf(x, 1, z, o, s * 1.3, s * .3, s * .3, 0, '#124a24', '#3c9a48', 3); this.leaf(x, 1, z, o + 2.4, s * 1.2, s * .3, s * .3, 0, '#124a24', '#3c9a48', 3);
    for (let i = 0; i < 6; i++) this.leaf(x, s * .7, z, o + i / 6 * TAU, s * .85, s * .27, s * .35, s * .25, '#fff2b0', col, 3, .28);
  }
  rock(R, ico, x, z, s, sy) {
    this.at(x, z); const p = ico.attributes.position, n = p.count, o = R() * 99, q = [], ca = Math.cos(o), sa = Math.sin(o);
    for (let i = 0; i < n; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), f = 1 + .2 * Math.sin(X * 3.1 + o) * Math.cos(Z * 2.7 + o * 2) + .1 * Math.sin(Y * 5 + o) + .05 * Math.sin(X * 9 + o) * Math.sin(Z * 8 - o); q.push([(X * ca - Z * sa) * s * f, Y * s * sy * f, (X * sa + Z * ca) * s * f]); }
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [q[i], q[i + 1], q[i + 2]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const L = Math.hypot(...N) || 1; N = N.map(k => k / L);
      if (N[1] < -.35) continue;
      const nz = Math.sin(a[0] * .21 + o) * Math.sin(a[2] * .24 + o * 3), m = smooth(.42, .8, N[1] + nz * .3), k = .88 + R() * .06 + .25 * nz, C = [(.12 + (.055 - .12) * m) * k, (.15 + (.20 - .15) * m) * k, (.17 + (.065 - .17) * m) * k];
      const ids = [a, b, c].map(t => { const l = Math.hypot(t[0], t[1] / sy, t[2]) || 1; return this.v(x + t[0], t[1], z + t[2], N[0] * .12 + t[0] / l * .88, N[1] * .12 + t[1] / l * .88, N[2] * .12 + t[2] / l * .88, ...C, 0, 0); });
      this.b.i.push(...ids);
    }
  }
  pad(R, x, z, s) {
    this.at(x, z); const o = R() * TAU, k = .8 + R() * .4, c = this.v(x, -7, z, 0, 1, 0, .16 * k, .42 * k, .2 * k, 0, 0); let pr = -1;
    for (let i = 0; i <= 16; i++) { const a = o + .25 + i / 16 * (TAU - .5), w = i & 1 ? .8 : 1; const q = this.v(x + Math.cos(a) * s, -6, z + Math.sin(a) * s, Math.cos(a) * .3, 1, Math.sin(a) * .3, .07 * k * w, .30 * k * w, .16 * k * w, 0, 0); if (pr >= 0) this.b.i.push(c, q, pr); pr = q; }
  }
  build(scene, mat) {
    const out = [];
    for (const b of this.map.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setAttribute('aEx', new THREE.Float32BufferAttribute(b.e, 2));
      g.setIndex(b.i); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); out.push(m);
    }
    this.map.clear();
    return out;
  }
}
function floraMaterial(U) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uPush = U.uPush;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aEx; uniform float uTime; uniform vec4 uPush; varying float vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aEx.y;
        float sw = aEx.x * aEx.x;
        transformed.x += sin(uTime * 1.3 + position.x * .02 + position.z * .013) * 3.2 * sw;
        transformed.z += cos(uTime * 1.1 + position.z * .021) * 2.2 * sw;
        vec2 pd = position.xz - uPush.xy; float pl = length(pd) + .01, pf = smoothstep(uPush.z, 0., pl) * aEx.x;
        transformed.xz += pd / pl * pf * uPush.z * .55; transformed.y *= 1. - pf * .75;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlow * 1.5;');
  };
  return mat;
}
function plantJungle(scene, U) {
  const F = new Flora(620), R = rng32(20261222), ico = new THREE.IcosahedronGeometry(1, 3), glows = [];
  const spot = m => { const a = R() * TAU, r = Math.sqrt(R()) * m; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const ring = (r0, r1) => { const a = R() * TAU, r = r0 + R() * (r1 - r0); return [Math.cos(a) * r, Math.sin(a) * r]; };
  const GC = ['#35f0d0', '#5ab8ff', '#c77dff', '#ff7ad1'];
  const shrooms = (x, z, s, n) => { const c = GC[R() * 4 | 0]; for (let i = 0; i < n; i++) F.shroom(R, x + (i ? (R() - .5) * s * 4 : 0), z + (i ? (R() - .5) * s * 4 : 0), s * (i ? .45 + R() * .35 : 1), c); glows.push([x, z, s * 9, c]); };
  for (let i = 0; i < 620; i++) { const [x, z] = spot(ARENA_R - 30); for (let k = 0; k < 4; k++) F.grass(R, x + (R() - .5) * 60, z + (R() - .5) * 60, 9 + R() * 13); }
  for (let i = 0; i < 120; i++) { const [x, z] = spot(ARENA_R - 60); F.fern(R, x, z, 26 + R() * 22); }
  // Leuchtpilze stehen nur am Ufer, damit man sie nicht mit Futter verwechselt
  for (let i = 0; i < 230; i++) { const [x, z] = spot(ARENA_R - 60); F.flower(R, x, z, 8 + R() * 6, ['#ff6fb5', '#ffd23f', '#8fd3ff', '#ff8c5a', '#d59bff'][R() * 5 | 0]); }
  // Ufer: bemooste Felsen, Farne und Leuchtpilze
  for (let i = 0; i < 250; i++) { const a = i / 250 * TAU + (R() - .5) * .012, r = ARENA_R + 42 + R() * 44; F.rock(R, ico, Math.cos(a) * r, Math.sin(a) * r, 22 + R() * R() * 46, .5 + R() * .5); }
  for (let i = 0; i < 230; i++) { const [x, z] = ring(ARENA_R + 24, ARENA_R + 70); F.fern(R, x, z, 34 + R() * 34); }
  for (let i = 0; i < 110; i++) { const [x, z] = ring(ARENA_R + 12, ARENA_R + 40); shrooms(x, z, 11 + R() * 10, 4); }
  for (let i = 0; i < 120; i++) { const [x, z] = ring(ARENA_R + 140, ARENA_R + 640); for (let k = 0; k < 3; k++) F.pad(R, x + (R() - .5) * 110, z + (R() - .5) * 110, 16 + R() * 26); if (R() < .45) { F.at(x, z); const c = R() < .5 ? '#ff8fd0' : '#fff0c8'; for (let q = 0; q < 2; q++) for (let j = 0; j < 7; j++) F.leaf(x, -5, z, j / 7 * TAU + q * .45, 17 - q * 5, 5, 9 + q * 8, 0, '#fff6d8', c, 3, .45); glows.push([x, z, 90, c]); } }
  const meshes = F.build(scene, floraMaterial(U));
  // Lichtschein unter Pilzen und Seerosen
  const gm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: U.glowTex, transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), glows.length);
  const m4 = new THREE.Matrix4(), c = new THREE.Color();
  glows.forEach(([x, z, s, col], i) => { m4.makeScale(s, 1, s).setPosition(x, 1.2, z); gm.setMatrixAt(i, m4); gm.setColorAt(i, c.set(col)); });
  gm.frustumCulled = false; gm.renderOrder = 1; scene.add(gm);
  return meshes;
}

// ----- Schlangenkopf-Formen (x = vorne, y = oben, z = Seite) -----
function headGeo(upper, f = 1) {
  const g = new THREE.SphereGeometry(1, 40 * f, 28 * f), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const w = 1 + .2 * gauss(x + .3, .42) - .2 * smooth(0, 1, x), sn = smooth(.05, 1, x);
    let c = 1;
    if (upper) {
      let h = .86 * (1 - .34 * sn);
      const brow = .13 * gauss(x - .22, .3) * gauss(Math.abs(z) - .5, .2) * (y > 0 ? 1 : 0), dip = .07 * gauss(z, .2) * smooth(-.2, .5, x) * (y > .2 ? 1 : 0);
      c = y < .16 && y > -.05 ? 1.3 : 1 - .3 * gauss(z, .13) * smooth(.3, .8, y) - .12 * smooth(.2, -.9, x);
      c *= 1 - .9 * (1 - smooth(.07, .13, Math.hypot(x - .93, (Math.abs(z) - .2) * 1.2, (y - .3) * .8)));
      y = (y < 0 ? y * .1 : y) * h + brow - dip;
    } else { c = y > -.12 ? 1.25 : .85; y = (y > 0 ? y * .08 : y * .5); x *= .985; z *= .97; }
    p.setXYZ(i, Math.sign(x) * Math.pow(Math.abs(x), .92) * 1.28, y, z * w);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}
function eyeGeo() {
  const g = new THREE.SphereGeometry(1, 24, 18), p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), r = Math.hypot(p.getX(i), p.getY(i)) || 1, k = z < 0 ? 1 / r : 1; u.setXY(i, .5 + p.getX(i) * k * .49, .5 + p.getY(i) * k * .49); }
  return g;
}
function eyeCanvas() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'); g.fillStyle = '#fffdf2'; g.fillRect(0, 0, s, s);
  let q = g.createRadialGradient(128, 128, 70, 128, 128, 128); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(70,40,60,.55)'); g.fillStyle = q; g.fillRect(0, 0, s, s);
  q = g.createRadialGradient(128, 140, 10, 128, 128, 84); q.addColorStop(0, '#fff27a'); q.addColorStop(.5, '#ffb01f'); q.addColorStop(.85, '#d95f00'); q.addColorStop(1, '#4a1a00');
  g.fillStyle = q; g.beginPath(); g.arc(128, 128, 84, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(120,40,0,.35)'; g.lineWidth = 3; for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; g.beginPath(); g.moveTo(128 + Math.cos(a) * 36, 128 + Math.sin(a) * 36); g.lineTo(128 + Math.cos(a + .05) * 78, 128 + Math.sin(a + .05) * 78); g.stroke(); }
  g.fillStyle = '#120a10'; g.beginPath(); g.ellipse(128, 128, 30, 66, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(98, 92, 21, 0, TAU); g.fill(); g.globalAlpha = .8; g.beginPath(); g.arc(158, 164, 10, 0, TAU); g.fill();
  return c;
}
function tongueGeo() {
  const g = new THREE.BufferGeometry(), P = [], I = [];
  const row = (x, y, z, w) => { P.push(x, y, z - w, x, y + w * .5, z, x, y, z + w); return P.length / 3 - 3; };
  const strip = pts => { let a = -1; for (const q of pts) { const b = row(...q); if (a >= 0) for (const k of [0, 1]) I.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k); a = b; } };
  strip([[0, 0, 0, .09], [.4, .05, 0, .085], [.75, .06, 0, .08], [.9, .05, 0, .08]]);
  for (const s of [-1, 1]) strip([[.88, .05, s * .03, .045], [1.08, .07, s * .13, .035], [1.3, .13, s * .22, .008]]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
// Alle Köpfe einer Szene (instanziert, damit auch viele Schlangen flüssig laufen)
class HeadSet {
  constructor(scene, max, L) {
    const mk = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.count = 0; m.castShadow = !!shadow; scene.add(m); return m; };
    this.up = mk(L.upG, L.headM, max, true); this.lo = mk(L.loG, L.headM, max, true);
    this.mo = mk(L.moG, L.mouthM, max * 2); this.eye = mk(L.eyeG, L.eyeM, max * 2); this.lid = mk(L.lidG, L.headM, max * 2);
    this.fang = mk(L.fangG, L.fangM, max * 2); this.ton = mk(L.tonG, L.tonM, max);
    for (const m of [this.up, this.lo, this.lid]) for (let i = 0; i < m.instanceMatrix.count; i++) m.setColorAt(i, new THREE.Color('#fff'));
    const V = (x, y, z) => new THREE.Vector3(x, y, z), M = () => new THREE.Matrix4(), b = M();
    this.loc = [-1, 1].map(sd => {
      const f = V(.62, .62, sd * .42).normalize(), r = V(0, 1, 0).cross(f).normalize(), u = f.clone().cross(r);
      b.makeBasis(r, u, f);
      return { eye: b.clone().scale(V(.33, .33, .33)).setPosition(.2, .6, sd * .5), lid: b.clone(), fang: M().makeScale(.085, -.4, .085).setPosition(.88, .03, sd * .34), sd };
    });
    this.A = M(); this.B = M(); this.C = M(); this.X = M(); this.n = 0; this.nt = 0; this.V = V(0, 0, 0); this.S = V(1, 1, 1);
  }
  begin() { this.n = this.nt = 0; }
  add(M, col, jaw, o) {
    const { A, B, X, S, n } = this, open = jaw * .62;
    if (n >= this.up.instanceMatrix.count) return;
    // Oberkiefer klappt am Hinterkopf auf
    X.makeRotationZ(open); X.setPosition(-.8 + .8 * Math.cos(open), .8 * Math.sin(open), 0); A.multiplyMatrices(M, X);
    this.up.setMatrixAt(n, A); this.up.setColorAt(n, col);
    if (o.cap) this.lo.setMatrixAt(n, X.makeScale(0, 0, 0));
    else { X.makeRotationZ(-open * .3); B.multiplyMatrices(M, X); this.lo.setMatrixAt(n, B); }
    this.lo.setColorAt(n, col);
    this.mo.setMatrixAt(n * 2, this.C.multiplyMatrices(A, X.makeScale(1.17, .05, .87).setPosition(0, -.075, 0)));
    this.mo.setMatrixAt(n * 2 + 1, o.cap ? X.makeScale(0, 0, 0) : this.C.multiplyMatrices(B, X.makeScale(1.17, .05, .87).setPosition(0, .045, 0)));
    const bl = (o.t + o.ph) % 3.7, blink = bl < .16 ? Math.sin(bl / .16 * Math.PI) : 0, lidA = (o.boss ? .8 : 1.4) - blink * 1.5;
    this.loc.forEach((l, k) => {
      const i = n * 2 + k;
      this.eye.setMatrixAt(i, this.C.multiplyMatrices(A, l.eye));
      // Augenlid: halbe Kugel, dreht sich beim Blinzeln übers Auge
      X.makeRotationX(-lidA); if (o.boss) X.premultiply(this.C.makeRotationZ(l.sd * -.42));
      X.premultiply(l.lid).scale(S.set(.36, .36, .36)).setPosition(.2, .6, l.sd * .5);
      this.lid.setMatrixAt(i, this.C.multiplyMatrices(A, X)); this.lid.setColorAt(i, col);
      if (o.cap) X.makeScale(.1, -.46, .1).setPosition(.95, .03, l.sd * .42); else X.copy(l.fang);
      this.fang.setMatrixAt(i, this.C.multiplyMatrices(A, X));
    });
    const tq = (o.t * .9 + o.ph) % 2.2;
    if (!o.cap && (jaw > .1 || tq < .55)) {
      const e = jaw > .1 ? .75 : Math.sin(tq / .55 * Math.PI);
      X.makeRotationY(Math.sin(o.t * 22) * .12).scale(S.set(.35 + e * .75, 1, 1)).setPosition(.75, .06, 0);
      this.ton.setMatrixAt(this.nt++, this.C.multiplyMatrices(B, X));
    }
    this.n++;
  }
  end() {
    const n = this.n;
    this.up.count = this.lo.count = n; this.mo.count = this.eye.count = this.lid.count = this.fang.count = n * 2; this.ton.count = this.nt;
    for (const m of [this.up, this.lo, this.mo, this.eye, this.lid, this.fang, this.ton]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}

// ----- Foto-Gesicht: gewölbtes Relief im Schlangen-Kostüm (Kopf-Kapuze, Kobra-Schild, Kragen) -----
function reliefGeo(nose) {
  const g = new THREE.PlaneGeometry(1.86, 2.34, 34, 42), p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), q = (x / .8) ** 2 + (y / 1.12) ** 2;
    let z = q < 1 ? .62 * Math.sqrt(1 - q) : -.35 * (Math.sqrt(q) - 1);
    if (nose) z += .13 * gauss(x, .13) * gauss(y + .12, .24);
    p.setZ(i, z);
    u.setXY(i, .5 + x * .30, 1 - (.42 - y * .30));   // Aufbau des Gesichtspakets: Kopfmitte bei 42 % Höhe, Kopf 60 % hoch
  }
  g.computeVertexNormals();
  return g;
}
function shieldGeo() {
  const P = [], U = [], I = [], NX = 16, NY = 22;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const t = j / NY, s = i / NX * 2 - 1, y = -1.55 + 3.0 * t, w = 1.62 * Math.pow(Math.sin(Math.PI * (.1 + .9 * Math.pow(t, .82)) * .985), .62) + .05;
    P.push(s * w, y, -.42 + .42 * s * s * (w / 1.6) - .1 * Math.cos(s * 9)* (1 - s * s)); U.push(i / NX, t);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
function shieldCanvas(sk) {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), rb = sk.pat === 'rainbow', c1 = rb ? '#ff4fd8' : sk.c[0], c2 = sk.c[1];
  const gr = g.createRadialGradient(256, 250, 60, 256, 256, 300); gr.addColorStop(0, shade(c1, -.62)); gr.addColorStop(.6, shade(c1, -.2)); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  for (let r = 0; r < 34; r++) for (let q = 0; q < 17; q++) {
    const x = q * 32 + (r & 1 ? 16 : 0), y = r * 16, e = Math.abs(x / s - .5) * 2, band = e > .5 && e < .68, k = 1 - .3 * Math.random();
    g.fillStyle = rb ? 'hsl(' + Math.round(y / s * 360) + ',85%,' + Math.round(38 + 25 * e) + '%)' : band ? shade(c2, -.12 * k) : shade(c1, (e - .75) * .8 * k);
    g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 14, y); g.lineTo(x, y + 15); g.lineTo(x - 14, y); g.closePath(); g.fill();
  }
  const ed = g.createLinearGradient(0, 0, s, 0); ed.addColorStop(0, '#ffe9a0'); ed.addColorStop(.045, '#d99a1c'); ed.addColorStop(.06, 'rgba(60,30,0,.7)'); ed.addColorStop(.1, 'rgba(0,0,0,0)'); ed.addColorStop(.9, 'rgba(0,0,0,0)'); ed.addColorStop(.94, 'rgba(60,30,0,.7)'); ed.addColorStop(.955, '#d99a1c'); ed.addColorStop(1, '#ffe9a0');
  g.fillStyle = ed; g.fillRect(0, 0, s, s);
  return c;
}
// Aufkleber-Rand entfernen, Kante weich machen, Rundung und Kapuzen-Schatten einrechnen
function polishFace(src, isPhoto) {
  const F = 512, c = document.createElement('canvas'); c.width = c.height = F;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, F, F);
  let im; try { im = g.getImageData(0, 0, F, F); } catch (e) { return c; }
  const D = im.data, d = new Float32Array(F * F);
  for (let i = 0; i < d.length; i++) d[i] = D[i * 4 + 3] > 200 ? 1e4 : 0;
  for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) { const i = y * F + x; if (!d[i]) continue; if (!x || !y || x === F - 1 || y === F - 1) { d[i] = 0; continue; } d[i] = Math.min(d[i], d[i - 1] + 1, d[i - F] + 1, d[i - F - 1] + 1.414, d[i - F + 1] + 1.414); }
  for (let y = F - 2; y > 0; y--) for (let x = F - 2; x > 0; x--) { const i = y * F + x; if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + F] + 1, d[i + F + 1] + 1.414, d[i + F - 1] + 1.414); }
  const e0 = isPhoto ? 11 : 9, e1 = e0 + 5;
  for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
    const i = y * F + x, o = i * 4, a = smooth(e0, e1, d[i]); D[o + 3] = 255 * a; if (!a) continue;
    const round = .62 + .38 * smooth(e0, e0 + 46, d[i]), top = .55 + .45 * smooth(.14, .235, y / F), chin = 1 - .3 * smooth(.66, .74, y / F), k = round * top * chin * 1.06;
    const l = D[o] * .3 + D[o + 1] * .59 + D[o + 2] * .11;
    for (let q = 0; q < 3; q++) D[o + q] = clamp((l + (D[o + q] - l) * 1.12) * k * (q === 0 ? 1.03 : q === 2 ? .97 + .06 * (1 - round) : 1), 0, 255);
  }
  g.putImageData(im, 0, 0);
  return c;
}
class FaceRig {
  constructor(scene, heads, L) {
    const G = this.g = new THREE.Group(); G.visible = false; scene.add(G); this.heads = heads; this.L = L;
    this.face = new THREE.Mesh(L.relF, L.faceM); this.face.renderOrder = 6;
    this.shield = new THREE.Mesh(L.shieldG, L.shieldM); this.shield.castShadow = true;
    this.collar = new THREE.Mesh(L.collarG, L.collarM); this.collar.position.set(0, -1.02, .02); this.collar.scale.set(.86, .86, .75); this.shield.scale.set(.72, .86, 1); this.shield.position.y = .02;   // schmaler Schild und Kragen, damit der Kopf nicht klobig wirkt
     this.collar.rotation.x = Math.PI / 2 - .25; this.collar.castShadow = true;
    G.add(this.shield, this.collar, this.face);
    this.cap = new THREE.Matrix4(); this.e = { yaw: 0, roll: 0, pit: 0 }; this.q = new THREE.Quaternion(); this.X = new THREE.Matrix4(); this.V = new THREE.Vector3();
  }
  // unit = halbe Kopfhöhe; dirX/dirY = Fahrtrichtung auf dem Schirm
  place(ft, pos, camQ, unit, s, dirX, dirY, bank, t, dt) {
    const L = this.L, side = ft.type === 'pack' && ft.list.length >= 4 && s.view === 1, jaw = clamp(Math.max(s.jaw, s.hungry), 0, 1), e = this.e, k = Math.min(1, dt * 9);
    const yaw = side ? s.flip * .22 : dirX * .42, pit = dirY * .2 - .04, roll = clamp(-bank * .28, -.35, .35) + Math.sin(t * 2.1) * .03;
    e.yaw += (yaw - e.yaw) * k; e.pit += (pit - e.pit) * k; e.roll += (roll - e.roll) * k;
    const G = this.g; G.visible = true; G.position.copy(pos); G.quaternion.copy(camQ);
    G.quaternion.multiply(this.q.setFromAxisAngle(this.V.set(0, 0, 1), e.roll)).multiply(this.q.setFromAxisAngle(this.V.set(0, 1, 0), e.yaw)).multiply(this.q.setFromAxisAngle(this.V.set(1, 0, 0), e.pit));
    const vt = Math.max(.3, s.vt), b = 1 + .06 * s.jaw; G.scale.set(unit * vt * b, unit * b, unit * b);
    const tex = ft.type === 'pack' ? ft.list[(side ? 2 : 0) + (jaw > .45 && ft.list.length > (side ? 3 : 1) ? 1 : 0)] : ft.list[Math.min(5, Math.round(Math.max(s.jaw, s.hungry * .6) * 5))];
    if (L.faceM.map !== tex) { L.faceM.map = tex; L.faceM.emissiveMap = tex; }
    this.face.geometry = side ? L.relS : L.relF; this.face.scale.x = side ? s.flip : 1;
    // dieselbe Textur seitenverkehrt: Rückseiten zeigen, damit nichts verschwindet
    G.updateMatrixWorld(true);
    // Schlangenkopf als Kapuze: Schnauze ragt über die Stirn und hebt sich beim Zubeißen
    const cy = side ? s.flip * 1.0 : 0, X = this.X;
    this.cap.makeRotationY(-Math.PI / 2 + cy); this.cap.multiply(X.makeRotationZ(.1 + jaw * .12)); this.cap.scale(this.V.set(.70, .61, .76));
    this.cap.setPosition(0, .78 + jaw * .07, side ? .12 : .02); this.cap.premultiply(G.matrixWorld);
    this.heads.add(this.cap, L.capCol, jaw * .32, { cap: true, t, ph: .7 });
  }
}

function init3D() {
  if (!THREE) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(DPR); renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), env = envTexture(renderer);
  const scene = new THREE.Scene(), BG = new THREE.Color('#06262b');
  scene.background = BG; scene.fog = new THREE.Fog(BG, 1200, 3200); scene.environment = env; scene.environmentIntensity = .75;
  const camera = new THREE.PerspectiveCamera(40, W / H, 10, 9000);
  scene.add(new THREE.HemisphereLight(0xbfe9ff, 0x1c4a2c, 1.25));
  const sun = new THREE.DirectionalLight(0xfff1d6, 3.1); scene.add(sun, sun.target);
  sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.5; sun.shadow.radius = 3; sun.shadow.intensity = .82;

  const ld = new THREE.TextureLoader();
  const tex = (f, srgb) => { const t = ld.load(f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const noise = tex('rauschen.png'), glowTex = canvasTex(radialCanvas([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.5)'], [.6, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]));
  const U = { uTime: { value: 0 }, uPush: { value: new THREE.Vector4(0, 0, 1, 0) }, uNoise: { value: noise }, glowTex };

  // Boden: Blätterteppich, dazu wandernde Mondlicht-Flecken und ein leuchtendes Ufer
  const rep = ARENA_R * 2 / 560, ft = tex('boden.webp', true), fn = tex('boden-n.webp'); ft.repeat.set(rep, rep); fn.repeat.set(rep, rep);
  const floorM = new THREE.MeshLambertMaterial({ map: ft, normalMap: fn, normalScale: new THREE.Vector2(1.1, 1.1) });
  floorM.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uNoise = U.uNoise;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform float uTime; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 n1 = texture2D(uNoise, vW / 1900.).rgb; float n2 = texture2D(uNoise, vW / 640. + .37).g;
        float rr = length(vW) / ${ARENA_R.toFixed(1)};
        diffuseColor.rgb = mix(vec3(.030, .105, .045), diffuseColor.rgb, .62);
        diffuseColor.rgb *= mix(vec3(.62, .78, .92), vec3(1.42, 1.30, .92), smoothstep(.2, .8, n1.r)) * (.72 + .56 * n2);
        float edge = smoothstep(.955, .995, rr + (n1.g - .5) * .02);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .27, .17) * (.6 + .8 * texture2D(uNoise, vW / 90.).g), edge * .85);`)
      .replace('#include <emissivemap_fragment>', `
        float dap = smoothstep(.56, .8, texture2D(uNoise, vW / 780. + vec2(uTime * .004, uTime * .0025)).r * .6 + texture2D(uNoise, vW / 330. - vec2(uTime * .006, 0.)).g * .4);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.75, .95, .8) * dap * 1.1;
        float shore = smoothstep(.968, 1., rr); totalEmissiveRadiance += vec3(.01, .30, .27) * shore * shore * (.75 + .25 * sin(uTime * 1.6 + vW.x * .01));`);
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R + 26, 160).rotateX(-Math.PI / 2), floorM); floor.receiveShadow = true; scene.add(floor);
  // Wasser rund um die Insel
  const water = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 10, 9000, 160, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uBG: { value: BG }, uFog: { value: new THREE.Vector2(1200, 3200) } },
    vertexShader: 'varying vec3 vP; varying float vD; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
    fragmentShader: `varying vec3 vP; varying float vD; uniform float uTime; uniform sampler2D uNoise; uniform vec3 uBG; uniform vec2 uFog;
      float h(vec2 p){ return texture2D(uNoise, p / 900. + vec2(uTime * .012, uTime * .008)).b + texture2D(uNoise, p / 520. - vec2(uTime * .016, -uTime * .011)).g * .35; }
      void main(){ vec2 p = vP.xz; float e = 5., a = h(p);
        vec3 n = normalize(vec3(a - h(p + vec2(e, 0.)), .42, a - h(p + vec2(0., e))));
        vec3 v = normalize(cameraPosition - vP), l = normalize(vec3(-.35, .8, -.5)), hv = normalize(l + v);
        float r = length(p) - ${ARENA_R.toFixed(1)};
        vec3 c = mix(vec3(.02, .30, .30), vec3(.006, .065, .095), smoothstep(0., 520., r));
        c += vec3(.05, .28, .30) * pow(1. - max(dot(n, v), 0.), 2.);
        c += vec3(.95, 1., .9) * (pow(max(dot(n, hv), 0.), 160.) * .55);
        float foam = smoothstep(.62, .8, texture2D(uNoise, p / 260. + uTime * .01).g + (1. - smoothstep(30., 130., r)) * .42 + .1 * sin(uTime * 1.2 - r * .07)) * (1. - smoothstep(60., 190., r));
        c += vec3(.25, .85, .8) * foam * .3;
        gl_FragColor = vec4(mix(c, uBG, smoothstep(uFog.x, uFog.y, vD)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  water.position.y = -9; scene.add(water);
  const flora = plantJungle(scene, U);

  // Futter: schwebende Leuchtkugeln
  const pelM = rimPatch(new THREE.MeshStandardMaterial({ roughness: .18, emissive: 0x000000, envMapIntensity: 1.2, fog: false }), .3, '#ffffff');
  const pob = pelM.onBeforeCompile; pelM.onBeforeCompile = sh => { pob(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (.35 + .5 * pow(max(dot(normal, normalize(vViewPosition)), 0.), 2.5));'); }; pelM.customProgramCacheKey = () => 'pel';
  const pelMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), pelM, MAXP);
  const pelGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), MAXP);
  pelMesh.frustumCulled = pelGlow.frustumCulled = false; pelGlow.renderOrder = 2; scene.add(pelMesh, pelGlow);
  const pc0 = new THREE.Color();
  for (let i = 0; i < MAXP; i++) { pelMesh.setColorAt(i, pc0.set(PEL_COL[0])); pelGlow.setColorAt(i, pc0); }

  // Bausteine für Köpfe und Foto-Gesicht
  const scaleN = scaleNormals(), sn2 = f => { const t = scaleN.clone(); t.repeat.set(...f); t.needsUpdate = true; return t; };
  const std = o => new THREE.MeshStandardMaterial(o);
  const L = {
    upG: headGeo(true), loG: headGeo(false), eyeG: eyeGeo(), lidG: new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), moG: new THREE.SphereGeometry(1, 20, 10), fangG: new THREE.ConeGeometry(1, 1, 8).translate(0, .5, 0), tonG: tongueGeo(),
    headM: rimPatch(std({ vertexColors: true, roughness: .34, normalMap: sn2([4, 3]), normalScale: new THREE.Vector2(.55, .55), side: THREE.DoubleSide }), .55),
    mouthM: std({ color: '#c4264a', roughness: .35, emissive: '#5a0820', emissiveIntensity: .7 }), eyeM: std({ map: canvasTex(eyeCanvas()), roughness: .08, emissive: '#ffffff', emissiveIntensity: .3 }),
    fangM: std({ color: '#fffbe8', roughness: .2, emissive: '#8a8468', emissiveIntensity: .5 }), tonM: std({ color: '#ff3355', roughness: .4, emissive: '#ff2244', emissiveIntensity: .35, side: THREE.DoubleSide }),
    relF: reliefGeo(true), relS: reliefGeo(false), shieldG: shieldGeo(), collarG: new THREE.TorusGeometry(.66, .3, 14, 36),
    faceM: rimPatch(std({ transparent: true, roughness: .58, emissive: '#ffffff', emissiveIntensity: .3, envMapIntensity: .5, side: THREE.DoubleSide }), .22, '#bff4ff'),
    shieldM: rimPatch(std({ roughness: .36, normalMap: sn2([5, 5]), normalScale: new THREE.Vector2(.7, .7), side: THREE.DoubleSide }), .4), collarM: rimPatch(std({ roughness: .34, normalMap: sn2([12, 3]), normalScale: new THREE.Vector2(.8, .8) }), .5),
    capCol: new THREE.Color('#fff'), key: ''
  };
  L.eyeM.emissiveMap = L.eyeM.map; L.eyeM.map.anisotropy = aniso; L.lidG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(L.lidG.attributes.position.count * 3).fill(.92), 3));
  const heads = new HeadSet(scene, MAXS, L), rig = new FaceRig(scene, heads, L);
  // Rückenstacheln (Drache, Boss)
  const spikeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6).translate(0, .5, 0), rimPatch(std({ roughness: .25, metalness: .15 }), .8), 500);
  spikeMesh.castShadow = true;
  const blobMat = new THREE.MeshBasicMaterial({ map: canvasTex(radialCanvas([[0, 'rgba(0,0,0,.8)'], [.5, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']])), transparent: true, depthWrite: false });
  const headShadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, MAXS);
  for (const m of [spikeMesh, headShadow]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  headShadow.renderOrder = 1;
  for (let i = 0; i < 500; i++) spikeMesh.setColorAt(i, pc0.set('#ffffff'));

  // Effekte: Kugeln, Funken, Ringe, Glühwürmchen
  const fxMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), pelM, MAXFX), fxGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pelGlow.material, MAXFX);
  for (const m of [fxMesh, fxGlow]) { m.frustumCulled = false; m.count = 0; scene.add(m); for (let i = 0; i < MAXFX; i++) m.setColorAt(i, pc0.set('#ffffff')); }
  fxGlow.renderOrder = 8;
  const ringTex = canvasTex(radialCanvas([[0, 'rgba(255,255,255,0)'], [.68, 'rgba(255,255,255,.05)'], [.9, 'rgba(255,255,255,1)'], [.94, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']], 256)), ringPool = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.visible = false; m.position.y = 4; m.renderOrder = 3; scene.add(m); ringPool.push(m);
  }
  const FN = 150, fb = new Float32Array(FN * 3); for (let i = 0; i < FN * 3; i++) fb[i] = Math.random();
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fb, 3));
  const flyU = { uTime: U.uTime, uC: { value: new THREE.Vector4() }, uT: { value: glowTex }, uPx: { value: 1 } };
  const flies = new THREE.Points(fg, new THREE.ShaderMaterial({
    uniforms: flyU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; uniform vec4 uC; varying float vA; varying float vH; void main(){ vec3 s = position; float B = uC.z * 2.4;
      vec2 q = s.xy * B + vec2(sin(uTime * .5 + s.z * 40.), cos(uTime * .37 + s.x * 50.)) * 40.; q = mod(q - uC.xy, B) - B * .5 + uC.xy;
      vec4 m = viewMatrix * vec4(q.x, 18. + s.z * uC.z * .32, q.y, 1.); vA = pow(max(0., sin(uTime * (.8 + s.x) + s.y * 60.)), 2.); vH = s.x; gl_Position = projectionMatrix * m; gl_PointSize = uPx * (12. + 14. * s.y) / -m.z; }`,
    fragmentShader: 'uniform sampler2D uT; varying float vA; varying float vH; void main(){ float a = texture2D(uT, gl_PointCoord).a; gl_FragColor = vec4(mix(vec3(.75, 1., .3), vec3(.4, 1., .85), step(.7, vH)) * a * vA * 1.3, 1.); }'
  }));
  flies.frustumCulled = false; flies.renderOrder = 9; scene.add(flies);

  const vcol = { transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide };
  const shadowMat = new THREE.MeshBasicMaterial({ ...vcol, color: 0x000000, opacity: .55 });
  const R = {
    renderer, scene, camera, aniso, sun, U, water, flora, L, heads, rig, pelMesh, pelGlow, spikeMesh, headShadow, blobMat, flyU, scaleN: sn2([4, 5]), vcol,
    fxMesh, fxGlow, ringPool, shadowMat, pool: [], skinTex: new Map(), faceTex: null, faceTexVer: -1, env, glowTex,
    m4: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), hv: new THREE.Vector3(),
    col: new THREE.Color(), tanH: Math.tan(20 * Math.PI / 180), dist: 1000
  };
  R.hero = initHero(R);
  return R;
}

// Röhren-Körper einer Schlange (Ringe entlang der Segmente)
class SnakeMesh {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), nv = MAXR * (RS + 1);
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    for (let i = 0; i < MAXR; i++) for (let k = 0; k <= RS; k++) { const o = (i * (RS + 1) + k) * 2; uv[o] = i * .0909; uv[o + 1] = k / RS; }
    const idx = new Uint16Array((MAXR - 1) * RS * 6);
    let j = 0;
    for (let i = 0; i < MAXR - 1; i++) for (let k = 0; k < RS; k++) {
      const a = i * (RS + 1) + k, b = a + 1, c = a + RS + 1, d = c + 1;
      idx[j++] = a; idx[j++] = b; idx[j++] = c; idx[j++] = b; idx[j++] = d; idx[j++] = c;
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.na = new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('normal', this.na); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo = g;
    this.mat = rimPatch(new THREE.MeshStandardMaterial({ roughness: .36, normalMap: R3 ? R3.scaleN : null, normalScale: new THREE.Vector2(.85, .85), side: THREE.DoubleSide }), .5);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Band am Boden: in der Mitte deckend, außen durchsichtig – einmal als Schatten, einmal als Leuchten
    const sg = new THREE.BufferGeometry(); this.spos = new Float32Array(MAXR * 9);
    const sidx = new Uint16Array((MAXR - 1) * 12), sc = new Float32Array(MAXR * 12).fill(1);
    for (let i = 0; i < MAXR; i++) { sc[i * 12 + 3] = 0; sc[i * 12 + 11] = 0; }
    for (let i = 0, q = 0; i < MAXR - 1; i++) for (const e of [0, 1]) { const a = i * 3 + e; sidx[q++] = a; sidx[q++] = a + 1; sidx[q++] = a + 3; sidx[q++] = a + 1; sidx[q++] = a + 4; sidx[q++] = a + 3; }
    sg.setIndex(new THREE.BufferAttribute(sidx, 1));
    this.sa = new THREE.BufferAttribute(this.spos, 3).setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('position', this.sa); sg.setAttribute('color', new THREE.BufferAttribute(sc, 4));
    this.sgeo = sg;
    this.shadow = new THREE.Mesh(sg, R3 ? R3.shadowMat : undefined); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1;
    this.glow = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: .3, fog: false })); this.glow.frustumCulled = false; this.glow.renderOrder = 2; this.glow.position.y = .6;
    this.owner = null; this.used = false; this.skinKey = '';
    scene.add(this.mesh, this.shadow, this.glow);
  }
  show(v) { this.mesh.visible = this.shadow.visible = this.glow.visible = v; }
}
const skinKeyOf = sk => sk.c[0] + sk.c[1] + sk.pat;
function skinTex3(sk, big) {
  const key = skinKeyOf(sk) + (big ? 'B' : '');
  let t = R3.skinTex.get(key);
  if (!t) { t = canvasTex(skinCanvas(sk, big ? 512 : 256), true); t.anisotropy = R3.aniso; R3.skinTex.set(key, t); }
  return t;
}
// Haut auf ein Schlangen-Material legen (Farbe, Metallglanz, Leuchten)
function dressSnake(m, sk, big) {
  const key = skinKeyOf(sk) + big; if (m.skinKey === key) return;
  const M = m.mat; M.map = skinTex3(sk, big); M.metalness = sk.metal || 0; M.roughness = sk.metal ? .24 : .36;
  M.emissiveMap = M.map; M.emissive.set('#ffffff'); M.emissiveIntensity = sk.lum || .1;
  M.userData.rim.set(sk.pat === 'rainbow' ? '#ffffff' : sk.c[1]).lerp(R3.col.set('#bfefff'), .45);
  M.needsUpdate = true; m.glow.material.color.set(sk.pat === 'rainbow' ? '#ff6fe0' : sk.c[0]); m.skinKey = key;
}
function dressFace(sk) {
  const L = R3.L, key = skinKeyOf(sk); if (L.key === key) return;
  L.key = key; const t = canvasTex(shieldCanvas(sk)); t.anisotropy = R3.aniso;
  if (L.shieldM.map) L.shieldM.map.dispose();
  L.shieldM.map = L.shieldM.emissiveMap = t; L.shieldM.emissive.set('#fff'); L.shieldM.emissiveIntensity = .16; L.shieldM.needsUpdate = true;
  const c = skinTex3(sk, true).clone(); c.repeat.set(3, 1); c.offset.set(0, .5); c.needsUpdate = true; if (L.collarM.map) L.collarM.map.dispose();
  L.collarM.map = c; L.collarM.metalness = L.shieldM.metalness = sk.metal ? sk.metal * .6 : 0; L.collarM.needsUpdate = true;
  L.capCol.set(sk.pat === 'rainbow' ? '#ff4fd8' : sk.c[0]);
}
function segR3(s, i, n) { const T = Math.min(26, Math.max(6, n * .5)), tl = n - 1 - i; let r = s.r * (tl < T ? .1 + .9 * Math.pow(tl / T, .62) : 1); if (i < 7 && !s.isPiece) r *= .8 + .2 * smooth(1, 7, i); return r; }
function markRange(a, count) { if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, count); } a.needsUpdate = true; }
const liftAt = (s, i) => s.isPiece ? 0 : s.r * .55 * (1 - smooth(0, 9, i));   // Hals hebt sich zum Kopf hin
function updSnakeMesh(m, s) {
  const sg = s.segs, n = Math.min(sg.length, MAXR - 1), r = s.r, P = m.pos, N = m.nor, SP = m.spos;
  let hx = Math.cos(s.dir || 0), hz = Math.sin(s.dir || 0), tx = hx, ty = 0, tz = hz;
  const hy = i => sg[i].h !== undefined ? sg[i].h : liftAt(s, i);
  for (let i = 0; i < n; i++) {
    const i0 = i > 0 ? i - 1 : 0, i1 = i < n - 1 ? i + 1 : n - 1, p = sg[i], a = sg[i0], b = sg[i1], y0 = hy(i), dy = hy(i0) - hy(i1);
    const dx = a.x - b.x, dz = a.y - b.y, L2 = Math.hypot(dx, dz), L = Math.hypot(L2, dy);
    if (L2 > 1e-3 * r) { hx = dx / L2; hz = dz / L2; }
    if (L > 1e-4) { tx = dx / L; ty = dy / L; tz = dz / L; }
    const sx = -hz, sz = hx, ux = -hx * ty, uy = Math.hypot(tx, tz), uz = -hz * ty, ri = segR3(s, i, n), cy = y0 + ri;   // Seite und Oben quer zur Laufrichtung
    let o = i * (RS + 1) * 3;
    for (let k = 0; k <= RS; k++, o += 3) {
      const c = COSK[k], si = SINK[k], nx = sx * c + ux * si, ny = uy * si, nz = sz * c + uz * si;
      N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
      P[o] = p.x + nx * ri; P[o + 1] = cy + ny * ri; P[o + 2] = p.y + nz * ri;
    }
    const w = ri * 2.1, so = i * 9;
    SP[so] = p.x + sx * w; SP[so + 1] = .8; SP[so + 2] = p.y + sz * w;
    SP[so + 3] = p.x; SP[so + 4] = .8; SP[so + 5] = p.y;
    SP[so + 6] = p.x - sx * w; SP[so + 7] = .8; SP[so + 8] = p.y - sz * w;
  }
  // Schwanzspitze schließen
  const last = sg[n - 1], ri = segR3(s, n - 1, n), ex = last.x - tx * ri * .9, ez = last.y - tz * ri * .9;
  let o = n * (RS + 1) * 3;
  for (let k = 0; k <= RS; k++, o += 3) { N[o] = -tx; N[o + 1] = .2; N[o + 2] = -tz; P[o] = ex; P[o + 1] = hy(n - 1) + ri; P[o + 2] = ez; }
  const rings = n + 1;
  m.geo.setDrawRange(0, (rings - 1) * RS * 6);
  markRange(m.pa, rings * (RS + 1) * 3); markRange(m.na, rings * (RS + 1) * 3);
  m.sgeo.setDrawRange(0, Math.max(0, n - 1) * 12);
  markRange(m.sa, n * 9);
}
function acquireMesh(s) {
  let m = R3.pool.find(x => !x.owner);
  if (!m) { m = new SnakeMesh(R3.scene); R3.pool.push(m); }
  m.owner = s; s.m3 = m;
  return m;
}
// Gesichts-Texturen (Paket: 4 Bilder; Foto: 6 Mund-Stufen)
function faceTextures() {
  if (!face) return null;
  if (R3.faceTexVer === face.ver && R3.faceTex) return R3.faceTex;
  if (!face.imgs.every(imgOk)) return null;
  R3.faceTex = faceSet(face, R3.faceTex); R3.faceTexVer = face.ver;
  return R3.faceTex;
}
function faceSet(fc, old) {
  if (old) old.list.forEach(t => t.dispose());
  const photo = j => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'); g.translate(256, 512 * .42);
    drawPhotoFace(g, fc.imgs[0], 512 * .33, j, fc.my, fc.mw);
    return c;
  };
  const list = (fc.type === 'pack' ? fc.imgs.map(im => polishFace(im, false)) : [0, .2, .4, .6, .8, 1].map(j => polishFace(photo(j), true)))
    .map(c => { const t = canvasTex(c); t.anisotropy = R3.aniso; return t; });
  return { type: fc.type, list };
}
function setInst(mesh, i, x, y, z, yaw, sx, sy, sz) {
  const { m4, q, v, s, up } = R3;
  q.setFromAxisAngle(up, yaw); v.set(x, y, z); s.set(sx, sy, sz);
  m4.compose(v, q, s); mesh.setMatrixAt(i, m4);
}
function setFin(mesh, i, x, y, z, yaw, roll, rad, hgt) {
  const { m4, q, q2, v, s, up, ax } = R3;
  q.setFromAxisAngle(up, yaw); q2.setFromAxisAngle(ax, roll); q.multiply(q2);
  v.set(x, y, z); s.set(rad, hgt, rad);
  m4.compose(v, q, s); mesh.setMatrixAt(i, m4);
}
function setUni(arr, i, x, y, z, sc) {
  const o = i * 16;
  arr[o] = sc; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
  arr[o + 4] = 0; arr[o + 5] = sc; arr[o + 6] = 0; arr[o + 7] = 0;
  arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = sc; arr[o + 11] = 0;
  arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
}

// ----- Menü-Bühne: deine Schlange groß auf einem Felsen -----
const HEROC = { segs: null };
function initHero(R) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, 1.3, 1, 900);
  scene.environment = R.env; scene.environmentIntensity = 1;
  scene.add(new THREE.HemisphereLight(0xcfeeff, 0x1f5a38, 1.2));
  const sun = new THREE.DirectionalLight(0xfff0d0, 3.2); sun.position.set(-70, 130, 120); scene.add(sun);
  sun.shadow.bias = -.001; sun.shadow.normalBias = .4; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 400 });
  const rim = new THREE.DirectionalLight(0x3cffd8, 2.6); rim.position.set(90, 60, -110); scene.add(rim);
  const F = new Flora(9999), Rn = rng32(5), ico = new THREE.IcosahedronGeometry(1, 2);
  F.rock(Rn, ico, 0, 0, 56, .3); const y0 = 15;
  F.at(0, 0);
  for (let i = 0; i < 26; i++) { const a = Rn() * TAU, r = 46 + Rn() * 12; F.leaf(Math.cos(a) * r * .9, 2, Math.sin(a) * r * .9, a + (Rn() - .5), 22 + Rn() * 16, 5, 13, 12, '#0f4a2a', Rn() < .5 ? '#46b050' : '#2fa68a', 6); }
  F.shroom(Rn, -47, 26, 9, '#35f0d0'); F.shroom(Rn, -56, 17, 6, '#35f0d0'); F.shroom(Rn, 50, 22, 8, '#c77dff'); F.shroom(Rn, 58, 10, 5.5, '#c77dff'); F.shroom(Rn, 41, 32, 5, '#c77dff');
  F.flower(Rn, -34, 40, 8, '#ff6fb5'); F.flower(Rn, 28, 43, 7, '#ffd23f');
  F.build(scene, floraMaterial({ uTime: R.U.uTime, uPush: { value: new THREE.Vector4(0, 0, .01, 0) } }));
  // aufgerollter Körper mit aufgerichtetem Hals
  const segs = [], r = 11, pts = [];
  for (let i = 0; i <= 30; i++) { const t = i / 30, e = t * t * (3 - 2 * t); pts.push([Math.sin(t * Math.PI) * -7 * (1 - t * .3) - 2 * t, 58 - 42 * e, 12 - 20 * Math.sin(t * 1.9)]); }
  const a0 = Math.atan2(pts[30][2], pts[30][0] || -.1);
  for (let i = 1; i <= 230; i++) { const t = i / 230, a = a0 - t * TAU * 2.35 * -1, rr = 16 + 27 * smooth(0, .75, t), h = 13 * (1 - smooth(.3, .55, t)); pts.push([Math.cos(a) * rr, h + 3, Math.sin(a) * rr]); }
  for (let k = 0; k < 6; k++) for (let i = 1; i < pts.length - 1; i++) for (let q = 0; q < 3; q++) pts[i][q] = pts[i][q] * .5 + (pts[i - 1][q] + pts[i + 1][q]) * .25;
  let acc = 0, prev = pts[0]; segs.push(prev);
  for (const p of pts.slice(1)) { let d = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); acc += d; if (acc >= r * .36) { segs.push(p); acc = 0; } prev = p; }
  const s = { segs: segs.map(p => ({ x: p[0], y: p[2], h: p[1] + y0 - 11, bx: p[0], by: p[2] })), r, dir: Math.PI / 2, isPiece: false, jaw: 0, hungry: 0, view: 0, flip: 1, vt: 1 };
  return { scene, camera, sun, s, mesh: null, heads: null, rig: null, ver: -1, tex: null };
}
function drawHero(canvas, t, fc, big) {
  const H3 = R3.hero, cw = canvas.clientWidth || 300, ch = canvas.clientHeight || 260, dpr = DPR;
  const vw = Math.min(cw, W), vh = Math.min(ch, H), px = Math.round(vw * dpr), py = Math.round(vh * dpr);
  if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py; }
  if (!H3.mesh) { H3.mesh = new SnakeMesh(H3.scene); H3.heads = new HeadSet(H3.scene, 2, R3.L); H3.rig = new FaceRig(H3.scene, H3.heads, R3.L); }
  const sk = SKINS[save.skin], s = H3.s, cam = H3.camera; dressSnake(H3.mesh, sk, true); dressFace(sk); H3.mesh.shadow.visible = H3.mesh.glow.visible = false;
  s.segs.forEach((p, i) => { const k = 1 - smooth(0, 26, i); p.x = p.bx + Math.sin(t * 1.4 - i * .12) * 3 * k; p.y = p.by + Math.cos(t * 1.1 - i * .1) * 1.5 * k; });
  updSnakeMesh(H3.mesh, s);
  const chp = (t * .55) % 1; s.jaw = chp < .22 ? Math.sin(chp / .22 * Math.PI) : 0;
  let ft = null;
  if (fc && fc.imgs.every(imgOk)) { if (fc === face) ft = faceTextures(); else { if (H3.ver !== fc.ver || !H3.tex) { H3.tex = faceSet(fc, H3.tex); H3.ver = fc.ver; } ft = H3.tex; } }
  cam.aspect = vw / vh; const wide = Math.max(1, 1.12 / cam.aspect), D = (big ? 238 : 272) * wide;
  cam.position.set(Math.sin(t * .4) * 22, 74, D); cam.lookAt(0, ft ? (big ? 56 : 54) : 46, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const h0 = s.segs[0], pos = R3.hv.set(h0.x, h0.h + s.r, h0.y); H3.heads.begin();
  if (ft) {
    const cyc = t % 7, side = ft.type === 'pack' && ft.list.length >= 4 && cyc > 4.6 && cyc < 6.4; s.view = side ? 1 : 0; s.flip = (t / 7 | 0) % 2 ? 1 : -1;
    s.vt = clamp(Math.min(Math.abs(cyc - 4.6), Math.abs(cyc - 6.4)) * 6, .3, 1);
    const u = 15.6; pos.y += u * .82; pos.z += 6;
    H3.rig.place(ft, pos, cam.quaternion, u, s, Math.sin(t * .8) * .8, 0, Math.sin(t * .9) * .4, t, 1 / 60);
  } else {
    H3.rig.g.visible = false;
    const M = R3.m4.makeRotationY(-Math.PI / 2 + Math.sin(t * .8) * .4).multiply(new THREE.Matrix4().makeRotationZ(-.1 + Math.sin(t * 1.3) * .05)).scale(R3.s.set(19, 19, 19)); M.setPosition(pos.x, pos.y + 3, pos.z + 8);
    H3.heads.add(M, R3.L.capCol, Math.max(s.jaw * .9, 0), { t, ph: 0 });
  }
  H3.heads.end();
  const rn = R3.renderer; rn.setScissorTest(true); rn.setViewport(0, 0, vw, vh); rn.setScissor(0, 0, vw, vh);
  rn.render(H3.scene, cam);
  rn.setScissorTest(false); rn.setViewport(0, 0, W, H);
  const g = canvas.getContext('2d'); g.clearRect(0, 0, px, py); g.drawImage(rn.domElement, 0, rn.domElement.height - py + 2, px, py - 2, 0, 2, px, py - 2);
}

let r3Last = 0;
function render3D(list) {
  const { renderer, scene, camera, U } = R3, dt = clamp(clock - r3Last, 0, .05); r3Last = clock;
  // Kamera schräg von oben
  const tanH = R3.tanH, asp = W / H, short = Math.min(W, H) / cam.z;
  const d = asp < 1 ? short / (2 * tanH * asp) : short * .9 / (2 * tanH);
  const TILT = .62, h = d / Math.sqrt(1 + TILT * TILT), sw = cam.shake / cam.z;
  const sx = (Math.random() - .5) * sw, sz = (Math.random() - .5) * sw;
  camera.position.set(cam.x + sx, h, cam.y + h * TILT + sz);
  camera.lookAt(cam.x + sx, 0, cam.y + sz); camera.updateMatrixWorld();
  scene.fog.near = d * 1.05; scene.fog.far = d * 2.7; R3.water.material.uniforms.uFog.value.set(d * 1.05, d * 2.7);
  R3.dist = d; U.uTime.value = clock;
  R3.flyU.uC.value.set(cam.x, cam.y, d * .55, 0); R3.flyU.uPx.value = H * DPR / (2 * tanH) * clamp(d / 900, .8, 1.6);
  if (player && player.alive) U.uPush.value.set(player.x, player.y, player.headR * 2.2, 0); else U.uPush.value.z = .01;
  // Mondlicht mit echtem Schatten wandert mit der Kamera
  const ext = d * (asp < 1 ? .62 : .75), sc = R3.sun.shadow.camera, st = ext * 2 / (GFX[gfxQ].sh || 1024) * 4, cx = Math.round(cam.x / st) * st, cz = Math.round((cam.y - d * .08) / st) * st;
  R3.sun.position.set(cx - 420, 900, cz - 120); R3.sun.target.position.set(cx, 0, cz);
  if (Math.abs(sc.right - ext) > ext * .04) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 200; sc.far = 1800 + ext; sc.updateProjectionMatrix(); }
  const vr = d * 1.7, vr2 = vr * vr;
  const near = (x, y, extra) => { const dx = x - cam.x, dy = y - cam.y, e = vr + (extra || 0); return dx * dx + dy * dy < e * e; };

  // Futter
  const pm = R3.pelMesh, pg = R3.pelGlow, pa = pm.instanceMatrix.array, ga = pg.instanceMatrix.array, tp = clock * 4;
  let np = 0;
  for (const p of pellets) {
    if (np >= MAXP) break;
    const dx = p.x - cam.x, dy = p.y - cam.y;
    if (dx * dx + dy * dy > vr2) continue;
    const tw = .5 + .5 * Math.sin(tp * .7 + p.ph * 3), r = p.r * (.94 + .1 * tw), bob = 9 + 3.5 * Math.sin(tp * .6 + p.ph);
    setUni(pa, np, p.x, r + bob, p.y, r);
    setUni(ga, np, p.x, 2.2, p.y, r * (p.v >= 5 ? 8.5 : 6.2) * (.85 + .3 * tw));
    if (pm.userData.ci?.[np] !== p.ci) { (pm.userData.ci ||= [])[np] = p.ci; R3.col.set(PEL_COL[p.ci]); pm.setColorAt(np, R3.col); pg.setColorAt(np, R3.col); pm.instanceColor.needsUpdate = pg.instanceColor.needsUpdate = true; }
    np++;
  }
  pm.count = pg.count = np; pm.instanceMatrix.needsUpdate = true; pg.instanceMatrix.needsUpdate = true;

  // Schlangen und abgebissene Stücke
  for (const m of R3.pool) m.used = false;
  const all = pieces.filter(p => p.segs.length).concat(list);
  for (const s of all) {
    let vis = false;
    for (let i = 0; i < s.segs.length; i += 4) if (near(s.segs[i].x, s.segs[i].y, s.r * 3)) { vis = true; break; }
    if (!vis) continue;
    const m = s.m3 && s.m3.owner === s ? s.m3 : acquireMesh(s);
    m.used = true; dressSnake(m, s.skin, !!s.isPlayer || !!s.isBoss);
    const gp = s.protect > 0 ? .22 + .18 * Math.sin(clock * 14) : 0, hu = s.hurt > 0 ? s.hurt * 1.4 : 0;
    m.mat.userData.flash.set(Math.max(hu, gp), gp, gp);
    m.glow.material.opacity = s.isPlayer ? .42 + .1 * Math.sin(clock * 3) : .24;
    updSnakeMesh(m, s); m.show(true);
  }
  for (const m of R3.pool) if (!m.used) { m.show(false); if (m.owner) { m.owner.m3 = null; m.owner = null; } }

  // Köpfe
  const hs = R3.headShadow, sp = R3.spikeMesh, HS = R3.heads; HS.begin(); R3.rig.g.visible = false;
  let nh = 0, nsp = 0;
  for (const s of all) {
    const sg = s.segs, n = sg.length;
    if (s.skin.spikes && nsp < 470) {
      // Drachen-Flossen links und rechts am Rücken
      for (let i = 3; i < n - 6 && nsp < 470; i += 3) {
        const p = sg[i]; if (!near(p.x, p.y, 60)) continue;
        const ri = segR3(s, i, n), a = sg[i - 1], b = sg[i + 1], y0 = liftAt(s, i);
        let dx = a.x - b.x, dz = a.y - b.y; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const yaw = -Math.atan2(dz, dx), sxv = -dz, szv = dx;
        for (const sd of [-1, 1]) {
          setFin(sp, nsp, p.x + sxv * sd * ri * .5, y0 + ri * 1.45, p.y + szv * sd * ri * .5, yaw, sd * .95, ri * .27, ri * 1.15);
          sp.setColorAt(nsp, R3.col.set(s.c2)); nsp++;
        }
      }
    }
    if (s.isPiece || nh >= MAXS) continue;
    const h0 = sg[0];
    if (!near(h0.x, h0.y, s.headR * 3)) continue;
    const R = s.headR, fx = Math.cos(s.dir), fz = Math.sin(s.dir), jaw = Math.max(s.jaw, s.hungry * .7), hy = s.r * 1.35 + R * .12;
    setInst(hs, nh++, h0.x + R * .2, 1, h0.y + R * .2, 0, R * 3.2, 1, R * 3.2);
    const ft = usesPack(s) || usesPhoto(s) ? faceTextures() : null;
    if (ft) {
      dressFace(s.skin);
      const u = R * .8, up = R3.v.set(0, 1, 0).applyQuaternion(camera.quaternion), to = R3.s.set(0, 0, 1).applyQuaternion(camera.quaternion);
      R3.hv.set(h0.x, hy, h0.y).addScaledVector(up, u * .32).addScaledVector(to, R * 2.05);
      R3.rig.place(ft, R3.hv, camera.quaternion, u, s, fx, fz, angDiff(s.tdir, s.dir), clock, dt);
      continue;
    }
    const bounce = 1 + .08 * s.jaw, M = R3.m4;
    R3.q.setFromAxisAngle(R3.up, -s.dir); R3.q2.setFromAxisAngle(R3.v.set(0, 0, 1), jaw * .12); R3.q.multiply(R3.q2);
    M.compose(R3.v.set(h0.x + fx * R * .3, hy, h0.y + fz * R * .3), R3.q, R3.s.set(R * bounce, R * bounce, R * bounce));
    HS.add(M, R3.col.set(s.head), jaw, { t: clock, ph: s.ph ??= rand(0, 4), boss: s.isBoss });
    if (s.isBoss) for (const sd of [-1, 1]) {
      setFin(sp, nsp, h0.x - fx * R * .25 - fz * sd * R * .5, hy + R * .55, h0.y - fz * R * .25 + fx * sd * R * .5, -s.dir, sd * .55, R * .19, R * .95);
      sp.setColorAt(nsp, R3.col.set('#ffd9b0')); nsp++;
    }
  }
  HS.end(); hs.count = nh; sp.count = nsp;
  for (const m of [hs, sp]) m.instanceMatrix.needsUpdate = true;
  sp.instanceColor.needsUpdate = true;

  // Effekte
  const fxm = R3.fxMesh, fxg = R3.fxGlow;
  let nf = 0;
  const fx = (x, y, z, r, col, gl) => {
    setInst(fxm, nf, x, y, z, 0, r, r, r); R3.col.set(col); fxm.setColorAt(nf, R3.col);
    R3.m4.compose(R3.v.set(x, y, z), camera.quaternion, R3.s.set(r * gl, r * gl, 1)); fxg.setMatrixAt(nf, R3.m4); fxg.setColorAt(nf, R3.col); nf++;
  };
  for (const b of bites) {
    if (nf >= MAXFX) break;
    const tg = biteTarget(b), e = b.t * b.t, x = b.x + (tg.x - b.x) * e, y = b.y + (tg.y - b.y) * e, r = b.r * (1 - b.t * .75);
    if (near(x, y, 50)) fx(x, r + 4 + e * 20, y, r, b.col, 3);
  }
  for (const p of parts) {
    if (nf >= MAXFX) break;
    const r = p.r * (1 - p.t / p.life); if (r > .2 && near(p.x, p.y, 50)) fx(p.x, p.h, p.y, r * (p.spark ? .35 : 1), p.col, p.spark ? 16 : 5);
  }
  fxm.count = fxg.count = nf; for (const m of [fxm, fxg]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  R3.ringPool.forEach((m, i) => {
    const r = rings[i];
    if (!r) { m.visible = false; return; }
    const sc = 24 + (1 - (1 - r.t) * (1 - r.t)) * 210;
    m.visible = true; m.position.x = r.x; m.position.z = r.y; m.scale.set(sc, 1, sc); m.material.opacity = 1 - r.t; if (r.c) m.material.color.set(r.c);
  });
  renderer.render(scene, camera);
}

// ---------- 2D-Ersatz-Darstellung (falls 3D nicht geht) ----------
const out2 = (p, r) => p.x + r < view.x0 || p.x - r > view.x1 || p.y + r < view.y0 || p.y - r > view.y1;
function visible2(s) {
  const sg = s.segs, r = s.r * 2;
  for (let i = 0; i < sg.length; i += 3) if (!out2(sg[i], r)) return true;
  return !out2(sg[sg.length - 1], r);
}
function path2(sg, a, b) {
  ctx.beginPath(); ctx.moveTo(sg[a].x, sg[a].y);
  for (let i = a + 1; i <= b; i++) ctx.lineTo(sg[i].x, sg[i].y);
}
const blinkA = s => (s.protect > 0 && ((clock * 8) | 0) % 2) ? .45 : 1;
function drawShadow2(s) {
  const sg = s.segs, n = sg.length, r = s.r;
  if (!n || !visible2(s)) return;
  ctx.globalAlpha = blinkA(s);
  ctx.save(); ctx.translate(r * .3, r * .5);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.3)';
  if (n > 1) { ctx.lineWidth = r * 2.1; path2(sg, 0, Math.max(1, n - 4)); ctx.stroke(); }
  ctx.restore();
  if (!s.isPiece) { const h = sg[0], hr = s.headR * (usesPack(s) ? 1.45 : 1.2); ctx.drawImage(shadowSpr, h.x - hr + r * .3, h.y - hr + r * .7, hr * 2, hr * 2); }
  ctx.globalAlpha = 1;
}
function drawBody2(s) {
  const sg = s.segs, n = sg.length, r = s.r;
  if (!n || !visible2(s)) return;
  ctx.globalAlpha = blinkA(s);
  if (n > 1) {
    const ts = Math.max(1, n - 8), ow = Math.max(3, r * .18);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = s.dark;
    for (let i = ts; i < n - 1; i++) { ctx.lineWidth = segR(s, i + 1, n) * 2 + ow; ctx.beginPath(); ctx.moveTo(sg[i].x, sg[i].y); ctx.lineTo(sg[i + 1].x, sg[i + 1].y); ctx.stroke(); }
    ctx.lineWidth = r * 2 + ow; path2(sg, 0, ts); ctx.stroke();
    ctx.strokeStyle = s.c1;
    for (let i = ts; i < n - 1; i++) { ctx.lineWidth = segR(s, i + 1, n) * 2; ctx.beginPath(); ctx.moveTo(sg[i].x, sg[i].y); ctx.lineTo(sg[i + 1].x, sg[i + 1].y); ctx.stroke(); }
    ctx.lineWidth = r * 2; path2(sg, 0, ts); ctx.stroke();
    ctx.lineCap = 'butt'; ctx.strokeStyle = s.c2; ctx.lineWidth = r * 2 - .5; ctx.beginPath();
    for (let i = 3; i < ts; i += 8) { const e = Math.min(i + 4, ts); ctx.moveTo(sg[i].x, sg[i].y); for (let j = i + 1; j <= e; j++) ctx.lineTo(sg[j].x, sg[j].y); }
    ctx.stroke();
    ctx.lineCap = 'round';
    if (s.hurt > 0) { ctx.strokeStyle = 'rgba(255,40,60,' + (s.hurt / .6 * .55).toFixed(3) + ')'; ctx.lineWidth = r * 2; path2(sg, 0, n - 1); ctx.stroke(); }
    ctx.save(); ctx.translate(r * .28, r * .34); ctx.strokeStyle = 'rgba(0,0,0,.13)'; ctx.lineWidth = r * 1.05; path2(sg, 0, Math.max(1, n - 3)); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.translate(-r * .26, -r * .36); ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = r * .5; path2(sg, 0, Math.max(1, n - 3)); ctx.stroke(); ctx.restore();
  }
  if (!s.isPiece) { const h = sg[0]; if (!out2(h, s.headR * 2.5)) drawHeadAt(ctx, s, h.x, h.y); }
  ctx.globalAlpha = 1;
}
function render2D(list) {
  if (!groundPat) { groundPat = tile('#17452a', 'rgba(150,255,170,.13)'); outPat = tile('#06262b', 'rgba(120,255,240,.05)'); }
  const z = cam.z, sx = (Math.random() - .5) * cam.shake, sy = (Math.random() - .5) * cam.shake;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z + sx), DPR * (H / 2 - cam.y * z + sy));
  const hw = W / 2 / z + 90, hh = H / 2 / z + 90;
  view.x0 = cam.x - hw; view.x1 = cam.x + hw; view.y0 = cam.y - hh; view.y1 = cam.y + hh;
  ctx.fillStyle = outPat; ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  ctx.fillStyle = groundPat; ctx.beginPath(); ctx.arc(0, 0, ARENA_R, 0, TAU); ctx.fill();
  ctx.lineWidth = 30; ctx.strokeStyle = '#3a4a3a'; ctx.beginPath(); ctx.arc(0, 0, ARENA_R + 16, 0, TAU); ctx.stroke();
  ctx.lineWidth = 8; ctx.strokeStyle = '#35f0d0'; ctx.stroke();
  const tp = clock * 4;
  for (const p of pellets) {
    if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
    const r = p.r * (1 + .1 * Math.sin(tp + p.ph));
    ctx.drawImage(shadowSpr, p.x - r * 1.2 + 2, p.y - r * 1.2 + 4, r * 2.4, r * 2.4);
    ctx.drawImage(pelSpr[p.ci], p.x - r, p.y - r, r * 2, r * 2);
  }
  for (const p of pieces) drawShadow2(p);
  for (const s of list) drawShadow2(s);
  for (const b of bites) {
    const tg = biteTarget(b), e = b.t * b.t, x = b.x + (tg.x - b.x) * e, y = b.y + (tg.y - b.y) * e, r = b.r * (1 - b.t * .75);
    ctx.drawImage(b.spr, x - r, y - r, r * 2, r * 2);
  }
  for (const p of pieces) drawBody2(p);
  for (const s of list) drawBody2(s);
  for (const p of parts) { const r = p.r * (1 - p.t / p.life); if (r > .3 && !p.spark) ctx.drawImage(p.spr, p.x - r, p.y - r, r * 2, r * 2); }
  for (const r of rings) {
    ctx.globalAlpha = 1 - r.t; ctx.strokeStyle = r.c; ctx.lineWidth = 12 * (1 - r.t) + 2;
    ctx.beginPath(); ctx.arc(r.x, r.y, 20 + r.t * 170, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

// ---------- Beschriftungen und Anzeigen über dem Spielfeld ----------
const PV = new (THREE ? THREE.Vector3 : class { })();
// Welt-Punkt -> Bildschirm (x, y) plus Pixel pro Welt-Einheit (k)
function proj(x, z, hgt) {
  if (R3) {
    PV.set(x, hgt || 0, z).project(R3.camera);
    const dx = x - R3.camera.position.x, dy = (hgt || 0) - R3.camera.position.y, dz = z - R3.camera.position.z;
    const dist = Math.hypot(dx, dy, dz);
    return { x: (PV.x + 1) / 2 * W, y: (1 - PV.y) / 2 * H, k: H / (2 * dist * R3.tanH), ok: PV.z < 1 };
  }
  return { x: (x - cam.x) * cam.z + W / 2, y: (z - cam.y) * cam.z + H / 2, k: cam.z, ok: true };
}
function drawCrown(x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#a86a00'; ctx.lineWidth = s * .08; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-s * .5, s * .28); ctx.lineTo(-s * .56, -s * .26); ctx.lineTo(-s * .24, 0); ctx.lineTo(0, -s * .42);
  ctx.lineTo(s * .24, 0); ctx.lineTo(s * .56, -s * .26); ctx.lineTo(s * .5, s * .28); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(0, s * .1, s * .09, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawLabel(s, isLeader) {
  const h = s.segs[0], R = s.headR, pack = usesPack(s);
  const P = proj(h.x, h.y, R * .75);
  if (!P.ok || P.x < -80 || P.x > W + 80 || P.y < -80 || P.y > H + 120) return;
  const fs = Math.max(15, R * .62 * P.k);
  let y = P.y - R * P.k * (R3 && (pack || usesPhoto(s)) ? 2.0 : pack ? 2.05 : R3 ? 1.75 : 1.12) - fs * .25;
  let col = '#ffffff';
  if (player && player.alive && s !== player) col = s.mass > player.mass + 1 ? '#ff4d5e' : s.mass < player.mass - 1 ? '#5dff9a' : '#ffffff';
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.font = '900 ' + fs.toFixed(1) + 'px ' + FONT; ctx.lineWidth = fs * .24; ctx.strokeStyle = 'rgba(10,12,20,.8)';
  const txt = String(Math.floor(s.mass));
  ctx.strokeText(txt, P.x, y); ctx.fillStyle = col; ctx.fillText(txt, P.x, y);
  y -= fs * 1.02;
  if (isLeader) { drawCrown(P.x, y + fs * .12, fs * .95); y -= fs * .78; }
  if (!s.isPlayer) {
    const f2 = fs * .5;
    ctx.font = '800 ' + f2.toFixed(1) + 'px ' + FONT; ctx.lineWidth = f2 * .3;
    ctx.strokeText(s.name, P.x, y + fs * .3); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fillText(s.name, P.x, y + fs * .3);
  }
}
function drawOverlay(list, leader) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== 'menu') for (const s of list) drawLabel(s, s === leader && list.length > 1);
  for (const f of floats) {
    const P = proj(f.x, f.y, 60 + f.t * 40); if (!P.ok) continue;
    const fs = 26 * f.size, a = f.t < .15 ? f.t / .15 : Math.max(0, 1 - (f.t - .8) / .5), sc = f.t < .15 ? .6 + f.t / .15 * .4 : 1;
    ctx.globalAlpha = a; ctx.font = '900 ' + (fs * sc).toFixed(1) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = fs * .22; ctx.strokeStyle = 'rgba(10,12,20,.85)'; ctx.strokeText(f.txt, P.x, P.y);
    ctx.fillStyle = f.col; ctx.fillText(f.txt, P.x, P.y); ctx.globalAlpha = 1;
  }
  if (state === 'play' || state === 'end' || state === 'pause') {
    drawJoystick(); drawMinimap(list); drawArrow(leader);
    if (state === 'play' && cd <= 0 && timeLeft < 10) vignette();
  }
}
function drawJoystick() {
  if (!input.on || state !== 'play') return;
  ctx.globalAlpha = .55; ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(input.sx, input.sy, 60, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(input.x, input.y, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
}
function drawMinimap(list) {
  const r = Math.min(62, Math.min(W, H) * .14), mx = 12 + r, my = H - 12 - r - safeB, k = r / ARENA_R;
  ctx.fillStyle = 'rgba(4,34,30,.72)'; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,110,.9)'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.strokeStyle = 'rgba(80,255,215,.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mx, my, r * .55, 0, TAU); ctx.moveTo(mx - r, my); ctx.lineTo(mx + r, my); ctx.moveTo(mx, my - r); ctx.lineTo(mx, my + r); ctx.stroke();
  for (const s of list) {
    const d = s.isPlayer ? 4.5 : clamp(1.5 + Math.sqrt(s.mass) * .25, 2, 6);
    ctx.fillStyle = s.isPlayer ? '#ffd23f' : s.isBoss ? '#ff2d55' : (player && player.alive && s.mass > player.mass ? '#ff6b6b' : '#7dffb0');
    ctx.beginPath(); ctx.arc(mx + s.x * k, my + s.y * k, d, 0, TAU); ctx.fill();
  }
}
function drawArrow(leader) {
  const tg = bossLevel ? boss : (leader && leader !== player ? leader : null);
  if (!tg || !tg.alive || !player || !player.alive) return;
  const P = proj(tg.x, tg.y, 0), m = 34, top = 150;
  if (P.x > m && P.x < W - m && P.y > top && P.y < H - m) return;
  const Q = proj(player.x, player.y, 0);
  const a = Math.atan2(P.y - Q.y, P.x - Q.x), dx = Math.cos(a), dy = Math.sin(a), cx = W / 2, cy = H / 2;
  const tx = dx > 0 ? (W - m - cx) / dx : dx < 0 ? (m - cx) / dx : 1e9;
  const ty = dy > 0 ? (H - m - safeB - cy) / dy : dy < 0 ? (top - cy) / dy : 1e9;
  const t = Math.min(tx, ty), px = cx + dx * t, py = cy + dy * t;
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.fillStyle = tg.isBoss ? '#ff2d55' : '#ffd23f'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, -15); ctx.lineTo(-5, 0); ctx.lineTo(-12, 15); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  ctx.font = '900 13px ' + FONT; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.fillStyle = '#fff';
  const lx = px - dx * 32, ly = py - dy * 32 + 4, txt = tg.isBoss ? 'BOSS ' + Math.floor(tg.mass) : 'Nr. 1: ' + Math.floor(tg.mass);
  ctx.strokeText(txt, lx, ly); ctx.fillText(txt, lx, ly);
}
function vignette() {
  const a = .16 + .1 * Math.sin(clock * 8);
  const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75);
  gr.addColorStop(0, 'rgba(230,57,70,0)'); gr.addColorStop(1, 'rgba(230,57,70,' + a.toFixed(3) + ')');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
}
function render() {
  const list = snakes.filter(s => s.alive && s.segs.length).sort((a, b) => a.mass - b.mass);
  const pi = list.indexOf(player);
  if (pi >= 0) { list.splice(pi, 1); list.push(player); }
  let leader = null;
  for (const s of list) if (!leader || s.mass > leader.mass) leader = s;
  if (R3) {
    try { render3D(list); }
    catch (e) { console.error(e); R3 = null; $('#gl').style.display = 'none'; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  } else render2D(list);
  drawOverlay(list, leader);
}

// ---------- Oberfläche ----------
const hud = $('#hud'), timerEl = $('#timer'), boardEl = $('#board'), goalEl = $('#goal'), bigEl = $('#big'), subEl = $('#sub');
function show(id) {
  document.querySelectorAll('.screen').forEach(el => el.classList.toggle('on', el.id === id));
}
function bigMsg(t, sub) {
  bigEl.textContent = t; bigEl.classList.remove('pop'); void bigEl.offsetWidth; if (t) bigEl.classList.add('pop');
  if (sub !== undefined) subEl.textContent = sub;
}
function updateHud() {
  const t = Math.max(0, Math.ceil(timeLeft));
  timerEl.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  timerEl.classList.toggle('warn', t <= 10 && state === 'play' && cd <= 0);
  const list = snakes.filter(s => s.alive).sort((a, b) => b.mass - a.mass), pr = list.indexOf(player);
  let html = '';
  list.slice(0, 5).forEach((s, i) => { html += '<div class="row' + (s === player ? ' me' : '') + '"><span>' + (i + 1) + '. ' + esc(s === player ? 'Du' : s.name) + '</span><b>' + Math.floor(s.mass) + '</b></div>'; });
  if (pr >= 5) html += '<div class="row me"><span>' + (pr + 1) + '. Du</span><b>' + Math.floor(player.mass) + '</b></div>';
  boardEl.innerHTML = html;
}
function startGame() {
  SND.init(); SND.click();
  show(null); startWorld(true); state = 'play';
  hud.classList.add('on');
  goalEl.textContent = bossLevel ? 'Friss den BOSS!' : 'Sei am Ende die Nr. 1!';
  bigMsg('', (bossLevel ? 'BOSS-LEVEL ' : 'LEVEL ') + lvl);
  updateHud(); last = performance.now(); MUS.level();
}
function toMenu() {
  state = 'menu'; hud.classList.remove('on'); bigMsg('', ''); input.on = false;
  startWorld(false); show('menu'); refreshMenu(); MUS.sync(); MUS.level();
}
function togglePause() {
  if (state === 'play') { state = 'pause'; input.on = false; show('pause'); MUS.stop(); }
  else if (state === 'pause') { state = 'play'; show(null); last = performance.now(); MUS.sync(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state === 'play') togglePause(); MUS.stop(); }
  else MUS.sync();
});
function endRound(kind) {
  state = 'result'; input.on = false; slow = 1;
  const alive = snakes.filter(s => s.alive).sort((a, b) => b.mass - a.mass);
  const dead = kind === 'dead', rank = dead ? alive.length + 1 : alive.indexOf(player) + 1;
  const win = kind === 'boss' || (!dead && !bossLevel && rank === 1);
  const L = lvl, len = Math.round(player.maxMass);
  let coins = Math.round((len * .5 + player.kills * 10 + player.bites * 3 + (win ? 50 + L * 12 : 0)) * (1 + .25 * save.upCoin));
  if (dead) coins = Math.round(coins * .6);
  save.coins += coins; save.best = Math.max(save.best || 0, len);
  if (win) save.level = L + 1;
  persist();
  hud.classList.remove('on'); bigMsg('', '');
  show('result'); MUS.level();
  $('#resTitle').textContent = win ? (bossLevel ? 'BOSS BESIEGT!' : 'SIEG!') : dead ? 'GEFRESSEN!' : 'PLATZ ' + rank;
  $('#resSub').textContent = win ? 'Level ' + L + ' geschafft!' : dead ? deathBy + ' hat dich verputzt.' : bossLevel ? 'Der Boss lebt noch. Nochmal!' : 'Nur Platz 1 schafft das Level.';
  $('#rRank').textContent = dead ? '–' : rank + ' von ' + alive.length;
  $('#rLen').textContent = len; $('#rKills').textContent = player.kills; $('#rBites').textContent = player.bites;
  countUp($('#rCoins'), coins);
  $('#btnNext').innerHTML = (win ? 'WEITER' : 'NOCHMAL') + '<small>Level ' + save.level + (save.level % 5 === 0 ? ' · BOSS' : '') + '</small>';
  if (win) { SND.win(); confetti(); } else if (!dead) SND.lose();
}
function countUp(el, n) {
  const t0 = performance.now(), dur = 900;
  const f = now => { const k = Math.min(1, (now - t0) / dur); el.textContent = Math.round(n * k); if (k < 1) { if (Math.random() < .3) SND.coin(); requestAnimationFrame(f); } };
  el.textContent = '0'; requestAnimationFrame(f);
}
function confetti() {
  const box = $('#conf'); box.innerHTML = '';
  const cols = ['#ffd23f', '#3ddc84', '#ff5a5f', '#3fa7ff', '#c77dff', '#ff8c42'];
  for (let i = 0; i < 60; i++) {
    const e = document.createElement('i');
    e.style.left = rand(0, 100) + '%'; e.style.background = pick(cols);
    e.style.animationDuration = rand(1.6, 3.2) + 's'; e.style.animationDelay = rand(0, .6) + 's';
    box.appendChild(e);
  }
  setTimeout(() => { box.innerHTML = ''; }, 4200);
}

// Menü: Upgrades, Skins, Einstellungen
const coinHtml = '<i class="coin"></i>';
function refreshMenu() {
  $('#coins').textContent = save.coins;
  $('#lvlLbl').textContent = 'Level ' + save.level + (save.level % 5 === 0 ? ' · BOSS' : '');
  $('#best').textContent = save.best ? 'Dein Rekord: ' + save.best : '';
  $('#ups').innerHTML = UPS.map(u => {
    const lv = save[u.key], max = lv >= u.max, cost = upCost(u, lv);
    return '<button class="card' + (max ? ' max' : save.coins < cost ? ' no' : '') + '" data-up="' + u.id + '">' + u.name +
      '<span class="ef">' + u.ef + '</span><span class="lv">' + (max ? 'MAX' : 'Stufe ' + lv + ' / ' + u.max) + '</span>' +
      '<span class="cost">' + (max ? 'Fertig' : coinHtml + cost) + '</span></button>';
  }).join('');
  $('#skins').innerHTML = SKINS.map((s, i) => {
    const own = save.owned.includes(i);
    return '<button class="skin' + (i === save.skin ? ' sel' : '') + (own ? '' : ' lock') + '" data-skin="' + i + '" aria-label="Skin ' + s.n + '" title="' + s.n + '" style="background-image:url(' + skinSwatch(s) + ')">' +
      (own ? '' : '<span class="pr">' + s.p + '</span>') + '</button>';
  }).join('');
  $('#tSound').setAttribute('aria-pressed', save.sound ? 'true' : 'false');
  $('#tMusic').setAttribute('aria-pressed', save.music ? 'true' : 'false');
  $('#tGfx').textContent = 'Grafik: ' + ({ hoch: 'Schön', spar: 'Schnell' }[save.gfx] || 'Auto');
  $('#tVibe').setAttribute('aria-pressed', save.vibe ? 'true' : 'false');
}
function wiggle(el) { el.classList.remove('wig'); void el.offsetWidth; el.classList.add('wig'); SND.bump(); }
$('#ups').addEventListener('click', e => {
  const el = e.target.closest('[data-up]'); if (!el) return;
  const u = UPS.find(x => x.id === el.dataset.up), lv = save[u.key];
  if (lv >= u.max) return;
  const cost = upCost(u, lv);
  if (save.coins < cost) { wiggle(el); return; }
  save.coins -= cost; save[u.key] = lv + 1; persist(); SND.coin(); refreshMenu();
});
$('#skins').addEventListener('click', e => {
  const el = e.target.closest('[data-skin]'); if (!el) return;
  const i = +el.dataset.skin;
  if (!save.owned.includes(i)) {
    if (save.coins < SKINS[i].p) { wiggle(el); return; }
    save.coins -= SKINS[i].p; save.owned.push(i); SND.coin();
  } else SND.click();
  save.skin = i; persist(); refreshMenu();
});
$('#tSound').onclick = () => { save.sound = !save.sound; persist(); refreshMenu(); SND.click(); };
$('#tMusic').onclick = () => { save.music = !save.music; persist(); refreshMenu(); SND.init(); MUS.sync(); SND.click(); };
// Musik-Lautstärke: zwei Regler (Menü und Pause), immer gleich eingestellt
for (const id of ['#volMenu', '#volPause']) {
  const r = $(id); if (!r) continue;
  r.value = save.musVol;
  r.oninput = () => {
    save.musVol = +r.value; persist();
    for (const o of ['#volMenu', '#volPause']) { const e = $(o); if (e && e !== r) e.value = r.value; }
    $('#volMenuTxt').textContent = $('#volPauseTxt').textContent = r.value + ' %';
    SND.init(); MUS.level();
  };
}
$('#volMenuTxt').textContent = $('#volPauseTxt').textContent = save.musVol + ' %';
$('#tVibe').onclick = () => { save.vibe = !save.vibe; persist(); refreshMenu(); vib(30); };
$('#tGfx').onclick = () => { save.gfx = { auto: 'hoch', hoch: 'spar', spar: 'auto' }[save.gfx] || 'auto'; persist(); perfSkip = 1; applyGfx(); refreshMenu(); SND.click(); };
$('#btnPlay').onclick = startGame;
$('#gear').onclick = () => { SND.click(); $('#setHead').scrollIntoView({ behavior: 'smooth' }); };
$('#gear').onclick = () => { SND.click(); $('#setHead').scrollIntoView({ behavior: 'smooth' }); };
$('#gear').onclick = () => { SND.click(); $('#setHead').scrollIntoView({ behavior: 'smooth' }); };
$('#gear').onclick = () => { SND.click(); $('#setHead').scrollIntoView({ behavior: 'smooth' }); };
$('#btnNext').onclick = startGame;
$('#btnMenu').onclick = () => { SND.click(); toMenu(); };
$('#pauseBtn').onclick = togglePause;
$('#btnResume').onclick = togglePause;
$('#btnQuit').onclick = () => { SND.click(); toMenu(); };

// ---------- Vorschau-Köpfe (Menü und Gesichts-Seite) ----------
const pv = { headR: 10, jaw: 0, hungry: 0, view: 0, flip: 1, vt: 1, dir: Math.PI / 2, isPlayer: true, isBoss: false, s1: null, dark: null, face: null, noBall: true };
function drawPreview(canvas, t, fc) {
  if (R3 && !ED.on) { try { drawHero(canvas, t, fc, canvas === facePrevCv); return; } catch (e) { console.error(e); } }
  const css = canvas.clientHeight || 140, px = Math.round(css * Math.min(devicePixelRatio || 1, 2));
  if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
  const g = canvas.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
  pv.s1 = ball(SKINS[save.skin].c[0]); pv.dark = shade(SKINS[save.skin].c[0], -.5); pv.face = fc;
  const isPack = fc && fc.type === 'pack' && imgOk(fc.imgs[0]), hasSide = isPack && fc.imgs.length >= 4;
  const cyc = t % 6;
  let v = 0, fl = 1;
  if (hasSide && cyc >= 3) { v = 1; fl = cyc < 4.5 ? 1 : -1; }
  const edge = hasSide ? Math.min(cyc, Math.abs(cyc - 3), Math.abs(cyc - 4.5), 6 - cyc) : 1;
  pv.view = v; pv.flip = fl; pv.vt = clamp(edge * 9, .06, 1);
  const ch = (t * 1.5) % 1; pv.jaw = ch < .3 ? Math.sin(ch / .3 * Math.PI) : 0;
  pv.dir = v ? (fl > 0 ? 0 : Math.PI) : Math.PI / 2 + Math.sin(t * 1.3) * .7;
  pv.headR = px * (isPack ? .225 : .34);
  const tmp = face; face = fc;
  drawHeadAt(g, pv, px / 2, px * .5);
  face = tmp;
}

// ---------- Gesicht laden ----------
let faceScreenOn = false;
const ED = { on: false, img: null, s: 1, base: 1, ox: 0, oy: 0, my: .36, mw: .42, ptr: new Map(), pd: 0 };
const edCv = $('#edCanvas'), ED_R = 120;
const crop = document.createElement('canvas'); crop.width = crop.height = 320;
const edFace = { type: 'photo', imgs: [crop], my: .36, mw: .42 };
function faceMsg(t) { $('#faceMsg').textContent = t; }
function updateFaceUI() {
  $('#faceState').textContent = !face ? 'Gerade: Comic-Gesicht. Lade ein Foto oder dein Gesichtspaket.'
    : face.type === 'pack' ? 'Gerade: Gesichtspaket mit ' + face.imgs.length + ' Ansichten.' : 'Gerade: eigenes Foto.';
  $('#faceDel').style.display = face ? '' : 'none';
}
$('#btnFace').onclick = () => { SND.click(); faceScreenOn = true; faceMsg(''); show('face'); updateFaceUI(); };
$('#faceDone').onclick = () => { SND.click(); faceScreenOn = false; hideEditor(); show('menu'); refreshMenu(); };
$('#faceDel').onclick = () => { store.del('face'); setFace(null); hideEditor(); updateFaceUI(); faceMsg('Gesicht entfernt.'); };
$('#faceFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (f) importFace(f);
});
function importFace(file) {
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const w = im.naturalWidth, h = im.naturalHeight, n = Math.round(w / h);
    if ((n === 2 || n === 4) && Math.abs(w / h - n) < .02 && cornerClear(im, h)) savePack(im, n);
    else startEditor(im);
    URL.revokeObjectURL(url);
  };
  im.onerror = () => { faceMsg('Dieses Bild konnte nicht geöffnet werden.'); URL.revokeObjectURL(url); };
  im.src = url;
}
function cornerClear(im, h) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, h, h, 0, 0, 8, 8);
    return g.getImageData(0, 0, 1, 1).data[3] < 30;
  } catch (e) { return false; }
}
function savePack(im, n) {
  const h = im.naturalHeight, S = Math.min(512, h), frames = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas'); c.width = c.height = S;
    c.getContext('2d').drawImage(im, i * h, 0, h, h, 0, 0, S, S);
    let u = c.toDataURL('image/webp', .9);
    if (u.indexOf('data:image/webp') !== 0) u = c.toDataURL('image/png');
    frames.push(u);
  }
  const f = { type: 'pack', frames };
  const ok = store.set('face', f);
  setFace(f); hideEditor(); updateFaceUI();
  faceMsg(ok ? 'Gesichtspaket geladen!' : 'Geladen, aber nicht dauerhaft gespeichert (Speicher voll?).');
  SND.big();
}
function sizeEditor() {
  const css = Math.min(300, innerWidth - 40);
  edCv.style.width = edCv.style.height = css + 'px';
  const px = Math.round(css * Math.min(devicePixelRatio || 1, 2));
  edCv.width = edCv.height = px;
}
function startEditor(im) {
  ED.on = true; ED.img = im; ED.base = (ED_R * 2) / Math.min(im.naturalWidth, im.naturalHeight); ED.s = ED.base; ED.ox = 0; ED.oy = 0;
  $('#edZoom').value = 1; $('#edMy').value = ED.my; $('#edMw').value = ED.mw;
  $('#editor').classList.add('on'); sizeEditor(); drawEditor(); faceMsg('');
}
function hideEditor() { ED.on = false; $('#editor').classList.remove('on'); }
function renderCrop() {
  const g = crop.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d9b99b'; g.fillRect(0, 0, 320, 320);
  if (!ED.img) return;
  const f = 320 / (ED_R * 2), iw = ED.img.naturalWidth * ED.s, ih = ED.img.naturalHeight * ED.s;
  g.setTransform(f, 0, 0, f, 160, 160); g.drawImage(ED.img, ED.ox - iw / 2, ED.oy - ih / 2, iw, ih);
  g.setTransform(1, 0, 0, 1, 0, 0);
  edFace.my = ED.my; edFace.mw = ED.mw;
}
function drawEditor() {
  const g = edCv.getContext('2d'), k = edCv.width / 300;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = '#0d2238'; g.fillRect(0, 0, 300, 300);
  if (ED.img) { const iw = ED.img.naturalWidth * ED.s, ih = ED.img.naturalHeight * ED.s; g.drawImage(ED.img, 150 + ED.ox - iw / 2, 150 + ED.oy - ih / 2, iw, ih); }
  g.fillStyle = 'rgba(8,18,32,.7)'; g.beginPath(); g.rect(0, 0, 300, 300); g.arc(150, 150, ED_R, 0, TAU); g.fill('evenodd');
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(150, 150, ED_R, 0, TAU); g.stroke();
  const y = 150 + ED.my * ED_R, x = ED.mw * ED_R;
  g.save(); g.beginPath(); g.arc(150, 150, ED_R, 0, TAU); g.clip();
  g.setLineDash([8, 6]); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath();
  g.moveTo(150 - x, y); g.lineTo(150 + x, y); g.moveTo(150 - x, y); g.lineTo(150 - x, 300); g.moveTo(150 + x, y); g.lineTo(150 + x, 300);
  g.stroke(); g.restore();
  renderCrop();
}
function pinchDist() { const a = [...ED.ptr.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
edCv.addEventListener('pointerdown', e => {
  try { edCv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
  ED.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ED.ptr.size === 2) ED.pd = pinchDist();
});
edCv.addEventListener('pointermove', e => {
  const p = ED.ptr.get(e.pointerId); if (!p || !ED.img) return;
  const k = 300 / (edCv.clientWidth || 300);
  if (ED.ptr.size === 1) { ED.ox += (e.clientX - p.x) * k; ED.oy += (e.clientY - p.y) * k; }
  p.x = e.clientX; p.y = e.clientY;
  if (ED.ptr.size === 2) {
    const d = pinchDist();
    if (ED.pd > 0) { ED.s = clamp(ED.s * d / ED.pd, ED.base * .3, ED.base * 4); $('#edZoom').value = ED.s / ED.base; }
    ED.pd = d;
  }
  drawEditor();
});
const edUp = e => { ED.ptr.delete(e.pointerId); ED.pd = ED.ptr.size === 2 ? pinchDist() : 0; };
edCv.addEventListener('pointerup', edUp);
edCv.addEventListener('pointercancel', edUp);
edCv.addEventListener('wheel', e => { e.preventDefault(); ED.s = clamp(ED.s * (e.deltaY < 0 ? 1.06 : 1 / 1.06), ED.base * .3, ED.base * 4); $('#edZoom').value = ED.s / ED.base; drawEditor(); }, { passive: false });
$('#edZoom').addEventListener('input', e => { ED.s = ED.base * +e.target.value; drawEditor(); });
$('#edMy').addEventListener('input', e => { ED.my = +e.target.value; drawEditor(); });
$('#edMw').addEventListener('input', e => { ED.mw = +e.target.value; drawEditor(); });
$('#edSave').onclick = () => {
  renderCrop();
  const f = { type: 'photo', src: crop.toDataURL('image/jpeg', .88), my: ED.my, mw: ED.mw };
  const ok = store.set('face', f);
  setFace(f); hideEditor(); updateFaceUI();
  faceMsg(ok ? 'Gesicht gespeichert!' : 'Übernommen, aber nicht dauerhaft gespeichert.');
  SND.big();
};

// ---------- Hauptschleife ----------
let last = performance.now(), hudT = 0, perfAcc = 0, perfN = 0, perfSkip = 1;
const menuFaceCv = $('#menuFace'), facePrevCv = $('#facePrev');
function frame(now) {
  requestAnimationFrame(frame);
  let rdt = (now - last) / 1000; last = now;
  if (!(rdt > 0)) rdt = 1 / 60;
  rdt = Math.min(rdt, 1 / 20);
  clock += rdt;
  if (state === 'menu' || state === 'play' || state === 'end') step(rdt);
  // Erst die Menü-Bühne zeichnen und kopieren, danach die Spielwelt auf dieselbe Fläche
  if (state === 'menu' && !faceScreenOn && $('#menu').scrollTop < 420) drawPreview(menuFaceCv, clock, face);
  if (faceScreenOn) drawPreview(facePrevCv, clock, ED.on ? edFace : face);
  render();
  hudT -= rdt;
  if (hudT <= 0 && (state === 'play' || state === 'end')) { hudT = .2; updateHud(); }
  perfAcc += rdt; perfN++;
  if (perfN >= 120) {
    const avg = perfAcc / perfN; perfAcc = 0; perfN = 0;
    if (perfSkip > 0) perfSkip--;
    else if (save.gfx === 'auto' && avg > 1 / 40 && gfxQ > 0 && !document.hidden) { setGfx(gfxQ - 1); perfSkip = 1; }
  }
}
resize();
R3 = init3D();
if (!R3) $('#gl').style.display = 'none';
const applyGfx = () => setGfx(save.gfx === 'spar' ? 1 : 3);
applyGfx();
startWorld(false);
refreshMenu();
requestAnimationFrame(frame);

// Offline-Fähigkeit nur auf der echten Seite (GitHub Pages)
if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
