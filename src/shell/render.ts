// The greybox renderer (GDD section 12): flat shapes, flat colors and text labels.
// It reads the state and the recent events. It never changes them.

import type { ContentBundle, Glass } from '../content/schema.ts';
import { barMinute, DRUNK_LEVELS, GRADES, type Customer, type GameEvent, type GameState, type StepContext } from '../core/index.ts';
import { COLORS, ingredientColors, moodColor } from './colors.ts';
import type { Units } from './hook.ts';
import type { InputState } from './input.ts';
import { LOGICAL_H, LOGICAL_W, METHODS, type Layout, type Region } from './layout.ts';
import type { Text, TextVars } from './text.ts';
import { formatAmount, formatClock, formatMoney } from './units.ts';

/** A rejected command shows a hint for this many ticks (1 s). */
export const HINT_TICKS = 60;

export interface View {
  readonly state: GameState;
  readonly recent: readonly GameEvent[];
  readonly layout: Layout;
  readonly units: Units;
  readonly input: InputState;
  readonly bot: boolean;
  readonly paused: boolean;
  /** The recipe book is open. Task 0203 draws the book. */
  readonly bookOpen: boolean;
}

/** Name and color lookups, made one time for each content bundle. */
export interface Renderer {
  readonly ctx: StepContext;
  readonly t: Text;
  readonly colors: ReadonlyMap<string, string>;
  readonly ingredientNames: ReadonlyMap<string, string>;
  readonly recipeNames: ReadonlyMap<string, string>;
  readonly garnishNames: ReadonlyMap<string, string>;
  readonly glasses: ReadonlyMap<string, Glass>;
  readonly maxCapacity: number;
  /** The panels of the layout by kind. */
  readonly hud: Region | undefined;
  readonly contents: Region | undefined;
}

export function createRenderer(content: ContentBundle, t: Text, layout: Layout): Renderer {
  const names = (list: readonly { id: string; name: string }[]) => new Map(list.map((x) => [x.id, x.name]));
  return {
    ctx: { content },
    t,
    colors: ingredientColors(content.ingredients),
    ingredientNames: names(content.ingredients),
    recipeNames: names(content.recipes),
    garnishNames: names(content.garnishes),
    glasses: new Map(content.glasses.map((g) => [g.id, g])),
    maxCapacity: Math.max(1, ...content.glasses.map((g) => g.capacityTenthsMl)),
    hud: layout.panels.find((p) => p.kind === 'hud'),
    contents: layout.panels.find((p) => p.kind === 'contents'),
  };
}

type G = CanvasRenderingContext2D;

const FONT = 'system-ui, sans-serif';

function font(g: G, px: number, bold = false): void {
  g.font = `${bold ? 'bold ' : ''}${px}px ${FONT}`;
}

/** Draws text and cuts it with "..." when it is wider than `maxW`. */
function label(g: G, text: string, x: number, y: number, maxW: number, color: string = COLORS.text, align: CanvasTextAlign = 'left'): void {
  g.fillStyle = color;
  g.textAlign = align;
  let s = text;
  if (g.measureText(s).width > maxW) {
    while (s.length > 1 && g.measureText(`${s}...`).width > maxW) s = s.slice(0, -1);
    s = `${s}...`;
  }
  g.fillText(s, x, y);
}

function box(g: G, r: { x: number; y: number; w: number; h: number }, fill: string, edge: string | null = COLORS.panelEdge, line = 1): void {
  g.fillStyle = fill;
  g.fillRect(r.x, r.y, r.w, r.h);
  if (edge !== null) {
    g.strokeStyle = edge;
    g.lineWidth = line;
    g.strokeRect(r.x + line / 2, r.y + line / 2, r.w - line, r.h - line);
  }
}

/**
 * The text of a key made from a group and an id, for example `drunk` and `tipsy`.
 * DYNAMIC_KEYS lists the groups. tests/shell-session.test.ts checks that each key is in the strings.
 */
export function idText(t: Text, group: DynamicGroup, id: string): string {
  return t(group + '.' + id);
}

export const DYNAMIC_KEYS = {
  units: ['ml', 'oz'],
  drunk: DRUNK_LEVELS,
  method: METHODS,
  'method.done': METHODS,
  grade: GRADES,
} as const satisfies Record<string, readonly string[]>;

