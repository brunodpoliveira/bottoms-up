// The browser entry: the requestAnimationFrame loop, pointer and key input, and the test hook.
// The core steps at a fixed 60 Hz. Commands from the mouse apply at the next tick (CONTRACT section 7).

import type { Command } from '../core/index.ts';
import { openBook } from './book.ts';
import { loadContent, problemLines, rawText } from './content.ts';
import { parseShellOptions, recordFrame, type ShellHook, type Units } from './hook.ts';
import { handleInput, initialInput, layerOf, type InputEvent, type InputState, type UiAction } from './input.ts';
import { computeLayout, LOGICAL_H, LOGICAL_W } from './layout.ts';
import { ticksDue } from './loop.ts';
import { createRenderer, drawBar, drawMessage, drawSummary } from './render.ts';
import { advance, createSession, type Session } from './session.ts';
import { makeText } from './text.ts';

const UNITS_KEY = 'bu.units';

const options = parseShellOptions(window.location.search);
const hook: ShellHook = { ready: false, tick: 0, phase: 'loading', frameMs: [], errors: [] };
window.__bu = hook;

const canvas = document.querySelector<HTMLCanvasElement>('#bar');
const g = canvas?.getContext('2d');
if (!canvas || !g) throw new Error('no #bar canvas');

/** A seed from the clock, for a shift with no `seed` option and for each new shift. */
function clockSeed(): number {
  return Date.now() % 1_000_000_000;
}

function storedUnits(): Units | null {
  try {
    const v = localStorage.getItem(UNITS_KEY);
    return v === 'oz' || v === 'ml' ? v : null;
  } catch {
    return null;
  }
}

function storeUnits(units: Units): void {
  try {
    localStorage.setItem(UNITS_KEY, units);
  } catch {
    // Private mode can block storage. The setting then lasts for this page only.
  }
}

const loaded = loadContent();
const content = loaded.bundle;

if (!content) {
  // A DIRTY content check: show the problems on the canvas and in the hook (CONTRACT section 7).
  hook.errors.push(...problemLines(loaded));
  requestAnimationFrame(() => {
    const t0 = performance.now();
    drawMessage(g, rawText()('shell.content-error'), hook.errors);
    recordFrame(hook, performance.now() - t0);
    hook.ready = true;
  });
} else {
  start(content);
}

function start(bundle: NonNullable<typeof content>): void {
  const ctx = { content: bundle };
  const t = makeText(bundle.strings);
  const layout = computeLayout(bundle);
  const renderer = createRenderer(bundle, t, layout);

  let units: Units = options.units ?? storedUnits() ?? 'ml';
  let session: Session = createSession({ seed: options.seed ?? clockSeed(), bot: options.bot, skip: options.skip }, ctx);
  // The URL option `book=1` opens the recipe book at the start.
  let input: InputState = options.book ? { ...initialInput(), book: openBook() } : initialInput();
  let pending: Command[] = [];
  let paused = options.pause;
  let accMs = 0;
  let lastTime: number | null = null;

  function newShift(): void {
    session = createSession({ seed: clockSeed(), bot: options.bot, skip: 0 }, ctx);
    input = initialInput();
    pending = [];
    paused = false;
    accMs = 0;
  }

  /** The input state holds the book, so `toggle_book` and `close` need no work here. */
  function applyUi(actions: readonly UiAction[]): void {
    for (const a of actions) {
      if (a === 'toggle_units') {
        units = units === 'ml' ? 'oz' : 'ml';
        storeUnits(units);
      } else if (a === 'new_shift') newShift();
    }
  }

  function send(ev: InputEvent): void {
    const r = handleInput(input, ev, layout, session.state, bundle.recipes);
    input = r.input;
    // A bot session ignores the mouse commands. The shell actions still work.
    if (!session.bot) pending.push(...r.commands);
    applyUi(r.ui);
  }

  /** Maps CSS pixels to logical pixels. The canvas uses `object-fit: contain`, so it can have bars at two sides. */
  function toLogical(e: PointerEvent): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    const scale = Math.min(rect.width / LOGICAL_W, rect.height / LOGICAL_H) || 1;
    const ox = (rect.width - LOGICAL_W * scale) / 2;
    const oy = (rect.height - LOGICAL_H * scale) / 2;
    return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
  }

  canvas!.addEventListener('pointerdown', (e) => {
    canvas!.setPointerCapture(e.pointerId);
    send({ type: 'down', button: e.button, ...toLogical(e) });
  });
  canvas!.addEventListener('pointerup', (e) => {
    if (canvas!.hasPointerCapture(e.pointerId)) canvas!.releasePointerCapture(e.pointerId);
    send({ type: 'up', button: e.button, ...toLogical(e) });
  });
  canvas!.addEventListener('pointercancel', (e) => send({ type: 'up', button: 0, ...toLogical(e) }));
  canvas!.addEventListener('pointermove', (e) => send({ type: 'move', button: e.button, ...toLogical(e) }));
  canvas!.addEventListener('contextmenu', (e) => e.preventDefault());
  // A pour must not run on when the window loses the focus with the button down.
  window.addEventListener('blur', () => {
    if (input.pouring || input.dragging) send({ type: 'up', button: 0, x: input.pointer.x, y: input.pointer.y });
  });
  window.addEventListener('keydown', (e) => {
    // Browser shortcuts (Ctrl+R and the like) stay with the browser.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = input.book !== null;
    // A held Backspace deletes more letters in the search box. Other held keys do not repeat.
    if (e.repeat && !(typing && e.key === 'Backspace')) return;
    if (e.key === 'Enter' && layerOf(session.state) === 'summary') {
      newShift();
      return;
    }
    // Space and Backspace must not scroll the page or go back while the player types.
    if (typing && (e.key === ' ' || e.key === 'Backspace')) e.preventDefault();
    send({ type: 'key', key: e.key });
  });

  function frame(now: number): void {
    const t0 = performance.now();
    try {
      const dt = lastTime === null ? 0 : now - lastTime;
      lastTime = now;
      if (!paused) {
        const due = ticksDue(accMs, dt);
        accMs = due.accMs;
        for (let i = 0; i < due.ticks; i++) {
          const commands = pending;
          pending = [];
          advance(session, commands);
        }
      }
      const view = { state: session.state, recent: session.recent, layout, units, input, bot: session.bot, paused };
      if (layerOf(session.state) === 'summary') drawSummary(g!, renderer, view);
      else drawBar(g!, renderer, view);
      hook.tick = session.state.tick;
      hook.phase = session.state.phase;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!hook.errors.includes(msg)) hook.errors.push(msg);
    }
    recordFrame(hook, performance.now() - t0);
    hook.ready = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
