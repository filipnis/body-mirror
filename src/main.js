// Jumpy Friends: a movement game. Camera -> pose -> animal character -> games.
import * as THREE from '../lib/three.module.js';
import { Tracker } from './tracker.js';
import { Motion } from './motion.js';
import { Character, SPECIES, SPECIES_ORDER, ACCESSORIES } from './characters.js';
import { createStage, Worlds } from './worlds.js';
import { UI, banner } from './ui.js';
import { Effects } from './games/common.js';
import { StarCatcher } from './games/stars.js';
import { Goalkeeper } from './games/keeper.js';
import { Dodge } from './games/dodge.js';
import { Progress, GAMES, BADGES } from './progress.js';
import { sfx, playMusic, setMusic, musicEnabled, initAudio, audioReady } from './audio.js';
import { makeSimulator } from './sim.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const settings = Object.assign({ quality: 'full', preview: true, camera: '' }, JSON.parse(localStorage.getItem('jf-settings') || '{}'));
const saveSettings = () => localStorage.setItem('jf-settings', JSON.stringify(settings));

// ---------- core objects ----------
const stage = createStage($('scene'));
const worlds = new Worlds(stage);
const progress = new Progress();
const tracker = new Tracker();
const motion = new Motion();
const ui = new UI($('ui'));
const effects = new Effects(stage.scene);
let character = new Character(progress.isUnlocked(progress.d.character) ? progress.d.character : 'puppy',
  progress.accessoryUnlocked(progress.d.accessory) ? progress.d.accessory : 'none');
stage.scene.add(character.root);

const app = { stage, worlds, tracker, motion, effects, ui, progress, get character() { return character; } };
window.__app = app; // handy for testing

// What happens when the player misses: shake, red flash, big title, sad sound, the character staggers
app.onMiss = (label) => {
  stage.shake(0.14, 0.55);
  const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  banner(label, 'bad', 1300);
  sfx('fail');
  character.hurt();
  const hearts = document.querySelector('#hud .hearts');
  if (hearts) {
    hearts.classList.remove('hit'); void hearts.offsetWidth; hearts.classList.add('hit');
    const r = hearts.getBoundingClientRect();
    const b = document.createElement('div'); b.className = 'broken-heart'; b.textContent = '💔';
    b.style.left = `${r.right - r.width / 6}px`; b.style.top = `${r.top + r.height / 2}px`;
    $('fx').appendChild(b); setTimeout(() => b.remove(), 1400);
  }
};
motion.onJump = () => { progress.countJump(); };
motion.onSquat = () => { progress.countSquat(); };

// ---------- camera preview (corner) ----------
const preview = $('preview');
preview.appendChild(tracker.video);
const setPreview = (mode) => { preview.className = tracker.simulate ? 'hidden' : mode; };

// ---------- state machine ----------
let screen = null; // { name, update(dt), exit() }
function go(next, ...args) {
  screen?.exit?.(next);
  screen = SCREENS[next](...args);
  screen.name = next;
}

