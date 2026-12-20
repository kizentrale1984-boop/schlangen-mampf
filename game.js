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
const DEF = { level: 1, coins: 0, upLen: 0, upSpeed: 0, upCoin: 0, skin: 0, owned: [0], sound: true, music: true, vibe: true, best: 0 };
const save = Object.assign({}, DEF, store.get('save', {}));
if (!Array.isArray(save.owned)) save.owned = [0];
const persist = () => store.set('save', save);

// ---------- Inhalte ----------
const ARENA_R = 1800;
const CHOMP = 0.22;
const SKINS = [
  { n: 'Minze', c: ['#2ee6a6', '#fff3b0'], pat: 'stripes', p: 0 },
  { n: 'Lava', c: ['#ff4d4d', '#ffd166'], pat: 'scales', p: 150 },
  { n: 'Ozean', c: ['#3fa7ff', '#e8f6ff'], pat: 'dots', p: 250 },
  { n: 'Traube', c: ['#9b5de5', '#f15bb5'], pat: 'stripes', p: 400 },
  { n: 'Tiger', c: ['#ff9f1c', '#2b2d42'], pat: 'stripes', p: 600 },
  { n: 'Gift', c: ['#a7f432', '#1b4332'], pat: 'scales', p: 850 },
  { n: 'Zucker', c: ['#ff8fab', '#ffffff'], pat: 'dots', p: 1100 },
  { n: 'Gold', c: ['#ffd23f', '#a86a00'], pat: 'scales', p: 1600 },
  { n: 'Regenbogen', c: ['#ff4fd8', '#ffffff'], pat: 'rainbow', p: 2200 },
  { n: 'Drache', c: ['#2b6cff', '#7ff3ff'], pat: 'scales', spikes: true, p: 3000 }
];
if (!(save.skin >= 0 && save.skin < SKINS.length)) save.skin = 0;
const PAL = [['#ff5a5f', '#ffd166'], ['#4cc9f0', '#ffffff'], ['#9b5de5', '#f15bb5'], ['#ff9f1c', '#ffffff'], ['#06d6a0', '#118ab2'],
  ['#ef476f', '#ffd1dc'], ['#8ac926', '#1982c4'], ['#f72585', '#7209b7'], ['#ffbe0b', '#fb5607'], ['#3a86ff', '#8338ec'],
  ['#00bbf9', '#fee440'], ['#e76f51', '#264653'], ['#43aa8b', '#f9c74f'], ['#577590', '#f94144']];
const BOT_PATS = ['stripes', 'scales', 'dots', 'stripes', 'scales'];
const BOSS_SKIN = { c: ['#3a0d1a', '#ff2d55'], pat: 'scales', spikes: true };
const PEL_COL = ['#ffd60a', '#ffc300', '#ff9f1c'];   // Futter: klein, mittel, groß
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