export type DynamicGroup = keyof typeof DYNAMIC_KEYS;

/** `t(key)`, or `t(fallback)` when the key is not in the strings. */
function textOr(t: Text, key: string, fallback: string, vars?: TextVars): string {
  const s = t(key, vars);
  return s === `[${key}]` ? t(fallback, vars) : s;
}

// ---------------------------------------------------------------- the bar

export function drawBar(g: G, r: Renderer, v: View): void {
  g.textBaseline = 'middle';
  g.fillStyle = COLORS.background;
  g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  g.fillStyle = COLORS.band;
  g.fillRect(0, 464, LOGICAL_W, LOGICAL_H - 464);

  for (const region of v.layout.regions) {
    switch (region.kind) {
      case 'customer': drawSpot(g, r, v, region); break;
      case 'mat': drawMat(g, r, v, region); break;
      case 'bottle': drawBottle(g, r, v, region); break;
      case 'glass': drawGlassButton(g, r, v, region); break;
      case 'ice': drawTool(g, region, r.t('tool.ice'), null, COLORS.ice); break;
      case 'method': drawTool(g, region, idText(r.t, 'method', region.id ?? ''), null, null); break;
      case 'garnish': drawTool(g, region, r.garnishNames.get(region.id ?? '') ?? '', null, '#6fbf4a'); break;
      case 'sink': drawTool(g, region, r.t('tool.sink'), r.t('tool.sink-note'), '#7a8a99'); break;
      case 'book': drawButton(g, region, r.t('hud.book')); break;
      case 'units': drawButton(g, region, r.t('hud.units', { units: idText(r.t, 'units', v.units) })); break;
      default: break;
    }
  }
  if (r.contents) drawContents(g, r, v, r.contents);
  if (r.hud) drawHud(g, r, v, r.hud);
  drawNotes(g, r, v);
}

function drawSpot(g: G, r: Renderer, v: View, reg: Region): void {
  const spot = reg.index === undefined ? undefined : v.state.spots[reg.index];
  const id = spot?.customerId ?? null;
  const customer = id === null ? undefined : v.state.customers.find((c) => c.id === id);
  box(g, reg, COLORS.panel);
  if (customer) drawCustomer(g, r, v, reg, customer);
  else {
    font(g, 18);
    label(g, r.t('customer.free'), reg.x + reg.w / 2, reg.y + 40, reg.w - 24, COLORS.textDim, 'center');
  }
  if (spot?.dirty) {
    const cx = reg.x + reg.w - 64;
    const cy = reg.y + 132;
    g.fillStyle = COLORS.mess;
    g.beginPath();
    g.ellipse(cx, cy, 44, 18, 0, 0, Math.PI * 2);
    g.ellipse(cx - 30, cy + 6, 16, 9, 0, 0, Math.PI * 2);
    g.fill();
    font(g, 15, true);
    label(g, r.t('customer.dirty'), cx, cy, 80, COLORS.text, 'center');
    font(g, 14);
    label(g, r.t('customer.clean-hint'), cx, cy + 30, 120, COLORS.accent, 'center');
  }
}

function drawCustomer(g: G, r: Renderer, v: View, reg: Region, c: Customer): void {
  const { t } = r;
  const x = reg.x + 12;
  const w = reg.w - 24;
  // The order bubble, or "drinking" while there is no open order.
  const bubble = { x, y: reg.y + 10, w, h: 46 };
  if (c.order) {
    box(g, bubble, COLORS.bubble, '#b9b29c', 2);
    font(g, 20, true);
    label(g, r.recipeNames.get(c.order.recipeId) ?? c.order.recipeId, bubble.x + w / 2, bubble.y + 24, w - 16, COLORS.bubbleText, 'center');
  } else {
    font(g, 18);
    label(g, t('customer.drinking'), bubble.x + w / 2, bubble.y + 24, w - 16, COLORS.textDim, 'center');
  }
  // The guest: a head and a body.
  const cx = reg.x + reg.w / 2;
  g.fillStyle = '#9aa3b5';
  g.beginPath();
  g.arc(cx, reg.y + 92, 20, 0, Math.PI * 2);
  g.fill();
  g.fillRect(cx - 32, reg.y + 116, 64, 36);
  // The drunk level and a free drink that the player armed.
  font(g, 15);
  label(g, idText(t, 'drunk', c.drunkLevel), x, reg.y + 86, cx - 40 - x, c.drunkLevel === 'sober' ? COLORS.textDim : COLORS.accent);
  if (v.input.compFor === c.id) {
    font(g, 14, true);
    label(g, t('menu.on-the-house'), x, reg.y + 110, cx - 40 - x, COLORS.moodHigh);
  }
  // The mood bar, 0 to 100.
  font(g, 15);
  label(g, t('customer.mood', { mood: c.mood }), x, reg.y + 170, w);
  const bar = { x, y: reg.y + 180, w, h: 16 };
  box(g, bar, COLORS.moodBack, null);
  g.fillStyle = moodColor(c.mood);
  g.fillRect(bar.x, bar.y, Math.round((bar.w * Math.max(0, Math.min(100, c.mood))) / 100), bar.h);
}

