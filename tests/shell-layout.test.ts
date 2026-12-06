import { describe, expect, it } from 'vitest';
import { computeLayout, hitTest, LOGICAL_H, LOGICAL_W, MIN_HIT, type Region } from '../src/shell/layout.ts';
import { loadContext } from '../tools/content.ts';

const content = loadContext().content;
const layout = computeLayout(content);
const clickable = [...layout.regions, ...layout.summary];

const overlaps = (a: Region, b: Region): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const center = (r: Region): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
const ofKind = (kind: Region['kind']) => layout.regions.filter((r) => r.kind === kind);

describe('computeLayout with the real content', () => {
  it('is 1280 x 720', () => {
    expect([layout.width, layout.height]).toEqual([LOGICAL_W, LOGICAL_H]);
  });

  it('keeps every clickable region inside the screen and at least 48 x 48', () => {
    for (const r of [...clickable, ...layout.panels]) {
      expect(r.x, JSON.stringify(r)).toBeGreaterThanOrEqual(0);
      expect(r.y, JSON.stringify(r)).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, JSON.stringify(r)).toBeLessThanOrEqual(LOGICAL_W);
      expect(r.y + r.h, JSON.stringify(r)).toBeLessThanOrEqual(LOGICAL_H);
    }
    for (const r of clickable) {
      expect(r.w, JSON.stringify(r)).toBeGreaterThanOrEqual(MIN_HIT);
      expect(r.h, JSON.stringify(r)).toBeGreaterThanOrEqual(MIN_HIT);
    }
  });

  it('has no overlap between clickable regions of one layer, or with a panel', () => {
    for (const list of [layout.regions, layout.summary]) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          expect(overlaps(list[i]!, list[j]!), `${JSON.stringify(list[i])} ${JSON.stringify(list[j])}`).toBe(false);
        }
      }
    }
    for (const r of layout.regions) for (const p of layout.panels) expect(overlaps(r, p), `${r.kind} ${p.kind}`).toBe(false);
  });

  it('has one region for each glass, ingredient, garnish and spot', () => {
    expect(ofKind('glass').map((r) => r.id)).toEqual(content.glasses.map((g) => g.id));
    expect(ofKind('bottle').map((r) => r.id)).toEqual(content.ingredients.map((i) => i.id));
    expect(ofKind('garnish').map((r) => r.id)).toEqual(content.garnishes.map((g) => g.id));
    expect(ofKind('customer').map((r) => r.index)).toEqual([...Array(content.rules.shift.spots).keys()]);
    expect(ofKind('method').map((r) => r.id)).toEqual(['stir', 'shake', 'blend']);
    for (const kind of ['ice', 'mat', 'sink', 'book', 'units'] as const) expect(ofKind(kind), kind).toHaveLength(1);
    expect(layout.panels.map((p) => p.kind).sort()).toEqual(['contents', 'hud']);
  });

  it('puts the zones in the bands of GDD section 12', () => {
    const mat = ofKind('mat')[0]!;
    const hud = layout.panels.find((p) => p.kind === 'hud')!;
    for (const c of ofKind('customer')) expect(c.y + c.h).toBeLessThanOrEqual(mat.y);
    for (const kind of ['bottle', 'glass', 'ice', 'method', 'garnish', 'sink'] as const) {
      for (const r of ofKind(kind)) expect(r.y, kind).toBeGreaterThanOrEqual(mat.y + mat.h);
    }
    expect(hud.x + hud.w).toBeGreaterThan(LOGICAL_W - 100);
    expect(hud.y).toBeLessThan(100);
  });

  it('finds the center of each region with hitTest', () => {
    for (const r of layout.regions) expect(hitTest(layout, ...center(r))).toBe(r);
    for (const r of layout.summary) expect(hitTest(layout, ...center(r), 'summary')).toBe(r);
  });

  it('never hits a panel, and finds new-shift only on the summary layer', () => {
    for (const p of layout.panels) expect(hitTest(layout, ...center(p))).toBeNull();
    const button = layout.summary.find((r) => r.kind === 'new-shift')!;
    const [cx, cy] = center(button);
    expect(Math.abs(cx - LOGICAL_W / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(cy - LOGICAL_H / 2)).toBeLessThanOrEqual(1);
    expect(hitTest(layout, cx, cy)?.kind).not.toBe('new-shift');
    expect(hitTest(layout, cx, cy, 'summary')).toBe(button);
    expect(hitTest(layout, ...center(ofKind('sink')[0]!), 'summary')).toBeNull();
  });

  it('gives null outside every region', () => {
    expect(hitTest(layout, 2, 2)).toBeNull();
    expect(hitTest(layout, -10, 300)).toBeNull();
  });
});

describe('computeLayout follows the content', () => {
  it('gives one more bottle slot for one more ingredient', () => {
    const more = {
      ...content,
      ingredients: [...content.ingredients, { id: 'test-bitters', name: 'Bitters', kind: 'other' as const, abvPermille: 450, flowTenthsMlPerSec: 50, priceCentsPerLitre: 4000 }],
    };
    const bottles = computeLayout(more).regions.filter((r) => r.kind === 'bottle');
    expect(bottles).toHaveLength(content.ingredients.length + 1);
    expect(bottles.at(-1)?.id).toBe('test-bitters');
  });

  it('gives one customer region for each spot', () => {
    for (const spots of [1, 4, 6]) {
      const c = { ...content, rules: { ...content.rules, shift: { ...content.rules.shift, spots } } };
      const regions = computeLayout(c).regions.filter((r) => r.kind === 'customer');
      expect(regions).toHaveLength(spots);
      for (const r of regions) expect(r.w).toBeGreaterThanOrEqual(MIN_HIT);
    }
  });

  it('wraps the bottles to two rows and keeps 48 x 48 with many ingredients', () => {
    const base = content.ingredients[0]!;
    const many = { ...content, ingredients: Array.from({ length: 30 }, (_, i) => ({ ...base, id: `b-${i}` })) };
    const l = computeLayout(many);
    const bottles = l.regions.filter((r) => r.kind === 'bottle');
    expect(bottles).toHaveLength(30);
    for (const r of bottles) {
      expect(r.w).toBeGreaterThanOrEqual(MIN_HIT);
      expect(r.h).toBeGreaterThanOrEqual(MIN_HIT);
      expect(r.x + r.w).toBeLessThanOrEqual(LOGICAL_W);
    }
    for (let i = 0; i < l.regions.length; i++) {
      for (let j = i + 1; j < l.regions.length; j++) expect(overlaps(l.regions[i]!, l.regions[j]!)).toBe(false);
    }
  });
});
