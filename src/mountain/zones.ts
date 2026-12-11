/**
 * Drop zones for the mountain map. Each zone groups real runs from
 * public/map/features.json (OpenStreetMap) by name. Anything a zone does not
 * list is left off the map's run lists (cat tracks, lift lines, minor segments).
 */
export interface ZoneDef {
  id: string;
  name: string;
  /** one friendly line shown on the zone card */
  blurb: string;
  /** shown as a small tag on the pin and card */
  tag?: 'Iconic' | 'Backcountry' | 'Cruisers' | 'Steeps';
  /** run names from features.json, in the order they are listed */
  runs: string[];
}

export const ZONES: ZoneDef[] = [
  {
    id: 'rendezvous',
    name: 'Rendezvous Bowl',
    blurb: 'Step off the Tram into a huge open bowl right under the summit.',
    runs: ['Rendezvous Bowl', 'Central Chute', 'Wally World', 'Bivouac', 'Hanging Rock', 'Rendezvous Trail'],
  },
  {
    id: 'corbets',
    name: "Corbet's & S&S",
    blurb: 'The famous ones. A cornice drop into a tight, steep couloir.',
    tag: 'Iconic',
    runs: ["Corbet's Couloir", 'S&S Couloir'],
  },
  {
    id: 'cheyenne',
    name: 'Cheyenne & Alta Chutes',
    blurb: 'Rolling bowls, little cliffs and the Alta Chutes below Sublette.',
    runs: ['Cheyenne Bowl', 'Dog Face', "Bernie's Bowl", 'Bird In The Hand', 'Two In The Bush (Table Rock)', 'Split Rock', "Pepi's Run", 'Flip Point', 'Alta Chute 1', 'Alta Chute 2', 'Alta Chute 3'],
  },
  {
    id: 'tensleep',
    name: 'Tensleep & the Cirque',
    blurb: 'North-facing powder stashes, chutes and long fall lines.',
    tag: 'Steeps',
    runs: ['Tensleep Bowl', 'Tensleep', 'Expert Chutes', 'Cirque', 'Cirque Bowl', 'Pair-A-Chutes', 'Downhill', 'Broadway', 'Snag Tree', 'Cirque Gully', "Jerry's Way", 'Amphitheater'],
  },
  {
    id: 'thunder',
    name: 'Thunder & Laramie',
    blurb: 'Fast groomers and bumps off the Thunder chair.',
    runs: ['Laramie Bowl', 'Laramie', 'Grand', 'Thunder', 'Paint Brush', 'Hoops Gap', 'Tower Three Chute', 'Gannett', 'Riverton Bowl', 'Lander Bowl'],
  },
  {
    id: 'bridger',
    name: 'Bridger Gondola',
    blurb: 'Friendly blues and cruisers from the top of the gondola.',
    tag: 'Cruisers',
    runs: ['Gros Ventre', 'Upper Sundance', 'Sundance', 'Lower Sundance', 'Camp Ground', 'Croaky Point', 'Ranger', 'Cascade', 'Coombs', 'Surprise', 'Blacktail', 'Avalanche', 'Woolsey Woods'],
  },
  {
    id: 'headwall',
    name: 'The Headwall',
    blurb: 'Short, punchy steeps off the ridge above the gondola.',
    runs: ['Beartooth', 'Fremont', 'Greybull', 'Moccasin', "Liar's Slide", 'The Stash'],
  },
  {
    id: 'shots',
    name: 'The Shots & Sheridan',
    blurb: 'Steep shots and wide bowls on the far north side.',
    runs: ['Shot 7', 'Shot 8', 'Shot 9', 'Limber Pine Chute', 'Sheridan Bowl', 'Dayton Bowl', 'Kemmerer (Upper)', 'Wide Open', 'Moran Woods', 'Sundog', 'Sleeping Indian'],
  },
  {
    id: 'hobacks',
    name: 'The Hobacks',
    blurb: 'Long lower-mountain laps down to the village.',
    runs: ['North Hoback', 'Middle Hoback', 'South Hoback', 'Cheyenne Gully', 'Lower Sublette Ridge', 'Rawlins Bowl', 'Buffalo Bowl', 'North Colter Ridge', 'South Colter Ridge', 'Elk Alley', 'Dicks Ditch', 'Tram Line', 'Slalom', 'F.I.S. Cut'],
  },
  {
    id: 'granite',
    name: 'Granite Canyon Gates',
    blurb: 'Out the gates into big, wild backcountry bowls.',
    tag: 'Backcountry',
    runs: ['Cody Bowl', 'Rock Springs Bowl', 'Four Shadows', 'No Shadows', 'Powder 8', 'Pucker Face'],
  },
];
