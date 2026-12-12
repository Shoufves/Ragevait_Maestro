const trial = {riskStep:80, firstMarkGain:12, markGain:12, markScale:.65, markGap:20000, entryScale:.65, firstPatrol:18000,
  attackEvery:11000, attackGap:6000, attackMin:4, attackSpread:4} as const
export const pacing = {
  original: {riskStep:40, firstMarkGain:20, markGain:20, markScale:1, markGap:0, entryScale:1, firstPatrol:0,
    attackEvery:7000, attackGap:0, attackMin:6, attackSpread:5},
  trial,
  v050: {...trial, firstMarkGain:5},
  v051: {...trial, firstMarkGain:5},
  current: {...trial, firstMarkGain:5},
} as const
export type Pace = keyof typeof pacing
export const defaultPace: Pace = 'current'
