import type { Tier } from './calculator'

export const modes = {
  easy: { name:'简单', room:6500, home:8500, exposure:100, grace:30000, riskStep:150, pressure:.5,
    patrol:.7, firstPatrol:35000, firstPing:18000, pingGap:36000, pingScale:.5, damage:.5,
    summary:'慢慢读，有收益提示，红温后还能用温和试探。' },
  normal: { name:'一般', room:4600, home:6000, exposure:150, grace:15000, riskStep:100, pressure:.75,
    patrol:.92, firstPatrol:25000, firstPing:15000, pingGap:28000, pingScale:.8, damage:.75,
    summary:'留意职业串子，靠接话和守楼恢复心情。' },
  hard: { name:'困难', room:3000, home:3600, exposure:200, grace:0, riskStep:70, pressure:1,
    patrol:1.15, firstPatrol:18000, firstPing:12000, pingGap:22000, pingScale:1, damage:1,
    summary:'发言前不预报得分和风险，职业串子有机会就会点名。' },
} as const
export type Difficulty = keyof typeof modes
export function preference():Difficulty {
  try {
    const key=localStorage.getItem('ragebait.difficulty')
    if(key==='normal' || key==='hard') return key
  } catch { /* Local storage can be unavailable. */ }
  return 'easy'
}

// Conditional on a live rival and an eligible, still visible comment.
export function pingChance(mode:Difficulty, tier:Tier, challenged:boolean, boss:boolean) {
  if(mode==='hard') return 1
  const base={mild:.2, classic:.45, aggressive:.8, sarcastic:.55, red_focus:.8, red_aoe:.85}[tier]
  return Math.min(1, (base+(challenged ? .15 : 0)+(boss ? .15 : 0))*modes[mode].pingScale)
}
