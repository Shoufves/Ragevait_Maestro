import { describe, expect, it } from 'vitest'
import { Game } from '../src/core/gameStore'
import { ACHIEVEMENTS, checkGameAchievements, type AchievementStore } from '../src/core/achievements'
import { SEED_LEADERBOARD, getCombinedLeaderboard } from '../src/core/leaderboard'

describe('成就系统与排行榜系统', () => {
  it('在玩家首次发言及达成里程碑时正确解锁对应成就且不重复触发', () => {
    const g = new Game(101, () => 0.99)
    const p = g.posts[0]
    g.enter(p)
    const store: AchievementStore = { unlocked: [], totalRuns: 0 }

    // 初始无成就
    expect(checkGameAchievements(g, store, 1000)).toEqual([])

    // 首次回复触发 first_blood
    const target = p.comments[0]
    expect(g.reply(target, 'mild', '路过围观一下。')).toBe(true)
    const unlocked1 = checkGameAchievements(g, store, 2000)
    expect(unlocked1.map((a) => a.id)).toContain('first_blood')

    // 再次检查不重复解锁
    const unlockedAgain = checkGameAchievements(g, store, 3000)
    expect(unlockedAgain.map((a) => a.id)).not.toContain('first_blood')

    // 模拟高分、小号、红温与无标记结算
    g.altUsed = true
    g.everRed = true
    g.score = 10500
    g.ending = 'burnout'
    store.totalRuns = 5
    const unlocked2 = checkGameAchievements(g, store, 4000).map((a) => a.id)
    expect(unlocked2).toEqual(
      expect.arrayContaining([
        'alt_account',
        'red_survivor',
        'red_legend',
        'smooth_operator',
        'smooth_6k',
        'high_score_5k',
        'high_score_10k',
        'veteran_5',
      ]),
    )
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(28)
    expect(new Set(ACHIEVEMENTS.map((a) => a.difficulty))).toEqual(new Set(['common', 'rare', 'epic', 'legendary']))

    // 测试新增进度与高分/热搜/存活成就
    g.learned = [1, 2, 3, 4, 5]
    g.survivalMs = 125_000
    g.sentCount = 26
    for (const [i, post] of g.posts.slice(1, 4).entries()) {
      post.archived = true
      g.bossPosts.set(`t${i + 1}`, post)
    }
    g.score = 15200
    const unlocked3 = checkGameAchievements(g, store, 5000).map((a) => a.id)
    expect(unlocked3).toEqual(
      expect.arrayContaining(['skill_learner_5', 'survival_120', 'chatterbox_25', 'trend_triple_clear', 'high_score_15k']),
    )
  })

  it('排行榜默认包含按积分降序排列的 NPC 大V 榜单', () => {
    const board = getCombinedLeaderboard(true)
    expect(board.length).toBeGreaterThanOrEqual(SEED_LEADERBOARD.length)
    for (let i = 1; i < board.length; i++) {
      expect(board[i - 1].score).toBeGreaterThanOrEqual(board[i].score)
    }
  })
})