function drawMat(g: G, r: Renderer, v: View, reg: Region): void {
  box(g, reg, COLORS.panel);
  const st = v.state.station;
  const glass = st.glassId === null ? undefined : r.glasses.get(st.glassId);
  if (!glass) {
    font(g, 18);
    label(g, r.t('mat.empty'), reg.x + reg.w / 2, reg.y + reg.h / 2, reg.w - 16, COLORS.textDim, 'center');
    return;
  }
  font(g, 18, true);
  label(g, glass.name, reg.x + reg.w / 2, reg.y + 18, reg.w - 16, COLORS.text, 'center');

  // The glass outline: its height and width grow with its capacity.
  const cap = glass.capacityTenthsMl;
  const share = cap / r.maxCapacity;
  const gh = Math.round(40 + 108 * share);
  const gw = Math.round(56 + 44 * share);
  const bottom = reg.y + reg.h - 34;
  const gx = Math.round(reg.x + (reg.w - gw) / 2);
  const top = bottom - gh;
  const scale = gh / cap;

  // Ice at the bottom, then one layer for each ingredient in the order of the contents.
  let y = bottom;
  const scoop = r.ctx.content.rules.ice.scoopTenthsMl;
  for (let i = 0; i < st.iceScoops; i++) {
    const h = scoop * scale;
    g.fillStyle = COLORS.ice;
    g.fillRect(gx, y - h, gw, h);
    g.strokeStyle = '#9cc2d6';
    g.lineWidth = 1;
    g.strokeRect(gx + 4.5, y - h + 2.5, gw - 9, Math.max(1, h - 5));
    y -= h;
  }
  for (const c of st.contents) {
    const h = c.tenthsMl * scale;
    g.fillStyle = r.colors.get(c.ingredientId) ?? COLORS.textDim;
    g.fillRect(gx, y - h, gw, h);
    y -= h;
  }
  // The live pour and the drip: a stream from above the glass to the surface.
  const flowing = v.state.pour ?? v.state.drip;
  if (flowing) {
    g.fillStyle = r.colors.get(flowing.ingredientId) ?? COLORS.textDim;
    const sw = v.state.pour ? 6 : 2;
    const from = reg.y + 30;
    g.fillRect(gx + gw / 2 - sw / 2, from, sw, Math.max(0, y - from));
  }
  g.strokeStyle = COLORS.glass;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(gx - 1.5, top);
  g.lineTo(gx - 1.5, bottom + 1.5);
  g.lineTo(gx + gw + 1.5, bottom + 1.5);
  g.lineTo(gx + gw + 1.5, top);
  g.stroke();

  // Garnishes on the rim, then the done methods and garnish names under the glass.
  st.garnishIds.forEach((_, i) => {
    g.fillStyle = '#6fbf4a';
    g.beginPath();
    g.arc(gx + gw - 4 - i * 14, top, 8, 0, Math.PI * 2);
    g.fill();
  });
  const notes = [
    ...st.methods.map((m) => idText(r.t, 'method.done', m)),
    ...st.garnishIds.map((id) => r.garnishNames.get(id) ?? id),
  ];
  if (notes.length > 0) {
    font(g, 15);
    label(g, notes.join(' + '), reg.x + reg.w / 2, reg.y + reg.h - 16, reg.w - 16, COLORS.accent, 'center');
  }
}

