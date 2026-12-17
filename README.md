# Body Mirror

A 3D figure that copies your body movement from the phone camera.
Runs 100% on the device: the pose model (MediaPipe Pose Landmarker lite + full),
the MediaPipe WebAssembly runtime and Three.js are all in this folder.
The app makes no network requests (MediaPipe's built-in usage logging is switched off,
and a Content-Security-Policy blocks any other server).

## Getting it onto an Android phone

Browsers only allow the camera on an `https://` address or on `localhost`,
so the folder has to be opened through one of those once.

**Option A: host it once, then it is offline forever (easiest)**
1. Put this folder on any HTTPS static host, for example GitHub Pages.
2. Open the address in Chrome on the phone and wait until the green "Works offline" badge appears.
3. Chrome menu (⋮) → "Add to Home screen" → "Install".
4. From now on, open it from the home screen icon. It works in airplane mode.

**Option B: never touch the internet**
1. Copy this folder to the phone (USB cable).
2. Install a local web server app from the Play Store (for example "Simple HTTP Server"),
   point it at the folder and start it.
3. Open `http://localhost:<port>` in Chrome. Then install it as in Option A, step 3.

## Using it
- Prop the phone up 2–3 m away so your whole body is in view.
- Drag on the 3D view to turn it, pinch to zoom.
- Buttons: switch front/back camera, Robot or Stick figure, Fast or Accurate model, hide the camera preview.
- Orange = your left side, teal = your right side.

## Code map (for extending, e.g. into a game)
- `app.js`: sections for scene, figure, pose → figure mapping, camera, model, main loop, UI.
  Each frame `updateFromLandmarks(world, image)` receives 33 body points in metres (`world`)
  and in screen coordinates 0..1 (`image`). Hands are `pts[V.lHand]` / `pts[V.rHand]`.
- `sw.js`: offline cache. Bump `CACHE` and add new files to `FILES` when you change the app.
- Licenses for MediaPipe and Three.js (Apache-2.0, MIT) are in `licenses/`.
