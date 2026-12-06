// The browser entry. Stub from the M3 contract: task 0202 replaces it with the game loop.
// It shows that the page loads and fills the test hook, so `bu shots` and `bu perf` work.
// The stub does not step the core: it copies the skip into the hook.

import rules from '../../content/rules.json';
import { parseShellOptions, recordFrame, type ShellHook } from './hook.ts';

const options = parseShellOptions(window.location.search);
const hook: ShellHook = { ready: false, tick: options.skip, phase: 'loading', frameMs: [], errors: [] };
window.__bu = hook;

const canvas = document.querySelector<HTMLCanvasElement>('#bar');
const g = canvas?.getContext('2d');
if (!canvas || !g) throw new Error('no #bar canvas');

function frame(): void {
  const t0 = performance.now();
  hook.phase = hook.tick >= rules.shift.lengthTicks ? 'closed' : 'open';
  g!.fillStyle = '#2b2b2b';
  g!.fillRect(0, 0, canvas!.width, canvas!.height);
  g!.fillStyle = '#e0e0e0';
  g!.font = '32px sans-serif';
  g!.fillText(`Bottoms Up: shell stub. seed ${options.seed ?? '-'}, tick ${hook.tick}, ${hook.phase}`, 40, 80);
  recordFrame(hook, performance.now() - t0);
  hook.ready = true;
  if (!options.pause) {
    hook.tick++;
    requestAnimationFrame(frame);
  }
}
requestAnimationFrame(frame);
