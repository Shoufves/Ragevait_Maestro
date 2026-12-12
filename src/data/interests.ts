import type { Topic } from './schema'

export interface InterestTag {
  id: string
  label: string
  group: string
  topic: Topic
  hot?: boolean
}

export const interestGroups = [
  '二游 / 抽卡',
  '动漫 / 番剧',
  '竞技 / 音游 / 单机',
  '科技 / AI / 车圈',
  '美食 / 穿搭 / 生活',
  '科普 / 金融 / 职场',
  '主播 / 赛事圈',
] as const

export const interestTags: InterestTag[] = [
  // 二游 / 抽卡 (10)
  { id: '重返未来1999', label: '重返未来1999', group: '二游 / 抽卡', topic: 'game', hot: true },
  { id: '原神', label: '原神', group: '二游 / 抽卡', topic: 'game', hot: true },
  { id: '明日方舟', label: '明日方舟', group: '二游 / 抽卡', topic: 'game', hot: true },
  { id: '崩坏星穹铁道', label: '崩坏：星穹铁道', group: '二游 / 抽卡', topic: 'game', hot: true },
  { id: '鸣潮', label: '鸣潮', group: '二游 / 抽卡', topic: 'game', hot: true },
  { id: '崩坏3', label: '崩坏3', group: '二游 / 抽卡', topic: 'game' },
  { id: 'FGO', label: 'FGO', group: '二游 / 抽卡', topic: 'game' },
  { id: '绝区零', label: '绝区零', group: '二游 / 抽卡', topic: 'game' },
  { id: '碧蓝档案', label: '碧蓝档案', group: '二游 / 抽卡', topic: 'game' },
  { id: '尘白禁区', label: '尘白禁区', group: '二游 / 抽卡', topic: 'game' },

  // 动漫 / 番剧 (6)
  { id: '鬼灭之刃', label: '鬼灭之刃', group: '动漫 / 番剧', topic: 'game', hot: true },
  { id: '咒术回战', label: '咒术回战', group: '动漫 / 番剧', topic: 'game', hot: true },
  { id: '泛二次元新番', label: '泛二次元新番', group: '动漫 / 番剧', topic: 'game' },
  { id: '电锯人', label: '电锯人', group: '动漫 / 番剧', topic: 'game' },
  { id: '迷宫饭', label: '迷宫饭', group: '动漫 / 番剧', topic: 'game' },
  { id: '葬送的芙莉莲', label: '葬送的芙莉莲', group: '动漫 / 番剧', topic: 'game' },

  // 竞技 / 音游 / 单机 (8)
  { id: '无畏契约', label: '无畏契约', group: '竞技 / 音游 / 单机', topic: 'game', hot: true },
  { id: '三角洲行动', label: '三角洲行动', group: '竞技 / 音游 / 单机', topic: 'game', hot: true },
  { id: '舞萌DX', label: '舞萌DX', group: '竞技 / 音游 / 单机', topic: 'game' },
  { id: 'Steam大作', label: 'Steam大作', group: '竞技 / 音游 / 单机', topic: 'game', hot: true },
  { id: '英雄联盟', label: '英雄联盟', group: '竞技 / 音游 / 单机', topic: 'game', hot: true },
  { id: 'CS2', label: 'CS2', group: '竞技 / 音游 / 单机', topic: 'game' },
  { id: 'Apex英雄', label: 'Apex英雄', group: '竞技 / 音游 / 单机', topic: 'game' },
  { id: '黑神话悟空', label: '黑神话：悟空', group: '竞技 / 音游 / 单机', topic: 'game' },

  // 科技 / AI / 车圈 (7)
  { id: 'AI大模型', label: 'AI大模型', group: '科技 / AI / 车圈', topic: 'tech', hot: true },
  { id: '显卡硬件', label: '显卡硬件', group: '科技 / AI / 车圈', topic: 'tech' },
  { id: '智驾车圈', label: '智驾车圈', group: '科技 / AI / 车圈', topic: 'tech', hot: true },
  { id: '数码旗舰', label: '数码旗舰', group: '科技 / AI / 车圈', topic: 'tech' },
  { id: '苹果生态', label: '苹果生态', group: '科技 / AI / 车圈', topic: 'tech' },
  { id: '新能源车', label: '新能源车', group: '科技 / AI / 车圈', topic: 'tech' },
  { id: '外设客制化', label: '外设客制化', group: '科技 / AI / 车圈', topic: 'tech' },

  // 美食 / 穿搭 / 生活 (7)
  { id: '甜咸美食', label: '甜咸美食', group: '美食 / 穿搭 / 生活', topic: 'food', hot: true },
  { id: '网红餐饮', label: '网红餐饮', group: '美食 / 穿搭 / 生活', topic: 'food' },
  { id: '咖啡奶茶', label: '咖啡奶茶', group: '美食 / 穿搭 / 生活', topic: 'food' },
  { id: '穿搭美妆', label: '穿搭美妆', group: '美食 / 穿搭 / 生活', topic: 'daily', hot: true },
  { id: '萌宠日常', label: '萌宠日常', group: '美食 / 穿搭 / 生活', topic: 'daily' },
  { id: '健身减脂', label: '健身减脂', group: '美食 / 穿搭 / 生活', topic: 'daily' },
  { id: '租房装修', label: '租房装修', group: '美食 / 穿搭 / 生活', topic: 'daily' },

  // 科普 / 金融 / 职场 (5)
  { id: '知识科普', label: '知识科普', group: '科普 / 金融 / 职场', topic: 'daily' },
  { id: '金融理财', label: '金融理财', group: '科普 / 金融 / 职场', topic: 'daily' },
  { id: '职场打工人', label: '职场打工人', group: '科普 / 金融 / 职场', topic: 'daily', hot: true },
  { id: '考研考公', label: '考研考公', group: '科普 / 金融 / 职场', topic: 'daily' },
  { id: '医疗养生', label: '医疗养生', group: '科普 / 金融 / 职场', topic: 'daily' },

  // 主播 / 赛事圈 (2)
  { id: '直播切片', label: '直播切片', group: '主播 / 赛事圈', topic: 'streamer', hot: true },
  { id: '电竞赛事', label: '电竞赛事', group: '主播 / 赛事圈', topic: 'streamer', hot: true },
]
