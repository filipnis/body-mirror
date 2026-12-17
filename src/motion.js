// Turns raw body points into things a game cares about:
// jump height, squatting, where the player stands, hand cursors, "both hands up", counters.
import { LM } from './tracker.js';

const avg = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });

export class Motion {
  constructor() {
    this.reset();
    this.onJump = null;
    this.onSquat = null;
  }

  reset() {
    this.baseAnkleY = null;   // image y of ankles when standing on the floor
    this.baseHeight = null;   // image height nose->ankles when standing straight
    this.baseLegLen = null;   // image hip->ankle distance when standing
    this.lift = 0;            // how high the feet are off the floor, as a fraction of body height
    this.inJump = false;
    this.inSquat = false;
    this.squatDepth = 0;      // 0 standing .. 1 deep squat
    this.hipX = 0.5;
    this.visibleFull = false;
    this.handsUp = false;
    this.cursors = [{ x: 0.3, y: 0.5, on: false }, { x: 0.7, y: 0.5, on: false }];
    this.present = false;
  }

  update(body) {
    this.present = !!body;
    if (!body) { this.cursors.forEach((c) => (c.on = false)); return; }
    const im = body.image;
    const ank = avg(im[LM.lAnk], im[LM.rAnk]);
    const hip = avg(im[LM.lHip], im[LM.rHip]);
    const sh = avg(im[LM.lSh], im[LM.rSh]);
    const nose = im[LM.nose];
    this.hipX = hip.x;

    const feetSeen = ank.v > 0.5 && ank.y < 1.02;
    this.visibleFull = feetSeen && nose.v > 0.5 && nose.y > 0;

    if (feetSeen) {
      const height = ank.y - nose.y;
      const leg = ank.y - hip.y;
      if (this.baseAnkleY === null) { this.baseAnkleY = ank.y; this.baseHeight = height; this.baseLegLen = leg; }
      // Feet lower in the picture than before = player stepped closer: follow at once.
      if (ank.y > this.baseAnkleY) this.baseAnkleY = ank.y;
      else if (this.lift < 0.03) this.baseAnkleY += (ank.y - this.baseAnkleY) * 0.03;
      this.lift = Math.max(0, (this.baseAnkleY - ank.y) / this.baseHeight);
      const legRatio = leg / this.baseLegLen;
      if (this.lift < 0.03 && legRatio > 0.92) {
        this.baseHeight += (height - this.baseHeight) * 0.02;
        this.baseLegLen += (leg - this.baseLegLen) * 0.02;
      }
      this.squatDepth = Math.min(1, Math.max(0, (0.95 - legRatio) / 0.35));

      if (!this.inJump && this.lift > 0.06) { this.inJump = true; this.onJump?.(); }
      else if (this.inJump && this.lift < 0.025) this.inJump = false;
      if (!this.inSquat && legRatio < 0.75) { this.inSquat = true; this.onSquat?.(); }
      else if (this.inSquat && legRatio > 0.88) this.inSquat = false;
    } else {
      this.lift *= 0.9;
    }

    // Hand cursors: hands move relative to the body, with extra gain so the
    // whole screen is reachable without walking around.
    const torso = Math.max(0.05, Math.hypot(sh.x - hip.x, sh.y - hip.y));
    const hands = [avg(im[LM.lIndex], im[LM.lWr]), avg(im[LM.rIndex], im[LM.rWr])];
    hands.forEach((h, i) => {
      const c = this.cursors[i];
      const tx = 0.5 + (h.x - sh.x) / (torso * 3.2);
      const ty = 0.5 + (h.y - (sh.y - torso * 0.35)) / (torso * 2.4);
      // a hand only points once it is lifted away from the hip, so resting arms press nothing
      c.on = h.v > 0.4 && (h.y < hip.y - torso * 0.2 || Math.abs(h.x - hip.x) > torso * 0.75);
      // steady when the hand is nearly still, quick when it really moves
      const d = Math.hypot(clamp01(tx) - c.x, clamp01(ty) - c.y);
      const k = Math.min(0.65, 0.1 + d * 6);
      c.x += (clamp01(tx) - c.x) * k;
      c.y += (clamp01(ty) - c.y) * k;
    });

    const lw = im[LM.lWr], rw = im[LM.rWr];
    this.handsUp = lw.v > 0.5 && rw.v > 0.5 && lw.y < nose.y - torso * 0.25 && rw.y < nose.y - torso * 0.25;
  }
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
