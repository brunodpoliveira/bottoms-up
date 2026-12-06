// The screen layout of the bar in logical pixels (1280 x 720). Pure: no DOM.
// GDD section 12: customers at the top, the mat and the contents panel in the center,
// bottles and tools at the bottom, the clock and the cash in a corner.
// The slots come from the content. This file holds no content ids.

import type { ContentBundle } from '../content/schema.ts';
import type { Method } from '../core/index.ts';

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
/** The smallest side of a clickable region. */
export const MIN_HIT = 48;

export type ClickKind =
  | 'customer' | 'glass' | 'ice' | 'bottle' | 'method' | 'garnish'
  | 'mat' | 'sink' | 'book' | 'units' | 'new-shift' | 'menu-item';
export type PanelKind = 'contents' | 'hud';
export type RegionKind = ClickKind | PanelKind;

export interface Region {
  readonly kind: RegionKind;
  /** The content id (glass, bottle, garnish), the method, or the menu item. */
  readonly id?: string;
  /** The spot of a customer region. */
  readonly index?: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** `bar`: the bar during the shift. `summary`: the summary screen after the shift. */
export type Layer = 'bar' | 'summary';

export interface Layout {
  readonly width: number;
  readonly height: number;
  /** The clickable regions of the bar layer. They do not overlap. */
  readonly regions: readonly Region[];
  /** The panels. They are not clickable. */
  readonly panels: readonly Region[];
  /** The clickable regions of the summary layer. */
  readonly summary: readonly Region[];
}

export const METHODS: readonly Exclude<Method, 'build'>[] = ['stir', 'shake', 'blend'];

const MARGIN = 16;
const GAP = 8;
const GROUP_GAP = 24;

/** The bands of GDD section 12. */
const TOP = { y: 16, h: 208 };
const CENTER = { y: 240, h: 216 };
const BOTTLES = { y: 472, h: 112 };
const TOOLS = { y: 600, h: 104 };
/** The corner with the clock, the cash and the two buttons. */
const CORNER = { x: 1032, w: LOGICAL_W - MARGIN - 1032 };

interface Cell {
  readonly kind: ClickKind;
  readonly id?: string;
}

/**
 * Puts cells in a row inside a box. Groups have a wider gap between them.
 * The cells wrap to more rows when a row is too narrow for MIN_HIT.
 * The row is centered and a cell is at most `maxW` wide.
 */
function row(groups: readonly (readonly Cell[])[], box: { x: number; y: number; w: number; h: number }, maxW: number): Region[] {
  const cells = groups.flatMap((g, gi) => g.map((c, i) => ({ ...c, groupStart: gi > 0 && i === 0 })));
  const n = cells.length;
  if (n === 0) return [];
  const groupGaps = groups.filter((g) => g.length > 0).length - 1;
  const fit = (cols: number, gaps: number): number => Math.floor((box.w - (cols - 1) * GAP - gaps * (GROUP_GAP - GAP)) / cols);
  // One row if every cell is wide enough. Else a grid with plain gaps.
  if (fit(n, groupGaps) >= MIN_HIT) {
    const w = Math.min(maxW, fit(n, groupGaps));
    const total = n * w + (n - 1) * GAP + groupGaps * (GROUP_GAP - GAP);
    let x = box.x + Math.floor((box.w - total) / 2);
    return cells.map((c, i) => {
      if (i > 0) x += c.groupStart ? GROUP_GAP : GAP;
      const r = region(c, x, box.y, w, box.h);
      x += w;
      return r;
    });
  }
  const cols = Math.max(1, Math.floor((box.w + GAP) / (MIN_HIT + GAP)));
  const rows = Math.ceil(n / cols);
  const w = fit(cols, 0);
  const h = Math.floor((box.h - (rows - 1) * GAP) / rows);
  return cells.map((c, i) => region(c, box.x + (i % cols) * (w + GAP), box.y + Math.floor(i / cols) * (h + GAP), w, h));
}

function region(c: Cell, x: number, y: number, w: number, h: number): Region {
  return c.id === undefined ? { kind: c.kind, x, y, w, h } : { kind: c.kind, id: c.id, x, y, w, h };
}

export function computeLayout(content: ContentBundle): Layout {
  const regions: Region[] = [];

  // Top band: one customer region for each spot, left of the corner.
  const spots = content.rules.shift.spots;
  const custBox = { x: MARGIN, y: TOP.y, w: CORNER.x - GROUP_GAP - MARGIN, h: TOP.h };
  const custW = Math.min(300, Math.floor((custBox.w - (spots - 1) * GROUP_GAP) / spots));
  const custTotal = spots * custW + (spots - 1) * GROUP_GAP;
  for (let s = 0; s < spots; s++) {
    const x = custBox.x + Math.floor((custBox.w - custTotal) / 2) + s * (custW + GROUP_GAP);
    regions.push({ kind: 'customer', index: s, x, y: custBox.y, w: custW, h: custBox.h });
  }

  // Corner: the clock and the cash panel, then the book and units buttons below it.
  const hud: Region = { kind: 'hud', x: CORNER.x, y: TOP.y, w: CORNER.w, h: 112 };
  const btnY = hud.y + hud.h + GAP;
  const btnW = Math.floor((CORNER.w - GAP) / 2);
  regions.push({ kind: 'book', x: CORNER.x, y: btnY, w: btnW, h: 72 });
  regions.push({ kind: 'units', x: CORNER.x + btnW + GAP, y: btnY, w: btnW, h: 72 });

  // Center band: the mat in the middle, the contents panel to its right.
  const mat: Region = { kind: 'mat', x: 520, y: CENTER.y, w: 240, h: CENTER.h };
  regions.push(mat);
  const contents: Region = { kind: 'contents', x: mat.x + mat.w + GROUP_GAP, y: CENTER.y, w: 380, h: CENTER.h };

  // Bottom band, upper row: one bottle for each ingredient.
  const wide = { x: MARGIN, w: LOGICAL_W - 2 * MARGIN };
  regions.push(...row([content.ingredients.map((i) => ({ kind: 'bottle', id: i.id }))], { ...wide, ...BOTTLES }, 128));

  // Bottom band, lower row: glasses, ice, methods, garnishes, sink.
  regions.push(...row([
    content.glasses.map((g) => ({ kind: 'glass', id: g.id })),
    [{ kind: 'ice' }],
    METHODS.map((m) => ({ kind: 'method', id: m })),
    content.garnishes.map((g) => ({ kind: 'garnish', id: g.id })),
    [{ kind: 'sink' }],
  ], { ...wide, ...TOOLS }, 112));

  const btn = { w: 240, h: 64 };
  const summary: Region[] = [{ kind: 'new-shift', x: (LOGICAL_W - btn.w) / 2, y: (LOGICAL_H - btn.h) / 2, w: btn.w, h: btn.h }];

  return { width: LOGICAL_W, height: LOGICAL_H, regions, panels: [hud, contents], summary };
}

export function contains(r: Region, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** The clickable region at a logical point on a layer, or null. Panels are never hit. */
export function hitTest(layout: Layout, x: number, y: number, layer: Layer = 'bar'): Region | null {
  const list = layer === 'summary' ? layout.summary : layout.regions;
  return list.find((r) => contains(r, x, y)) ?? null;
}
