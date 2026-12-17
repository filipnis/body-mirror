// All sounds and music are made on the fly with the Web Audio API, so nothing has to be downloaded.
let ctx = null, master = null, musicGain = null, sfxGain = null;
let musicOn = JSON.parse(localStorage.getItem('jf-music') ?? 'true');

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  sfxGain = ctx.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(master);
  musicGain = ctx.createGain(); musicGain.gain.value = musicOn ? 0.22 : 0; musicGain.connect(master);
  ctx.resume?.();
}
export const audioReady = () => ctx && ctx.state === 'running';
// Browsers only allow sound after a click or key press (installed apps usually are allowed straight away)
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => initAudio(), { capture: true });

export function setMusic(on) {
  musicOn = on; localStorage.setItem('jf-music', JSON.stringify(on));
  if (musicGain) musicGain.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.2);
}
export const musicEnabled = () => musicOn;

function tone(freq, start, dur, { type = 'sine', vol = 0.3, slide = 0, out = sfxGain, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), start + dur);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g); g.connect(out);
  o.start(start); o.stop(start + dur + 0.05);
}
let noiseBuf = null;
function noise(start, dur, { vol = 0.2, freq = 1200, q = 1, sweep = 1, out = sfxGain } = {}) {
  noiseBuf ??= (() => { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(freq, start); if (sweep !== 1) f.frequency.exponentialRampToValueAtTime(freq * sweep, start + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, start); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  s.connect(f); f.connect(g); g.connect(out);
  s.start(start); s.stop(start + dur);
}

const SFX = {
  catch(t) { tone(660, t, 0.12, { type: 'triangle', slide: 2 }); tone(1320, t + 0.06, 0.15, { type: 'sine', vol: 0.15 }); },
  gold(t) { [880, 1109, 1319, 1760].forEach((f, i) => tone(f, t + i * 0.05, 0.25, { type: 'triangle', vol: 0.2 })); },
  block(t) { noise(t, 0.08, { vol: 0.5, freq: 300, q: 0.8 }); tone(523, t + 0.02, 0.2, { type: 'triangle', vol: 0.25 }); tone(784, t + 0.08, 0.2, { type: 'triangle', vol: 0.2 }); },
  miss(t) { tone(330, t, 0.25, { type: 'sine', slide: 0.6, vol: 0.3 }); tone(220, t + 0.15, 0.3, { type: 'sine', slide: 0.7, vol: 0.25 }); },
  fail(t) {
    // sad trombone "wah wah"
    [392, 370, 349, 330].forEach((f, i) => tone(f, t + i * 0.28, i === 3 ? 0.7 : 0.26, { type: 'sawtooth', vol: 0.09, slide: i === 3 ? 0.85 : 1 }));
    noise(t, 0.15, { vol: 0.35, freq: 180, q: 0.7 });
  },
  bonk(t) { tone(180, t, 0.2, { type: 'square', slide: 0.5, vol: 0.15 }); noise(t, 0.1, { vol: 0.3, freq: 500 }); },
  whoosh(t) { noise(t, 0.4, { vol: 0.18, freq: 400, q: 2, sweep: 4 }); },
  throw(t) { noise(t, 0.25, { vol: 0.12, freq: 800, q: 3, sweep: 2.5 }); },
  dodge(t) { tone(587, t, 0.1, { type: 'triangle', vol: 0.2 }); tone(880, t + 0.07, 0.14, { type: 'triangle', vol: 0.2 }); },
  tick(t) { tone(1200, t, 0.03, { type: 'sine', vol: 0.06 }); },
  select(t) { tone(523, t, 0.1, { type: 'triangle', vol: 0.25 }); tone(784, t + 0.08, 0.18, { type: 'triangle', vol: 0.25 }); },
  count(t) { tone(660, t, 0.18, { type: 'square', vol: 0.08 }); },
  go(t) { tone(1320, t, 0.4, { type: 'square', vol: 0.08 }); },
  star(t) { [1047, 1319, 1568].forEach((f, i) => tone(f, t + i * 0.06, 0.4, { type: 'triangle', vol: 0.18 })); },
  fanfare(t) { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, i === 5 ? 0.6 : 0.16, { type: 'triangle', vol: 0.22 })); },
  badge(t) { [1568, 1976, 2349, 3136].forEach((f, i) => tone(f, t + i * 0.07, 0.3, { type: 'sine', vol: 0.14 })); noise(t, 0.4, { vol: 0.05, freq: 6000, q: 0.5 }); },
  jump(t) { tone(300, t, 0.15, { type: 'sine', slide: 2.2, vol: 0.12 }); },
  pause(t) { tone(700, t, 0.12, { type: 'triangle', vol: 0.2 }); tone(500, t + 0.1, 0.18, { type: 'triangle', vol: 0.2 }); },
};
export function sfx(name) {
  if (!audioReady()) return;
  SFX[name]?.(ctx.currentTime + 0.01);
}

// ---------- background music: a cheerful generated tune per world ----------
const SONGS = {
  garden: { bpm: 100, root: 60, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'triangle' },
  park:   { bpm: 124, root: 62, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]], lead: 'square' },
  jungle: { bpm: 112, root: 57, scale: [0, 3, 5, 7, 10], chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2]], lead: 'triangle' },
};
let seq = null;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function playMusic(name) {
  if (!ctx) { pendingSong = name; return; }
  if (seq?.name === name) return;
  stopMusic();
  const song = SONGS[name]; if (!song) return;
  const beat = 60 / song.bpm / 2; // eighth notes
  let step = 0, next = ctx.currentTime + 0.1;
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  const melody = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 || rand() > 0.5 ? song.scale[Math.floor(rand() * 5)] + (rand() > 0.7 ? 12 : 0) : null));
  const id = setInterval(() => {
    while (next < ctx.currentTime + 0.25) {
      const bar = Math.floor(step / 8) % 4;
      const ch = song.chords[bar];
      if (step % 8 === 0) ch.forEach((n) => tone(midi(song.root - 12 + n), next, beat * 7.5, { type: 'sine', vol: 0.05, out: musicGain, attack: 0.08 }));
      if (step % 4 === 0) tone(midi(song.root - 24 + ch[0]), next, beat * 1.8, { type: 'triangle', vol: 0.16, out: musicGain });
      if (step % 4 === 2) tone(midi(song.root - 24 + ch[2] - 12), next, beat * 1.2, { type: 'triangle', vol: 0.1, out: musicGain });
      const m = melody[step % 32];
      if (m !== null) tone(midi(song.root + m), next, beat * 0.9, { type: song.lead, vol: song.lead === 'square' ? 0.035 : 0.08, out: musicGain });
      if (step % 2 === 1) noise(next, 0.04, { vol: 0.025, freq: 8000, q: 0.7, out: musicGain });
      next += beat; step++;
    }
  }, 60);
  seq = { name, id };
}
let pendingSong = null;
export function stopMusic() { if (seq) clearInterval(seq.id); seq = null; }
// start a song that was requested before sound was allowed
setInterval(() => { if (pendingSong && ctx) { const s = pendingSong; pendingSong = null; playMusic(s); } }, 500);