// Haut-Muster der Schlangen (für 3D-Textur und Skin-Vorschau im Shop)
const skinCache = new Map();
function skinCanvas(sk) {
  const key = sk.c[0] + sk.c[1] + sk.pat;
  let c = skinCache.get(key);
  if (c) return c;
  const w = 128, h = 64, [c1, c2] = sk.c;
  c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const topRow = h * .25;                      // Rücken (oben) liegt bei 25 % der Höhe
  const rowTop = y => Math.sin((1 - (y + .5) / h) * TAU); // 1 = Rücken, -1 = Bauch
  if (sk.pat === 'rainbow') {
    for (let x = 0; x < w; x++) { g.fillStyle = 'hsl(' + Math.round(x / w * 360) + ',92%,60%)'; g.fillRect(x, 0, 1, h); }
  } else { g.fillStyle = c1; g.fillRect(0, 0, w, h); }
  if (sk.pat === 'stripes') {
    for (let y = 0; y < h; y++) if (rowTop(y) > -.45) { g.fillStyle = c2; g.fillRect(64, y, 64, 1); }
    g.fillStyle = shade(c1, -.35); g.fillRect(0, 0, 3, h); g.fillRect(64, 0, 3, h);
  } else if (sk.pat === 'scales') {
    g.lineWidth = 1.6; g.strokeStyle = shade(c1, -.4);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 9; col++) {
        const x = col * 16 + (row % 2 ? 8 : 0), y = row * 8 + 4;
        g.fillStyle = shade(c1, .12); g.beginPath(); g.arc(x, y, 7.5, 0, Math.PI); g.fill();
        g.beginPath(); g.arc(x, y, 7.5, 0, Math.PI); g.stroke();
      }
    }
    g.fillStyle = c2;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, topRow - 7); g.lineTo(x + 11, topRow); g.lineTo(x, topRow + 7); g.lineTo(x - 11, topRow); g.closePath(); g.fill(); }
  } else if (sk.pat === 'dots') {
    g.fillStyle = c2;
    for (const [x, dy, r] of [[16, 0, 7], [48, -11, 5], [80, 0, 7], [112, 11, 5], [48, 12, 4], [112, -12, 4]]) { g.beginPath(); g.arc(x, topRow + dy, r, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (const [x, dy] of [[14, -2], [78, -2]]) { g.beginPath(); g.arc(x, topRow + dy, 2.2, 0, TAU); g.fill(); }
  } else if (sk.pat === 'rainbow') {
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h);
  }
  // heller Bauch
  for (let y = 0; y < h; y++) { const t = rowTop(y); if (t < -.25) { g.fillStyle = 'rgba(255,255,255,' + Math.min(.5, (-t - .25) * .9).toFixed(3) + ')'; g.fillRect(0, y, w, 1); } }
  skinCache.set(key, c);
  return c;
}
const swatchCache = new Map();
function skinSwatch(sk) {
  const k = sk.c[0] + sk.c[1] + sk.pat;
  if (!swatchCache.has(k)) {
    const src = skinCanvas(sk), c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0, 128, 32, 0, 0, 64, 32); g.drawImage(src, 0, 0, 128, 32, 0, 32, 64, 32);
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

// ---------- Musik: selbst komponierter Bhangra-Beat (Dhol, Tumbi, Bass, Drone) ----------
// 8 Takte à 16 Schritte, leicht geswingt. Alles wird live erzeugt, es gibt keine Musikdatei.
const MUS = {
  on: false, out: null, timer: 0, step: 0, next: 0, loop: 0, drone: null, BPM: 104, SW: .1,
  DAG: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  TIL: [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1],
  DAGF: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1],
  TILF: [1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  CHI: [1, 0, .5, 0, 1, 0, .5, 0, 1, 0, .5, 0, 1, 0, .5, .3],
  // Melodie (Tumbi): [Schritt im 2-Takt-Abschnitt, Halbtöne über D5, Länge in Schritten]
  MEL: [
    [[0, 0, 2], [2, 0, 2], [4, 4, 2], [6, 5, 2], [8, 7, 3], [11, 5, 1], [12, 4, 2], [14, 1, 2], [16, 0, 4], [22, -2, 2], [24, 0, 2], [26, 1, 2], [28, 0, 4]],
    [[0, 7, 2], [2, 7, 2], [4, 8, 2], [6, 7, 2], [8, 5, 2], [10, 4, 2], [12, 5, 4], [16, 4, 2], [18, 1, 2], [20, 0, 2], [22, -2, 2], [24, 0, 6]],
    [[0, 12, 2], [2, 12, 2], [4, 10, 2], [6, 8, 2], [8, 7, 4], [12, 8, 2], [14, 7, 2], [16, 5, 2], [18, 4, 2], [20, 5, 2], [22, 4, 2], [24, 1, 2], [26, 0, 6]],
    [[0, 7, 2], [2, 5, 2], [4, 4, 2], [6, 5, 2], [8, 7, 4], [14, 4, 2], [16, 5, 2], [18, 4, 2], [20, 1, 2], [22, 0, 10]]
  ],
  BASS: [[0, 0, 3], [6, 0, 2], [8, -2, 3], [11, 0, 2], [14, 0, 2]],
  start() {
    const a = SND.ac;
    if (!a || this.on) return;
    if (!this.out) {
      this.out = a.createGain(); this.out.gain.value = .0001;
      const c = a.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 4;
      this.out.connect(c); c.connect(a.destination);
    }
    this.on = true; this.step = 0; this.loop = 0; this.next = a.currentTime + .1;
    this.startDrone(); this.level();
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() {
    if (!this.on) return;
    this.on = false; clearInterval(this.timer);
    this.out.gain.setTargetAtTime(.0001, SND.ac.currentTime, .06);
    this.stopDrone();
  },
  level() { if (this.on) this.out.gain.setTargetAtTime(state === 'play' || state === 'end' ? .34 : .26, SND.ac.currentTime, .25); },
  sync() { if (save.music && SND.ac && state !== 'pause' && !document.hidden) this.start(); else this.stop(); },
  tick() {
    const a = SND.ac; if (!a || !this.on) return;
    const spb = 60 / this.BPM / 4;
    if (this.next < a.currentTime - .3) this.next = a.currentTime + .05;
    while (this.next < a.currentTime + .14) {
      this.play(this.step, this.next, spb);
      this.next += spb * (this.step % 2 ? 1 - this.SW : 1 + this.SW);
      if (++this.step >= 128) { this.step = 0; this.loop++; }
    }
  },
  play(i, t, spb) {
    const bar = (i >> 4) & 7, s = i & 15, fill = bar === 3 || bar === 7;
    if ((fill ? this.DAGF : this.DAG)[s]) this.dagga(t, s % 8 === 0 ? 1 : .75);
    if ((fill ? this.TILF : this.TIL)[s]) this.tilli(t, fill ? .45 + s / 40 : .55);
    if (this.CHI[s]) this.chimta(t, this.CHI[s]);
    for (const [st, n, l] of this.BASS) if (st === s) this.bass(t, 73.42 * Math.pow(2, (bar === 7 && st >= 8 ? n + 3 : n) / 12), l * spb);
    const sec = bar >> 1, ss = (bar & 1) * 16 + s;
    if (this.loop % 2 && (sec === 1 || sec === 3)) return; // jede 2. Runde etwas mehr Luft
    for (const [st, n, l] of this.MEL[sec]) if (st === ss) this.tumbi(t, 587.33 * Math.pow(2, n / 12), Math.min(.5, l * spb * 1.3));
  },
  dagga(t, v) { // tiefe Seite der Dhol
    const a = SND.ac, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(55, t + .16);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v * .9, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .38);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + .42);
    this.nz(t, .025, v * .35, 1200, 'lowpass');
  },
  tilli(t, v) { // hohe Seite der Dhol (Stock-Schlag)
    const a = SND.ac, o = a.createOscillator(), g = a.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(420, t + .05);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v * .35, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + .08);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + .1);
    this.nz(t, .045, v * .5, 2800, 'bandpass');
  },
  chimta(t, v) { this.nz(t, .035, v * .16, 7500, 'highpass'); },
  tumbi(t, f, d) { // gezupfte Saite
    const a = SND.ac, o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
    o.type = 'square'; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + .025);
    lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.15, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(lp); lp.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + .02);
  },
  bass(t, f, d) {
    const a = SND.ac, o = a.createOscillator(), g = a.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .01); g.gain.setTargetAtTime(.0001, t + d * .6, d * .25);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + .25);
  },
  nz(t, d, v, f, type) {
    const a = SND.ac, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    s.buffer = SND.noiseBuf(); fl.type = type; fl.frequency.value = f; fl.Q.value = type === 'bandpass' ? 1.4 : .7;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    s.connect(fl); fl.connect(g); g.connect(this.out); s.start(t, Math.random() * .3); s.stop(t + d + .02);
  },
  startDrone() { // leiser Klangteppich wie eine Tanpura
    const a = SND.ac, g = a.createGain(), lp = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 650; g.gain.value = .045;
    lfo.frequency.value = .22; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    const os = [146.83, 220, 293.66].map((f, i) => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 5; o.connect(lp); o.start(); return o; });
    lp.connect(g); g.connect(this.out);
    this.drone = { os: os.concat([lfo]) };
  },
  stopDrone() {
    if (!this.drone) return;
    const t = SND.ac.currentTime + .4;
    this.drone.os.forEach(o => { try { o.stop(t); } catch (e) { /* egal */ } });
    this.drone = null;
  }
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
  rings.push({ x: l.x, y: l.y, t: 0, c: pi ? '#ffffff' : 'rgba(255,255,255,.6)' });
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
  rings.push({ x: cp.x, y: cp.y, t: 0, c: pi ? '#ffffff' : 'rgba(255,255,255,.6)' });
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
      burst(w.x, w.y, l.c1, 18); burst(w.x, w.y, l.c2, 10);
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
          if (p.v >= 5) burst(p.x, p.y, PEL_COL[p.ci], 7);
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

