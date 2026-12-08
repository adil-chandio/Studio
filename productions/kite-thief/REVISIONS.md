# Revisions: The Kite Thief

One line per round: the gap that was found, what was changed, and how it was checked. Numbers where a number
settles it; "seen" with the frame for the rest. The shot times come from `src/films/kite/sentence_times.txt`.

## Round 0 — the install and the machine

- `reverse-video` + `style-short` installed from their READMEs (`tools/setup_skills.sh`). `doctor.py`: Ready.
- Three README steps had no network here and were replaced, recorded in `tools/setup_skills.sh`:
  apt/deb.debian.org (no root, blocked) -> static ffmpeg from the imageio-ffmpeg wheel and
  `@ffprobe-installer`; download.pytorch.org (blocked) -> CPU torch from pypi.org; remotion.media
  (blocked) -> Chromium from `@sparticuz/chromium`, rendered with `swangle`.
- Measured render cost on this box (2 CPU cores, no GPU): starter scene 5 s/frame; this film 11-13 s/frame at
  1080p `--quality 0`; `--quality 1` about 2.5x. MSAA 4 -> 0 and a 2048 -> 1024 shadow map changed nothing
  (80 -> 78 s for 6 frames): the cost is pixels, so the film renders at full size once and is checked by stills.

## Round 1 — first look, 14 stills across the twelve shots

Seen (frames 43, 55, 270, 555, 800, 1245, 1410, 1440, 1680, 1770, 2040, 2250, 2910, 3180):

- **Two shots framed from inside a wall** (f1410, f1440: the string shot and the gate shot filled the frame with
  roof tiles): the Catmull-Rom `keyPath` overshot between keyframes.
- **f1245 (the tenth kite):** the kite was 1/4 of the frame and its name was cut off; her face filled the rest.
- **The hill showed terrace lines** (seven stacked hemispheres), and its path read as snow (pale slabs).
- **f800:** the camera passed inside the central house on its way up.

Changed: `keyPath` is now a straight eased segment path (predictable); one smooth hemisphere hill; a darker path;
the kite smaller and moved off her face.

## Round 2 — re-check, 12 stills

- f560, f700 **still inside the house**: the same house, because shot 3's cameras were at z=-1.7..-2.2 and the
  front row reaches z=-1.6. Fixed properly in round 5.
- The red string did not appear at all: `setString` set the quaternion on a mesh whose parent is the scene, and
  `setFromUnitVectors` replaced the world rotation instead of composing with it. Fixed with `premultiply`.
- The summit: kites and poles stood in front of the old man (the pile's front sector).
- Fixes: the pile keeps its front sector clear; smaller pile kites; no names on the pile; two extra window planes
  made dark glass by day; she stands left of the table's kites.

## Round 3 — a diagnostic camera

`scripts/look.mjs` (render one frame from a camera you type) settled in one still what two rounds of guessing had
not: the table runs along x with its near end at z=-3.65, the front row of houses is at z=-5.4..-1.6, and the
camera that was "inside a wall" was inside the house behind the table.

## Round 4 — the nine kites read as paper

Seen (f660, f700, f1320, f1440): the nine kites lay flat on the table, so the lens saw their edges (an abstract
mosaic). Changed: each leans 1.15 rad up towards the lens with its own yaw. Shot 5 now looks along the table from
its near end; shot 6 is in front of the table's near end with the named kite standing above it.

## Round 5 — a guard for the camera-in-a-wall class of bug

`checkCams` in film.ts throws at load if any shot's camera is inside a house (40 samples per shot, 0.5 m margin).
It is why the next rounds were cheap: `stills.mjs` fails instead of rendering a wall.

## Round 6 — the street between the square and the gate is a roof

Seen (f1350-f1560): every camera between the square and the gate was under the central house's roof. The hill,
its gate and the kites on it are the story's image; a 5.0 m tall house across the middle of the square hid them.
Changed: the central house comes down to 3.3 m (a cottage, in the same style), and shot 7 became a slow track in
the open square with the lens following the string over the roofs to the summit, which now sits as a fringe of
kites on the horizon with the red line running to it from below (seen f1400, f1490, f1560).

## Round 7 — the summit

Seen (f2060, f2300, f2450, f2960, f3120, f3240): the old man reads well in front of the pile; the stone cairn sat
in the middle of the frame (moved to the side, smaller); the closing kites were specks (2.1 and 1.8 scale, and
still small: left as they are, because the wide is meant to make the town small).

## Round 8 — the full render

`out/kitethief/full1.mp4`, 1080x1920, `--quality 0`, about two hours on this box. Then `scripts/mix.py --film kite`
(narration + the synthesized bed, mastered to -14 LUFS).

## Round 9 — the mix and the master

- `scripts/mix.py --film kite`: voice -19.0 LUFS, bed -25.2 -> bed 19.5 LU under the voice (bed gain -13.3 dB);
  master -14.19 LUFS, -1.02 dBTP, LRA 2.70 (target -14.0, ceiling -1.0).
- Picture-only render 126.6 MB (crf 18) -> delivery master re-encoded crf 24 + aac 160k, 45.2 MB, 3.3 Mbps
  (the 100 MB upload ceiling). Same 109.63 s.
- Two shots still read weakly in the final sheet and are left as known gaps: f1200 (at 45 s, the tenth-kite shot's dissolve) and f1400 (the gate's board cut by the frame edge). The story reads without them; both are camera or placement fixes, not engine work.
