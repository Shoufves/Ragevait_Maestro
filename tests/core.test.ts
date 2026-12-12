import { describe, expect, it } from 'vitest'
import { breakChance, convertRisk, reward, tiers } from '../src/core/calculator'
import { GameClock } from '../src/core/clock'

describe('发言前快照与串度结转', () => {
  it('职业串子三次硬刚得 855 分', () => {
    let h = 50, a = 50, s = 0
    const replies = [1, 2, 3].map(() => {
      const result = reward('aggressive', true, h, a, s)
      h += tiers.aggressive.heat
      a += tiers.aggressive.anger
      s += result.chaos
      return result
    })
    expect(replies.map(x => x.chaos)).toEqual([90, 97, 104])
    expect(replies.map(x => x.points)).toEqual([90, 272, 493])
    expect(convertRisk(0, s)).toEqual({ remainder: 11, risk: 35 })
  })
  it('路人首回与概率封顶', () => {
    expect(reward('aggressive', false, 50, 50, 0)).toEqual({ chaos: 60, points: 60 })
    expect(convertRisk(0, 60)).toEqual({ remainder: 20, risk: 5 })
    expect(breakChance('aggressive', 100)).toBe(1)
  })
})
describe('双局时长', () => {
  it('弹窗计入实际时间，发送只推进模拟，切后台两者均冻结', () => {
    const clock = new GameClock(() => {}, () => false)
    clock.pauses.add('reply')
    clock.advance(10000)
    clock.resume('reply')
    clock.sent()
    clock.pauses.add('hidden')
    clock.advance(10000)
    expect([clock.realPlayMs, clock.effectiveGameMs]).toEqual([10000, 1000])
  })
  it('发送中出现警告只保留未走的耗时', () => {
    const clock: GameClock = new GameClock(() => {
      if (clock.effectiveGameMs === 300) clock.pauses.add('warning')
    }, () => false)
    clock.sent()
    expect(clock.effectiveGameMs).toBe(300)
    clock.resume('warning')
    expect(clock.effectiveGameMs).toBe(1000)
  })
})
