// Pure, testable dragon behaviour helpers (no React / Three imports).

// --- Hit reaction -------------------------------------------------------
// A dragon that takes a hit used to switch to the 'break' state, which has the
// FASTEST wing beat in the table - so every bullet made the creature flap
// frantically, which reads as erratic rather than hurt. Instead a hit causes a
// short 'stagger': a slower, lower-amplitude, head-down beat that looks like a
// flinch. The dragon resumes its previous behaviour once the stagger expires.
//
// The stagger uses its own timer (it must never inherit the raid timer) and a
// per-burst budget, so sustained fire cannot stun-lock a dragon - it would
// never attack the city again.
export const STAGGER_HIT_TIME = 0.75      // flinch granted by a single hit
export const STAGGER_BURST_CAP = 1.9      // max total stagger from one burst

// Applies the hit reaction to a dragon state object.
// `data.prevMode` remembers what the dragon was doing so it can resume it.
export function staggerDragon(data, duration = STAGGER_HIT_TIME, cap = STAGGER_BURST_CAP) {
  if (!data) return
  if (data.mode !== 'stagger') {
    // Remember what the dragon was doing so it can resume it. The BUDGET is
    // not reset here - it recovers gradually, so sustained fire cannot keep
    // the dragon permanently flinched.
    data.prevMode = data.mode
    data.staggerTimer = 0
  }
  const used = data.staggerUsed || 0
  if (used >= cap) return
  const grant = Math.min(duration, cap - used)
  data.staggerUsed = used + grant
  data.mode = 'stagger'
  data.staggerTimer = Math.max(data.staggerTimer || 0, grant)
}

// --- Idle behaviour ------------------------------------------------------
// After a raid a dragon roams the outer city before attacking again, and while
// roaming it may switch to chasing the aircraft. Kept pure so the mix can be
// tested without the WebGL loop.
export const RAID_COOLDOWN_MIN = 10
export const RAID_COOLDOWN_MAX = 16
export const HUNT_CHANCE = 0.4
export const HUNT_RANGE = 420

// --- Committed attack run ------------------------------------------------
// Cruising fireballs alone never make the dragon feel like it is hunting YOU.
// A chasing dragon that stays close long enough commits to a swoop: it dives
// at the aircraft, volleys at close range and peels away, so the player can
// punish the pass instead of only watching a bar.
export const SWOOP_COMMIT_TIME = 3
export const SWOOP_RANGE = 240
export const SWOOP_BREAK_DISTANCE = 35

export function shouldCommitSwoop({ mode = 'cruise', huntTime = 0, planeDistance = Infinity } = {}) {
  return mode === 'hunt' && huntTime >= SWOOP_COMMIT_TIME && planeDistance < SWOOP_RANGE
}

export function raidCooldownAfterRaid(roll = Math.random()) {
  return RAID_COOLDOWN_MIN + roll * (RAID_COOLDOWN_MAX - RAID_COOLDOWN_MIN)
}

export function chooseIdleMode({ isBoss = false, planeDistance = Infinity, roll = Math.random(), canHunt = true, huntChance = HUNT_CHANCE } = {}) {
  if (canHunt && !isBoss && planeDistance < HUNT_RANGE && roll < huntChance) return 'hunt'
  return 'cruise'
}

// Resolves the end of a stagger: returns the mode the dragon should resume.
// A raid whose target was destroyed while the dragon flinched falls back to
// 'cruise' so the next tick can pick a fresh target.
//
// The stagger BUDGET is deliberately not reset here - it recovers gradually
// while the dragon flies normally, so continuous fire cannot keep the dragon
// permanently flinched (it would never attack the city again).
export function resolveStagger(data, hasValidRaidTarget) {
  const resume = data?.prevMode || 'cruise'
  if (data) {
    data.prevMode = null
    data.staggerTimer = 0
  }
  if (resume === 'raid' && !hasValidRaidTarget) return 'cruise'
  if (resume === 'stagger' || resume === 'break') return 'cruise'
  return resume
}