/** The spill since the glass went on the mat, from the recent events. */
function spillOnGlass(recent: readonly GameEvent[]): number {
  let sum = 0;
  for (let i = recent.length - 1; i >= 0; i--) {
    const e = recent[i]!;
    if (e.name === 'glass_placed' || e.name === 'glass_dumped' || e.name === 'drink_served') break;
    if (e.name === 'spill') sum += Number(e.detail.amountTenthsMl) || 0;
  }
  return sum;
}

function drawContents(g: G, r: Renderer, v: View, reg: Region): void {
  const { t } = r;
  box(g, reg, COLORS.panel);
  const x = reg.x + 14;
  const right = reg.x + reg.w - 14;
  const w = reg.w - 28;
  font(g, 17, true);
  label(g, t('contents.title'), x, reg.y + 18, w);
  const st = v.state.station;
  const glass = st.glassId === null ? undefined : r.glasses.get(st.glassId);
  font(g, 16);
  if (!glass) {
    label(g, t('contents.no-glass'), x, reg.y + 50, w, COLORS.textDim);
    return;
  }
  let y = reg.y + 46;
  if (st.contents.length === 0 && st.iceScoops === 0) {
    label(g, t('contents.empty'), x, y, w, COLORS.textDim);
    y += 24;
  }
  for (const c of st.contents) {
    g.fillStyle = r.colors.get(c.ingredientId) ?? COLORS.textDim;
    g.fillRect(x, y - 7, 14, 14);
    const pouring = v.state.pour?.ingredientId === c.ingredientId;
    label(g, r.ingredientNames.get(c.ingredientId) ?? c.ingredientId, x + 22, y, w - 120, pouring ? COLORS.pourHighlight : COLORS.text);
    label(g, formatAmount(c.tenthsMl, v.units), right, y, 100, COLORS.text, 'right');
    y += 24;
  }
  const scoop = r.ctx.content.rules.ice.scoopTenthsMl;
  if (st.iceScoops > 0) {
    label(g, t('contents.ice', { scoops: st.iceScoops, amount: formatAmount(scoop, v.units) }), x, y, w, COLORS.textDim);
  }
  // The live pour and the drip.
  const pour = v.state.pour;
  const drip = v.state.drip;
  if (pour) {
    const name = r.ingredientNames.get(pour.ingredientId) ?? pour.ingredientId;
    label(g, t('contents.pouring', { name, amount: formatAmount(pour.pouredTenthsMl, v.units) }), x, reg.y + reg.h - 70, w, COLORS.pourHighlight);
  } else if (drip) {
    label(g, t('contents.drip', { name: r.ingredientNames.get(drip.ingredientId) ?? drip.ingredientId }), x, reg.y + reg.h - 70, w, COLORS.textDim);
  }
  // The total (liquid and ice) against the capacity, and the spill.
  let liquid = 0;
  for (const c of st.contents) liquid += c.tenthsMl;
  const used = liquid + st.iceScoops * scoop;
  font(g, 16, true);
  label(g, t('contents.total', { amount: formatAmount(used, v.units), capacity: formatAmount(glass.capacityTenthsMl, v.units) }), x, reg.y + reg.h - 44, w,
    used >= glass.capacityTenthsMl ? COLORS.spill : COLORS.text);
  const spill = spillOnGlass(v.recent);
  if (spill > 0) {
    font(g, 16);
    label(g, t('contents.spill', { amount: formatAmount(spill, v.units) }), x, reg.y + reg.h - 18, w, COLORS.spill);
  }
}

function drawBottle(g: G, r: Renderer, v: View, reg: Region): void {
  const id = reg.id ?? '';
  const pouring = v.state.pour?.ingredientId === id;
  box(g, reg, pouring ? '#4b4630' : COLORS.panel, pouring ? COLORS.pourHighlight : COLORS.panelEdge, pouring ? 4 : 1);
  // A bottle shape in the ingredient color: a neck and a body.
  const cx = reg.x + reg.w / 2;
  const bw = Math.min(44, reg.w - 20);
  g.fillStyle = r.colors.get(id) ?? COLORS.textDim;
  g.fillRect(cx - 6, reg.y + 10, 12, 18);
  g.fillRect(cx - bw / 2, reg.y + 28, bw, reg.h - 64);
  font(g, 14, pouring);
  label(g, r.ingredientNames.get(id) ?? id, cx, reg.y + reg.h - 18, reg.w - 8, pouring ? COLORS.pourHighlight : COLORS.text, 'center');
}

