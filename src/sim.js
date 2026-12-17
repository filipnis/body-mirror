// A pretend player, for testing the game without a camera (open the game with ?sim).
// Produces the same "body" the Tracker produces from the camera.
const N = 33;

export function makeSimulator() {
  const state = {
    script: 'dance', // 'dance' | 'manual'
    armL: 0.2, armR: 0.2, elbowL: 0, elbowR: 0, squat: 0, jump: 0, x: 0, lean: 0,
    leftHandTarget: null, rightHandTarget: null,
  };
  const sim = (now) => {
    const t = now / 1000;
    const s = state;
    if (s.script === 'dance') {
      const ph = t % 8;
      s.armL = 0.3 + Math.max(0, Math.sin(t * 2)) * 2.5;
      s.armR = 0.3 + Math.max(0, Math.sin(t * 2 + 1.5)) * 2.5;
      s.elbowL = s.elbowR = 0.2;
      s.squat = ph > 5 && ph < 6.5 ? Math.sin((ph - 5) / 1.5 * Math.PI) : 0;
      s.jump = ph > 2 && ph < 2.5 ? Math.sin((ph - 2) / 0.5 * Math.PI) * 0.18 : 0;
      s.x = Math.sin(t * 0.4) * 0.6;
      s.lean = Math.sin(t * 0.7) * 0.15;
    }
    return pose(s);
  };
  sim.state = state;
  return sim;
}

function pose(s) {
  const w = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, v: 0.99 }));
  const set = (i, x, y, z) => { w[i].x = x; w[i].y = y; w[i].z = z; };
  const lean = s.lean;
  const up = [Math.sin(lean), Math.cos(lean), 0];
  const sh = [up[0] * 0.4, up[1] * 0.4, 0];
  set(11, sh[0] - 0.16, sh[1], 0); set(12, sh[0] + 0.16, sh[1], 0);
  const head = [up[0] * 0.62, up[1] * 0.62, 0];
  set(7, head[0] - 0.07, head[1], -0.02); set(8, head[0] + 0.07, head[1], -0.02);
  set(0, head[0], head[1] - 0.03, 0.09);
  set(2, head[0] - 0.03, head[1] + 0.01, 0.07); set(5, head[0] + 0.03, head[1] + 0.01, 0.07);
  // arms: angle 0 = down, PI/2 = straight out, PI = straight up
  const arm = (side, a, bend, shI, elI, wrI, pI, iI, tI) => {
    const sx = side;
    const d1 = [sx * Math.sin(a), -Math.cos(a), 0.05];
    const a2 = a + bend;
    const d2 = [sx * Math.sin(a2), -Math.cos(a2), 0.1];
    const S = w[shI];
    const E = [S.x + d1[0] * 0.24, S.y + d1[1] * 0.24, d1[2] * 0.24];
    const W = [E[0] + d2[0] * 0.22, E[1] + d2[1] * 0.22, E[2] + d2[2] * 0.22];
    set(elI, ...E); set(wrI, ...W);
    set(pI, W[0] + d2[0] * 0.06, W[1] + d2[1] * 0.06, W[2]); set(iI, W[0] + d2[0] * 0.08, W[1] + d2[1] * 0.08, W[2] + 0.02); set(tI, W[0], W[1] + d2[1] * 0.05, W[2] + 0.03);
  };
  arm(-1, s.armL, s.elbowL, 11, 13, 15, 17, 19, 21);
  arm(1, s.armR, s.elbowR, 12, 14, 16, 18, 20, 22);
  // legs
  const th = s.squat * 1.25, sh2 = s.squat * 1.1;
  for (const [sx, hip, knee, ank, heel, toe] of [[-1, 23, 25, 27, 29, 31], [1, 24, 26, 28, 30, 32]]) {
    set(hip, sx * 0.09, 0, 0);
    const K = [sx * 0.1, -Math.cos(th) * 0.28, Math.sin(th) * 0.28];
    const A = [sx * 0.1, K[1] - Math.cos(sh2) * 0.27, K[2] - Math.sin(sh2) * 0.27];
    set(knee, ...K); set(ank, ...A); set(heel, A[0], A[1] - 0.04, A[2] - 0.04); set(toe, A[0], A[1] - 0.05, A[2] + 0.1);
  }
  // image coordinates (as a camera ~2.5 m away would see them)
  let minY = Infinity;
  for (const p of w) minY = Math.min(minY, p.y);
  const image = w.map((p) => ({ x: 0.5 + (p.x + s.x) * 0.32, y: 0.9 - (p.y - minY + s.jump) * 0.6, v: p.v }));
  return { world: w, image, time: performance.now() };
}
export { pose as simPose };
