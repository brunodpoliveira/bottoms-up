// The flat greybox colors (GDD section 12). One color for each ingredient.

import type { Ingredient } from '../content/schema.ts';

export const COLORS = {
  background: '#26272b',
  band: '#2f3136',
  panel: '#383a40',
  panelEdge: '#5a5d66',
  text: '#e6e6e6',
  textDim: '#a0a3ab',
  accent: '#f0c14b',
  pourHighlight: '#ffe27a',
  bubble: '#f4f1e8',
  bubbleText: '#202020',
  moodBack: '#1c1d20',
  moodLow: '#d9534f',
  moodMid: '#e3a33b',
  moodHigh: '#5cb85c',
  glass: '#cfe3ee',
  ice: '#f4fbff',
  mess: '#8a7a2e',
  banner: '#b8322a',
  hint: '#e0603a',
  spill: '#ff7b6b',
  button: '#4a5568',
  buttonText: '#ffffff',
  overlay: '#1d1e22',
} as const;

/** Known ingredient colors. Ingredients not in the table take a color from the palette by their place in the content. */
const BY_ID: Readonly<Record<string, string>> = {
  vodka: '#b9b4e8',
  rum: '#b5742d',
  gin: '#8fd3ae',
  tequila: '#e8d38a',
  'orange-juice': '#f39c26',
  cola: '#4a2a17',
  tonic: '#6fc3e0',
  beer: '#e0a62c',
};

const PALETTE = ['#7fb3d5', '#c39bd3', '#76d7c4', '#f7dc6f', '#f1948a', '#85c1e9', '#a9dfbf', '#edbb99'];

/** A map from ingredient id to its flat color. */
export function ingredientColors(ingredients: readonly Ingredient[]): Map<string, string> {
  return new Map(ingredients.map((i, n) => [i.id, BY_ID[i.id] ?? PALETTE[n % PALETTE.length]!]));
}

/** The color of a mood bar from 0 to 100. */
export function moodColor(mood: number): string {
  if (mood < 30) return COLORS.moodLow;
  if (mood < 60) return COLORS.moodMid;
  return COLORS.moodHigh;
}
