// The render environment for this machine, imported by every node script before @remotion/renderer loads.
// - browserExecutable: the Chromium unpacked by tools/setup_skills.sh (remotion.media is unreachable here, so
//   Remotion's own headless-shell download fails);
// - gl: 'swangle' = ANGLE on SwiftShader, the CPU. This box has no GPU.
// LD_LIBRARY_PATH cannot be set usefully from inside node (the chrome child inherits the environment node was
// started with), so package.json's scripts export it before node runs; see scripts/run-env.sh.
export const browserExecutable = process.env.REMOTION_BROWSER ?? `${process.env.HOME}/.studio-tools/chromium/chrome`;
export const gl = 'swangle';
export const chromiumOptions = { gl, disableWebSecurity: true, ignoreCertificateErrors: true };
