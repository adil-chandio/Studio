// Render one frame with a camera of your choosing, to see where things actually are.
//   bash scripts/run-env.sh node scripts/look.mjs <frame> <px> <py> <pz> <tx> <ty> <tz> <fov> <out.png> [--id KiteThief]
// The film's own camera is bypassed through Film.tsx's thumbCam prop.
import fs from 'node:fs';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { browserExecutable, chromiumOptions } from './_env.mjs';

const a = process.argv.slice(2);
const id = a.includes('--id') ? a[a.indexOf('--id') + 1] : 'KiteThief';
const nums = a.filter((x) => !x.startsWith('--') && !a[a.indexOf(x) - 1]?.startsWith('--')).map(Number);
const out = a.find((x) => x.endsWith('.png')) ?? 'out/look.png';
const [frame, px, py, pz, tx, ty, tz, fov] = nums;
if (nums.length < 8) {
  console.error('usage: look.mjs <frame> <px> <py> <pz> <tx> <ty> <tz> <fov> <out.png>');
  process.exit(2);
}
const inputProps = { film: id, quality: 0, scale: 1, captions: false, audio: false, thumbCam: { pos: [px, py, pz], tgt: [tx, ty, tz], fov } };
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), publicDir: path.resolve('public') });
const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions, browserExecutable });
fs.mkdirSync(path.dirname(out), { recursive: true });
await renderStill({ serveUrl, composition, frame, output: out, overwrite: true, inputProps, chromiumOptions, browserExecutable, timeoutInMilliseconds: 900000 });
console.log('wrote', out, 'frame', frame);