function drawGlassButton(g: G, r: Renderer, v: View, reg: Region): void {
  const glass = r.glasses.get(reg.id ?? '');
  const dim = v.state.station.glassId !== null;
  box(g, reg, COLORS.panel);
  if (!glass) return;
  const share = glass.capacityTenthsMl / r.maxCapacity;
  const gh = Math.round(14 + 34 * share);
  const gw = Math.round(18 + 14 * share);
  const cx = reg.x + reg.w / 2;
  const bottom = reg.y + 58;
  g.strokeStyle = dim ? COLORS.textDim : COLORS.glass;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx - gw / 2, bottom - gh);
  g.lineTo(cx - gw / 2, bottom);
  g.lineTo(cx + gw / 2, bottom);
  g.lineTo(cx + gw / 2, bottom - gh);
  g.stroke();
  font(g, 13, true);
  label(g, glass.name, cx, reg.y + reg.h - 30, reg.w - 6, dim ? COLORS.textDim : COLORS.text, 'center');
  font(g, 12);
  label(g, formatAmount(glass.capacityTenthsMl, v.units), cx, reg.y + reg.h - 13, reg.w - 6, COLORS.textDim, 'center');
}

function drawTool(g: G, reg: Region, name: string, note: string | null, swatch: string | null): void {
  box(g, reg, COLORS.panel);
  const cx = reg.x + reg.w / 2;
  if (swatch !== null) {
    g.fillStyle = swatch;
    g.fillRect(cx - 16, reg.y + 14, 32, 26);
  }
  font(g, 15, true);
  label(g, name, cx, reg.y + reg.h - (note === null ? 24 : 34), reg.w - 6, COLORS.text, 'center');
  if (note !== null) {
    font(g, 12);
    label(g, note, cx, reg.y + reg.h - 14, reg.w - 6, COLORS.textDim, 'center');
  }
}

function drawButton(g: G, reg: Region, text: string): void {
  box(g, reg, COLORS.button, COLORS.panelEdge);
  font(g, 16, true);
  label(g, text, reg.x + reg.w / 2, reg.y + reg.h / 2, reg.w - 8, COLORS.buttonText, 'center');
}

function drawHud(g: G, r: Renderer, v: View, reg: Region): void {
  const { t } = r;
  box(g, reg, COLORS.panel);
  const x = reg.x + 14;
  const w = reg.w - 28;
  font(g, 34, true);
  label(g, formatClock(barMinute(v.state.tick, r.ctx)), x, reg.y + 28, w, v.state.phase === 'open' ? COLORS.text : COLORS.spill);
  font(g, 20, true);
  label(g, t('hud.cash', { amount: formatMoney(v.state.cashCents, t) }), x, reg.y + 66, w);
  font(g, 17);
  label(g, t('hud.tips', { amount: formatMoney(v.state.stats.tipsCents, t) }), x, reg.y + 94, w, COLORS.textDim);
}

/** The free area left of the mat: the last call banner, the hint of a rejected command and the bot note. */
function drawNotes(g: G, r: Renderer, v: View): void {
  const area = { x: 16, y: 240, w: 480, h: 216 };
  if (v.state.phase === 'last_call') {
    const banner = { x: area.x, y: area.y, w: area.w, h: 72 };
    box(g, banner, COLORS.banner, '#e87a6f', 2);
    font(g, 34, true);
    label(g, r.t('hud.last-call'), banner.x + banner.w / 2, banner.y + 28, banner.w - 16, '#ffffff', 'center');
    font(g, 15);
    label(g, r.t('hud.last-call-note'), banner.x + banner.w / 2, banner.y + 56, banner.w - 16, '#ffe0dc', 'center');
  }
  const hint = lastRejection(v.recent, v.state.tick);
  if (hint !== null) {
    font(g, 22, true);
    label(g, textOr(r.t, `hint.${hint}`, 'hint.rejected'), area.x + area.w / 2, area.y + 112, area.w, COLORS.hint, 'center');
  }
  const notes = [v.bot ? r.t('shell.bot') : null, v.paused ? r.t('shell.paused') : null].filter((s) => s !== null);
  if (notes.length > 0) {
    font(g, 15);
    label(g, notes.join(' | '), area.x, area.y + area.h - 12, area.w, COLORS.textDim);
  }
}

