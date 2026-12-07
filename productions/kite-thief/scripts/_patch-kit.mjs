// Point the kit's render.mjs and stills.mjs at this machine's Chromium + software GL, and let render.mjs take
// --concurrency/--crf/--audio overrides. Idempotent: run after copying the kit into a new project.
import fs from 'node:fs';

const ENV_IMPORT = "import { browserExecutable, chromiumOptions } from './_env.mjs';\n";

function patch(file, replacements) {
  let s = fs.readFileSync(file, 'utf8');
  if (!s.includes("from './_env.mjs'")) {
    // after the last top-level import line
    const lines = s.split('\n');
    let last = 0;
    lines.forEach((l, i) => { if (/^import .*from '.*';$/.test(l)) last = i; });
    lines.splice(last + 1, 0, ENV_IMPORT.trimEnd());
    s = lines.join('\n');
  }
  for (const [from, to] of replacements) s = s.split(from).join(to);
  fs.writeFileSync(file, s);
  console.log('patched', file);
}

patch('scripts/stills.mjs', [
  ['const chromiumOptions = { gl: \'angle\' };', '// swangle on this machine (scripts/_env.mjs)'],
  ['const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions });',
   'const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions, browserExecutable });'],
  ['await renderStill({ serveUrl, composition, frame: f, output, overwrite: true, inputProps, chromiumOptions, timeoutInMilliseconds: 120000 });',
   'await renderStill({ serveUrl, composition, frame: f, output, overwrite: true, inputProps, chromiumOptions, browserExecutable, timeoutInMilliseconds: 900000 });'],
]);

patch('scripts/render.mjs', [
  ['const chromiumOptions = { gl: \'angle\' };', '// swangle on this machine (scripts/_env.mjs)'],
  ['const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions });',
   'const composition = await selectComposition({ serveUrl, id, inputProps, chromiumOptions, browserExecutable });'],
  ['    chromiumOptions,\n    concurrency: Number(opt(\'--concurrency\', 2)),\n    timeoutInMilliseconds: 180000,',
   '    chromiumOptions,\n    browserExecutable,\n    concurrency: Number(opt(\'--concurrency\', 1)),\n    timeoutInMilliseconds: 1800000,'],
  ['crf: 16,', 'crf: Number(opt(\'--crf\', 18)),'],
]);
