/** Fictional equipment brands. None of these are real trademarks. */

export type Discipline = 'snowboard' | 'ski';
export type Motif = 'chevrons' | 'sunburst' | 'stripes' | 'topo' | 'waves' | 'speckle';

export interface GearModel {
  name: string;
  /** Snowboard profile or ski waist. */
  spec: string;
  blurb: string;
  stats: { speed: number; carve: number; pop: number; float: number };
}

export interface Brand {
  id: string;
  name: string;
  tagline: string;
  origin: string;
  motif: Motif;
  /** Wordmark styling for the logo chip. */
  wordmark: { weight: number; italic?: boolean; spacing: number; upper?: boolean };
  colorways: { name: string; base: string; ink: string; accent: string }[];
  snowboard: GearModel;
  ski: GearModel;
}

export const BRANDS: Brand[] = [
  {
    id: 'northvane',
    name: 'Northvane',
    tagline: 'Built for the steep stuff.',
    origin: 'Est. 1994 · Teton Valley',
    motif: 'chevrons',
    wordmark: { weight: 800, spacing: 0.08, upper: true },
    colorways: [
      { name: 'Midnight', base: '#13294b', ink: '#f4f1ea', accent: '#ff5a36' },
      { name: 'Signal', base: '#ff5a36', ink: '#13294b', accent: '#f4f1ea' },
      { name: 'Bone', base: '#efe9dc', ink: '#13294b', accent: '#ff5a36' },
    ],
    snowboard: {
      name: 'Spire 158',
      spec: 'Directional camber',
      blurb: 'Stiff, damp and hungry for speed. Locks into a carve and refuses to wash out.',
      stats: { speed: 9, carve: 9, pop: 6, float: 6 },
    },
    ski: {
      name: 'Couloir 102',
      spec: '102 mm waist · Tip rocker',
      blurb: 'A charging big-mountain ski that stays calm when the chute gets tight.',
      stats: { speed: 9, carve: 8, pop: 5, float: 7 },
    },
  },
  {
    id: 'halcyon',
    name: 'Halcyon Supply',
    tagline: 'Float on.',
    origin: 'Est. 2009 · Driggs',
    motif: 'sunburst',
    wordmark: { weight: 600, spacing: 0.02 },
    colorways: [
      { name: 'Daybreak', base: '#ffd36e', ink: '#1d3557', accent: '#ff7b54' },
      { name: 'Sky', base: '#8fd3ff', ink: '#1d3557', accent: '#ffd36e' },
      { name: 'Cream', base: '#fff4e0', ink: '#e85d3f', accent: '#1d3557' },
    ],
    snowboard: {
      name: 'Daybreak 156',
      spec: 'Full rocker',
      blurb: 'Surfy, loose and playful. Built for deep days and lazy powder turns.',
      stats: { speed: 6, carve: 5, pop: 7, float: 10 },
    },
    ski: {
      name: 'Driftwood 112',
      spec: '112 mm waist · Full rocker',
      blurb: 'A powder plank that turns waist-deep snow into a slow-motion dream.',
      stats: { speed: 6, carve: 5, pop: 6, float: 10 },
    },
  },
  {
    id: 'kestrel',
    name: 'Kestrel Works',
    tagline: 'Strike fast. Land clean.',
    origin: 'Est. 2001 · Wilson',
    motif: 'stripes',
    wordmark: { weight: 900, italic: true, spacing: -0.01, upper: true },
    colorways: [
      { name: 'Talon', base: '#d7263d', ink: '#ffffff', accent: '#111418' },
      { name: 'Raven', base: '#111418', ink: '#ffffff', accent: '#d7263d' },
      { name: 'Chalk', base: '#f2f2f2', ink: '#111418', accent: '#d7263d' },
    ],
    snowboard: {
      name: 'Stoop 154',
      spec: 'Hybrid camber',
      blurb: 'Poppy and precise. The park lap board that still rips groomers.',
      stats: { speed: 7, carve: 7, pop: 10, float: 6 },
    },
    ski: {
      name: 'Talon 96',
      spec: '96 mm waist · Twin tip',
      blurb: 'Snappy all-mountain twin that loves side hits and switch landings.',
      stats: { speed: 7, carve: 8, pop: 9, float: 5 },
    },
  },
  {
    id: 'glacio',
    name: 'Glacio',
    tagline: 'Cold precision.',
    origin: 'Est. 1988 · Alpine Junction',
    motif: 'topo',
    wordmark: { weight: 300, spacing: 0.32, upper: true },
    colorways: [
      { name: 'Serac', base: '#dff3ff', ink: '#0b3c5d', accent: '#36b5e5' },
      { name: 'Crevasse', base: '#0b3c5d', ink: '#dff3ff', accent: '#5fe1ff' },
      { name: 'Moraine', base: '#2f3a40', ink: '#e8eef1', accent: '#9fe7ff' },
    ],
    snowboard: {
      name: 'Crevasse 160',
      spec: 'Positive camber',
      blurb: 'Surgical edge hold for hardpack, ice and high-speed groomers.',
      stats: { speed: 10, carve: 10, pop: 5, float: 4 },
    },
    ski: {
      name: 'Serac 88',
      spec: '88 mm waist · Camber',
      blurb: 'A carving scalpel. Lays trenches on corduroy at first chair.',
      stats: { speed: 9, carve: 10, pop: 5, float: 4 },
    },
  },
  {
    id: 'driftline',
    name: 'Driftline',
    tagline: 'Ride the in-between.',
    origin: 'Est. 2015 · Hoback',
    motif: 'waves',
    wordmark: { weight: 700, spacing: 0, upper: false },
    colorways: [
      { name: 'Lagoon', base: '#0f8b8d', ink: '#fdf6e3', accent: '#f6c445' },
      { name: 'Sunny', base: '#f6c445', ink: '#0f4c5c', accent: '#0f8b8d' },
      { name: 'Seafoam', base: '#bff0e3', ink: '#0f4c5c', accent: '#ff6f59' },
    ],
    snowboard: {
      name: 'Swell 152',
      spec: 'Hybrid rocker',
      blurb: 'Equal parts float and snap. One board, every condition.',
      stats: { speed: 7, carve: 7, pop: 8, float: 8 },
    },
    ski: {
      name: 'Wake 104',
      spec: '104 mm waist · Hybrid',
      blurb: 'A do-everything daily driver that makes every line feel like a playground.',
      stats: { speed: 7, carve: 7, pop: 8, float: 8 },
    },
  },
  {
    id: 'talus',
    name: 'Talus & Co.',
    tagline: 'Made for rough country.',
    origin: 'Est. 1979 · Moose',
    motif: 'speckle',
    wordmark: { weight: 700, spacing: 0.12, upper: true },
    colorways: [
      { name: 'Granite', base: '#5b6150', ink: '#f2ead8', accent: '#c8612f' },
      { name: 'Rust', base: '#c8612f', ink: '#f2ead8', accent: '#2c2f27' },
      { name: 'Lichen', base: '#d9d3b8', ink: '#2c2f27', accent: '#6d7a3f' },
    ],
    snowboard: {
      name: 'Scree 162',
      spec: 'Directional hybrid',
      blurb: 'A burly freeride tool for chutes, cliffs and sketchy run-outs.',
      stats: { speed: 8, carve: 8, pop: 7, float: 8 },
    },
    ski: {
      name: 'Boulder 108',
      spec: '108 mm waist · Tip & tail rocker',
      blurb: 'Bulletproof construction that shrugs off rocks and crud.',
      stats: { speed: 8, carve: 7, pop: 6, float: 9 },
    },
  },
];

export const brandById = (id: string) => BRANDS.find((b) => b.id === id) ?? BRANDS[0];