const SCREENS = {
  loading() {
    ui.show(`<div class="center-card"><h1 class="logo">Jumpy Friends</h1><p id="load-msg">Getting ready…</p></div>`, {}, { cursors: false });
    worlds.show('garden');
    setPreview('hidden');
    return {};
  },

  cameraError(msg) {
    ui.show(`<div class="center-card"><h1 class="logo small">Jumpy Friends</h1><p>${msg}</p>
      <button class="hbtn" data-act="retry">Try again</button> <button class="hbtn ghost" data-act="settings">Settings</button></div>`,
    { retry: () => boot(), settings: () => go('settings', 'cameraError') }, { cursors: false });
    return {};
  },

  title() {
    worlds.show('garden'); playMusic('garden');
    setPreview('corner');
    ui.show(`<div class="title-wrap"><h1 class="logo">Jumpy Friends</h1>
      <div class="hint big-hint"><span class="wave">🙌</span> Raise both hands to start!</div>
      <div class="hint small">or press any key</div>
      ${audioReady() ? '' : '<div class="hint tiny">Click once to turn on sound</div>'}</div>`, {}, { cursors: false });
    let held = 0;
    const onKey = (e) => { if (!['Shift', 'Control', 'Alt', 'Meta', 'Escape'].includes(e.key)) go('calibrate'); };
    window.addEventListener('keydown', onKey);
    return {
      update(dt) { held = motion.handsUp ? held + dt : 0; if (held > 0.6) { sfx('select'); go('calibrate'); } },
      exit() { window.removeEventListener('keydown', onKey); },
    };
  },

  calibrate() {
    setPreview('big');
    ui.show(`<div class="calib"><h2 id="calib-msg">Stand back so I can see you from head to toes</h2>
      <div class="meter"><div id="calib-bar"></div></div><div class="hint small">Press Enter to skip</div></div>`, {}, { cursors: false, back: () => go('menu') });
    let ok = 0;
    const onKey = (e) => { if (e.key === 'Enter') go('menu'); };
    window.addEventListener('keydown', onKey);
    return {
      update(dt) {
        const msg = $('calib-msg');
        if (!motion.present) { ok = 0; msg.textContent = 'Step in front of the camera'; }
        else if (!motion.visibleFull) { ok = Math.max(0, ok - dt); msg.textContent = 'Step back a little so I can see your feet'; }
        else { ok += dt; msg.textContent = 'Great! Stand still…'; }
        $('calib-bar').style.width = `${Math.min(100, (ok / 1.5) * 100)}%`;
        if (ok > 1.5) { motion.reset(); sfx('star'); banner('Hello! 👋', 'hello'); go('menu'); }
      },
      exit() { window.removeEventListener('keydown', onKey); },
    };
  },

  menu() {
    worlds.show('garden'); playMusic('garden');
    setPreview(settings.preview ? 'corner' : 'hidden');
    const card = (id) => {
      const g = GAMES[id], st = progress.d.bestStars[id] ?? 0;
      return `<div class="hbtn side game-card ${id}" data-act="play" data-arg="${id}"><div class="icon">${g.icon}</div><div><div class="name">${g.name}</div>
        <div class="stars">${'★'.repeat(st)}<span>${'★'.repeat(3 - st)}</span></div></div></div>`;
    };
    ui.show(`<div class="menu">
      <div class="total">⭐ ${progress.d.totalStars}</div>
      <div class="col left">${card('stars')}${card('keeper')}${card('dodge')}</div>
      <div class="col right">
        <div class="hbtn side" data-act="chars"><div class="icon">🐾</div><div class="name">Characters</div></div>
        <div class="hbtn side" data-act="trophies"><div class="icon">🏆</div><div class="name">Trophies</div></div>
      </div>
      <div class="hbtn gear" data-act="settings">⚙️</div>
      <div class="hint menu-hint">Point a hand at a button and hold it there</div></div>`,
    { play: (id) => go('countdown', id), chars: () => go('characters'), trophies: () => go('trophies'), settings: () => go('settings', 'menu') },
    { back: () => go('title') });
    return {};
  },

  characters() {
    worlds.show('garden'); playMusic('garden');
    const species = SPECIES_ORDER.map((id) => {
      const s = SPECIES[id], open = progress.isUnlocked(id);
      return `<div class="hbtn char ${open ? '' : 'locked'} ${character.species === id ? 'sel' : ''}" data-act="pick" data-arg="${id}">
        ${open ? s.name : `<span>🔒 ${s.name}</span><small>${s.stars} ⭐ needed</small>`}</div>`;
    });
    const acc = Object.entries(ACCESSORIES).map(([id, a]) => {
      const open = progress.accessoryUnlocked(id);
      return `<div class="hbtn acc ${open ? '' : 'locked'} ${character.accessory === id ? 'sel' : ''}" data-act="acc" data-arg="${id}" title="${open ? '' : BADGES[a.badge].desc}">
        ${open ? a.name : `🔒 ${a.name}`}</div>`;
    });
    ui.show(`<div class="chars">
      <div class="acc-row">${acc.join('')}</div>
      <div class="col left">${species.slice(0, 4).join('')}</div>
      <div class="col right">${species.slice(4).join('')}<div class="hbtn char done" data-act="back">✔ Done</div></div></div>`,
    {
      pick: (id) => { swapCharacter(id, character.accessory); go('characters'); },
      acc: (id) => { swapCharacter(character.species, id); go('characters'); },
      back: () => go('menu'),
    }, { back: () => go('menu') });
    return {};
  },

  trophies() {
    worlds.show('garden');
    const s = progress.d.stats;
    const items = Object.entries(BADGES).map(([id, b]) => `<div class="badge ${progress.d.badges[id] ? 'got' : ''}"><div class="bi">${b.icon}</div><div class="bn">${b.name}</div><div class="bd">${b.desc}</div></div>`).join('');
    ui.show(`<div class="trophies"><h2>Trophies</h2><div class="badges">${items}</div>
      <div class="stats">🦘 ${s.jumps} jumps · 🐸 ${s.squats} squats · ⭐ ${s.catches} stars · 🧤 ${s.blocks} saves · 🐒 ${s.dodges} dodges · ⏱️ ${Math.round(s.activeSec / 60)} min moving</div></div>
      <div class="hbtn back" data-act="back">✔ Done</div>`, { back: () => go('menu') }, { back: () => go('menu') });
    return {};
  },

  settings(from) {
    worlds.show('garden');
    const render = async () => {
      const cams = await tracker.listCameras().catch(() => []);
      ui.show(`<div class="settings"><h2>Settings</h2>
        <label>Camera <select id="s-cam"><option value="">Default</option>${cams.map((c, i) => `<option value="${c.deviceId}" ${settings.camera === c.deviceId ? 'selected' : ''}>${c.label || `Camera ${i + 1}`}</option>`).join('')}</select></label>
        <label>Tracking <select id="s-q"><option value="full" ${settings.quality === 'full' ? 'selected' : ''}>Accurate (laptop)</option><option value="lite" ${settings.quality === 'lite' ? 'selected' : ''}>Fast (older computers)</option></select></label>
        <label><input type="checkbox" id="s-music" ${musicEnabled() ? 'checked' : ''}> Music</label>
        <label><input type="checkbox" id="s-prev" ${settings.preview ? 'checked' : ''}> Show camera picture in the corner</label>
        <label><input type="checkbox" id="s-glow" ${settings.glow !== false ? 'checked' : ''}> Glow effects (turn off if slow)</label>
        <p class="small">Tracking speed: ${tracker.fps} frames per second</p>
        <div class="row"><button class="hbtn" data-act="back">✔ Done</button> <button class="hbtn ghost" data-act="reset">Reset progress</button></div>
        <p class="small">Keyboard: arrows and Enter to choose, Esc to go back or pause.</p></div>`,
      {
        back: () => go(from === 'cameraError' ? 'title' : from || 'menu'),
        reset: (_, el) => {
          if (el.dataset.sure) { progress.reset(); swapCharacter('puppy', 'none'); banner('Progress reset'); go('menu'); }
          else { el.dataset.sure = '1'; el.firstChild.textContent = 'Press again to erase all progress'; }
        },
      }, { back: () => go(from || 'menu') });
      $('s-cam').onchange = async (e) => { settings.camera = e.target.value; saveSettings(); try { await tracker.startCamera(settings.camera); } catch (err) { banner(`Camera: ${err.message}`); } };
      $('s-q').onchange = async (e) => { settings.quality = e.target.value; saveSettings(); banner('Loading…'); await tracker.loadModel(settings.quality); banner('Done'); };
      $('s-music').onchange = (e) => setMusic(e.target.checked);
      $('s-prev').onchange = (e) => { settings.preview = e.target.checked; saveSettings(); };
      $('s-glow').onchange = (e) => { settings.glow = e.target.checked; saveSettings(); stage.setBloom(settings.glow); };
    };
    render();
    return {};
  },

  countdown(gameId) {
    const g = GAMES[gameId];
    worlds.show(g.world); playMusic(g.world);
    setPreview(settings.preview ? 'corner' : 'hidden');
    ui.show(`<div class="intro"><div class="icon">${g.icon}</div><h2>${g.name}</h2><p>${g.how}</p><div class="count" id="count"></div></div>`, {}, { cursors: false, back: () => go('menu') });
    let t = 0, shown = 0;
    return {
      update(dt) {
        t += dt;
        const n = 3 - Math.floor((t - 2.5));
        if (t > 2.5 && n !== shown && n >= 1) { shown = n; $('count').textContent = n; sfx('count'); }
        if (t > 5.5) { sfx('go'); banner('Go!', 'go', 800); go('play', gameId); }
      },
    };
  },

  play(gameId, existing) {
    worlds.show(GAMES[gameId].world); playMusic(GAMES[gameId].world);
    const level = progress.level(gameId);
    const game = existing || (gameId === 'stars' ? new StarCatcher(app, level) : gameId === 'keeper' ? new Goalkeeper(app, level) : new Dodge(app, level));
    ui.show('<div class="hud" id="hud"></div><div class="hint pause-hint">🙌 Both hands up to pause</div>', {}, { cursors: false, back: () => go('pause', game, gameId) });
    if (existing) banner('Go!', 'go', 700);
    let up = 0, away = 0, last = '';
    return {
      game,
      update(dt) {
        if (motion.present) { progress.addActive(dt); away = 0; } else away += dt;
        up = motion.handsUp ? up + dt : 0;
        if (up > 1.0 || away > 2.5) { go('pause', game, gameId); return; }
        game.update(dt);
        const h = game.hud();
        if (h !== last) { $('hud').innerHTML = h; last = h; }
        if (game.over) {
          const r = game.result(gameId);
          go('results', r, progress.finishRound(r));
        }
      },
      // keep the game while paused, clean it up otherwise
      exit(next) { if (next !== 'pause') game.dispose(); },
    };
  },

  pause(game, gameId) {
    sfx('pause');
    ui.show(`<div class="center-card pause"><h2>Paused</h2>
      ${motion.present ? '' : '<p>Come back in front of the camera!</p>'}
      </div><div class="hbtn side-btn left" data-act="go">▶ Keep playing</div><div class="hbtn side-btn right ghost" data-act="quit">🏠 Menu</div>`,
    {
      go: () => go('play', gameId, game),
      quit: () => { game.dispose(); go('menu'); },
    }, { back: () => go('play', gameId, game) });
    return {};
  },

  results(r, summary) {
    const g = GAMES[r.game];
    if (r.stars >= 2) effects.confetti(r.stars === 3 ? 200 : 100);
    sfx('fanfare');
    const best = progress.d.best[r.game];
    const badgeHtml = summary.badges.map((id) => `<div class="new-badge">${BADGES[id].icon} ${BADGES[id].name}</div>`).join('');
    const unlockHtml = [
      ...summary.unlocked.map((id) => `<div class="new-badge unlock">🎁 New friend: ${SPECIES[id].name}!</div>`),
      ...summary.accUnlocked.map((id) => `<div class="new-badge unlock">🎁 New: ${ACCESSORIES[id].name}!</div>`),
    ].join('');
    ui.show(`<div class="results"><h2>${r.stars === 3 ? 'Amazing!' : r.stars === 2 ? 'Great job!' : r.stars === 1 ? 'Well done!' : 'Good try!'}</h2>
      <div class="big-stars">${[0, 1, 2].map((i) => `<span class="s ${i < r.stars ? 'on' : ''}" style="animation-delay:${0.4 + i * 0.45}s">★</span>`).join('')}</div>
      <div class="res-score">${r.score} points ${summary.newBest ? '<span class="nb">New best!</span>' : `<span class="small">Best: ${best}</span>`}</div>
      <div class="news">${badgeHtml}${unlockHtml}</div>
      </div><div class="hbtn side-btn left" data-act="again">🔁 Play again</div><div class="hbtn side-btn right ghost" data-act="menu">🏠 Menu</div>`,
    { again: () => go('countdown', r.game), menu: () => go('menu') }, { back: () => go('menu') });
    for (let i = 0; i < r.stars; i++) setTimeout(() => sfx('star'), 400 + i * 450);
    if (summary.badges.length || summary.unlocked.length) setTimeout(() => sfx('badge'), 1900);
    void g;
    return {};
  },
};

