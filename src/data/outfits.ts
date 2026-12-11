export const JACKET_STYLES = [
  { id: 'shell', name: 'Shell', desc: 'Light, technical, high collar' },
  { id: 'puffer', name: 'Puffer', desc: 'Quilted insulation' },
  { id: 'anorak', name: 'Anorak', desc: 'Pullover with hood & kangaroo pocket' },
] as const;

export const PANTS_STYLES = [
  { id: 'bib', name: 'Bib', desc: 'Overalls with straps' },
  { id: 'cargo', name: 'Cargo', desc: 'Baggy with side pockets' },
  { id: 'slim', name: 'Slim', desc: 'Tapered race fit' },
] as const;

export const HEADWEAR = [
  { id: 'helmet', name: 'Helmet' },
  { id: 'beanie', name: 'Beanie' },
] as const;

export const LENSES = [
  { id: 'gold', name: 'Gold', color: '#ffb43a', tint: '#ff7a1a' },
  { id: 'ice', name: 'Ice', color: '#7fe6ff', tint: '#2f7bff' },
  { id: 'rose', name: 'Rose', color: '#ff7fb0', tint: '#b03aff' },
  { id: 'smoke', name: 'Smoke', color: '#5a6170', tint: '#1b1f29' },
] as const;

/** Fabric swatches chosen to stay readable against snow. */
export const FABRIC = [
  '#ff5a36', '#ffb703', '#f4f1ea', '#2ec4b6', '#3a86ff', '#13294b',
  '#8338ec', '#ff4d8d', '#6a994e', '#3d405b', '#1b1b1e', '#c8612f',
];

export const SKIN = ['#f5d0b5', '#e8b48f', '#c98e62', '#a86b43', '#7a4a2a', '#4f2f1c'];

export type JacketStyle = (typeof JACKET_STYLES)[number]['id'];
export type PantsStyle = (typeof PANTS_STYLES)[number]['id'];
export type Headwear = (typeof HEADWEAR)[number]['id'];
export type Lens = (typeof LENSES)[number]['id'];
