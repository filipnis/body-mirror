// Camera + MediaPipe pose model. Produces a smoothed "body" every video frame.
// Everything is loaded from this site's own folder; no network use.
import { FilesetResolver, PoseLandmarker } from '../lib/vision_bundle.mjs';

// MediaPipe pose landmark indices
export const LM = {
  nose: 0, lEye: 2, rEye: 5, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
  lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26,
  lAnk: 27, rAnk: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32,
};

/**
 * body = {
 *   world: [{x,y,z,v}] x33  metres, hip-centred, mirrored so it acts like a mirror,
 *                            y up, z toward the viewer
 *   image: [{x,y,v}]   x33  0..1 screen-like coords (mirrored), y down
 *   time: ms
 * }
 */
export class Tracker {
  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.landmarker = null;
    this.quality = null;
    this.body = null;          // latest body, null when nobody is seen
    this.lastSeen = 0;
    this.fps = 0;
    this._frames = 0; this._fpsT = performance.now();
    this._lastVideoTime = -1;
    this.simulate = null;      // optional function(timeMs) -> body, for testing without a camera
    this.listeners = new Set();
  }

  async loadModel(quality = 'full') {
    this.fileset ??= await FilesetResolver.forVisionTasks('wasm');
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: `models/pose_landmarker_${quality}.task`, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    let lm;
    try { lm = await PoseLandmarker.createFromOptions(this.fileset, opts('GPU')); }
    catch (e) { console.warn('GPU unavailable, using CPU', e); lm = await PoseLandmarker.createFromOptions(this.fileset, opts('CPU')); }
    this.landmarker?.close();
    this.landmarker = lm;
    this.quality = quality;
  }

  async startCamera(deviceId) {
    this.stream?.getTracks().forEach((t) => t.stop());
    const video = deviceId
      ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    this.video.srcObject = this.stream;
    await this.video.play();
  }

  async listCameras() {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === 'videoinput');
  }

  /** Call once per animation frame. Returns true when a new body was produced. */
  update(now) {
    let raw = null;
    if (this.simulate) {
      raw = this.simulate(now);
    } else if (this.landmarker && this.video.readyState >= 2 && this.video.currentTime !== this._lastVideoTime) {
      this._lastVideoTime = this.video.currentTime;
      const res = this.landmarker.detectForVideo(this.video, now);
      if (res.worldLandmarks?.length) raw = convert(res.worldLandmarks[0], res.landmarks[0], now);
      else raw = false;
    } else {
      return false;
    }
    this._frames++;
    if (now - this._fpsT > 1000) { this.fps = Math.round(this._frames * 1000 / (now - this._fpsT)); this._frames = 0; this._fpsT = now; }
    if (raw) {
      this.body = smooth(this.body, raw, now - this.lastSeen > 500 ? 1 : 0.6);
      this.lastSeen = now;
    } else if (now - this.lastSeen > 700) {
      this.body = null;
    }
    for (const fn of this.listeners) fn(this.body);
    return true;
  }
}

function convert(world, image, time) {
  // Mirror x so the player sees themselves like in a mirror. Three.js has y up, z toward viewer.
  return {
    world: world.map((p) => ({ x: -p.x, y: -p.y, z: -p.z, v: p.visibility ?? 1 })),
    image: image.map((p, i) => ({ x: 1 - p.x, y: p.y, v: world[i].visibility ?? 1 })),
    time,
  };
}

function smooth(prev, cur, k) {
  if (!prev || k >= 1) return cur;
  const lerp = (a, b) => {
    a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k;
    if ('z' in a) a.z += (b.z - a.z) * k;
    a.v = b.v;
  };
  for (let i = 0; i < 33; i++) { lerp(prev.world[i], cur.world[i]); lerp(prev.image[i], cur.image[i]); }
  prev.time = cur.time;
  return prev;
}
