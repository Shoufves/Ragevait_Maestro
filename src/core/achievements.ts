import type { Game } from './gameStore'
import {secrets} from '../data/secrets'

export type AchievementDifficulty = 'common' | 'rare' | 'epic' | 'legendary'

export const DIFFICULTY_META: Record<AchievementDifficulty, { label: string; order: number }> = {
  common: { label: '普通', order: 0 },
  rare: { label: '进阶', order: 1 },
  epic: { label: '困难', order: 2 },
  legendary: { label: '传说', order: 3 },
}

export interface AchievementDef {
  hidden?:boolean
  id: string
  title: string
  desc: string
  category: '入门' | '对线' | '控场' | '热搜' | '整活'
  difficulty: AchievementDifficulty
}

export interface UnlockedAchievement {
  id: string
  unlockedAt: number
}

export interface AchievementStore {
  unlocked: UnlockedAchievement[]
  totalRuns: number
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // 普通 (Common)
  { id: 'first_blood', title: '初试啼声', desc: '单局首次在评论区发布回复。', category: '入门', difficulty: 'common' },
  { id: 'bystander_breaker', title: '破防大师', desc: '单局累计说破防至少 3 名吃瓜路人。', category: '对线', difficulty: 'common' },
  { id: 'alt_account', title: '影分身之术', desc: '单局使用临时小号发布过至少 1 条回复。', category: '整活', difficulty: 'common' },
  { id: 'trend_rider', title: '热搜常客', desc: '单局成功解锁第 1 篇热搜挑战。', category: '热搜', difficulty: 'common' },
  { id: 'skill_learner_5', title: '键政入门', desc: '单局学习至少 5 个技能树节点。', category: '控场', difficulty: 'common' },
  { id: 'clean_discussion', title: '讨论达人', desc: '单局累计获得至少 4 点历练。', category: '对线', difficulty: 'common' },
  { id: 'veteran_5', title: '资深乐子人', desc: '累计完成 5 局完整对线结算。', category: '入门', difficulty: 'common' },

  // 进阶 (Rare)
  { id: 'troll_slayer', title: '串子克星', desc: '单局逼疯或封禁至少 2 名职业串子。', category: '控场', difficulty: 'rare' },
  { id: 'skill_master', title: '满级键圣', desc: '单局学习至少 8 个技能树节点。', category: '控场', difficulty: 'rare' },
  { id: 'viral_comment', title: '十万加神评', desc: '单条回复净得分达到 300 分以上。', category: '对线', difficulty: 'rare' },
  { id: 'exempt_king', title: '退帖艺术', desc: '单局退帖免查净分累计达到 1,500 分。', category: '整活', difficulty: 'rare' },
  { id: 'smooth_operator', title: '滴水不漏', desc: '以 0 次警告标记完成一局且最终积分 ≥ 3,000。', category: '控场', difficulty: 'rare' },
  { id: 'survival_120', title: '稳如老狗', desc: '单局计分存活时间累计达到 120 秒。', category: '入门', difficulty: 'rare' },
  { id: 'chatterbox_25', title: '高强度对线', desc: '单局累计发布至少 25 条评论回复。', category: '对线', difficulty: 'rare' },
  { id: 'high_score_5k', title: '评论区名人', desc: '单局最终积分达到 5,000 分。', category: '热搜', difficulty: 'rare' },

  // 困难 (Epic)
  { id: 'trend_conqueror', title: '热搜操盘手', desc: '单局完整通关至少 1 篇热搜挑战。', category: '热搜', difficulty: 'epic' },
  { id: 'trend_hattrick', title: '三连热搜', desc: '单局经历至少 3 波随机热搜冲击。', category: '热搜', difficulty: 'epic' },
  { id: 'red_survivor', title: '红温战神', desc: '曾进入红温状态，且最终积分依然达到 4,000 分。', category: '整活', difficulty: 'epic' },
  { id: 'bystander_6', title: '群体破防', desc: '单局累计说破防至少 6 名吃瓜路人。', category: '对线', difficulty: 'epic' },
  { id: 'troll_slayer_4', title: '串子清道夫', desc: '单局逼疯或封禁至少 4 名职业串子。', category: '控场', difficulty: 'epic' },
  { id: 'practice_8', title: '资深老油条', desc: '单局累计获得至少 8 点历练。', category: '对线', difficulty: 'epic' },
  { id: 'smooth_6k', title: '完美潜行', desc: '以 0 次警告标记完成一局且最终积分 ≥ 6,000。', category: '控场', difficulty: 'epic' },
  { id: 'veteran_15', title: '互联网活化石', desc: '累计完成 15 局完整对线结算。', category: '入门', difficulty: 'epic' },

