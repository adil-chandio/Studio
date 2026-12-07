// Remotion config for this film. Two changes from the kit's default, both for this machine (no GPU, no
// remotion.media): the renderer is `swangle` (Chrome's ANGLE on SwiftShader, the CPU) and the browser is the
// Chromium unpacked by tools/setup_skills.sh, so Remotion never tries to download its own headless shell.
// Rendering also needs LD_LIBRARY_PATH for that Chromium's NSS libs: they are set in package.json's scripts.
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('png');
Config.setOverwriteOutput(true);
Config.setEntryPoint('src/index.ts');
Config.setChromiumOpenGlRenderer('swangle');
// this box has 2 cores: one page keeps the software GL worker and the set on one core each
Config.setConcurrency(1);

const browser = process.env.REMOTION_BROWSER ?? `${process.env.HOME}/.studio-tools/chromium/chrome`;
Config.setBrowserExecutable(browser);