// ---------- 3D-Darstellung (three.js) ----------
let R3 = null;
const RS = 14, MAXR = 268, MAXS = 64, MAXP = 700, MAXFX = 600;
const COSK = [], SINK = [];
for (let k = 0; k <= RS; k++) { COSK.push(Math.cos(k / RS * TAU)); SINK.push(Math.sin(k / RS * TAU)); }
function canvasTex(c, rep) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function radialCanvas(inner, outer) {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  return c;
}
function init3D() {
  if (!THREE) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { return null; }
  renderer.setPixelRatio(DPR); renderer.setSize(W, H, false);
  const scene = new THREE.Scene(), BG = new THREE.Color('#15171c');
  scene.background = BG; scene.fog = new THREE.Fog(BG, 1200, 3200);
  const camera = new THREE.PerspectiveCamera(40, W / H, 10, 9000);
  scene.add(new THREE.HemisphereLight(0xe8eeff, 0x2a2633, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-420, 1000, -300); scene.add(sun);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Boden der Arena: dunkel mit Punkt-Raster, Mitte etwas heller
  const fc = document.createElement('canvas'); fc.width = fc.height = 256;
  const fg = fc.getContext('2d');
  fg.fillStyle = '#30343d'; fg.fillRect(0, 0, 256, 256);
  fg.fillStyle = '#3d424d'; for (const [x, y] of [[64, 64], [192, 64], [64, 192], [192, 192]]) { fg.beginPath(); fg.arc(x, y, 5, 0, TAU); fg.fill(); }
  fg.strokeStyle = 'rgba(255,255,255,.03)'; fg.lineWidth = 3; fg.strokeRect(0, 0, 256, 256);
  const ft = canvasTex(fc, true); ft.repeat.set(ARENA_R * 2 / 256, ARENA_R * 2 / 256); ft.anisotropy = aniso;
  const floorGeo = new THREE.CircleGeometry(ARENA_R, 160); floorGeo.rotateX(-Math.PI / 2);
  const fp = floorGeo.attributes.position, fcol = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const d = Math.hypot(fp.getX(i), fp.getZ(i)) / ARENA_R, v = 1 - .4 * Math.pow(d, 1.6); fcol[i * 3] = fcol[i * 3 + 1] = fcol[i * 3 + 2] = v; }
  floorGeo.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
  scene.add(new THREE.Mesh(floorGeo, new THREE.MeshLambertMaterial({ map: ft, vertexColors: true })));
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0e1014' }));
  outside.position.y = -3; scene.add(outside);
  // Rand: dunkle Mauer mit leuchtendem Streifen
  const wall = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R + 16, 18, 12, 220).rotateX(Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#3b4150', shininess: 40 }));
  wall.position.y = 8; scene.add(wall);
  const neon = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R + 16, 5, 8, 220).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3ee8ff' }));
  neon.position.y = 25; scene.add(neon);
  const glowGeo = new THREE.RingGeometry(ARENA_R - 110, ARENA_R + 4, 220, 1).rotateX(-Math.PI / 2);
  const gp = glowGeo.attributes.position, gcol = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) { const d = Math.hypot(gp.getX(i), gp.getZ(i)), on = d > ARENA_R - 50 ? 1 : 0; gcol[i * 3] = .05 * on; gcol[i * 3 + 1] = .4 * on; gcol[i * 3 + 2] = .5 * on; }
  glowGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.y = 1; scene.add(glow);

  // Futter: leuchtende Kugeln
  const pelMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhongMaterial({ shininess: 110, specular: 0x8a8a8a, emissive: 0x5a3a00 }), MAXP);
  pelMesh.frustumCulled = false; scene.add(pelMesh);
  const glowTex = canvasTex(radialCanvas('rgba(255,255,255,1)', 'rgba(255,255,255,0)'));
  const pelGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: '#ffb800', transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }), MAXP);
  pelGlow.frustumCulled = false; pelGlow.renderOrder = 1; scene.add(pelGlow);
  const pc0 = new THREE.Color();
  for (let i = 0; i < MAXP; i++) pelMesh.setColorAt(i, pc0.set(PEL_COL[0]));

  // Köpfe, Augen, Münder, Stacheln
  const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshPhongMaterial({ shininess: 80, specular: 0x555555 }), MAXS);
  const eyeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhongMaterial({ color: '#ffffff', shininess: 120, specular: 0x777777 }), MAXS * 2);
  const pupilMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshPhongMaterial({ color: '#14141c', shininess: 150, specular: 0xbbbbbb }), MAXS * 2);
  const mouthMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#3a0812' }), MAXS);
  const spikeGeo = new THREE.ConeGeometry(1, 1, 6); spikeGeo.translate(0, .5, 0);
  const spikeMesh = new THREE.InstancedMesh(spikeGeo, new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x444444 }), 500);
  const blobTex = canvasTex(radialCanvas('rgba(0,0,0,.75)', 'rgba(0,0,0,0)'));
  const headShadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }), MAXS);
  for (const m of [headMesh, eyeMesh, pupilMesh, mouthMesh, spikeMesh, headShadow]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  headShadow.renderOrder = 1;
  for (let i = 0; i < MAXS; i++) headMesh.setColorAt(i, pc0.set('#ffffff'));
  for (let i = 0; i < 500; i++) spikeMesh.setColorAt(i, pc0.set('#ffffff'));

  // Effekte: Teilchen und gefressene Stücke
  const fxMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshPhongMaterial({ shininess: 80, specular: 0x555555 }), MAXFX);
  fxMesh.frustumCulled = false; fxMesh.count = 0; scene.add(fxMesh);
  for (let i = 0; i < MAXFX; i++) fxMesh.setColorAt(i, pc0.set('#ffffff'));
  const ringPool = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false; m.position.y = 3; m.renderOrder = 2; scene.add(m); ringPool.push(m);
  }
  // Foto-Gesicht des Spielers: Bild, das immer zur Kamera schaut
  const faceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), faceMat);
  faceMesh.renderOrder = 20; faceMesh.visible = false; scene.add(faceMesh);

  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide });
  return {
    renderer, scene, camera, aniso, pelMesh, pelGlow, headMesh, eyeMesh, pupilMesh, mouthMesh, spikeMesh, headShadow,
    fxMesh, ringPool, faceMesh, faceMat, shadowMat, pool: [], skinTex: new Map(), faceTex: null, faceTexVer: -1,
    m4: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
    col: new THREE.Color(), tanH: Math.tan(20 * Math.PI / 180), dist: 1000
  };
}