/** The reason of the last rejected command in the last HINT_TICKS ticks, or null. */
export function lastRejection(recent: readonly GameEvent[], tick: number): string | null {
  for (let i = recent.length - 1; i >= 0; i--) {
    const e = recent[i]!;
    if (e.time < tick - HINT_TICKS) return null;
    // A release after a rejected pour start gives `not_pouring`. The first reason is the useful one.
    if (e.name === 'command_rejected' && e.detail.reason !== 'not_pouring') return String(e.detail.reason);
  }
  return null;
}

// ---------------------------------------------------------------- the summary screen

export function drawSummary(g: G, r: Renderer, v: View): void {
  const { t } = r;
  const s = v.state.stats;
  const money = (cents: number): string => formatMoney(cents, t);
  g.textBaseline = 'middle';
  g.fillStyle = COLORS.overlay;
  g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  font(g, 40, true);
  label(g, t('summary.title'), LOGICAL_W / 2, 56, LOGICAL_W - 64, COLORS.text, 'center');

  const row = (x: number, y: number, name: string, value: string, color: string = COLORS.text): void => {
    font(g, 20);
    label(g, name, x, y, 220, COLORS.textDim);
    font(g, 20, true);
    label(g, value, x + 320, y, 120, color, 'right');
  };

  // Left column: the money and the drinks. Right column: the grades.
  const lx = 260;
  const rx = 700;
  let y = 116;
  row(lx, y, t('summary.cash'), money(v.state.cashCents), v.state.cashCents < 0 ? COLORS.spill : COLORS.accent);
  row(lx, (y += 34), t('summary.revenue'), money(s.revenueCents));
  row(lx, (y += 34), t('summary.tips'), money(s.tipsCents));
  row(lx, (y += 34), t('summary.served'), String(s.served));
  row(lx, (y += 34), t('summary.comps'), String(s.comps));

  font(g, 20, true);
  label(g, t('summary.grades'), rx, 116, 320, COLORS.text);
  GRADES.forEach((grade, i) => row(rx, 150 + i * 30, idText(t, 'grade', grade), String(s.grades[grade])));

  // The new-shift button of the layout, in the middle of the screen.
  for (const reg of v.layout.summary) {
    if (reg.kind !== 'new-shift') continue;
    box(g, reg, COLORS.accent, '#ffe7a3', 2);
    font(g, 24, true);
    label(g, t('summary.new-shift'), reg.x + reg.w / 2, reg.y + reg.h / 2, reg.w - 16, '#202020', 'center');
    font(g, 15);
    label(g, t('summary.enter-hint'), reg.x + reg.w / 2, reg.y + reg.h + 18, reg.w, COLORS.textDim, 'center');
  }

  // Below the button: the trouble and the costs.
  y = 470;
  row(lx, y, t('summary.walkouts'), String(s.walkouts), s.walkouts > 0 ? COLORS.spill : COLORS.text);
  row(lx, (y += 34), t('summary.incidents'), String(s.incidents), s.incidents > 0 ? COLORS.spill : COLORS.text);
  y = 470;
  row(rx, y, t('summary.spill'), money(s.spillCents));
  row(rx, (y += 34), t('summary.waste'), money(s.wasteCents));
  row(rx, (y += 34), t('summary.cleaning'), money(s.cleaningCents));
}

// ---------------------------------------------------------------- loading and content problems

export function drawMessage(g: G, title: string, lines: readonly string[]): void {
  g.textBaseline = 'middle';
  g.fillStyle = COLORS.background;
  g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  font(g, 26, true);
  label(g, title, 40, 60, LOGICAL_W - 80, COLORS.text);
  font(g, 16);
  lines.slice(0, 28).forEach((line, i) => label(g, line, 40, 100 + i * 22, LOGICAL_W - 80, COLORS.spill));
}
