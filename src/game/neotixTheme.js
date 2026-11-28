// Windland/Neotix-inspired city vocabulary, rebuilt procedurally so no third-
// party geometry or textures are bundled. The bright flat palette is only used
// when pixel-art presentation is ON; realistic mode keeps the region palettes.
export const NEOTIX_WALLS = ['#e0f2fe', '#fae8ff', '#fef3c7', '#cffafe', '#ede9fe', '#f1f5f9']
export const NEOTIX_ACCENTS = ['#22d3ee', '#f472b6', '#a78bfa', '#facc15', '#fb7185', '#38bdf8']
export const NEOTIX_REVEALS = ['#334155', '#0f172a', '#475569']

// Region-tinted set dressing for the realistic presentation.
export const OUTER_TINT = {
  1: { turbine: '#d8dde2', nacelle: '#5b6672', pine: '#3f6b46', pond: '#4f7f9c', wheel: '#d3b27e' },
  2: { turbine: '#e6f4ff', nacelle: '#5d7386', pine: '#41665c', pond: '#7cb6d8', wheel: '#bfe3fa' },
  3: { turbine: '#9b938c', nacelle: '#3b332e', pine: '#39483a', pond: '#5b463d', wheel: '#b45309' },
}

export function outerTint(missionId) {
  const front = missionId <= 5 ? 1 : missionId <= 10 ? 2 : 3
  return OUTER_TINT[front]
}

export function neotixColor(rng, list = NEOTIX_WALLS) {
  return list[Math.floor(rng() * list.length)]
}