// Röhren-Körper einer Schlange (Ringe entlang der Segmente)
class SnakeMesh {
  constructor() {
    const g = new THREE.BufferGeometry(), nv = MAXR * (RS + 1);
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    for (let i = 0; i < MAXR; i++) for (let k = 0; k <= RS; k++) { const o = (i * (RS + 1) + k) * 2; uv[o] = i * .09; uv[o + 1] = k / RS; }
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
    this.mat = new THREE.MeshPhongMaterial({ shininess: 55, specular: 0x3c3c3c });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
    const sg = new THREE.BufferGeometry(); this.spos = new Float32Array(MAXR * 6);
    const sidx = new Uint16Array((MAXR - 1) * 6);
    for (let i = 0, q = 0; i < MAXR - 1; i++) { const a = i * 2; sidx[q++] = a; sidx[q++] = a + 1; sidx[q++] = a + 2; sidx[q++] = a + 1; sidx[q++] = a + 3; sidx[q++] = a + 2; }
    sg.setIndex(new THREE.BufferAttribute(sidx, 1));
    this.sa = new THREE.BufferAttribute(this.spos, 3).setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('position', this.sa);
    this.sgeo = sg;
    this.shadow = new THREE.Mesh(sg, R3.shadowMat); this.shadow.frustumCulled = false; this.shadow.renderOrder = 1;
    this.owner = null; this.used = false; this.skinKey = '';
    R3.scene.add(this.mesh, this.shadow);
  }
}
function skinTex3(sk) {
  const key = sk.c[0] + sk.c[1] + sk.pat;
  let t = R3.skinTex.get(key);
  if (!t) { t = canvasTex(skinCanvas(sk), true); t.anisotropy = R3.aniso; R3.skinTex.set(key, t); }
  return t;
}
function segR3(s, i, n) { const tl = n - 1 - i; return tl < 9 ? s.r * (.3 + .7 * tl / 9) : s.r; }
function markRange(a, count) { if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, count); } a.needsUpdate = true; }
function updSnakeMesh(m, s) {
  const sg = s.segs, n = Math.min(sg.length, MAXR - 1), r = s.r, P = m.pos, N = m.nor, SP = m.spos;
  let tx = Math.cos(s.dir || 0), tz = Math.sin(s.dir || 0);
  for (let i = 0; i < n; i++) {
    const p = sg[i], a = sg[i > 0 ? i - 1 : 0], b = sg[i < n - 1 ? i + 1 : n - 1];
    let dx = a.x - b.x, dz = a.y - b.y; const L = Math.hypot(dx, dz);
    if (L > 1e-4) { dx /= L; dz /= L; tx = dx; tz = dz; } else { dx = tx; dz = tz; }
    const sx = -dz, sz = dx, ri = segR3(s, i, n);
    let o = i * (RS + 1) * 3;
    for (let k = 0; k <= RS; k++, o += 3) {
      const c = COSK[k], si = SINK[k], nx = sx * c, nz = sz * c;
      N[o] = nx; N[o + 1] = si; N[o + 2] = nz;
      P[o] = p.x + nx * ri; P[o + 1] = ri + si * ri; P[o + 2] = p.y + nz * ri;
    }
    const w = ri * 1.05, so = i * 6, ox = r * .32, oz = r * .5;
    SP[so] = p.x + sx * w + ox; SP[so + 1] = .7; SP[so + 2] = p.y + sz * w + oz;
    SP[so + 3] = p.x - sx * w + ox; SP[so + 4] = .7; SP[so + 5] = p.y - sz * w + oz;
  }
  // Schwanzspitze schließen
  const last = sg[n - 1], ri = segR3(s, n - 1, n), ex = last.x - tx * ri * .9, ez = last.y - tz * ri * .9;
  let o = n * (RS + 1) * 3;
  for (let k = 0; k <= RS; k++, o += 3) { N[o] = -tx; N[o + 1] = .2; N[o + 2] = -tz; P[o] = ex; P[o + 1] = ri; P[o + 2] = ez; }
  const rings = n + 1;
  m.geo.setDrawRange(0, (rings - 1) * RS * 6);
  markRange(m.pa, rings * (RS + 1) * 3); markRange(m.na, rings * (RS + 1) * 3);
  m.sgeo.setDrawRange(0, Math.max(0, n - 1) * 6);
  markRange(m.sa, n * 6);
}
function acquireMesh(s) {
  let m = R3.pool.find(x => !x.owner);
  if (!m) { m = new SnakeMesh(); R3.pool.push(m); }
  m.owner = s; s.m3 = m;
  return m;
}
// Gesichts-Texturen (Paket: 4 Bilder; Foto: 6 Mund-Stufen)
function faceTextures() {
  if (!face) return null;
  if (R3.faceTexVer === face.ver && R3.faceTex) return R3.faceTex;
  if (!face.imgs.every(imgOk)) return null;
  if (R3.faceTex) R3.faceTex.list.forEach(t => t.dispose());
  let list;
  if (face.type === 'pack') {
    list = face.imgs.map(im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R3.aniso; t.needsUpdate = true; return t; });
  } else {
    list = [0, .2, .4, .6, .8, 1].map(j => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.translate(128, 256 * .42);
      drawPhotoFace(g, face.imgs[0], 256 * .34, j, face.my, face.mw);
      return canvasTex(c);
    });
  }
  R3.faceTex = { type: face.type, list }; R3.faceTexVer = face.ver;
  return R3.faceTex;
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
function render3D(list) {
  const { renderer, scene, camera } = R3;
  // Kamera schräg von oben
  const tanH = R3.tanH, asp = W / H, short = Math.min(W, H) / cam.z;
  const d = asp < 1 ? short / (2 * tanH * asp) : short * .9 / (2 * tanH);
  const TILT = .6, h = d / Math.sqrt(1 + TILT * TILT), sw = cam.shake / cam.z;
  const sx = (Math.random() - .5) * sw, sz = (Math.random() - .5) * sw;
  camera.position.set(cam.x + sx, h, cam.y + h * TILT + sz);
  camera.lookAt(cam.x + sx, 0, cam.y + sz);
  scene.fog.near = d * .95; scene.fog.far = d * 2.9;
  R3.dist = d;
  const vr = d * 1.7, vr2 = vr * vr;
  const near = (x, y, extra) => { const dx = x - cam.x, dy = y - cam.y, e = vr + (extra || 0); return dx * dx + dy * dy < e * e; };

  // Futter
  const pm = R3.pelMesh, pg = R3.pelGlow, pa = pm.instanceMatrix.array, ga = pg.instanceMatrix.array, tp = clock * 4;
  let np = 0;
  for (const p of pellets) {
    if (np >= MAXP) break;
    const dx = p.x - cam.x, dy = p.y - cam.y;
    if (dx * dx + dy * dy > vr2) continue;
    const r = p.r * (1 + .08 * Math.sin(tp + p.ph)), bob = 3 + 2.5 * Math.sin(tp * .8 + p.ph);
    setUni(pa, np, p.x, r + bob, p.y, r);
    setUni(ga, np, p.x, 1.2, p.y, r * (p.v >= 5 ? 6 : 4.2));
    if (pm.userData.ci?.[np] !== p.ci) { (pm.userData.ci ||= [])[np] = p.ci; pm.setColorAt(np, R3.col.set(PEL_COL[p.ci])); pm.instanceColor.needsUpdate = true; }
    np++;
  }
  pm.count = pg.count = np; pm.instanceMatrix.needsUpdate = true; pg.instanceMatrix.needsUpdate = true;

  // Schlangen und abgebissene Stücke
  for (const m of R3.pool) m.used = false;
  const blink = () => false;
  const all = pieces.filter(p => p.segs.length).concat(list);
  for (const s of all) {
    let vis = false;
    for (let i = 0; i < s.segs.length; i += 4) if (near(s.segs[i].x, s.segs[i].y, s.r * 3)) { vis = true; break; }
    if (!vis) continue;
    const m = s.m3 && s.m3.owner === s ? s.m3 : acquireMesh(s);
    m.used = true;
    const key = s.skin.c[0] + s.skin.c[1] + s.skin.pat;
    if (m.skinKey !== key) { m.mat.map = skinTex3(s.skin); m.mat.needsUpdate = true; m.skinKey = key; }
    const glowP = s.protect > 0 ? .22 + .18 * Math.sin(clock * 14) : 0, hu = s.hurt > 0 ? s.hurt * 1.2 : 0;
    m.mat.emissive.setRGB(Math.max(hu, glowP), glowP, glowP);
    updSnakeMesh(m, s);
    m.mesh.visible = m.shadow.visible = true;
  }
  for (const m of R3.pool) if (!m.used) { m.mesh.visible = m.shadow.visible = false; if (m.owner) { m.owner.m3 = null; m.owner = null; } }

  // Köpfe
  const hm = R3.headMesh, em = R3.eyeMesh, pu = R3.pupilMesh, mo = R3.mouthMesh, hs = R3.headShadow, sp = R3.spikeMesh;
  let nh = 0, ne = 0, nsp = 0, faceSnake = null;
  for (const s of all) {
    if (s.isPiece || nh >= MAXS) {
      if (s.isPiece || !s.skin.spikes) continue;
    }
    const sg = s.segs, n = sg.length;
    if (s.skin.spikes && nsp < 470) {
      // Drachen-Flossen links und rechts am Rücken
      for (let i = 3; i < n - 6 && nsp < 470; i += 3) {
        const p = sg[i]; if (!near(p.x, p.y, 60)) continue;
        const ri = segR3(s, i, n), a = sg[i - 1], b = sg[i + 1];
        let dx = a.x - b.x, dz = a.y - b.y; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const yaw = -Math.atan2(dz, dx), sxv = -dz, szv = dx;
        for (const sd of [-1, 1]) {
          setFin(sp, nsp, p.x + sxv * sd * ri * .5, ri * 1.45, p.y + szv * sd * ri * .5, yaw, sd * .95, ri * .27, ri * 1.05);
          sp.setColorAt(nsp, R3.col.set(s.c2)); nsp++;
        }
      }
    }
    if (s.isPiece || nh >= MAXS) continue;
    const h0 = sg[0];
    if (!near(h0.x, h0.y, s.headR * 3) || blink(s)) continue;
    const R = s.headR, yaw = -s.dir, fx = Math.cos(s.dir), fz = Math.sin(s.dir), sxv = -fz, szv = fx;
    const bounce = 1 + .08 * s.jaw, hy = R * .75;
    setInst(hm, nh, h0.x, hy, h0.y, yaw, R * 1.18 * bounce, R * .9 * bounce, R * bounce);
    hm.setColorAt(nh, R3.col.set(s.head));
    setInst(hs, nh, h0.x + R * .3, 1, h0.y + R * .45, 0, R * 3, 1, R * 3);
    const photo = usesPack(s) || usesPhoto(s);
    if (photo) faceSnake = s;
    else {
      const jaw = Math.max(s.jaw, s.hungry * .6);
      for (const sd of [-1, 1]) {
        const ex = h0.x + fx * R * .5 + sxv * sd * R * .42, ez = h0.y + fz * R * .5 + szv * sd * R * .42, ey = hy + R * .52;
        setInst(em, ne, ex, ey, ez, yaw, R * .31, R * .31, R * .31);
        setInst(pu, ne, ex + fx * R * .2, ey + R * .06, ez + fz * R * .2, yaw, R * .17, R * .17, R * .17);
        ne++;
      }
      setInst(mo, nh, h0.x + fx * R * 1.02, hy - R * .08, h0.y + fz * R * 1.02, yaw, R * .2, R * (.04 + .34 * jaw), R * .46);
      if (s.isBoss) {
        // kleine Hörner für den Boss
        for (const sd of [-1, 1]) {
          setFin(sp, nsp, h0.x - fx * R * .15 + sxv * sd * R * .45, hy + R * .55, h0.y - fz * R * .15 + szv * sd * R * .45, yaw, sd * .55, R * .17, R * .75);
          sp.setColorAt(nsp, R3.col.set('#ffe3e8')); nsp++;
        }
      }
    }
    if (photo) setInst(mo, nh, 0, -999, 0, 0, .001, .001, .001);
    nh++;
  }
  hm.count = nh; hs.count = nh; mo.count = nh; em.count = pu.count = ne; sp.count = nsp;
  for (const m of [hm, hs, mo, em, pu, sp]) m.instanceMatrix.needsUpdate = true;
  if (hm.instanceColor) hm.instanceColor.needsUpdate = true;
  if (sp.instanceColor) sp.instanceColor.needsUpdate = true;

  // Foto-Gesicht
  const fm = R3.faceMesh;
  fm.visible = false;
  if (faceSnake) {
    const ft = faceTextures(), s = faceSnake;
    if (ft) {
      const R = s.headR, open = Math.max(s.jaw, s.hungry) > .45, bounce = 1 + .07 * s.jaw;
      let tex, S, fl = 1, vt = 1;
      if (ft.type === 'pack') {
        const side = ft.list.length >= 4 && s.view === 1;
        tex = ft.list[(side ? 2 : 0) + (open ? 1 : 0)]; S = R * 4.2; fl = side ? s.flip : 1; vt = Math.max(.06, s.vt);
      } else {
        const j = Math.max(s.jaw, s.hungry * .6);
        tex = ft.list[Math.min(5, Math.round(j * 5))]; S = R * 2.55;
      }
      if (R3.faceMat.map !== tex) { R3.faceMat.map = tex; R3.faceMat.needsUpdate = true; }
      const camUp = R3.v.set(0, 1, 0).applyQuaternion(camera.quaternion).clone();
      const toCam = R3.s.copy(camera.position).sub(new THREE.Vector3(s.x, R * 1.2, s.y)).normalize().clone();
      fm.position.set(s.x, R * 1.2, s.y).addScaledVector(camUp, -S * .08 * bounce).addScaledVector(toCam, R * 1.4);
      fm.quaternion.copy(camera.quaternion);
      fm.scale.set(S * fl * vt * bounce, S * bounce, 1);
      fm.visible = true;
    }
  }

  // Effekte
  const fxm = R3.fxMesh;
  let nf = 0;
  for (const b of bites) {
    if (nf >= MAXFX) break;
    const tg = biteTarget(b), e = b.t * b.t, x = b.x + (tg.x - b.x) * e, y = b.y + (tg.y - b.y) * e, r = b.r * (1 - b.t * .75);
    if (!near(x, y, 50)) continue;
    setInst(fxm, nf, x, r + 4 + e * 20, y, 0, r, r, r); fxm.setColorAt(nf, R3.col.set(b.col)); nf++;
  }
  for (const p of parts) {
    if (nf >= MAXFX) break;
    const r = p.r * (1 - p.t / p.life); if (r <= .3 || !near(p.x, p.y, 50)) continue;
    setInst(fxm, nf, p.x, p.h, p.y, 0, r, r, r); fxm.setColorAt(nf, R3.col.set(p.col)); nf++;
  }
  fxm.count = nf; fxm.instanceMatrix.needsUpdate = true; if (fxm.instanceColor) fxm.instanceColor.needsUpdate = true;
  R3.ringPool.forEach((m, i) => {
    const r = rings[i];
    if (!r) { m.visible = false; return; }
    const sc = 20 + r.t * 170;
    m.visible = true; m.position.x = r.x; m.position.z = r.y; m.scale.set(sc, 1, sc); m.material.opacity = (1 - r.t) * .9;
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
  if (!groundPat) { groundPat = tile('#30343d', 'rgba(255,255,255,.07)'); outPat = tile('#15171c', 'rgba(255,255,255,.03)'); }
  const z = cam.z, sx = (Math.random() - .5) * cam.shake, sy = (Math.random() - .5) * cam.shake;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z + sx), DPR * (H / 2 - cam.y * z + sy));
  const hw = W / 2 / z + 90, hh = H / 2 / z + 90;
  view.x0 = cam.x - hw; view.x1 = cam.x + hw; view.y0 = cam.y - hh; view.y1 = cam.y + hh;
  ctx.fillStyle = outPat; ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  ctx.fillStyle = groundPat; ctx.beginPath(); ctx.arc(0, 0, ARENA_R, 0, TAU); ctx.fill();
  ctx.lineWidth = 30; ctx.strokeStyle = '#3b4150'; ctx.beginPath(); ctx.arc(0, 0, ARENA_R + 16, 0, TAU); ctx.stroke();
  ctx.lineWidth = 8; ctx.strokeStyle = '#3ee8ff'; ctx.stroke();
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
  for (const p of parts) { const r = p.r * (1 - p.t / p.life); if (r > .3) ctx.drawImage(p.spr, p.x - r, p.y - r, r * 2, r * 2); }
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
  let y = P.y - R * P.k * (pack ? 2.05 : R3 ? 1.35 : 1.12) - fs * .25;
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
  ctx.fillStyle = 'rgba(10,14,22,.55)'; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(62,232,255,.7)'; ctx.lineWidth = 2; ctx.stroke();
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
$('#tVibe').onclick = () => { save.vibe = !save.vibe; persist(); refreshMenu(); vib(30); };
$('#btnPlay').onclick = startGame;
$('#btnNext').onclick = startGame;
$('#btnMenu').onclick = () => { SND.click(); toMenu(); };
$('#pauseBtn').onclick = togglePause;
$('#btnResume').onclick = togglePause;
$('#btnQuit').onclick = () => { SND.click(); toMenu(); };

// ---------- Vorschau-Köpfe (Menü und Gesichts-Seite) ----------
const pv = { headR: 10, jaw: 0, hungry: 0, view: 0, flip: 1, vt: 1, dir: Math.PI / 2, isPlayer: true, isBoss: false, s1: null, dark: null, face: null, noBall: true };
function drawPreview(canvas, t, fc) {
  const css = canvas.clientWidth || 140, px = Math.round(css * Math.min(devicePixelRatio || 1, 2));
  if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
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
let last = performance.now(), hudT = 0, perfAcc = 0, perfN = 0;
const menuFaceCv = $('#menuFace'), facePrevCv = $('#facePrev');
function frame(now) {
  requestAnimationFrame(frame);
  let rdt = (now - last) / 1000; last = now;
  if (!(rdt > 0)) rdt = 1 / 60;
  rdt = Math.min(rdt, 1 / 20);
  clock += rdt;
  if (state === 'menu' || state === 'play' || state === 'end') step(rdt);
  render();
  if (state === 'menu') drawPreview(menuFaceCv, clock, face);
  if (faceScreenOn) drawPreview(facePrevCv, clock, ED.on ? edFace : face);
  hudT -= rdt;
  if (hudT <= 0 && (state === 'play' || state === 'end')) { hudT = .2; updateHud(); }
  perfAcc += rdt; perfN++;
  if (perfN >= 120) {
    const avg = perfAcc / perfN; perfAcc = 0; perfN = 0;
    if (avg > 1 / 40 && dprCap > 1 && !document.hidden) { dprCap = Math.max(1, dprCap - .5); resize(); }
  }
}
resize();
R3 = init3D();
if (!R3) $('#gl').style.display = 'none';
startWorld(false);
refreshMenu();
requestAnimationFrame(frame);

// Offline-Fähigkeit nur auf der echten Seite (GitHub Pages)
if ('serviceWorker' in navigator && /github\.io$/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
