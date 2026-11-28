// Pilot ranks: an account-wide, non-spendable mastery meter. XP is earned 1:1
// with combat credits (+100 per mission victory); each rank grants a cumulative
// passive perk. Coins remain the only spendable currency.
// Source of truth: design/gdd/credit-xp-faucets-sinks.md

// Endless is an unbounded credit faucet. Cap only its XP contribution so a single
// long run cannot skip the whole rank ladder; credits stay uncapped as before.
export const ENDLESS_XP_CAP = 500

// `perks` are the perks newly granted at this rank. rankPerks() merges every
// rank up to the current one, so higher ranks keep all lower benefits.
export const RANKS = Object.freeze([
  { name: 'CADET', min: 0, perks: {}, summary: 'No pilot perks yet' },
  { name: 'PILOT', min: 250, perks: { creditBonus: 0.10 }, summary: '+10% credits from kills' },
  { name: 'FLIGHT LEAD', min: 750, perks: { rocketSpeed: 0.15 }, summary: '15% faster rocket reload' },
  { name: 'ACE', min: 1500, perks: { gunBonus: 0.10 }, summary: '+10% gun damage' },
  { name: 'COMMANDER', min: 3000, perks: { armorBonus: 15 }, summary: '+15 max airframe HP' },
  { name: 'LEGEND', min: 6000, perks: { boostBonus: 0.25 }, summary: '+25% boost regeneration' },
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
  for (let i = 0; i <= index; i++) Object.assign(perks, RANKS[i].perks)
  return perks
}
