// Progression: XP, levels, mission journal, achievements, statistics.
export const MAX_LEVEL = 40;
export const xpFor = (lvl) => Math.round(90 * Math.pow(lvl, 1.45));

export const MISSIONS = [
  { id: 'bongs3', cat: 'HUNT', title: 'Glass hunting', desc: 'Collect 3 bongs of any grade', type: 'type', types: ['bong_mini', 'bong_gold', 'bong_legend'], need: 3, xp: 60, buds: 40 },
  { id: 'seeds5', cat: 'HUNT', title: 'Seed run', desc: 'Collect 5 seed packets', type: 'type', types: ['seeds', 'seeds_gold'], need: 5, xp: 60, buds: 40 },
  { id: 'goat4', cat: 'HUNT', title: 'Goat whisperer', desc: 'Find 4 GOAT statues', type: 'type', types: ['goat'], need: 4, xp: 140, buds: 120, unlock: 'hat:crown' },
  { id: 'chest3', cat: 'HUNT', title: 'Chest chaser', desc: 'Open 3 treasure chests', type: 'type', types: ['chest'], need: 3, xp: 120, buds: 110 },
  { id: 'tour', cat: 'EXPLORE', title: 'Know the map', desc: 'Visit all nine districts', type: 'districts', need: 9, xp: 160, buds: 120 },
  { id: 'deep', cat: 'EXPLORE', title: 'Go deeper', desc: 'Enter the Lost Tunnels vault', type: 'vault', need: 1, xp: 120, buds: 100 },
  { id: 'puzzle', cat: 'SECRET', title: 'Three levers', desc: 'Solve the lever puzzle underground', type: 'lever', need: 3, xp: 220, buds: 200, unlock: 'deco:pylon' },
  { id: 'race1', cat: 'DRIVE', title: 'Sektion circuit', desc: 'Finish the ring-road time trial under 95s', type: 'trial', need: 1, xp: 180, buds: 150, unlock: 'vehicle:muscle' },
  { id: 'race2', cat: 'DRIVE', title: 'Greenlands dash', desc: 'Finish the Greenlands trail under 70s', type: 'trial', need: 1, xp: 200, buds: 170 },
  { id: 'deliver1', cat: 'DELIVERY', title: 'Seed drop', desc: 'Deliver a seed parcel to the Trap lounge', type: 'delivery', need: 1, xp: 90, buds: 70 },
  { id: 'deliver2', cat: 'DELIVERY', title: 'Goat post', desc: 'Deliver a parcel to Creator Row', type: 'delivery', need: 1, xp: 120, buds: 90 },
  { id: 'build10', cat: 'BUILD', title: 'Cornerstone', desc: 'Place 10 blocks on a lot you own', type: 'build', need: 10, xp: 110, buds: 90, unlock: 'deco:planter' },
  { id: 'buildmix', cat: 'BUILD', title: 'Competition entry', desc: 'Use 4 different block styles on your lot', type: 'variety', need: 4, xp: 200, buds: 180, unlock: 'style:gold' },
  { id: 'drive5', cat: 'DRIVE', title: 'Road miles', desc: 'Drive 5 km in total', type: 'dist', need: 5000, xp: 150, buds: 120 },
];

export const ACHIEVEMENTS = [
  { id: 'first', title: 'First find', desc: 'Discover your first collectible', test: (s) => s.finds >= 1, xp: 20 },
  { id: 'ten', title: 'Ten deep', desc: 'Discover 10 collectibles', test: (s) => s.finds >= 10, xp: 60 },
  { id: 'epic', title: 'Epic taste', desc: 'Discover an epic or better', test: (s) => s.byRarity.epic + s.byRarity.legendary + s.byRarity.mythic >= 1, xp: 80 },
  { id: 'mythic', title: 'Mythic hand', desc: 'Discover a mythic', test: (s) => s.byRarity.mythic >= 1, xp: 200 },
  { id: 'walker', title: 'Walker', desc: 'Walk 2 km', test: (s) => s.dist >= 2000, xp: 40 },
  { id: 'driver', title: 'Wheelman', desc: 'Drive 10 km', test: (s) => s.driven >= 10000, xp: 120 },
  { id: 'builder', title: 'Builder', desc: 'Place 25 blocks', test: (s) => s.blocks >= 25, xp: 120 },
  { id: 'landowner', title: 'Deed holder', desc: 'Own a lot at Goat Estates', test: (s) => s.lots >= 1, xp: 100 },
  { id: 'collector', title: 'Collection complete', desc: 'Complete any collectible class', test: (s) => s.completed >= 1, xp: 250 },
  { id: 'level10', title: 'Sektion regular', desc: 'Reach level 10', test: (s) => s.level >= 10, xp: 0 },
];

export function blank() {
  return {
    xp: 0, level: 1, done: {}, active: null, ach: {}, unlock: {},
    stats: { finds: 0, byRarity: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, mythic: 0 }, dist: 0, driven: 0, blocks: 0, lots: 0, completed: 0, level: 1, playtime: 0 },
    log: [],
  };
}

export function addXp(prog, amount, onLevel) {
  prog.xp += Math.max(0, Math.round(amount));
  while (prog.level < MAX_LEVEL && prog.xp >= xpFor(prog.level)) {
    prog.xp -= xpFor(prog.level);
    prog.level++;
    prog.stats.level = prog.level;
    onLevel?.(prog.level);
  }
}

export function checkAchievements(prog) {
  const out = [];
  for (const a of ACHIEVEMENTS) {
    if (prog.ach[a.id]) continue;
    if (a.test(prog.stats)) {
      prog.ach[a.id] = 1;
      out.push(a);
    }
  }
  return out;
}

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || null;
}

export function progressOf(prog, mission, snapshot) {
  if (!mission) return { got: 0, need: 0 };
  const p = prog.progress?.[mission.id] || 0;
  return { got: Math.min(p, mission.need), need: mission.need };
}
