// Real lifts serving the Rendezvous Mountain section of Jackson Hole.
// Specs: lift-world.info, skiresort.info, liftblog.com, PeakVisor (station elevations), Wikipedia.
// Endpoints are map metres (+x east, -z north). The map bakes each lift's stations and towers from
// OpenStreetMap (map.liftLines, from public/map/features.json); those win over the anchors and the
// fallback coordinates here, and the towers are then only raised to clear the snow.

export const LIFTS = [
  {
    id: 'tram', name: 'Aerial Tram', kind: 'tram',
    // 100-passenger jig-back, Doppelmayr CTEC 2008, 5 towers, 10 m/s, slope length 3,799 m
    bottom: [3076, 497], top: [-351, -573], anchors: ['tram_base_dir', 'tram_top'],
    speed: 10, dwell: 45, gauge: 13.5, towersTarget: 5,
    stationRopeH: { bottom: 9, top: 9 },
  },
  {
    id: 'bridger', name: 'Bridger Gondola', kind: 'gondola',
    // 8-passenger monocable detachable, Poma 1997, 2,649 m, 2,400 p/h
    bottom: [3044, 374], top: [990, -1066], anchors: ['gondola_base_dir', 'gondola_top'],
    speed: 5.5, capacity: 2400, seats: 8, gauge: 6.2, upSide: 1,
    clearance: 9, minTowerH: 8, maxTowerH: 30, maxSpan: 210,
  },
  {
    id: 'sublette', name: 'Sublette Quad', kind: 'chair',
    // Leitner-Poma detachable quad 2024, 1,220 m, 15 towers, 5.08 m/s; chairs ascend on the looker's left
    bottom: [906, 293], top: [-55, -281], anchors: ['sublette_bottom', 'sublette_top'],
    speed: 5.08, capacity: 2200, seats: 4, detach: true, gauge: 5.6, upSide: -1,
    clearance: 7, minTowerH: 7, maxTowerH: 20, maxSpan: 88, chairColor: 0x1d2c44,
  },
  {
    id: 'thunder', name: 'Thunder Quad', kind: 'chair',
    // Leitner-Poma detachable quad 2022, 1,101 m; chairs ascend on the looker's right
    bottom: [1445, -179], top: [434, -338], anchors: ['thunder_bottom', 'thunder_top'],
    speed: 5.0, capacity: 2200, seats: 4, detach: true, gauge: 5.6, upSide: 1,
    clearance: 7, minTowerH: 7, maxTowerH: 20, maxSpan: 92, chairColor: 0x3a1f22,
  },
  {
    id: 'marmot', name: 'Marmot Double', kind: 'chair',
    // fixed-grip double (CTEC, ex East Ridge), 1,001 m, from beside the Thunder base up to the gondola summit
    bottom: [1475, -240], top: [1001, -1042], anchors: ['marmot_bottom', 'marmot_top'],
    speed: 2.3, capacity: 1100, seats: 2, detach: false, gauge: 4.0, upSide: 1,
    clearance: 6, minTowerH: 6, maxTowerH: 16, maxSpan: 80, chairColor: 0x2a3036,
  },
];
