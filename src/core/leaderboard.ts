import type {Difficulty} from './difficulty'
import type {Game} from './gameStore'

export interface LeaderboardEntry {
  difficulty?:Difficulty
  id: string
  name: string
  handle: string
  avatar: number
  photo?: string
  score: number
  rankName: string
  ending: NonNullable<Game['ending']>
  durationMs: number
  bestReply?: { text: string; net: number } | null
  date: number
  isPlayer: boolean
}

const STORAGE_KEY = 'ragebait.leaderboard.v1'
const MAX_PLAYER_ENTRIES = 50

export const SEED_LEADERBOARD: readonly LeaderboardEntry[] = [
  {
    id: 'npc_1',
    name: '键盘侠总教头',
    handle: 'maestro_king',
    avatar: 4,
    score: 11200,
    rankName: '带节奏大师',
    ending: 'banned',
    durationMs: 420000,
    bestReply: { text: '对咯，就这么洗，建议把这层直接裱起来当社区圣经。', net: 420 },
    date: 1765000000000,
    isPlayer: false,
  },
  {
    id: 'npc_2',
    name: '卫戍协议复奏仙人',
    handle: 'reprise_pro',
    avatar: 1,
    score: 8850,
    rankName: '风向推手',
    ending: 'burnout',
    durationMs: 365000,
    bestReply: { text: '一边说路人是区不配拿复奏，一边又指望区来替自己兜底？', net: 345 },
    date: 1764900000000,
    isPlayer: false,
  },
  {
    id: 'npc_3',
    name: '理中客本客',
    handle: 'neutral_bro',
    avatar: 2,
    score: 6420,
    rankName: '评论区名人',
    ending: 'burnout',
    durationMs: 310000,
    bestReply: { text: '先别急着定性，把前因后果捋清了再喷也不迟。', net: 260 },
    date: 1764800000000,
    isPlayer: false,
  },
  {
    id: 'npc_4',
    name: '吃瓜第一线',
    handle: 'melon_front',
    avatar: 5,
    score: 4180,
    rankName: '热帖熟手',
    ending: 'banned',
    durationMs: 245000,
    bestReply: { text: '！？拉拉神了？！', net: 198 },
    date: 1764700000000,
    isPlayer: false,
  },
  {
    id: 'npc_5',
    name: '赛博判官',
    handle: 'cyber_judge',
    avatar: 6,
    score: 2650,
    rankName: '楼中常客',
    ending: 'banned',
    durationMs: 185000,
    bestReply: { text: '语气不对，脸色不对了哥们。', net: 145 },
    date: 1764600000000,
    isPlayer: false,
  },
  {
    id: 'npc_6',
    name: '纯路人甲',
    handle: 'just_passing',
    avatar: 0,
    score: 1420,
    rankName: '前排熟脸',
    ending: 'burnout',
    durationMs: 130000,
    bestReply: { text: '蹲个后续，看看楼里当事方怎么回应。', net: 88 },
    date: 1764500000000,
    isPlayer: false,
  },
]

export function loadPlayerLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (item): item is LeaderboardEntry =>
        !!item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.score === 'number' &&
        Number.isFinite(item.score),
    )
  } catch {
    return []
  }
}

export function savePlayerLeaderboard(entries: LeaderboardEntry[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_PLAYER_ENTRIES*3)))
    return true
  } catch {
    return false
  }
}

export function getCombinedLeaderboard(includeNpcs = true, difficulty?:Difficulty): LeaderboardEntry[] {
  const player = loadPlayerLeaderboard().filter(e=>!difficulty || (e.difficulty??'hard')===difficulty).map((e) => ({ ...e, isPlayer: true }))
  const combined = includeNpcs ? [...player, ...SEED_LEADERBOARD] : player
  return combined.sort((a, b) => b.score - a.score || b.date - a.date)
}

export function recordLeaderboardRun(
  run: Omit<LeaderboardEntry, 'id' | 'date' | 'isPlayer'>,
  now = Date.now(),
): { entry: LeaderboardEntry; placement: number; isPersonalBest: boolean } {
  const existing = loadPlayerLeaderboard()
  const same=(item:LeaderboardEntry)=>(item.difficulty??'hard')===(run.difficulty??'hard')
  const prevBest = existing.filter(same).reduce((max, item) => Math.max(max, item.score), 0)
  const entry: LeaderboardEntry = {
    ...run,
    id: `run_${now}_${Math.floor(Math.random() * 10000)}`,
    date: now,
    isPlayer: true,
  }
  const updated = [entry, ...existing.filter(same)]
    .sort((a, b) => b.score - a.score || b.date - a.date)
    .slice(0, MAX_PLAYER_ENTRIES)
  savePlayerLeaderboard([...updated,...existing.filter(e=>!same(e))])

  const combined = [...updated, ...SEED_LEADERBOARD].sort((a, b) => b.score - a.score || b.date - a.date)
  const placement = combined.findIndex((e) => e.id === entry.id) + 1
  return {
    entry,
    placement: placement || combined.length,
    isPersonalBest: entry.score > prevBest,
  }
}

export function clearPlayerLeaderboard(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}
