// Front 1 — GOLDEN STORM (Coastal City, sandy/warm palette, missions 1-5)
// Front 2 — FROZEN SKY   (Arctic Tundra city, blue/ice palette, missions 6-10)  
// Front 3 — ASHEN INFERNO (Volcanic ruins, dark red palette, missions 11-15)

export const FRONTS = [
  {
    id: 1, name: 'Front 1 — Golden Storm',
    desc: 'A coastal city under siege. Scout dragons probe the outer walls before the main assault.',
    region: 'GOLDEN STORM', theme: 'coastal',
    missionRange: [1, 5],
  },
  {
    id: 2, name: 'Front 2 — Frozen Sky',
    desc: 'An arctic settlement locked in a polar siege. Armored dragons and blizzard conditions test your limits.',
    region: 'FROZEN SKY', theme: 'arctic',
    missionRange: [6, 10],
  },
  {
    id: 3, name: 'Front 3 — Ashen Inferno',
    desc: 'A volcanic wasteland city. Ancient titans lead the final dragon apocalypse.',
    region: 'ASHEN INFERNO', theme: 'volcanic',
    missionRange: [11, 15],
  },
]

export const MISSIONS = [
  // ═══════════════════════════════════════════════════════════════
  // FRONT 1 — GOLDEN STORM (Coastal City, Warm Light)
  // Map layouts: harbor-grid → diagonal-avenue → tower-district → twin-centers → canyon-corridor
  // ═══════════════════════════════════════════════════════════════
  {
    id: 1, front: 1, frontName: 'Golden Storm',
    name: 'Shoreline Intercept',
    desc: 'Dragon scouts detected crossing the harbor. Intercept before they reach the coastal district.',
    dragonCount: 3, dragonSpeed: 1.2, dragonHealth: 1,
    cityHealth: 100, timeLimit: 45, reward: 'Laser Upgrade',
    mapLayout: 'harbor-grid',
    mapHint: 'Coastal harbor with piers and low-rise grid blocks.',
  },
  {
    id: 2, front: 1, frontName: 'Golden Storm',
    name: 'The Vanguard',
    desc: 'A tight formation of swift flyers approaches along the diagonal boulevard. Cut them off.',
    dragonCount: 5, dragonSpeed: 1.5, dragonHealth: 1,
    cityHealth: 100, timeLimit: 60, reward: 'Armor Plating',
    mapLayout: 'diagonal-avenue',
    mapHint: 'Wide diagonal avenues split the city into wedges. Watch the corridors.',
  },
  {
    id: 3, front: 1, frontName: 'Golden Storm',
    name: 'Tower District Siege',
    desc: 'Dragons have breached the financial towers! Defend the high-rise cluster at any cost.',
    dragonCount: 7, dragonSpeed: 1.4, dragonHealth: 1,
    cityHealth: 80, timeLimit: 60, reward: 'Speed Booster',
    mapLayout: 'tower-district',
    mapHint: 'Cluster of supertalls in the city core surrounded by open plaza.',
  },
  {
    id: 4, front: 1, frontName: 'Golden Storm',
    name: 'Twin-Center Pincer',
    desc: 'Two swarms attack from opposite sides of the dual-center district simultaneously.',
    dragonCount: 8, dragonSpeed: 1.6, dragonHealth: 1,
    cityHealth: 100, timeLimit: 75, reward: 'Missile Array',
    mapLayout: 'twin-centers',
    mapHint: 'Two downtown cores separated by a wide open corridor. Split focus required.',
  },
  {
    id: 5, front: 1, frontName: 'Golden Storm',
    name: 'Canyon Run',
    desc: 'Dragons exploit the canyon boulevard, flying low to mask radar. Chase them down.',
    dragonCount: 10, dragonSpeed: 1.8, dragonHealth: 1,
    cityHealth: 100, timeLimit: 90, reward: 'Repair Nanites',
    mapLayout: 'canyon-corridor',
    mapHint: 'Deep street canyon running north-south. Dragons hug the canyon floor.',
  },

  // ═══════════════════════════════════════════════════════════════
  // FRONT 2 — FROZEN SKY (Arctic Settlement, Ice & Steel)
  // Map layouts: impact-crater → frozen-river → dense-financial → industrial-yard → ice-fortress
  // ═══════════════════════════════════════════════════════════════
  {
    id: 6, front: 2, frontName: 'Frozen Sky',
    name: 'Impact Zone',
    desc: 'An ancient crater holds the city core. A massive armored Behemoth leads the charge — it takes multiple direct hits.',
    dragonCount: 6, dragonSpeed: 1.0, dragonHealth: 5,
    cityHealth: 100, timeLimit: 90, reward: 'Plasma Blaster',
    mapLayout: 'impact-crater',
    mapHint: 'Circular blast crater with dense inner ring and open rim approaches.',
  },
  {
    id: 7, front: 2, frontName: 'Frozen Sky',
    name: 'Crimson Eclipse',
    desc: 'A blizzard has tinted the sky crimson. Twelve fast raiders cross the frozen river delta.',
    dragonCount: 12, dragonSpeed: 2.0, dragonHealth: 1,
    cityHealth: 90, timeLimit: 90, reward: 'Thermal Visor',
    mapLayout: 'frozen-river',
    mapHint: 'Diagonal frozen river splits the city. Expect flanking runs along the ice.',
  },
  {
    id: 8, front: 2, frontName: 'Frozen Sky',
    name: 'Financial Inferno',
    desc: 'Fast Wyverns are torching the steel-and-glass financial district. Every second costs lives.',
    dragonCount: 15, dragonSpeed: 2.3, dragonHealth: 1,
    cityHealth: 70, timeLimit: 100, reward: 'Shield Generator',
    mapLayout: 'dense-financial',
    mapHint: 'Packed supertall grid. Very limited approach lanes — close-quarters fight.',
  },
  {
    id: 9, front: 2, frontName: 'Frozen Sky',
    name: 'Iron Hide Convoy',
    desc: 'Armored drakes push through the industrial yard in a tight wedge formation.',
    dragonCount: 8, dragonSpeed: 1.5, dragonHealth: 3,
    cityHealth: 100, timeLimit: 120, reward: 'Flak Cannon',
    mapLayout: 'industrial-yard',
    mapHint: 'Wide factory blocks with open loading yards. Armored drakes ignore glancing shots.',
  },
  {
    id: 10, front: 2, frontName: 'Frozen Sky',
    name: 'Ice Fortress Assault',
    desc: 'The ice fortress has been breached. Survive a relentless two-minute assault across the frozen ramparts.',
    dragonCount: 20, dragonSpeed: 2.1, dragonHealth: 1,
    cityHealth: 100, timeLimit: 120, reward: 'Hyperdrive',
    mapLayout: 'ice-fortress',
    mapHint: 'Concentric ice walls with four open gate corridors. Defend all cardinal directions.',
  },

  // ═══════════════════════════════════════════════════════════════
  // FRONT 3 — ASHEN INFERNO (Volcanic Ruins, Maximum Difficulty)
  // Map layouts: radial-night → refinery → megacity → breach-ruins → dragon-citadel
  // ═══════════════════════════════════════════════════════════════
  {
    id: 11, front: 3, frontName: 'Ashen Inferno',
    name: 'Midnight Raid',
    desc: 'Night has fallen over the radial city. Dragon silhouettes swarm from every direction.',
    dragonCount: 18, dragonSpeed: 2.5, dragonHealth: 2,
    cityHealth: 100, timeLimit: 120, reward: 'Photon Beam',
    mapLayout: 'radial-night',
    mapHint: 'Radial streets emanate from a central plaza. All angles are valid attack vectors.',
  },
  {
    id: 12, front: 3, frontName: 'Ashen Inferno',
    name: 'Volcanic Ash',
    desc: 'Ash clouds choke the refinery district. Engine thrust is reduced — manage your momentum.',
    dragonCount: 15, dragonSpeed: 2.2, dragonHealth: 3,
    cityHealth: 85, timeLimit: 100, reward: 'Core Overclock',
    mapLayout: 'refinery',
    mapHint: 'Industrial refinery towers in repeating rows. Tight corridors between tank farms.',
  },
  {
    id: 13, front: 3, frontName: 'Ashen Inferno',
    name: 'Omega Swarm',
    desc: 'The largest dragon swarm ever recorded descends on the megacity. Spray and pray, pilot.',
    dragonCount: 22, dragonSpeed: 2.7, dragonHealth: 1,
    cityHealth: 120, timeLimit: 150, reward: 'Nuke Strike',
    mapLayout: 'megacity',
    mapHint: 'Sprawling megacity with ultra-dense supertall clusters and long approach vectors.',
  },
  {
    id: 14, front: 3, frontName: 'Ashen Inferno',
    name: 'Breach Protocol',
    desc: 'City shields are down! Ruins everywhere. A single dragon reaching the core means instant failure.',
    dragonCount: 12, dragonSpeed: 3.0, dragonHealth: 3,
    cityHealth: 60, timeLimit: 90, reward: 'God Mode Engine',
    // Any dragon inside 60 m of the city centre ends the sortie (Scene.jsx).
    coreBreach: true,
    mapLayout: 'breach-ruins',
    mapHint: 'Half the city is already rubble. Chokepoints define the last defensible streets.',
  },
  {
    id: 15, front: 3, frontName: 'Ashen Inferno',
    name: 'The Dragon King',
    desc: 'Defeat the ultimate red Dragon King before it incinerates the last standing citadel.',
    dragonCount: 1, dragonSpeed: 1.8, dragonHealth: 32,
    // Single-target finale: no spawn pacing to stretch the fight, so the King
    // needs an explicit HP budget (~50s against a maxed Tempest Mk.II).
    bossHealth: 4500,
    cityHealth: 100, timeLimit: 180, reward: 'Victory',
    mapLayout: 'dragon-citadel',
    mapHint: 'The Dragon Citadel: a moated fortress with four gate corridors — the King\'s lair.',
  },
]

// Endless keeps id 99 for game logic, but carries the chosen campaign map id
// so the city layout, weather and spawn point follow that map.
// The real first-clear payout. Shared by the store and both reward labels so
// the UI can never advertise a value the victory screen does not pay.
export function firstClearBonus(id) {
  return 100 + 20 * (Number(id) || 0)
}

export function mapIdForMission(mission) {
  const id = Number(mission?.mapId ?? mission?.id)
  return Number.isFinite(id) && id >= 1 && id <= MISSIONS.length ? Math.floor(id) : 1
}

// QA/debug handle: lets puppeteer diagnostics start real missions by id.
if (typeof window !== 'undefined') window.__MISSIONS = MISSIONS
