# Jumpy Friends

A movement game for kids. The camera watches your body and a cute animal copies every move:
catch stars, stop balls and dodge things in the jungle. Made for a laptop connected to a TV,
and it also works on phones and tablets.

Everything runs on the device. The body tracker (MediaPipe Pose Landmarker), Three.js, fonts,
sounds and music are all in this folder, and after the first visit it works with no internet.

**Play:** https://filipnis.github.io/body-mirror/
**Old 3D mirror demo:** https://filipnis.github.io/body-mirror/mirror/

## Setting up on a laptop + TV
1. Open the link above in Chrome or Edge and allow the camera.
2. Click the install icon in the address bar (or menu → "Install Jumpy Friends").
   It gets a Start menu icon and opens full screen. It works offline from then on.
3. Put the webcam by the TV, facing the play area. The player needs about 2–3 m of free space
   and must be visible from head to toes. Light the player from the front.
4. Settings (⚙️ in the menu, or Esc → menu): choose a USB webcam, turn music or glow off.

## How to play
- **Choose with your hands:** hold a hand on a button until the ring fills up.
- **Pause:** raise both hands for a second. The game also pauses when nobody is in view.
- **Keyboard backup:** arrows + Enter to choose, Esc to go back or pause.
- **Games:** Star Catcher (garden), Goalkeeper (park), Dodge (jungle). 60 seconds each.
- **Rewards:** 1–3 stars per game, personal bests, 14 badges, and stars unlock new animals
  (kitten, bunny, panda, fox, Bloop, unicorn). Badges unlock hats and a cape.
- Games slowly get harder (or easier) to match the player.
- Progress is saved only on this device.

## For developers
- No build step. Plain ES modules: `src/main.js` (screens), `src/tracker.js` (camera + model),
  `src/motion.js` (jumps, squats, hand cursors), `src/characters.js` (animals),
  `src/worlds.js` (scenes), `src/games/*.js`, `src/progress.js`, `src/audio.js`.
- Test without a camera: open `index.html?sim` for a pretend dancing player.
  `dev-preview.html?species=puppy,fox&world=park&acc=crown` renders characters.
- After changing files, run `python3 tools/update-sw.py` so the offline cache picks them up.
- Licences: MediaPipe (Apache-2.0), Three.js (MIT), Baloo 2 font (OFL), in `licenses/`.
