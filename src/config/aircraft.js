// Five warbirds unlocked as the campaign advances.
export const AIRCRAFT = [
  {
    id: 0, name: 'Sparrow Mk I', unlockAfter: 0, price: 0,
    desc: 'Agile vintage biplane fighter with balanced guns and handling.',
    speed: 1.0, health: 100, gunDamage: 1, fireRate: 0.16,
    color: '#4f78a8', trim: '#c4d2df', wing: '#365c88',
  },
  {
    id: 1, name: 'Falcon V2', unlockAfter: 5, price: 500,
    desc: 'Long-range escort fighter. Faster, stronger guns.',
    speed: 1.12, health: 115, gunDamage: 1.3, fireRate: 0.14,
    color: '#e2e8f0', trim: '#2563eb', wing: '#94a3b8',
  },
  {
    id: 2, name: 'Hawker Hurricane', unlockAfter: 10, price: 900,
    desc: 'Heavy gun platform. Tough airframe, big damage.',
    speed: 0.95, health: 150, gunDamage: 1.6, fireRate: 0.15,
    color: '#16a34a', trim: '#facc15', wing: '#15803d',
  },
  {
    id: 3, name: 'F4U Corsair', unlockAfter: 13, price: 1400,
    desc: 'Naval workhorse. Very tough, rapid fire.',
    speed: 1.05, health: 170, gunDamage: 1.8, fireRate: 0.12,
    color: '#1e3a8a', trim: '#ffffff', wing: '#1d4ed8',
  },
  {
    id: 4, name: 'Tempest Mk.II', unlockAfter: 15, price: 2000,
    desc: 'Late-war interceptor. Fastest and deadliest.',
    speed: 1.25, health: 160, gunDamage: 2.2, fireRate: 0.11,
    color: '#7c3aed', trim: '#f472b6', wing: '#6d28d9',
  },
]

export const UPGRADES = {
  gun: { name: 'Machine Guns', desc: '+damage, faster fire', baseCost: 100, max: 5 },
  armor: { name: 'Armor Plating', desc: '+25 max airframe health', baseCost: 120, max: 5 },
  engine: { name: 'Engine', desc: '+speed, faster boost regen', baseCost: 120, max: 5 },
  rocket: { name: 'Rocket Pods', desc: '+rocket damage, shorter cooldown', baseCost: 150, max: 5 },
}

export const DIFFICULTIES = ['Rookie', 'Veteran', 'Ace']

export function difficultyMods(d) {
  if (d === 'Rookie') return { speed: 0.7, health: 0.8, spawnMul: 1.6, gunRadius: 1.6, rocketLock: 0.35, cityDrain: 0.5, coinMul: 0.6, fireballRate: 0.5 }
  if (d === 'Ace') return { speed: 1.3, health: 1.3, spawnMul: 0.65, gunRadius: 0.7, rocketLock: 0.18, cityDrain: 1.8, coinMul: 1.6, fireballRate: 1.6 }
  return { speed: 1.0, health: 1.0, spawnMul: 1.0, gunRadius: 1.0, rocketLock: 0.25, cityDrain: 1.0, coinMul: 1.0, fireballRate: 1.0 }
}

export const REGIONS = [
  { id: 1, name: 'The Golden Storm', range: [1, 5] },
  { id: 2, name: 'Frozen Sky', range: [6, 10] },
  { id: 3, name: 'Ashen Inferno', range: [11, 15] },
]

export function regionOf(missionId) {
  if (missionId <= 5) return REGIONS[0].name
  if (missionId <= 10) return REGIONS[1].name
  return REGIONS[2].name
}
export function isBossMission(missionId) {
  return missionId === 5 || missionId === 10 || missionId === 15
}

export function bossForMission(missionId) {
  if (missionId === 5) return { name: 'Ancient Serpent', body: '#2d6a4f', dark: '#1b4332', breath: '#f97316', scale: 5.2 }
  if (missionId === 10) return { name: 'Frost Warden', body: '#e0f2fe', dark: '#7dd3fc', breath: '#7dd3fc', scale: 5 }
  if (missionId === 15) return { name: 'Ash Emperor', body: '#7f1d1d', dark: '#450a0a', breath: '#ef4444', scale: 5.6 }
  return null
}

export function weatherForMission(missionId) {
  // Keep region weather types stable for gameplay logic, but vary presentation per mission
  // so each 5-mission front has at least 3 distinct map/weather looks.
  if (missionId <= 5) {
    const variants = [
      { label: '⛈️ Thunderfront', fog: '#8a94a6', bg: '#5b6b82', particle: '#cbd5e1', fallSpeed: 38 },
      { label: '🌩️ Lightning Squall', fog: '#7f8ea3', bg: '#4f6178', particle: '#dbe7f3', fallSpeed: 42 },
      { label: '🌧️ Coastal Downpour', fog: '#95a0ae', bg: '#66758a', particle: '#c7d2df', fallSpeed: 34 },
      { label: '🌫️ Dusk Storm Haze', fog: '#8d8796', bg: '#5a5568', particle: '#d8d3df', fallSpeed: 30 },
      { label: '⛈️ Tempest Break', fog: '#8494aa', bg: '#536783', particle: '#e2e8f0', fallSpeed: 40 },
    ]
    return { type: 'storm', ...variants[(missionId - 1) % variants.length] }
  }
  if (missionId <= 10) {
    const variants = [
      { label: '❄️ Frozen Blizzard', fog: '#dbeafe', bg: '#93c5fd', particle: '#ffffff', fallSpeed: 14 },
      { label: '🌨️ Whiteout Drift', fog: '#e8f4ff', bg: '#a7cffd', particle: '#f8fbff', fallSpeed: 12 },
      { label: '🌬️ Arctic Gusts', fog: '#d4e6fa', bg: '#86baf4', particle: '#eef6ff', fallSpeed: 18 },
      { label: '🧊 Crystal Haze', fog: '#cfe7fb', bg: '#7fb2ec', particle: '#ffffff', fallSpeed: 10 },
      { label: '❄️ Polar Squall', fog: '#deefff', bg: '#9bc6fb', particle: '#f5faff', fallSpeed: 16 },
    ]
    return { type: 'blizzard', ...variants[(missionId - 6) % variants.length] }
  }
  const variants = [
    { label: '🌋 Ash Rain', fog: '#78716c', bg: '#44403c', particle: '#a8a29e', fallSpeed: 20 },
    { label: '🔥 Ember Fallout', fog: '#7a5f52', bg: '#4a342d', particle: '#c9a89a', fallSpeed: 22 },
    { label: '🌫️ Smoke Veil', fog: '#6f6964', bg: '#3f3b38', particle: '#b7b0aa', fallSpeed: 18 },
    { label: '🌋 Cinder Storm', fog: '#82614e', bg: '#51362c', particle: '#d1a690', fallSpeed: 24 },
    { label: '🔥 Magma Haze', fog: '#735247', bg: '#402822', particle: '#c7967d', fallSpeed: 21 },
  ]
  return { type: 'ash', ...variants[(missionId - 11) % variants.length] }
}