  // 传说 (Legendary)
  { id: 'high_score_10k', title: '万分热帖', desc: '单局最终积分达到 10,400 分。', category: '热搜', difficulty: 'legendary' },
  { id: 'high_score_15k', title: '顶流造谣家', desc: '单局最终积分达到 15,000 分。', category: '热搜', difficulty: 'legendary' },
  { id: 'trend_triple_clear', title: '热搜三冠王', desc: '单局完整通关至少 3 篇热搜挑战。', category: '热搜', difficulty: 'legendary' },
  { id: 'viral_600', title: '镇楼神评', desc: '单条回复净得分达到 600 分以上。', category: '对线', difficulty: 'legendary' },
  { id: 'red_legend', title: '浴火重连', desc: '曾进入红温状态，且最终积分依然达到 8,000 分。', category: '整活', difficulty: 'legendary' },
  ...secrets.map(({id,secret,topic})=>({
    id,hidden:true,title:secret.award,desc:'通关「'+topic+'」：'+secret.objective+'达到 '+secret.count+'，并完成正题净分目标。',
    category:'整活' as const,difficulty:'legendary' as const,
  })),
]

const STORAGE_KEY = 'ragebait.achievements.v1'

export function loadAchievements(): AchievementStore {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as Partial<AchievementStore> | null
    if (!raw || typeof raw !== 'object') return { unlocked: [], totalRuns: 0 }
    const unlocked = Array.isArray(raw.unlocked)
      ? raw.unlocked.filter((u): u is UnlockedAchievement => !!u && typeof u.id === 'string' && typeof u.unlockedAt === 'number')
      : []
    const totalRuns = typeof raw.totalRuns === 'number' && Number.isFinite(raw.totalRuns) ? Math.max(0, raw.totalRuns) : 0
    return { unlocked, totalRuns }
  } catch {
    return { unlocked: [], totalRuns: 0 }
  }
}

export function saveAchievements(store: AchievementStore): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

export function checkGameAchievements(game: Game, store: AchievementStore, now = Date.now()): AchievementDef[] {
  const unlockedIds = new Set(store.unlocked.map((u) => u.id))
  const bossArchivedCount = [...game.bossPosts.values()].filter((p) => p.archived).length

  const checks: Record<string, boolean> = {
    first_blood: game.sentCount >= 1,
    bystander_breaker: game.brokenActors.size >= 3,
    alt_account: game.altUsed,
    trend_rider: game.firstBossMs !== null,
    skill_learner_5: game.learned.length >= 5,
    clean_discussion: game.practice >= 4,
    veteran_5: store.totalRuns >= 5,

    troll_slayer: game.provokedActors.size >= 2,
    skill_master: game.learned.length >= 8,
    viral_comment: (game.bestReply?.net ?? 0) >= 300,
    exempt_king: game.exemptNet >= 1500,
    smooth_operator: game.ending !== null && game.marks === 0 && game.finalScore >= 3000,
    survival_120: game.survivalMs >= 120000,
    chatterbox_25: game.sentCount >= 25,
    high_score_5k: game.finalScore >= 5000,

    trend_conqueror: bossArchivedCount >= 1,
    trend_hattrick: game.trendWave >= 3,
    red_survivor: game.everRed && game.finalScore >= 4000,
    bystander_6: game.brokenActors.size >= 6,
    troll_slayer_4: game.provokedActors.size >= 4,
    practice_8: game.practice >= 8,
    smooth_6k: game.ending !== null && game.marks === 0 && game.finalScore >= 6000,
    veteran_15: store.totalRuns >= 15,

    high_score_10k: game.finalScore >= 10400,
    high_score_15k: game.finalScore >= 15000,
    trend_triple_clear: bossArchivedCount >= 3,
    viral_600: (game.bestReply?.net ?? 0) >= 600,
    red_legend: game.everRed && game.finalScore >= 8000,
  }

  const newlyUnlocked: AchievementDef[] = []
  for (const def of ACHIEVEMENTS) {
    if (!unlockedIds.has(def.id) && (def.hidden?game.clearedSecrets.has(def.id):checks[def.id])) {
      store.unlocked.push({ id: def.id, unlockedAt: now })
      unlockedIds.add(def.id)
      newlyUnlocked.push(def)
    }
  }
  return newlyUnlocked
}
