// Pilot ranks: an account-wide, non-spendable mastery meter. XP is earned 1:1
// with combat credits (+100 per mission victory); each rank grants a cumulative
// passive perk. Coins remain the only spendable currency.
// Source of truth: design/gdd/credit-xp-faucets-sinks.md

// Endless is an unbounded credit faucet. Cap only its XP contribution so a single
// long run cannot skip the whole rank ladder; credits stay uncapped as before.
export const ENDLESS_XP_CAP = 500

// `perks` are the perks newly granted at this rank. rankPerks() sums every rank
// up to the current one, so higher ranks keep all lower benefits and a key can
// be owned by more than one rank (e.g. gunBonus at ACE and LEGEND).
export const RANKS = Object.freeze([
  { name: 'CADET', min: 0, perks: {}, summary: 'No pilot perks yet' },
  { name: 'PILOT', min: 250, perks: { creditBonus: 0.10 }, summary: '+10% credits from kills' },
  { name: 'FLIGHT LEAD', min: 750, perks: { rocketSpeed: 0.15 }, summary: '15% faster rocket reload' },
  { name: 'ACE', min: 1500, perks: { gunBonus: 0.10 }, summary: '+10% gun damage' },
  { name: 'COMMANDER', min: 3000, perks: { armorBonus: 15, cityBonus: 25 }, summary: '+15 airframe HP, +25 city HP' },
  { name: 'LEGEND', min: 6000, perks: { boostBonus: 0.25, gunBonus: 0.15 }, summary: '+25% boost regen, +15% gun damage' },
  { name: 'SENTINEL', min: 9000, perks: { coolBonus: 0.20, armorBonus: 10 }, summary: '+20% gun cooling, +10 airframe HP' },
  { name: 'VANGUARD', min: 13000, perks: { rocketDamage: 0.15 }, summary: '+15% rocket damage' },
  { name: 'WARDEN', min: 18000, perks: { drainResist: 0.15 }, summary: '15% less city damage from fires' },
])

export function pilotRank(xp) {
  const value = Number.isFinite(Number(xp)) ? Math.max(0, Number(xp)) : 0
  let i = 0
  for (let r = 0; r < RANKS.length; r++) if (value >= RANKS[r].min) i = r
  const current = RANKS[i]
  const next = RANKS[i + 1]
  const start = current.min
  const end = next ? next.min : start + 2000
  return {
    index: i,
    name: current.name,
    min: current.min,
    next: next ? next.name : 'MAX RANK',
    pct: Math.max(3, Math.min(100, Math.round(((value - start) / (end - start)) * 100))),
    toGo: Math.max(0, end - value),
    summary: current.summary,
  }
}

export function rankPerks(xp) {
  const { index } = pilotRank(xp)
  const perks = {}
  for (let i = 0; i <= index; i++) {
    for (const [key, value] of Object.entries(RANKS[i].perks)) {
      perks[key] = (perks[key] || 0) + value
    }
  }
  return perks
}

// Compact labels for the hangar's cumulative-perk readout. Adding a perk key
// only requires a formatter here; unknown keys are ignored by the UI.
const PERK_LABELS = {
  creditBonus: (v) => `+${Math.round(v * 100)}% CR`,
  rocketSpeed: (v) => `−${Math.round(v * 100)}% RKT CD`,
  gunBonus: (v) => `+${Math.round(v * 100)}% GUN`,
  armorBonus: (v) => `+${v} HP`,
  cityBonus: (v) => `+${v} CITY`,
  boostBonus: (v) => `+${Math.round(v * 100)}% BOOST`,
  coolBonus: (v) => `+${Math.round(v * 100)}% COOL`,
  rocketDamage: (v) => `+${Math.round(v * 100)}% RKT DMG`,
  drainResist: (v) => `−${Math.round(v * 100)}% FIRE`,
}

export function formatPerks(perks) {
  return Object.entries(perks || {})
    .map(([key, value]) => PERK_LABELS[key]?.(value))
    .filter(Boolean)
    .join(' · ')
}
