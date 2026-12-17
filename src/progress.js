// Scores, stars, badges and unlocks. Saved only on this computer (localStorage).
import { SPECIES, ACCESSORIES } from './characters.js';

const KEY = 'jumpyFriends.v1';
const today = () => new Date().toISOString().slice(0, 10);

export const GAMES = {
  stars:  { name: 'Star Catcher', world: 'garden', icon: '⭐', how: 'Touch the stars! Jump for high ones, squat for low ones.' },
  keeper: { name: 'Goalkeeper',   world: 'park',   icon: '⚽', how: 'Stop the balls! Blue balls with your hands, orange balls with your feet.' },
  dodge:  { name: 'Dodge',        world: 'jungle', icon: '🌴', how: 'Duck under branches, jump over logs, and lean away from walls!' },
};

export const BADGES = {
  firstRound: { icon: '🎉', name: 'First game',      desc: 'Finish your first game' },
  threeStars: { icon: '🌟', name: 'Superstar',        desc: 'Get 3 stars in a game' },
  stars10:    { icon: '✨', name: 'Star collector',   desc: 'Earn 10 stars in total' },
  allGames:   { icon: '🎮', name: 'Explorer',         desc: 'Play all three games' },
  catcher30:  { icon: '⭐', name: 'Star grabber',     desc: 'Catch 30 stars in one game' },
  keeper20:   { icon: '🧤', name: 'Super keeper',     desc: 'Stop 20 balls in one game' },
  dodger20:   { icon: '🐒', name: 'Jungle ninja',     desc: 'Dodge 20 things in one game' },
  perfect:    { icon: '👑', name: 'Perfect!',         desc: 'Finish Goalkeeper or Dodge without losing a heart' },
  combo10:    { icon: '🔥', name: 'On fire',          desc: 'Get 10 in a row' },
  jumps100:   { icon: '🦘', name: 'Kangaroo',         desc: 'Jump 100 times' },
  squats50:   { icon: '🐸', name: 'Froggy',           desc: 'Squat 50 times' },
  rounds10:   { icon: '🏅', name: 'Keep going',       desc: 'Play 10 games' },
  streak3:    { icon: '📅', name: 'Three days',       desc: 'Play on 3 days in a row' },
  active30:   { icon: '💪', name: 'Strong body',      desc: 'Move for 30 minutes in total' },
};

const fresh = () => ({
  totalStars: 0,
  best: {}, bestStars: {}, level: {},
  badges: {},
  stats: { jumps: 0, squats: 0, catches: 0, blocks: 0, dodges: 0, rounds: 0, activeSec: 0, days: [] },
  character: 'puppy', accessory: 'none',
});

export class Progress {
  constructor() {
    try { this.d = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
    catch { this.d = fresh(); }
    this.d.stats = Object.assign(fresh().stats, this.d.stats);
    this.newBadges = [];
  }
  save() { localStorage.setItem(KEY, JSON.stringify(this.d)); }
  reset() { this.d = fresh(); this.save(); }

  level(game) { return this.d.level[game] ?? (game === 'keeper' ? 1.2 : 1); }
  isUnlocked(species) { return this.d.totalStars >= SPECIES[species].stars; }
  accessoryUnlocked(id) { const b = ACCESSORIES[id].badge; return !b || !!this.d.badges[b]; }

  award(id) {
    if (this.d.badges[id]) return;
    this.d.badges[id] = today();
    this.newBadges.push(id);
  }

  countJump() { this.d.stats.jumps++; if (this.d.stats.jumps >= 100) this.award('jumps100'); }
  countSquat() { this.d.stats.squats++; if (this.d.stats.squats >= 50) this.award('squats50'); }
  addActive(sec) { this.d.stats.activeSec += sec; if (this.d.stats.activeSec >= 1800) this.award('active30'); }

  /** r = { game, score, stars (0..3), hits, maxCombo, perfect } -> summary for the results screen */
  finishRound(r) {
    const d = this.d, s = d.stats;
    this.newBadges = [];
    const unlockedBefore = Object.keys(SPECIES).filter((k) => this.isUnlocked(k));
    const accBefore = Object.keys(ACCESSORIES).filter((k) => this.accessoryUnlocked(k));
    const newBest = r.score > (d.best[r.game] ?? 0);
    if (newBest || d.best[r.game] === undefined) d.best[r.game] = Math.max(r.score, d.best[r.game] ?? 0);
    d.bestStars[r.game] = Math.max(d.bestStars[r.game] ?? 0, r.stars);
    d.totalStars += r.stars;
    s.rounds++;
    if (r.game === 'stars') s.catches += r.hits;
    if (r.game === 'keeper') s.blocks += r.hits;
    if (r.game === 'dodge') s.dodges += r.hits;
    if (!s.days.includes(today())) s.days.push(today());
    s.days = s.days.slice(-30);

    this.award('firstRound');
    if (r.stars >= 3) this.award('threeStars');
    if (d.totalStars >= 10) this.award('stars10');
    if (Object.keys(GAMES).every((g) => d.best[g] !== undefined)) this.award('allGames');
    if (r.game === 'stars' && r.hits >= 30) this.award('catcher30');
    if (r.game === 'keeper' && r.hits >= 20) this.award('keeper20');
    if (r.game === 'dodge' && r.hits >= 20) this.award('dodger20');
    if (r.perfect) this.award('perfect');
    if (r.maxCombo >= 10) this.award('combo10');
    if (s.rounds >= 10) this.award('rounds10');
    if (streak(s.days) >= 3) this.award('streak3');

    // games slowly get harder (or easier) to match the player
    const lv = this.level(r.game);
    d.level[r.game] = Math.round(Math.min(2.2, Math.max(0.7, lv + (r.stars >= 3 ? 0.2 : r.stars <= 1 ? -0.1 : 0.08))) * 100) / 100;

    const unlocked = Object.keys(SPECIES).filter((k) => this.isUnlocked(k) && !unlockedBefore.includes(k));
    const accUnlocked = Object.keys(ACCESSORIES).filter((k) => this.accessoryUnlocked(k) && !accBefore.includes(k));
    this.save();
    return { newBest, badges: [...this.newBadges], unlocked, accUnlocked };
  }
}

function streak(days) {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  for (;;) {
    if (!set.has(d.toISOString().slice(0, 10))) return n;
    n++; d.setDate(d.getDate() - 1);
  }
}