function swapCharacter(species, accessory) {
  character.setSpecies(species, accessory);
  progress.d.character = species; progress.d.accessory = accessory; progress.save();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (tracker.update(now)) motion.update(tracker.body);
  const x = THREE.MathUtils.clamp((motion.hipX - 0.5) * 6, -2.6, 2.6);
  character.pose(motion.present ? tracker.body : null, { lift: motion.lift, x: motion.present ? x : character.root.position.x * 0.98 });
  character.animate(dt);
  screen?.update?.(dt);
  ui.update(dt, motion.cursors);
  effects.update(dt);
  worlds.update(dt);
  stage.render(dt);
}

// ---------- start up ----------
async function boot() {
  go('loading');
  stage.setBloom(settings.glow !== false);
  if ('serviceWorker' in navigator && !params.has('nosw')) navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e));
  if (params.has('sim')) {
    tracker.simulate = makeSimulator();
    window.__sim = tracker.simulate;
    go('title');
    return;
  }
  try {
    $('load-msg').textContent = 'Loading the body tracker…';
    if (!tracker.landmarker || tracker.quality !== settings.quality) await tracker.loadModel(settings.quality);
    $('load-msg').textContent = 'Starting the camera…';
    try { await tracker.startCamera(settings.camera || undefined); }
    catch (e) { if (settings.camera) { settings.camera = ''; saveSettings(); await tracker.startCamera(); } else throw e; }
    go('title');
  } catch (e) {
    console.error(e);
    go('cameraError', e.name === 'NotAllowedError'
      ? 'The camera is blocked. Click the camera icon in the address bar, allow the camera, then try again.'
      : e.name === 'NotFoundError' ? 'No camera found. Plug in a webcam and try again.' : `Something went wrong: ${e.message}`);
  }
}
requestAnimationFrame(frame);
boot();
window.addEventListener('pointerdown', () => initAudio(), { once: true });
// test hooks
window.__go = (...a) => go(...a);
window.__screen = () => screen;
